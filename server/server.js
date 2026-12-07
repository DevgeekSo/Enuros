require('dotenv').config();
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');
const { runAgent } = require('./agent');
const { runResearch } = require('./research');
const { runChat } = require('./chat');
const { supabaseAdmin } = require('./supabaseClient');
const { handleCoBrowseMessage, handleSocketDisconnect } = require('./cobrowse');

// Integration & Agent System
const { initializeConnectors } = require('./integrations/index');
const { registerOAuthRoutes } = require('./integrations/oauth');
const { getConnectors, getActions } = require('./integrations/manager');
const { runAgentWorkflow, chatWithAgent, detectIntegrationNeeds } = require('./agentEngine');
const { initScheduler, upsertSchedule, removeSchedule, getActiveJobs } = require('./scheduler');
const localStore = require('./localAgentStore');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize integration connectors
initializeConnectors();

// Register OAuth routes
registerOAuthRoutes(app);

// ============================================================
// REST API Routes — Agents CRUD (with resilient local fallback)
// ============================================================

// List all agents for a user
app.get('/api/agents', async (req, res) => {
  try {
    const { user_id } = req.query;
    const effectiveUserId = user_id || 'default_user';

    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agents')
          .select('*, agent_schedules(*), agent_workflows(*)')
          .eq('user_id', effectiveUserId)
          .order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
          return res.json(data);
        }
      } catch (dbErr) {
        console.warn('[Server] Supabase agents query fallback:', dbErr.message);
      }
    }

    // Fallback to local store
    const localAgents = localStore.getAgents(effectiveUserId);
    res.json(localAgents);
  } catch (error) {
    console.error('Error listing agents:', error);
    res.json(localStore.getAgents(req.query?.user_id));
  }
});

// Get single agent with details
app.get('/api/agents/:id', async (req, res) => {
  try {
    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agents')
          .select('*, agent_schedules(*), agent_workflows(*), agent_execution_logs(id, status, trigger, started_at, completed_at, duration_ms, steps_completed, total_steps)')
          .eq('id', req.params.id)
          .single();

        if (!error && data) return res.json(data);
      } catch (e) {}
    }

    const agent = localStore.getAgentById(req.params.id);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    res.json(agent);
  } catch (error) {
    const agent = localStore.getAgentById(req.params.id);
    if (agent) return res.json(agent);
    res.status(500).json({ error: error.message });
  }
});

// Create a new agent
app.post('/api/agents', async (req, res) => {
  try {
    const { user_id, name, description, avatar, system_prompt, model, trigger_type, integration_ids, config, workflow_steps, schedule } = req.body;
    
    if (!name || !system_prompt) {
      return res.status(400).json({ error: 'name and system_prompt are required' });
    }

    const effectiveUserId = user_id || 'default_user';

    // Try Supabase first
    if (supabaseAdmin) {
      try {
        const { data: agent, error: agentError } = await supabaseAdmin
          .from('agents')
          .insert({
            user_id: effectiveUserId,
            name,
            description: description || '',
            avatar: avatar || '🤖',
            system_prompt,
            model: model || 'openai/gpt-oss-20b',
            trigger_type: trigger_type || 'manual',
            integration_ids: integration_ids || [],
            config: config || {},
            status: 'active'
          })
          .select()
          .single();

        if (!agentError && agent) {
          if (workflow_steps && workflow_steps.length > 0) {
            const steps = workflow_steps.map((step, idx) => ({
              agent_id: agent.id,
              step_order: idx + 1,
              action_type: step.action_type,
              integration_id: step.integration_id || null,
              config: step.config || {},
              description: step.description || ''
            }));
            await supabaseAdmin.from('agent_workflows').insert(steps);
          }

          if (schedule && schedule.schedule_type && schedule.schedule_type !== 'none') {
            const nextRun = computeInitialNextRun(schedule.schedule_type, schedule.schedule_value);
            const { data: scheduleData } = await supabaseAdmin
              .from('agent_schedules')
              .insert({
                agent_id: agent.id,
                schedule_type: schedule.schedule_type,
                schedule_value: schedule.schedule_value,
                timezone: schedule.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
                is_active: true,
                next_run_at: nextRun
              })
              .select()
              .single();

            if (scheduleData) await upsertSchedule(scheduleData.id);
          }

          // Mirror in local store
          localStore.createAgent({ ...req.body, id: agent.id, user_id: effectiveUserId });
          return res.json(agent);
        }
      } catch (dbErr) {
        console.warn('[Server] Supabase agent creation fallback:', dbErr.message);
      }
    }

    // Fallback: save to local store
    const localAgent = localStore.createAgent({
      ...req.body,
      user_id: effectiveUserId
    });
    console.log('[Server] Created agent in local store:', localAgent.name);
    res.json(localAgent);
  } catch (error) {
    console.error('Error creating agent:', error);
    try {
      const fallbackAgent = localStore.createAgent({
        ...req.body,
        user_id: req.body?.user_id || 'default_user'
      });
      res.json(fallbackAgent);
    } catch (e) {
      res.status(500).json({ error: error.message });
    }
  }
});

// Update an agent
app.put('/api/agents/:id', async (req, res) => {
  try {
    const { name, description, avatar, system_prompt, model, trigger_type, integration_ids, config, status, workflow_steps, schedule } = req.body;

    const updates = { updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (avatar !== undefined) updates.avatar = avatar;
    if (system_prompt !== undefined) updates.system_prompt = system_prompt;
    if (model !== undefined) updates.model = model;
    if (trigger_type !== undefined) updates.trigger_type = trigger_type;
    if (integration_ids !== undefined) updates.integration_ids = integration_ids;
    if (config !== undefined) updates.config = config;
    if (status !== undefined) updates.status = status;

    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agents')
          .update(updates)
          .eq('id', req.params.id)
          .select()
          .single();

        if (!error && data) {
          if (workflow_steps !== undefined) {
            await supabaseAdmin.from('agent_workflows').delete().eq('agent_id', req.params.id);
            if (workflow_steps.length > 0) {
              const steps = workflow_steps.map((step, idx) => ({
                agent_id: req.params.id,
                step_order: idx + 1,
                action_type: step.action_type,
                integration_id: step.integration_id || null,
                config: step.config || {},
                description: step.description || ''
              }));
              await supabaseAdmin.from('agent_workflows').insert(steps);
            }
          }

          if (schedule !== undefined) {
            await supabaseAdmin.from('agent_schedules').delete().eq('agent_id', req.params.id);
            if (schedule && schedule.schedule_type && schedule.schedule_type !== 'none') {
              const nextRun = computeInitialNextRun(schedule.schedule_type, schedule.schedule_value);
              const { data: schedData } = await supabaseAdmin
                .from('agent_schedules')
                .insert({
                  agent_id: req.params.id,
                  schedule_type: schedule.schedule_type,
                  schedule_value: schedule.schedule_value,
                  timezone: schedule.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
                  is_active: true,
                  next_run_at: nextRun
                })
                .select()
                .single();
              if (schedData) await upsertSchedule(schedData.id);
            }
          }

          localStore.updateAgent(req.params.id, req.body);
          return res.json(data);
        }
      } catch (e) {}
    }

    const updated = localStore.updateAgent(req.params.id, req.body);
    res.json(updated || { success: true });
  } catch (error) {
    const updated = localStore.updateAgent(req.params.id, req.body);
    if (updated) return res.json(updated);
    res.status(500).json({ error: error.message });
  }
});

// Delete an agent
app.delete('/api/agents/:id', async (req, res) => {
  try {
    if (supabaseAdmin) {
      try {
        const { data: schedules } = await supabaseAdmin
          .from('agent_schedules')
          .select('id')
          .eq('agent_id', req.params.id);
        
        (schedules || []).forEach(s => removeSchedule(s.id));

        await supabaseAdmin
          .from('agents')
          .delete()
          .eq('id', req.params.id);
      } catch (e) {}
    }

    localStore.deleteAgent(req.params.id);
    res.json({ success: true });
  } catch (error) {
    localStore.deleteAgent(req.params.id);
    res.json({ success: true });
  }
});

// Run an agent manually
app.post('/api/agents/:id/run', async (req, res) => {
  try {
    const { user_id } = req.body;
    let agent = null;

    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agents')
          .select('*, agent_workflows(*), agent_schedules(*)')
          .eq('id', req.params.id)
          .single();

        if (!error && data) agent = data;
      } catch (e) {}
    }

    if (!agent) {
      agent = localStore.getAgentById(req.params.id);
    }

    if (!agent) return res.status(404).json({ error: 'Agent not found' });

    const result = await runAgentWorkflow(agent, user_id || agent.user_id || 'default_user', 'manual');
    localStore.saveLog({ agent_id: agent.id, status: 'completed', result });
    res.json(result);
  } catch (error) {
    console.error('Agent run error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Chat with an agent
app.post('/api/agents/:id/chat', async (req, res) => {
  try {
    const { user_id, message, history } = req.body;
    if (!message) return res.status(400).json({ error: 'message required' });

    let agent = null;
    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agents')
          .select('*')
          .eq('id', req.params.id)
          .single();

        if (!error && data) agent = data;
      } catch (e) {}
    }

    if (!agent) {
      agent = localStore.getAgentById(req.params.id);
    }

    if (!agent) return res.status(404).json({ error: 'Agent not found' });

    const result = await chatWithAgent(agent, user_id || agent.user_id || 'default_user', message, history || []);
    res.json(result);
  } catch (error) {
    console.error('Agent chat error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get agent chat history
app.get('/api/agents/:id/messages', async (req, res) => {
  try {
    const { user_id, limit } = req.query;
    
    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agent_messages')
          .select('*')
          .eq('agent_id', req.params.id)
          .eq('user_id', user_id || 'default_user')
          .order('created_at', { ascending: true })
          .limit(parseInt(limit) || 100);

        if (!error && data) return res.json(data);
      } catch (e) {}
    }

    res.json([]);
  } catch (error) {
    res.json([]);
  }
});

// Get agent execution logs
app.get('/api/agents/:id/logs', async (req, res) => {
  try {
    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('agent_execution_logs')
          .select('*')
          .eq('agent_id', req.params.id)
          .order('started_at', { ascending: false })
          .limit(20);

        if (!error && data) return res.json(data);
      } catch (e) {}
    }

    res.json(localStore.getLogs(req.params.id));
  } catch (error) {
    res.json(localStore.getLogs(req.params.id));
  }
});

// Detect integration needs for a prompt
app.post('/api/detect-integrations', async (req, res) => {
  try {
    const { prompt } = req.body;
    const needed = await detectIntegrationNeeds(prompt || '');
    res.json({ integrations: needed });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get available integration connectors info
app.get('/api/connectors', (req, res) => {
  res.json(getConnectors());
});

// Get active scheduled jobs (debug)
app.get('/api/scheduler/status', (req, res) => {
  res.json(getActiveJobs());
});

// ============================================================
// Helper function
// ============================================================
function computeInitialNextRun(scheduleType, scheduleValue) {
  const now = new Date();
  switch (scheduleType) {
    case 'interval': {
      const minutes = parseInt(scheduleValue, 10);
      return new Date(now.getTime() + minutes * 60 * 1000).toISOString();
    }
    case 'daily': {
      const [hours, mins] = scheduleValue.split(':').map(Number);
      const next = new Date(now);
      next.setHours(hours, mins, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      return next.toISOString();
    }
    case 'once':
      return new Date(scheduleValue).toISOString();
    default:
      return null;
  }
}

// ============================================================
// WebSocket Server
// ============================================================

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Track active sessions to clean up resources if connection drops
const activeSessions = new Map();

wss.on('connection', (ws) => {
  console.log('Client connected to AI Browser WebSocket');
  
  ws.on('message', async (message) => {
    try {
      const payload = JSON.parse(message);
      
      if (payload.type && payload.type.startsWith('cobrowse-')) {
        const action = payload.type.replace('cobrowse-', '');
        await handleCoBrowseMessage(ws, { ...payload, action });
        return;
      }

      // === Agent WebSocket Messages ===
      if (payload.type === 'agent-run') {
        const { agent_id, user_id } = payload;
        try {
          let agent = null;
          if (supabaseAdmin) {
            try {
              const { data } = await supabaseAdmin
                .from('agents')
                .select('*, agent_workflows(*), agent_schedules(*)')
                .eq('id', agent_id)
                .single();
              if (data) agent = data;
            } catch (dbErr) {
              console.warn('[WS] Supabase agent-run lookup fallback:', dbErr.message);
            }
          }
          if (!agent) {
            agent = localStore.getAgentById(agent_id);
          }

          if (!agent) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'agent-error', message: 'Agent not found' }));
            }
            return;
          }

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent-status', status: 'running', agent_id }));
          }

          const result = await runAgentWorkflow(agent, user_id || agent.user_id || 'default_user', 'manual', (step, status, data) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'agent-step', agent_id, step, status, data }));
            }
          });

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent-complete', agent_id, result }));
          }
        } catch (err) {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent-error', agent_id, message: err.message }));
          }
        }
        return;
      }

      if (payload.type === 'agent-chat') {
        const { agent_id, user_id, message: userMsg, history } = payload;
        try {
          let agent = null;
          if (supabaseAdmin) {
            try {
              const { data } = await supabaseAdmin
                .from('agents')
                .select('*')
                .eq('id', agent_id)
                .single();
              if (data) agent = data;
            } catch (dbErr) {
              console.warn('[WS] Supabase agent-chat lookup fallback:', dbErr.message);
            }
          }
          if (!agent) {
            agent = localStore.getAgentById(agent_id);
          }

          if (!agent) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'agent-chat-error', message: 'Agent not found' }));
            }
            return;
          }

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent-chat-thinking', agent_id }));
          }
          const result = await chatWithAgent(agent, user_id || agent.user_id || 'default_user', userMsg, history || []);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent-chat-response', agent_id, ...result }));
          }
        } catch (err) {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent-chat-error', agent_id, message: err.message }));
          }
        }
        return;
      }
      
      if (payload.type === 'resume') {
        return;
      }

      if (payload.type === 'start') {
        const { task, mode, chatId, history } = payload;
        
        if (!task) {
          ws.send(JSON.stringify({ type: 'error', message: 'Task is required.' }));
          return;
        }

        // Fetch Groq API Key from Supabase securely
        let keyToUse = process.env.GROQ_API_KEY;
        if (supabaseAdmin) {
          try {
            const { data: secretData, error: secretError } = await supabaseAdmin
              .from('app_secrets')
              .select('value')
              .eq('name', 'groq_api_key')
              .single();
              
            if (secretData && secretData.value) {
              keyToUse = secretData.value;
            }
          } catch (err) {
            console.error('Error fetching API key from Supabase:', err);
          }
        }

        if (!keyToUse) {
          ws.send(JSON.stringify({ type: 'error', message: 'Groq API Key is not configured in the server database. Please ask the administrator to set it up.' }));
          return;
        }

        // Clean up previous run if any
        if (activeSessions.has(ws)) {
          ws.send(JSON.stringify({ type: 'status', text: 'Cleaning up active session...' }));
          // We let it close naturally or recreate
        }

        let runMethod = runAgent;
        if (mode === 'research') {
          runMethod = runResearch;
        } else if (mode === 'chat') {
          runMethod = runChat;
        }

        console.log(`Starting task: "${task}" in mode "${mode || 'browsing'}"`);
        
        const userId = payload.userId || payload.user_id || 'default_user';
        runMethod(task, ws, keyToUse, chatId, history, userId)
          .then(() => {
            console.log(`${mode === 'research' ? 'Research' : 'Agent'} finished run successfully`);
          })
          .catch((err) => {
            console.error(`${mode === 'research' ? 'Research' : 'Agent'} run exception:`, err);
            ws.send(JSON.stringify({ type: 'error', message: err.message }));
          });
      } else if (payload.type === 'transcribe') {
        let keyToUse = process.env.GROQ_API_KEY;
        if (supabaseAdmin) {
          try {
            const { data: secretData } = await supabaseAdmin.from('app_secrets').select('value').eq('name', 'groq_api_key').single();
            if (secretData && secretData.value) keyToUse = secretData.value;
          } catch (err) {}
        }
        if (!keyToUse) {
          ws.send(JSON.stringify({ type: 'transcribe_error', message: 'Groq API Key not configured on server.' }));
          return;
        }

        try {
          const buffer = Buffer.from(payload.audioBase64, 'base64');
          const formData = new FormData();
          formData.append('file', new Blob([buffer], { type: 'audio/webm' }), 'recording.webm');
          formData.append('model', 'whisper-large-v3');

          const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${keyToUse}`
            },
            body: formData
          });

          if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
          }
          const data = await response.json();
          ws.send(JSON.stringify({ type: 'transcribe_result', text: data.text }));
        } catch (error) {
          ws.send(JSON.stringify({ type: 'transcribe_error', message: error.message }));
        }
      }
    } catch (e) {
      console.error('Error handling WebSocket message:', e);
      ws.send(JSON.stringify({ type: 'error', message: e.message || 'Invalid message payload.' }));
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected. Cleaning up agent resources.');
    handleSocketDisconnect(ws);
    // In our agent, Puppeteer browser closes in the finally block when runAgent completes.
    // If the socket closes while runAgent is running, page/fetch calls will throw an error since WS is closed or
    // we can check ws.readyState inside agent.js. To make sure browser gets terminated fast, let's keep track of running loops.
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`AI Browser backend running on port ${PORT}`);
  
  // Initialize scheduler after server starts
  initScheduler().catch(err => {
    console.error('Failed to initialize scheduler:', err.message);
  });
});
