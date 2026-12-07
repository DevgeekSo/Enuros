import { useState, useEffect, useRef } from 'react';
import ToolIcon from './ToolIcon';

/**
 * AgentsPanel — Full-featured agents management panel.
 * Displays agent cards, creation wizard, and agent management.
 */
function AgentsPanel({
  agents = [],
  onCreateAgent,
  onUpdateAgent,
  onDeleteAgent,
  onRunAgent,
  onChatWithAgent,
  integrations = [],
  setCenterView,
  user,
  onRefreshAgents
}) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [runningAgents, setRunningAgents] = useState(new Set());

  const filteredAgents = agents.filter(a => {
    const matchesSearch = (a.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filterStatus === 'all' || a.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  const handleRun = async (agent) => {
    setRunningAgents(prev => new Set([...prev, agent.id]));
    try {
      await onRunAgent(agent.id);
    } catch (e) {
      console.error('Agent run error:', e);
    } finally {
      setRunningAgents(prev => {
        const next = new Set(prev);
        next.delete(agent.id);
        return next;
      });
      if (onRefreshAgents) onRefreshAgents();
    }
  };

  const getScheduleText = (agent) => {
    const sched = agent.agent_schedules?.[0];
    if (!sched || !sched.is_active) return null;
    switch (sched.schedule_type) {
      case 'interval': return `Every ${sched.schedule_value} min`;
      case 'daily': return `Daily at ${sched.schedule_value}`;
      case 'weekly': return `Weekly`;
      case 'cron': return `Cron: ${sched.schedule_value}`;
      case 'once': return `Once: ${new Date(sched.schedule_value).toLocaleDateString()}`;
      default: return null;
    }
  };

  const getTimeAgo = (dateStr) => {
    if (!dateStr) return 'Never';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  return (
    <div className="center-list-panel platform-agents-panel">
      {/* Platform Native Header */}
      <div className="center-list-header">
        <div>
          <h2>AI Agents</h2>
          <p className="platform-panel-subtitle">Create and manage personal AI agents with connected toolkits</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button className="platform-btn primary" onClick={() => { setEditingAgent(null); setShowCreateModal(true); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Create Agent
          </button>
          <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>

      {/* Toolbar: Search + Filter Tabs */}
      <div className="platform-toolbar">
        <div className="list-search-container" style={{ margin: 0, flex: 1 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="text"
            placeholder="Search agents..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="clear-search-btn" onClick={() => setSearchQuery('')}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          )}
        </div>

        <div className="platform-filter-tabs">
          {['all', 'active', 'paused'].map(status => (
            <button
              key={status}
              className={`platform-filter-tab ${filterStatus === status ? 'active' : ''}`}
              onClick={() => setFilterStatus(status)}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Native Cards Grid */}
      <div className="platform-cards-grid">
        {filteredAgents.map(agent => (
          <div key={agent.id} className="platform-card">
            <div className="platform-card-header">
              <div className="platform-card-icon-box">
                {agent.avatar || '🤖'}
              </div>
              <div className="platform-card-title-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="platform-card-title">{agent.name}</span>
                  <span className={`platform-status-tag ${agent.status}`}>
                    {agent.status}
                  </span>
                </div>
                <span className="platform-card-category">
                  {agent.run_count || 0} runs • {getTimeAgo(agent.last_run_at)}
                </span>
              </div>
              <div className="platform-card-menu">
                <button className="platform-icon-btn" onClick={() => { setEditingAgent(agent); setShowCreateModal(true); }} title="Edit">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                </button>
                <button className="platform-icon-btn danger" onClick={() => onDeleteAgent(agent.id)} title="Delete">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"></path></svg>
                </button>
              </div>
            </div>

            <p className="platform-card-desc">{agent.description || agent.system_prompt?.substring(0, 95) + '...'}</p>

            {agent.integration_ids?.length > 0 && (
              <div className="platform-tags-row">
                {agent.integration_ids.map(id => (
                  <span key={id} className="platform-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <ToolIcon id={id} size={13} />
                    <span style={{ textTransform: 'capitalize' }}>{id}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="platform-card-footer">
              <button
                className="platform-btn ghost"
                onClick={() => handleRun(agent)}
                disabled={runningAgents.has(agent.id)}
              >
                {runningAgents.has(agent.id) ? 'Running...' : 'Run'}
              </button>
              <button 
                className="platform-btn primary"
                onClick={() => onChatWithAgent(agent)}
              >
                Chat
              </button>
            </div>
          </div>
        ))}

        {filteredAgents.length === 0 && (
          <div className="platform-empty-state">
            <p>{searchQuery ? `No agents matching "${searchQuery}"` : 'No agents created yet'}</p>
          </div>
        )}
      </div>

      {/* Create/Edit Agent Modal */}
      {showCreateModal && (
        <AgentWizardModal
          agent={editingAgent}
          integrations={integrations}
          onSave={(agentData) => {
            if (editingAgent) {
              onUpdateAgent(editingAgent.id, agentData);
            } else {
              onCreateAgent(agentData);
            }
            setShowCreateModal(false);
            setEditingAgent(null);
          }}
          onClose={() => { setShowCreateModal(false); setEditingAgent(null); }}
          user={user}
        />
      )}
    </div>
  );
}

/**
 * Agent Creation/Edit Wizard Modal
 */
function AgentWizardModal({ agent, integrations, onSave, onClose, user }) {
  const [step, setStep] = useState(1);
  const totalSteps = 5;

  // Form state
  const [name, setName] = useState(agent?.name || '');
  const [description, setDescription] = useState(agent?.description || '');
  const [avatar, setAvatar] = useState(agent?.avatar || '🤖');
  const [systemPrompt, setSystemPrompt] = useState(agent?.system_prompt || '');
  const [selectedIntegrations, setSelectedIntegrations] = useState(agent?.integration_ids || []);
  const [workflowSteps, setWorkflowSteps] = useState(
    agent?.agent_workflows?.sort((a,b) => a.step_order - b.step_order).map(w => ({
      action_type: w.action_type,
      integration_id: w.integration_id,
      config: w.config || {},
      description: w.description || ''
    })) || []
  );
  const [scheduleType, setScheduleType] = useState(agent?.agent_schedules?.[0]?.schedule_type || 'none');
  const [scheduleValue, setScheduleValue] = useState(agent?.agent_schedules?.[0]?.schedule_value || '');
  const [integSearch, setIntegSearch] = useState('');

  const avatarOptions = ['🤖', '🧠', '⚡', '🎯', '🔍', '📊', '🛡️', '🚀', '💡', '🌐', '📧', '📰', '🔔', '🤝', '🎨', '📝'];

  const actionTypes = [
    { value: 'scrape', label: 'Browse & Scrape', icon: '🌐', description: 'Navigate to a URL and extract content' },
    { value: 'ai_process', label: 'AI Process', icon: '🧠', description: 'Summarize, analyze, or transform content with AI' },
    { value: 'send_email', label: 'Send Email', icon: '📧', integration: 'gmail', description: 'Send an email via Gmail' },
    { value: 'post_slack', label: 'Post to Slack', icon: '💬', integration: 'slack', description: 'Send a message to a Slack channel' },
    { value: 'post_discord', label: 'Post to Discord', icon: '🎮', integration: 'discord', description: 'Send a message to Discord' },
    { value: 'github_action', label: 'GitHub Action', icon: '🐙', integration: 'github', description: 'Create issues, list repos, etc.' },
    { value: 'post_tweet', label: 'Post Tweet', icon: '🐦', integration: 'twitter', description: 'Post a tweet on X/Twitter' },
    { value: 'search_twitter', label: 'Search Twitter', icon: '🔍', integration: 'twitter', description: 'Search tweets on X/Twitter' },
    { value: 'wait', label: 'Wait / Delay', icon: '⏱️', description: 'Pause between steps' },
    { value: 'condition', label: 'Condition', icon: '🔀', description: 'If/else logic based on previous output' }
  ];

  const addWorkflowStep = (actionType) => {
    const template = actionTypes.find(a => a.value === actionType);
    setWorkflowSteps(prev => [...prev, {
      action_type: actionType,
      integration_id: template?.integration || null,
      config: {},
      description: template?.label || actionType
    }]);
  };

  const removeWorkflowStep = (index) => {
    setWorkflowSteps(prev => prev.filter((_, i) => i !== index));
  };

  const updateStepConfig = (index, key, value) => {
    setWorkflowSteps(prev => prev.map((s, i) => i === index ? { ...s, config: { ...s.config, [key]: value } } : s));
  };

  const handleSave = () => {
    if (!name.trim() || !systemPrompt.trim()) return;

    const agentData = {
      user_id: user?.id,
      name: name.trim(),
      description: description.trim(),
      avatar,
      system_prompt: systemPrompt.trim(),
      integration_ids: selectedIntegrations,
      trigger_type: scheduleType !== 'none' ? 'scheduled' : 'manual',
      workflow_steps: workflowSteps,
      schedule: scheduleType !== 'none' ? {
        schedule_type: scheduleType,
        schedule_value: scheduleValue
      } : null
    };

    onSave(agentData);
  };

  const canProceed = () => {
    switch (step) {
      case 1: return name.trim().length > 0;
      case 2: return systemPrompt.trim().length > 0;
      default: return true;
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="agent-wizard-modal">
        {/* Header */}
        <div className="wizard-header">
          <h2>{agent ? `Edit Agent: ${agent.name}` : 'Create AI Agent'}</h2>
          <button className="wizard-close-btn" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        {/* Step Indicators */}
        <div className="wizard-steps-bar">
          {['Identity', 'Instructions', 'Integrations', 'Workflow', 'Schedule'].map((label, idx) => (
            <div key={idx} className={`wizard-step-indicator ${step === idx + 1 ? 'active' : step > idx + 1 ? 'completed' : ''}`} onClick={() => setStep(idx + 1)}>
              <div className="step-dot">{step > idx + 1 ? '✓' : idx + 1}</div>
              <span className="step-label">{label}</span>
            </div>
          ))}
        </div>

        {/* Step Content */}
        <div className="wizard-content">
          {step === 1 && (
            <div className="wizard-step-content">
              <h3>Name & Identity</h3>
              <p className="wizard-step-desc">Give your agent a name and personality</p>

              <label className="wizard-label">Agent Name *</label>
              <input
                type="text"
                className="wizard-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Daily News Digest, PR Monitor, Social Scheduler..."
                autoFocus
              />

              <label className="wizard-label">Description</label>
              <textarea
                className="wizard-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this agent do? (optional)"
                rows={2}
              />

              <label className="wizard-label">Avatar</label>
              <div className="avatar-picker">
                {avatarOptions.map(emoji => (
                  <button
                    key={emoji}
                    className={`avatar-option ${avatar === emoji ? 'selected' : ''}`}
                    onClick={() => setAvatar(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-step-content">
              <h3>Instructions / Prompt</h3>
              <p className="wizard-step-desc">Tell your agent what it should do and how it should behave</p>

              <label className="wizard-label">System Prompt *</label>
              <textarea
                className="wizard-textarea large"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder={`Example: "You are a daily AI news curator. Every day, search X/Twitter for the top 10 AI news stories, summarize each one with a brief paragraph, and send the complete digest to my email and Slack channel."\n\nBe specific about what data to gather, how to process it, and where to send results.`}
                rows={8}
                autoFocus
              />

              <div className="prompt-templates">
                <span className="prompt-templates-label">Quick Templates:</span>
                <button className="prompt-template-chip" onClick={() => setSystemPrompt('You are a daily news curator. Search for the top 10 trending stories about {{topic}} from X/Twitter, summarize each story with a brief paragraph including the key points, and send the complete digest via email and Slack.')}>📰 News Digest</button>
                <button className="prompt-template-chip" onClick={() => setSystemPrompt('You are a GitHub repository monitor. Check the specified repositories for new issues, pull requests, and important updates. Summarize the activity and send a report to Slack.')}>🐙 GitHub Monitor</button>
                <button className="prompt-template-chip" onClick={() => setSystemPrompt('You are a social media manager. Create engaging posts based on the latest content and trends. Post to X/Twitter and notify the team on Slack about what was posted.')}>📱 Social Manager</button>
                <button className="prompt-template-chip" onClick={() => setSystemPrompt('You are a research assistant. When asked about any topic, search the web thoroughly, compile the most relevant information, analyze it, and provide a comprehensive summary with key insights.')}>🔍 Research Assistant</button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="wizard-step-content">
              <h3>Connected Integrations</h3>
              <p className="wizard-step-desc">Select which apps and tools this agent can access ({integrations.length} available)</p>

              <div style={{ marginBottom: '14px' }}>
                <input
                  type="text"
                  className="wizard-input"
                  style={{ padding: '8px 12px', fontSize: '12.5px' }}
                  placeholder="Search tools (YouTube, GitHub, Gmail, Slack, Supabase, Jira...)"
                  value={integSearch}
                  onChange={(e) => setIntegSearch(e.target.value)}
                />
              </div>

              <div className="integration-select-grid">
                {integrations
                  .filter(i => 
                    (i.name || '').toLowerCase().includes(integSearch.toLowerCase()) ||
                    (i.id || '').toLowerCase().includes(integSearch.toLowerCase()) ||
                    (i.description || '').toLowerCase().includes(integSearch.toLowerCase())
                  )
                  .slice(0, 80)
                  .map(integ => (
                    <div
                      key={integ.id}
                      className={`integration-select-card ${selectedIntegrations.includes(integ.id) ? 'selected' : ''} ${integ.is_connected ? '' : 'not-connected'}`}
                      onClick={() => {
                        if (selectedIntegrations.includes(integ.id)) {
                          setSelectedIntegrations(prev => prev.filter(id => id !== integ.id));
                        } else {
                          setSelectedIntegrations(prev => [...prev, integ.id]);
                        }
                      }}
                    >
                      <div className="integ-select-icon">
                        <ToolIcon id={integ.id} name={integ.name} logo={integ.logo} size={22} />
                      </div>
                      <div className="integ-select-info">
                        <span className="integ-select-name">{integ.name}</span>
                        <span className={`integ-select-status ${integ.is_connected ? 'connected' : ''}`}>
                          {integ.is_connected ? '✅ Connected' : '⚠️ Not Connected'}
                        </span>
                      </div>
                      <div className="integ-select-check">
                        {selectedIntegrations.includes(integ.id) && (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="3"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="wizard-step-content">
              <h3>Workflow Steps</h3>
              <p className="wizard-step-desc">Define the sequence of actions your agent performs (optional — agents can also work via chat)</p>

              {/* Current Steps */}
              <div className="workflow-steps-list">
                {workflowSteps.map((ws, idx) => {
                  const template = actionTypes.find(a => a.value === ws.action_type);
                  return (
                    <div key={idx} className="workflow-step-card">
                      <div className="workflow-step-header">
                        <span className="workflow-step-number">{idx + 1}</span>
                        <span className="workflow-step-icon">{template?.icon || '⚙️'}</span>
                        <span className="workflow-step-type">{template?.label || ws.action_type}</span>
                        <button className="workflow-step-remove" onClick={() => removeWorkflowStep(idx)}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                      </div>
                      <div className="workflow-step-config">
                        {ws.action_type === 'scrape' && (
                          <input type="text" className="wizard-input small" placeholder="URL to scrape" value={ws.config.url || ''} onChange={(e) => updateStepConfig(idx, 'url', e.target.value)} />
                        )}
                        {ws.action_type === 'ai_process' && (
                          <input type="text" className="wizard-input small" placeholder="Instruction (e.g., Summarize, Extract top 10...)" value={ws.config.instruction || ''} onChange={(e) => updateStepConfig(idx, 'instruction', e.target.value)} />
                        )}
                        {ws.action_type === 'send_email' && (
                          <>
                            <input type="text" className="wizard-input small" placeholder="To email" value={ws.config.to || ''} onChange={(e) => updateStepConfig(idx, 'to', e.target.value)} />
                            <input type="text" className="wizard-input small" placeholder="Subject" value={ws.config.subject || ''} onChange={(e) => updateStepConfig(idx, 'subject', e.target.value)} />
                            <input type="text" className="wizard-input small" placeholder="Body (use {{lastOutput}} for previous step)" value={ws.config.body || ''} onChange={(e) => updateStepConfig(idx, 'body', e.target.value)} />
                          </>
                        )}
                        {ws.action_type === 'post_slack' && (
                          <>
                            <input type="text" className="wizard-input small" placeholder="Channel (e.g., #general)" value={ws.config.channel || ''} onChange={(e) => updateStepConfig(idx, 'channel', e.target.value)} />
                            <input type="text" className="wizard-input small" placeholder="Message (use {{lastOutput}})" value={ws.config.text || ''} onChange={(e) => updateStepConfig(idx, 'text', e.target.value)} />
                          </>
                        )}
                        {ws.action_type === 'post_discord' && (
                          <>
                            <input type="text" className="wizard-input small" placeholder="Channel ID" value={ws.config.channel_id || ''} onChange={(e) => updateStepConfig(idx, 'channel_id', e.target.value)} />
                            <input type="text" className="wizard-input small" placeholder="Message (use {{lastOutput}})" value={ws.config.content || ''} onChange={(e) => updateStepConfig(idx, 'content', e.target.value)} />
                          </>
                        )}
                        {ws.action_type === 'search_twitter' && (
                          <>
                            <input type="text" className="wizard-input small" placeholder="Search query" value={ws.config.query || ''} onChange={(e) => updateStepConfig(idx, 'query', e.target.value)} />
                            <input type="number" className="wizard-input small" placeholder="Count (default 10)" value={ws.config.count || ''} onChange={(e) => updateStepConfig(idx, 'count', e.target.value)} />
                          </>
                        )}
                        {ws.action_type === 'post_tweet' && (
                          <input type="text" className="wizard-input small" placeholder="Tweet text (use {{lastOutput}})" value={ws.config.text || ''} onChange={(e) => updateStepConfig(idx, 'text', e.target.value)} />
                        )}
                        {ws.action_type === 'wait' && (
                          <input type="number" className="wizard-input small" placeholder="Seconds" value={ws.config.seconds || ''} onChange={(e) => updateStepConfig(idx, 'seconds', e.target.value)} />
                        )}
                        {ws.action_type === 'condition' && (
                          <input type="text" className="wizard-input small" placeholder="Condition (e.g., 'Has more than 5 results')" value={ws.config.condition || ''} onChange={(e) => updateStepConfig(idx, 'condition', e.target.value)} />
                        )}
                      </div>
                      {idx < workflowSteps.length - 1 && (
                        <div className="workflow-connector">
                          <svg width="16" height="24" viewBox="0 0 16 24"><line x1="8" y1="0" x2="8" y2="24" stroke="var(--accent-color)" strokeWidth="2" strokeDasharray="4 4" /><polygon points="4,18 12,18 8,24" fill="var(--accent-color)" /></svg>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add Step */}
              <div className="add-step-section">
                <span className="add-step-label">Add Step:</span>
                <div className="add-step-grid">
                  {actionTypes.map(action => (
                    <button
                      key={action.value}
                      className="add-step-chip"
                      onClick={() => addWorkflowStep(action.value)}
                      title={action.description}
                    >
                      {action.icon} {action.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="wizard-step-content">
              <h3>Schedule</h3>
              <p className="wizard-step-desc">When should this agent run automatically?</p>

              <div className="schedule-options">
                {[
                  { value: 'none', label: 'Manual Only', desc: 'Run this agent manually or via chat', icon: '🖱️' },
                  { value: 'interval', label: 'Every X Minutes', desc: 'Repeat at a fixed interval', icon: '🔄' },
                  { value: 'daily', label: 'Daily at Time', desc: 'Run once per day at a specific time', icon: '📅' },
                  { value: 'once', label: 'One Time', desc: 'Run once at a specific date & time', icon: '⏰' }
                ].map(opt => (
                  <div
                    key={opt.value}
                    className={`schedule-option-card ${scheduleType === opt.value ? 'selected' : ''}`}
                    onClick={() => {
                      setScheduleType(opt.value);
                      if (opt.value === 'interval' && !scheduleValue) setScheduleValue('60');
                      if (opt.value === 'daily' && !scheduleValue) setScheduleValue('09:00');
                      if (opt.value === 'once') {
                        const d = new Date(); d.setHours(d.getHours() + 1);
                        setScheduleValue(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
                      }
                    }}
                  >
                    <span className="schedule-opt-icon">{opt.icon}</span>
                    <div>
                      <div className="schedule-opt-label">{opt.label}</div>
                      <div className="schedule-opt-desc">{opt.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              {scheduleType !== 'none' && (
                <div className="schedule-value-input">
                  <label className="wizard-label">
                    {scheduleType === 'interval' ? 'Minutes between runs' : scheduleType === 'daily' ? 'Time of day' : 'Date and Time'}
                  </label>
                  <input
                    type={scheduleType === 'interval' ? 'number' : scheduleType === 'daily' ? 'time' : 'datetime-local'}
                    className="wizard-input"
                    value={scheduleValue}
                    onChange={(e) => setScheduleValue(e.target.value)}
                    min={scheduleType === 'interval' ? '1' : undefined}
                  />
                </div>
              )}

              {/* Summary Preview */}
              <div className="wizard-summary">
                <h4>Agent Summary</h4>
                <div className="summary-row"><span>Name:</span> <strong>{name || '—'}</strong></div>
                <div className="summary-row"><span>Avatar:</span> <strong>{avatar}</strong></div>
                <div className="summary-row"><span>Integrations:</span> <strong>{selectedIntegrations.length > 0 ? selectedIntegrations.join(', ') : 'None'}</strong></div>
                <div className="summary-row"><span>Workflow Steps:</span> <strong>{workflowSteps.length}</strong></div>
                <div className="summary-row"><span>Schedule:</span> <strong>{scheduleType === 'none' ? 'Manual' : `${scheduleType}: ${scheduleValue}`}</strong></div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="wizard-footer">
          <button className="wizard-btn secondary" onClick={() => step > 1 ? setStep(step - 1) : onClose()}>
            {step === 1 ? 'Cancel' : '← Back'}
          </button>
          <div className="wizard-step-counter">{step} / {totalSteps}</div>
          {step < totalSteps ? (
            <button className="wizard-btn primary" onClick={() => setStep(step + 1)} disabled={!canProceed()}>
              Next →
            </button>
          ) : (
            <button className="wizard-btn primary save" onClick={handleSave} disabled={!name.trim() || !systemPrompt.trim()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
              {agent ? 'Save Changes' : 'Create Agent'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AgentsPanel;
