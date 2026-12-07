/**
 * Local Agent Store — Resilient local JSON storage fallback.
 * Ensures agents and integrations work seamlessly even if Supabase
 * tables have not been created yet or are temporarily unreachable.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const AGENTS_FILE = path.join(DATA_DIR, 'agents.json');
const INTEGRATIONS_FILE = path.join(DATA_DIR, 'integrations.json');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJsonFile(filePath, defaultValue = []) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
      return defaultValue;
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content || '[]');
  } catch (e) {
    console.warn(`[LocalStore] Failed to read ${filePath}:`, e.message);
    return defaultValue;
  }
}

function writeJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    return true;
  } catch (e) {
    console.error(`[LocalStore] Failed to write ${filePath}:`, e.message);
    return false;
  }
}

function generateId() {
  return 'agent_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
}

module.exports = {
  getAgents(userId) {
    const agents = readJsonFile(AGENTS_FILE, []);
    const targetUser = userId || 'default_user';
    return agents.filter(a => a.user_id === targetUser);
  },

  getAgentById(id) {
    const agents = readJsonFile(AGENTS_FILE, []);
    return agents.find(a => a.id === id) || null;
  },

  createAgent(agentData) {
    const agents = readJsonFile(AGENTS_FILE, []);
    const newAgent = {
      id: agentData.id || generateId(),
      user_id: agentData.user_id || 'default_user',
      name: agentData.name || 'Untitled Agent',
      description: agentData.description || '',
      avatar: agentData.avatar || '🤖',
      system_prompt: agentData.system_prompt || '',
      model: agentData.model || 'openai/gpt-oss-20b',
      trigger_type: agentData.trigger_type || 'manual',
      integration_ids: agentData.integration_ids || [],
      config: agentData.config || {},
      status: agentData.status || 'active',
      run_count: 0,
      last_run_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      agent_workflows: (agentData.workflow_steps || []).map((step, idx) => ({
        id: 'wf_' + Date.now() + '_' + idx,
        agent_id: agentData.id || '',
        step_order: idx + 1,
        action_type: step.action_type,
        integration_id: step.integration_id || null,
        config: step.config || {},
        description: step.description || ''
      })),
      agent_schedules: agentData.schedule && agentData.schedule.schedule_type !== 'none' ? [{
        id: 'sched_' + Date.now(),
        agent_id: agentData.id || '',
        schedule_type: agentData.schedule.schedule_type,
        schedule_value: agentData.schedule.schedule_value,
        is_active: true,
        created_at: new Date().toISOString()
      }] : []
    };

    agents.unshift(newAgent);
    writeJsonFile(AGENTS_FILE, agents);
    return newAgent;
  },

  updateAgent(id, updates) {
    const agents = readJsonFile(AGENTS_FILE, []);
    const idx = agents.findIndex(a => a.id === id);
    if (idx === -1) return null;

    const existing = agents[idx];
    const updated = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString()
    };

    if (updates.workflow_steps !== undefined) {
      updated.agent_workflows = updates.workflow_steps.map((step, sIdx) => ({
        id: 'wf_' + Date.now() + '_' + sIdx,
        agent_id: id,
        step_order: sIdx + 1,
        action_type: step.action_type,
        integration_id: step.integration_id || null,
        config: step.config || {},
        description: step.description || ''
      }));
    }

    if (updates.schedule !== undefined) {
      updated.agent_schedules = updates.schedule && updates.schedule.schedule_type !== 'none' ? [{
        id: 'sched_' + Date.now(),
        agent_id: id,
        schedule_type: updates.schedule.schedule_type,
        schedule_value: updates.schedule.schedule_value,
        is_active: true,
        created_at: new Date().toISOString()
      }] : [];
    }

    agents[idx] = updated;
    writeJsonFile(AGENTS_FILE, agents);
    return updated;
  },

  deleteAgent(id) {
    let agents = readJsonFile(AGENTS_FILE, []);
    agents = agents.filter(a => a.id !== id);
    writeJsonFile(AGENTS_FILE, agents);
    return true;
  },

  getIntegrations(userId) {
    const connections = readJsonFile(INTEGRATIONS_FILE, []);
    let catalog = [];
    try {
      const { COMPOSIO_APP_CATALOG } = require('./integrations/composioManager');
      if (COMPOSIO_APP_CATALOG && COMPOSIO_APP_CATALOG.length > 0) {
        catalog = COMPOSIO_APP_CATALOG;
      }
    } catch (e) {}

    if (catalog.length === 0) {
      const { getConnectors } = require('./integrations/manager');
      catalog = getConnectors();
    }

    const targetUser = userId || 'default_user';
    return catalog.map(conn => {
      const match = connections.find(c => 
        c.integration_id === conn.id && c.user_id === targetUser
      );
      return {
        id: conn.id,
        name: conn.name,
        description: conn.description || `${conn.name} connector`,
        icon: conn.icon,
        category: conn.category || 'general',
        is_connected: match ? match.is_connected : false,
        account_info: match?.account_info || null,
        connected_at: match?.connected_at || null
      };
    });
  },

  saveUserIntegration(userId, integrationId, tokenData) {
    const connections = readJsonFile(INTEGRATIONS_FILE, []);
    const uId = userId || 'default_user';
    const idx = connections.findIndex(c => c.user_id === uId && c.integration_id === integrationId);

    const record = {
      user_id: uId,
      integration_id: integrationId,
      access_token: tokenData.access_token || 'mock_token',
      refresh_token: tokenData.refresh_token || null,
      account_info: tokenData.account_info || { name: 'Connected Account' },
      is_connected: true,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (idx >= 0) {
      connections[idx] = record;
    } else {
      connections.push(record);
    }

    writeJsonFile(INTEGRATIONS_FILE, connections);
    return record;
  },

  disconnectUserIntegration(userId, integrationId) {
    const connections = readJsonFile(INTEGRATIONS_FILE, []);
    const uId = userId || 'default_user';
    const updated = connections.filter(c => !(c.user_id === uId && c.integration_id === integrationId));
    writeJsonFile(INTEGRATIONS_FILE, updated);
    return true;
  },

  saveLog(logData) {
    const logs = readJsonFile(LOGS_FILE, []);
    const log = {
      id: 'log_' + Date.now(),
      ...logData,
      created_at: new Date().toISOString()
    };
    logs.unshift(log);
    if (logs.length > 200) logs.pop();
    writeJsonFile(LOGS_FILE, logs);
    return log;
  },

  getLogs(agentId) {
    const logs = readJsonFile(LOGS_FILE, []);
    if (!agentId) return logs.slice(0, 50);
    return logs.filter(l => l.agent_id === agentId).slice(0, 50);
  }
};
