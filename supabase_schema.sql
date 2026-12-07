-- ==============================================================================
-- ENUROS BROWSER - COMPLETE MULTI-USER SUPABASE SCHEMA & RLS POLICIES
-- ==============================================================================
-- Run this in your Supabase Project SQL Editor (https://supabase.com/dashboard/project/_/sql)
-- This script safely creates all tables, adds user-isolation columns, enables RLS,
-- creates secure Row Level Security policies, and builds performance indexes.
-- ==============================================================================

-- 1. USER PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Trigger to automatically create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url),
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill any existing users into profiles
INSERT INTO public.profiles (id, email, full_name, avatar_url)
SELECT 
  id, 
  email, 
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1)),
  COALESCE(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 2. BOOKMARKS (Strictly isolated per user)
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  favicon TEXT,
  folder TEXT DEFAULT 'Default',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.bookmarks ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bookmarks ADD COLUMN IF NOT EXISTS folder TEXT DEFAULT 'Default';
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_id ON public.bookmarks(user_id);

-- 3. BROWSING HISTORY (Strictly isolated per user)
CREATE TABLE IF NOT EXISTS public.browsing_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  favicon TEXT,
  visited_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_browsing_history_user_id ON public.browsing_history(user_id, visited_at DESC);

-- 4. SEARCHES / SEARCH HISTORY (Strictly isolated per user)
CREATE TABLE IF NOT EXISTS public.searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  engine TEXT DEFAULT 'google',
  search_type TEXT DEFAULT 'web',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_searches_user_id ON public.searches(user_id, created_at DESC);

-- 5. AUTOMATIONS (Strictly isolated per user)
CREATE TABLE IF NOT EXISTS public.automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  task TEXT NOT NULL,
  description TEXT,
  schedule_type TEXT DEFAULT 'none',
  schedule_value TEXT,
  next_run_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_automations_user_id ON public.automations(user_id);

-- 6. TABS & SESSIONS (Per user)
CREATE TABLE IF NOT EXISTS public.tabs (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT,
  title TEXT NOT NULL,
  url TEXT,
  favicon TEXT,
  is_running BOOLEAN DEFAULT FALSE,
  is_paused BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.tabs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_tabs_user_id ON public.tabs(user_id);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tab_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_messages_tab_id ON public.messages(tab_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_id ON public.messages(user_id);

-- 7. USER SETTINGS
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. INTEGRATIONS & USER INTEGRATIONS
CREATE TABLE IF NOT EXISTS public.integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  category TEXT DEFAULT 'general',
  auth_type TEXT DEFAULT 'oauth2',
  is_enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS public.user_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  integration_id TEXT NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  account_info JSONB DEFAULT '{}',
  scopes TEXT[],
  status TEXT DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'expired', 'error')),
  connected_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, integration_id)
);
CREATE INDEX IF NOT EXISTS idx_user_integrations_user_id ON public.user_integrations(user_id);

-- 9. AI AGENTS & WORKFLOWS (Strictly isolated per user)
CREATE TABLE IF NOT EXISTS public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  avatar TEXT DEFAULT '🤖',
  system_prompt TEXT NOT NULL,
  model TEXT DEFAULT 'openai/gpt-oss-20b',
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'draft')),
  trigger_type TEXT DEFAULT 'manual' CHECK (trigger_type IN ('manual', 'scheduled', 'webhook')),
  config JSONB DEFAULT '{}',
  integration_ids TEXT[] DEFAULT '{}',
  last_run_at TIMESTAMPTZ,
  run_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agents_user_id ON public.agents(user_id);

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
CREATE INDEX IF NOT EXISTS idx_agent_workflows_agent_id ON public.agent_workflows(agent_id);

CREATE TABLE IF NOT EXISTS public.agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'agent', 'system')),
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agent_messages_agent_user ON public.agent_messages(agent_id, user_id);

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
CREATE INDEX IF NOT EXISTS idx_agent_schedules_agent_id ON public.agent_schedules(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_schedules_next_run ON public.agent_schedules(next_run_at) WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.app_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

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
CREATE INDEX IF NOT EXISTS idx_agent_execution_logs_user_id ON public.agent_execution_logs(user_id);

-- 10. COMMUNITY CHANNELS, MEMBERS & WORKSPACES
CREATE TABLE IF NOT EXISTS public.community_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type TEXT DEFAULT 'channel' CHECK (type IN ('channel', 'dm')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  workspace_id UUID,
  description TEXT,
  pic TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.channel_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID REFERENCES public.community_channels(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(channel_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.channel_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID REFERENCES public.community_channels(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_email TEXT NOT NULL,
  sender_name TEXT,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  creator_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  creator_email TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  has_control BOOLEAN DEFAULT FALSE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.community_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_email TEXT NOT NULL,
  receiver_email TEXT NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- ENABLE ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browsing_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_execution_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_invitations ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- STRICT USER-ISOLATION RLS POLICIES
-- ==============================================================================

-- PROFILES
DROP POLICY IF EXISTS "Profiles select" ON public.profiles;
CREATE POLICY "Profiles select" ON public.profiles FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Profiles update" ON public.profiles;
CREATE POLICY "Profiles update" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);
DROP POLICY IF EXISTS "Profiles insert" ON public.profiles;
CREATE POLICY "Profiles insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);

-- BOOKMARKS
DROP POLICY IF EXISTS "Bookmarks select" ON public.bookmarks;
CREATE POLICY "Bookmarks select" ON public.bookmarks FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Bookmarks insert" ON public.bookmarks;
CREATE POLICY "Bookmarks insert" ON public.bookmarks FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Bookmarks update" ON public.bookmarks;
CREATE POLICY "Bookmarks update" ON public.bookmarks FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Bookmarks delete" ON public.bookmarks;
CREATE POLICY "Bookmarks delete" ON public.bookmarks FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- BROWSING HISTORY
DROP POLICY IF EXISTS "Browsing history select" ON public.browsing_history;
CREATE POLICY "Browsing history select" ON public.browsing_history FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Browsing history insert" ON public.browsing_history;
CREATE POLICY "Browsing history insert" ON public.browsing_history FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Browsing history delete" ON public.browsing_history;
CREATE POLICY "Browsing history delete" ON public.browsing_history FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- SEARCHES
DROP POLICY IF EXISTS "Searches select" ON public.searches;
CREATE POLICY "Searches select" ON public.searches FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Searches insert" ON public.searches;
CREATE POLICY "Searches insert" ON public.searches FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Searches delete" ON public.searches;
CREATE POLICY "Searches delete" ON public.searches FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- AUTOMATIONS
DROP POLICY IF EXISTS "Automations select" ON public.automations;
CREATE POLICY "Automations select" ON public.automations FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Automations insert" ON public.automations;
CREATE POLICY "Automations insert" ON public.automations FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Automations update" ON public.automations;
CREATE POLICY "Automations update" ON public.automations FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Automations delete" ON public.automations;
CREATE POLICY "Automations delete" ON public.automations FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- TABS & MESSAGES
DROP POLICY IF EXISTS "Tabs select" ON public.tabs;
CREATE POLICY "Tabs select" ON public.tabs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Tabs insert" ON public.tabs;
CREATE POLICY "Tabs insert" ON public.tabs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Tabs update" ON public.tabs;
CREATE POLICY "Tabs update" ON public.tabs FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Tabs delete" ON public.tabs;
CREATE POLICY "Tabs delete" ON public.tabs FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Messages select" ON public.messages;
CREATE POLICY "Messages select" ON public.messages FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Messages insert" ON public.messages;
CREATE POLICY "Messages insert" ON public.messages FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Messages delete" ON public.messages;
CREATE POLICY "Messages delete" ON public.messages FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- USER SETTINGS
DROP POLICY IF EXISTS "Settings select" ON public.user_settings;
CREATE POLICY "Settings select" ON public.user_settings FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Settings insert" ON public.user_settings;
CREATE POLICY "Settings insert" ON public.user_settings FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Settings update" ON public.user_settings;
CREATE POLICY "Settings update" ON public.user_settings FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- INTEGRATIONS
DROP POLICY IF EXISTS "Integrations select" ON public.integrations;
CREATE POLICY "Integrations select" ON public.integrations FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "User integrations select" ON public.user_integrations;
CREATE POLICY "User integrations select" ON public.user_integrations FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "User integrations insert" ON public.user_integrations;
CREATE POLICY "User integrations insert" ON public.user_integrations FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "User integrations update" ON public.user_integrations;
CREATE POLICY "User integrations update" ON public.user_integrations FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "User integrations delete" ON public.user_integrations;
CREATE POLICY "User integrations delete" ON public.user_integrations FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- AGENTS
DROP POLICY IF EXISTS "Agents select" ON public.agents;
CREATE POLICY "Agents select" ON public.agents FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Agents insert" ON public.agents;
CREATE POLICY "Agents insert" ON public.agents FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Agents update" ON public.agents;
CREATE POLICY "Agents update" ON public.agents FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Agents delete" ON public.agents;
CREATE POLICY "Agents delete" ON public.agents FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- AGENT WORKFLOWS
DROP POLICY IF EXISTS "Workflows select" ON public.agent_workflows;
CREATE POLICY "Workflows select" ON public.agent_workflows FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Workflows insert" ON public.agent_workflows;
CREATE POLICY "Workflows insert" ON public.agent_workflows FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Workflows delete" ON public.agent_workflows;
CREATE POLICY "Workflows delete" ON public.agent_workflows FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Workflows update" ON public.agent_workflows;
CREATE POLICY "Workflows update" ON public.agent_workflows FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.agents WHERE agents.id = agent_workflows.agent_id AND agents.user_id = (select auth.uid()))
);

-- AGENT SCHEDULES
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

-- AGENT MESSAGES
DROP POLICY IF EXISTS "Agent messages select" ON public.agent_messages;
CREATE POLICY "Agent messages select" ON public.agent_messages FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Agent messages insert" ON public.agent_messages;
CREATE POLICY "Agent messages insert" ON public.agent_messages FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Agent messages delete" ON public.agent_messages;
CREATE POLICY "Agent messages delete" ON public.agent_messages FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- AGENT EXECUTION LOGS
DROP POLICY IF EXISTS "Exec logs select" ON public.agent_execution_logs;
CREATE POLICY "Exec logs select" ON public.agent_execution_logs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Exec logs insert" ON public.agent_execution_logs;
CREATE POLICY "Exec logs insert" ON public.agent_execution_logs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Exec logs update" ON public.agent_execution_logs;
CREATE POLICY "Exec logs update" ON public.agent_execution_logs FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- ==============================================================================
-- HELPER FUNCTIONS FOR COMMUNITY & WORKSPACES (SECURITY DEFINER to avoid RLS recursion)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces
    WHERE id = ws_id AND creator_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = ws_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_channel_member(ch_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_channels c
    WHERE c.id = ch_id AND (
      (c.type = 'channel' AND c.workspace_id IS NULL)
      OR c.created_by = auth.uid()
      OR (c.workspace_id IS NOT NULL AND public.is_workspace_member(c.workspace_id))
    )
  ) OR EXISTS (
    SELECT 1 FROM public.channel_members
    WHERE channel_id = ch_id AND user_id = auth.uid()
  );
$$;

-- COMMUNITY CHANNELS
DROP POLICY IF EXISTS "Channels select" ON public.community_channels;
CREATE POLICY "Channels select" ON public.community_channels FOR SELECT TO authenticated USING (
  (type = 'channel' AND workspace_id IS NULL)
  OR (workspace_id IS NOT NULL AND public.is_workspace_member(workspace_id))
  OR created_by = (select auth.uid())
  OR public.is_channel_member(id)
);
DROP POLICY IF EXISTS "Channels insert" ON public.community_channels;
CREATE POLICY "Channels insert" ON public.community_channels FOR INSERT TO authenticated WITH CHECK (created_by IS NULL OR created_by = (select auth.uid()));
DROP POLICY IF EXISTS "Channels update" ON public.community_channels;
CREATE POLICY "Channels update" ON public.community_channels FOR UPDATE TO authenticated USING (
  created_by = (select auth.uid())
  OR (workspace_id IS NOT NULL AND public.is_workspace_member(workspace_id))
) WITH CHECK (
  created_by = (select auth.uid())
  OR (workspace_id IS NOT NULL AND public.is_workspace_member(workspace_id))
);
DROP POLICY IF EXISTS "Channels delete" ON public.community_channels;
CREATE POLICY "Channels delete" ON public.community_channels FOR DELETE TO authenticated USING (
  created_by = (select auth.uid())
  OR (workspace_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.workspaces WHERE id = workspace_id AND creator_id = (select auth.uid())))
);

-- CHANNEL MEMBERS
DROP POLICY IF EXISTS "Channel members select" ON public.channel_members;
CREATE POLICY "Channel members select" ON public.channel_members FOR SELECT TO authenticated USING (
  user_id = (select auth.uid())
  OR public.is_channel_member(channel_id)
);
DROP POLICY IF EXISTS "Channel members insert" ON public.channel_members;
CREATE POLICY "Channel members insert" ON public.channel_members FOR INSERT TO authenticated WITH CHECK (
  public.is_channel_member(channel_id)
  OR EXISTS (
    SELECT 1 FROM public.community_channels
    WHERE id = channel_id AND (
      created_by = (select auth.uid())
      OR (type = 'channel' AND workspace_id IS NULL)
    )
  )
);
DROP POLICY IF EXISTS "Channel members delete" ON public.channel_members;
CREATE POLICY "Channel members delete" ON public.channel_members FOR DELETE TO authenticated USING (
  user_id = (select auth.uid())
  OR EXISTS (SELECT 1 FROM public.community_channels WHERE id = channel_id AND created_by = (select auth.uid()))
);

-- CHANNEL MESSAGES
DROP POLICY IF EXISTS "Channel messages select" ON public.channel_messages;
CREATE POLICY "Channel messages select" ON public.channel_messages FOR SELECT TO authenticated USING (
  public.is_channel_member(channel_id)
);
DROP POLICY IF EXISTS "Channel messages insert" ON public.channel_messages;
CREATE POLICY "Channel messages insert" ON public.channel_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid())
  AND public.is_channel_member(channel_id)
);

-- WORKSPACES
DROP POLICY IF EXISTS "Workspaces select" ON public.workspaces;
CREATE POLICY "Workspaces select" ON public.workspaces FOR SELECT TO authenticated USING (
  creator_id = (select auth.uid()) 
  OR public.is_workspace_member(id)
);
DROP POLICY IF EXISTS "Workspaces insert" ON public.workspaces;
CREATE POLICY "Workspaces insert" ON public.workspaces FOR INSERT TO authenticated WITH CHECK (creator_id = (select auth.uid()));
DROP POLICY IF EXISTS "Workspaces update" ON public.workspaces;
CREATE POLICY "Workspaces update" ON public.workspaces FOR UPDATE TO authenticated USING (creator_id = (select auth.uid())) WITH CHECK (creator_id = (select auth.uid()));
DROP POLICY IF EXISTS "Workspaces delete" ON public.workspaces;
CREATE POLICY "Workspaces delete" ON public.workspaces FOR DELETE TO authenticated USING (creator_id = (select auth.uid()));

-- WORKSPACE MEMBERS
DROP POLICY IF EXISTS "Workspace members select" ON public.workspace_members;
CREATE POLICY "Workspace members select" ON public.workspace_members FOR SELECT TO authenticated USING (
  user_id = (select auth.uid())
  OR public.is_workspace_member(workspace_id)
);
DROP POLICY IF EXISTS "Workspace members insert" ON public.workspace_members;
CREATE POLICY "Workspace members insert" ON public.workspace_members FOR INSERT TO authenticated WITH CHECK (
  public.is_workspace_member(workspace_id)
);
DROP POLICY IF EXISTS "Workspace members update" ON public.workspace_members;
CREATE POLICY "Workspace members update" ON public.workspace_members FOR UPDATE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_members.workspace_id AND w.creator_id = (select auth.uid())
  )
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_members.workspace_id AND w.creator_id = (select auth.uid())
  )
);
DROP POLICY IF EXISTS "Workspace members delete" ON public.workspace_members;
CREATE POLICY "Workspace members delete" ON public.workspace_members FOR DELETE TO authenticated USING (
  user_id = (select auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_members.workspace_id AND w.creator_id = (select auth.uid())
  )
);

-- COMMUNITY INVITATIONS
DROP POLICY IF EXISTS "Invitations select" ON public.community_invitations;
CREATE POLICY "Invitations select" ON public.community_invitations FOR SELECT TO authenticated USING (
  sender_id = (select auth.uid()) 
  OR lower(receiver_email) = lower(auth.jwt() ->> 'email')
  OR receiver_email = (select email from public.profiles where id = (select auth.uid()))
);
DROP POLICY IF EXISTS "Invitations insert" ON public.community_invitations;
CREATE POLICY "Invitations insert" ON public.community_invitations FOR INSERT TO authenticated WITH CHECK (sender_id = (select auth.uid()));
DROP POLICY IF EXISTS "Invitations update" ON public.community_invitations;
CREATE POLICY "Invitations update" ON public.community_invitations FOR UPDATE TO authenticated USING (
  lower(receiver_email) = lower(auth.jwt() ->> 'email')
  OR receiver_email = (select email from public.profiles where id = (select auth.uid()))
  OR sender_id = (select auth.uid())
);
DROP POLICY IF EXISTS "Invitations delete" ON public.community_invitations;
CREATE POLICY "Invitations delete" ON public.community_invitations FOR DELETE TO authenticated USING (
  sender_id = (select auth.uid())
  OR lower(receiver_email) = lower(auth.jwt() ->> 'email')
);
