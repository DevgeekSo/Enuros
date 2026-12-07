-- ============================================================
-- AI AGENTS & APP INTEGRATIONS SCHEMA
-- ============================================================

-- 1. INTEGRATIONS CATALOG (master list of supported apps)
CREATE TABLE IF NOT EXISTS public.integrations (
  id TEXT PRIMARY KEY, -- e.g. 'gmail', 'slack', 'discord'
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT, -- emoji or URL
  category TEXT DEFAULT 'general', -- 'communication', 'social', 'dev', 'productivity'
  auth_type TEXT DEFAULT 'oauth2', -- 'oauth2', 'api_key', 'webhook'
  is_enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed default integrations
INSERT INTO public.integrations (id, name, description, icon, category, auth_type) VALUES
  ('youtube', 'YouTube', 'Search videos, fetch channel playlists and transcripts', '▶️', 'media', 'oauth2'),
  ('gmail', 'Gmail', 'Send and read emails via Google Gmail', '📧', 'communication', 'oauth2'),
  ('slack', 'Slack', 'Post messages and read channels on Slack', '💬', 'communication', 'oauth2'),
  ('discord', 'Discord', 'Send messages and manage Discord servers', '🎮', 'communication', 'oauth2'),
  ('github', 'GitHub', 'Manage repositories, issues, and pull requests', '🐙', 'development', 'oauth2'),
  ('twitter', 'X / Twitter', 'Post tweets, read timeline, and search', '🐦', 'social', 'oauth2'),
  ('notion', 'Notion', 'Read and write Notion pages and databases', '📝', 'productivity', 'oauth2'),
  ('google_calendar', 'Google Calendar', 'Create and manage calendar events', '📅', 'productivity', 'oauth2'),
  ('google_sheets', 'Google Sheets', 'Read and write spreadsheet data', '📊', 'productivity', 'oauth2')
ON CONFLICT (id) DO NOTHING;

-- 2. USER INTEGRATIONS (per-user OAuth tokens & connection status)
CREATE TABLE IF NOT EXISTS public.user_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  integration_id TEXT NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  access_token TEXT, -- encrypted
  refresh_token TEXT, -- encrypted
  token_expires_at TIMESTAMPTZ,
  account_info JSONB DEFAULT '{}', -- { email, username, avatar, etc. }
  scopes TEXT[], -- granted scopes
  status TEXT DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'expired', 'error')),
  connected_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, integration_id)
);

-- 3. AGENTS (user-created AI agents)
CREATE TABLE IF NOT EXISTS public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  avatar TEXT DEFAULT '🤖', -- emoji or URL
  system_prompt TEXT NOT NULL, -- the agent's instructions/personality
  model TEXT DEFAULT 'openai/gpt-oss-20b',
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'draft')),
  trigger_type TEXT DEFAULT 'manual' CHECK (trigger_type IN ('manual', 'scheduled', 'webhook')),
  config JSONB DEFAULT '{}', -- additional configuration
  integration_ids TEXT[] DEFAULT '{}', -- which integrations this agent can use
  last_run_at TIMESTAMPTZ,
  run_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. AGENT WORKFLOWS (ordered workflow steps per agent)
CREATE TABLE IF NOT EXISTS public.agent_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  action_type TEXT NOT NULL,
  integration_id TEXT REFERENCES public.integrations(id) ON DELETE SET NULL,
  config JSONB DEFAULT '{}',
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(agent_id, step_order)
);

-- 5. AGENT SCHEDULES
CREATE TABLE IF NOT EXISTS public.agent_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('interval', 'daily', 'weekly', 'cron', 'once')),
  schedule_value TEXT NOT NULL,
  timezone TEXT DEFAULT 'UTC',
  is_active BOOLEAN DEFAULT TRUE,
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(agent_id)
);

-- 6. AGENT EXECUTION LOGS
CREATE TABLE IF NOT EXISTS public.agent_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trigger TEXT DEFAULT 'manual',
  status TEXT DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'cancelled')),
  steps_completed INTEGER DEFAULT 0,
  total_steps INTEGER DEFAULT 0,
  output JSONB DEFAULT '{}',
  error_message TEXT,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  duration_ms INTEGER
);

-- 7. AGENT MESSAGES
CREATE TABLE IF NOT EXISTS public.agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'agent', 'system')),
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ENABLE RLS
-- ============================================================
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_execution_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- RLS POLICIES
-- ============================================================
DROP POLICY IF EXISTS "Integrations select" ON public.integrations;
CREATE POLICY "Integrations select" ON public.integrations FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "User integrations select" ON public.user_integrations;
CREATE POLICY "User integrations select" ON public.user_integrations FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "User integrations insert" ON public.user_integrations;
CREATE POLICY "User integrations insert" ON public.user_integrations FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "User integrations update" ON public.user_integrations;
CREATE POLICY "User integrations update" ON public.user_integrations FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "User integrations delete" ON public.user_integrations;
CREATE POLICY "User integrations delete" ON public.user_integrations FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Agents select" ON public.agents;
CREATE POLICY "Agents select" ON public.agents FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Agents insert" ON public.agents;
CREATE POLICY "Agents insert" ON public.agents FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Agents update" ON public.agents;
CREATE POLICY "Agents update" ON public.agents FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Agents delete" ON public.agents;
CREATE POLICY "Agents delete" ON public.agents FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Workflows select" ON public.agent_workflows;
CREATE POLICY "Workflows select" ON public.agent_workflows FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Workflows insert" ON public.agent_workflows;
CREATE POLICY "Workflows insert" ON public.agent_workflows FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Workflows update" ON public.agent_workflows;
CREATE POLICY "Workflows update" ON public.agent_workflows FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Workflows delete" ON public.agent_workflows;
CREATE POLICY "Workflows delete" ON public.agent_workflows FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);

DROP POLICY IF EXISTS "Schedules select" ON public.agent_schedules;
CREATE POLICY "Schedules select" ON public.agent_schedules FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_schedules.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Schedules insert" ON public.agent_schedules;
CREATE POLICY "Schedules insert" ON public.agent_schedules FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_schedules.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Schedules update" ON public.agent_schedules;
CREATE POLICY "Schedules update" ON public.agent_schedules FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_schedules.agent_id AND agents.user_id = (select auth.uid()))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_schedules.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Schedules delete" ON public.agent_schedules;
CREATE POLICY "Schedules delete" ON public.agent_schedules FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_schedules.agent_id AND agents.user_id = (select auth.uid()))
);

DROP POLICY IF EXISTS "Exec logs select" ON public.agent_execution_logs;
CREATE POLICY "Exec logs select" ON public.agent_execution_logs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Exec logs insert" ON public.agent_execution_logs;
CREATE POLICY "Exec logs insert" ON public.agent_execution_logs FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Exec logs update" ON public.agent_execution_logs;
CREATE POLICY "Exec logs update" ON public.agent_execution_logs FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Agent messages select" ON public.agent_messages;
CREATE POLICY "Agent messages select" ON public.agent_messages FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Agent messages insert" ON public.agent_messages;
CREATE POLICY "Agent messages insert" ON public.agent_messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_user_integrations_user_id ON public.user_integrations(user_id);
CREATE INDEX IF NOT EXISTS idx_agents_user_id ON public.agents(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_workflows_agent_id ON public.agent_workflows(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_schedules_agent_id ON public.agent_schedules(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_schedules_next_run ON public.agent_schedules(next_run_at) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_agent_execution_logs_agent_id ON public.agent_execution_logs(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_messages_agent_id ON public.agent_messages(agent_id, user_id);
