import { useState } from 'react';

const DEFAULT_AGENTS = [
  {
    id: 'agent-researcher',
    name: 'Web Researcher',
    avatar: '🔍',
    description: 'Autonomously searches multiple sources, navigates articles, and synthesizes key findings into a comprehensive brief.',
    status: 'active',
    run_count: 42,
    last_run_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    system_prompt: 'You are an expert research analyst. Search the web, extract verified data, and provide clear summaries with citations.',
    schedule: 'Daily'
  },
  {
    id: 'agent-shopper',
    name: 'Price Tracker & Deal Finder',
    avatar: '🏷️',
    description: 'Scans e-commerce platforms, monitors price drops, checks reviews, and identifies the best deals.',
    status: 'active',
    run_count: 28,
    last_run_at: new Date(Date.now() - 3600000 * 12).toISOString(),
    system_prompt: 'Search e-commerce stores for product prices, coupons, and genuine buyer reviews.',
    schedule: 'Every 6 hrs'
  },
  {
    id: 'agent-news',
    name: 'Tech & AI News Digest',
    avatar: '📰',
    description: 'Summarizes top headlines from tech journals, research papers, and breaking AI developments.',
    status: 'active',
    run_count: 65,
    last_run_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    system_prompt: 'Fetch the top trending technology and AI news articles and compile an executive summary.',
    schedule: 'Every morning'
  },
  {
    id: 'agent-data',
    name: 'Data & Table Extractor',
    avatar: '📊',
    description: 'Navigates web tables, financial reports, or lists and converts them into structured Markdown tables or JSON.',
    status: 'active',
    run_count: 19,
    last_run_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    system_prompt: 'Extract structured tabular information, prices, and metrics from target websites.',
    schedule: 'Manual'
  }
];

function MobileAgentsPanel({
  agents = [],
  onCreateAgent,
  onRunAgent,
  onChatWithAgent,
  onDeleteAgent,
  onClose
}) {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'active' | 'custom'
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [runningAgentId, setRunningAgentId] = useState(null);

  // Form state for creating a new custom agent
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentAvatar, setNewAgentAvatar] = useState('🤖');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentPrompt, setNewAgentPrompt] = useState('');

  const allAgents = agents && agents.length > 0 ? agents : DEFAULT_AGENTS;

  const filteredAgents = allAgents.filter(a => {
    const matchesSearch = (a.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === 'active') return a.status === 'active';
    if (activeTab === 'custom') return a.id.startsWith('custom-');
    return true;
  });

  const handleRun = async (agent) => {
    setRunningAgentId(agent.id);
    try {
      if (onRunAgent) {
        await onRunAgent(agent);
      }
    } finally {
      setTimeout(() => setRunningAgentId(null), 1000);
    }
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!newAgentName.trim()) return;

    const newAgent = {
      id: `custom-${Date.now()}`,
      name: newAgentName.trim(),
      avatar: newAgentAvatar || '🤖',
      description: newAgentDesc.trim() || 'Custom autonomous agent.',
      system_prompt: newAgentPrompt.trim() || 'You are an autonomous AI web agent.',
      status: 'active',
      run_count: 0,
      last_run_at: null,
      schedule: 'Manual'
    };

    if (onCreateAgent) {
      onCreateAgent(newAgent);
    }
    setShowCreateModal(false);
    setNewAgentName('');
    setNewAgentDesc('');
    setNewAgentPrompt('');
  };

  return (
    <div className="mobile-agents-view">
      {/* Header */}
      <div className="mobile-panel-header">
        <div className="mobile-panel-title-wrap">
          <div className="mobile-panel-icon agent-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="11" width="18" height="10" rx="2"/>
              <circle cx="12" cy="5" r="2"/>
              <path d="M12 7v4"/>
              <line x1="8" y1="16" x2="8" y2="16"/>
              <line x1="16" y1="16" x2="16" y2="16"/>
            </svg>
          </div>
          <div>
            <h2>Autonomous Agents</h2>
            <span className="mobile-panel-sub">Run browser automation tasks</span>
          </div>
        </div>
        <button className="mobile-create-agent-btn" onClick={() => setShowCreateModal(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          <span>New</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="mobile-search-bar-wrap">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8"/>
          <line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          type="text"
          placeholder="Search AI agents..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button className="mobile-clear-btn" onClick={() => setSearchQuery('')}>✕</button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="mobile-tab-pills-row">
        <button
          className={`mobile-tab-pill ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          All ({allAgents.length})
        </button>
        <button
          className={`mobile-tab-pill ${activeTab === 'active' ? 'active' : ''}`}
          onClick={() => setActiveTab('active')}
        >
          Active
        </button>
        <button
          className={`mobile-tab-pill ${activeTab === 'custom' ? 'active' : ''}`}
          onClick={() => setActiveTab('custom')}
        >
          Custom
        </button>
      </div>

      {/* Agents List */}
      <div className="mobile-agents-list">
        {filteredAgents.map((agent) => {
          const isRunning = runningAgentId === agent.id;
          return (
            <div key={agent.id} className={`mobile-agent-card ${isRunning ? 'running' : ''}`}>
              <div className="mobile-agent-card-top">
                <div className="mobile-agent-avatar">{agent.avatar || '🤖'}</div>
                <div className="mobile-agent-info">
                  <div className="mobile-agent-name-row">
                    <h4>{agent.name}</h4>
                    <span className="mobile-agent-badge active">● Active</span>
                  </div>
                  <p className="mobile-agent-desc">{agent.description}</p>
                </div>
              </div>

              <div className="mobile-agent-meta-row">
                <span className="mobile-agent-stat">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="5 3 19 12 5 21 5 3"/>
                  </svg>
                  {agent.run_count || 0} runs
                </span>
                {agent.schedule && (
                  <span className="mobile-agent-stat schedule">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10"/>
                      <polyline points="12 6 12 12 16 14"/>
                    </svg>
                    {agent.schedule}
                  </span>
                )}
              </div>

              <div className="mobile-agent-actions">
                <button
                  className="mobile-btn-agent-run"
                  onClick={() => handleRun(agent)}
                  disabled={isRunning}
                >
                  {isRunning ? (
                    <><span className="spinner-dot" /> Starting...</>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="5 3 19 12 5 21 5 3"/>
                      </svg>
                      Execute Task
                    </>
                  )}
                </button>
                <button
                  className="mobile-btn-agent-chat"
                  onClick={() => onChatWithAgent && onChatWithAgent(agent)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                  </svg>
                  Chat
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="mobile-modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="mobile-bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-handle" />
            <div className="mobile-sheet-header">
              <h3>Create Custom Agent</h3>
              <button className="mobile-sheet-close" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mobile-agent-form">
              <div className="mobile-form-group">
                <label>Agent Name</label>
                <input
                  type="text"
                  placeholder="e.g. Flight Price Tracker"
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  required
                />
              </div>

              <div className="mobile-form-group">
                <label>Icon / Emoji</label>
                <div className="emoji-picker-row">
                  {['🤖', '🔍', '📊', '⚡', '✈️', '🛒', '📰', '💼'].map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      className={`emoji-btn ${newAgentAvatar === emoji ? 'selected' : ''}`}
                      onClick={() => setNewAgentAvatar(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mobile-form-group">
                <label>Description</label>
                <input
                  type="text"
                  placeholder="What does this agent do?"
                  value={newAgentDesc}
                  onChange={(e) => setNewAgentDesc(e.target.value)}
                />
              </div>

              <div className="mobile-form-group">
                <label>Instructions & System Prompt</label>
                <textarea
                  rows="4"
                  placeholder="Instructions for how the agent should browse, analyze data, and report back..."
                  value={newAgentPrompt}
                  onChange={(e) => setNewAgentPrompt(e.target.value)}
                />
              </div>

              <button type="submit" className="mobile-submit-btn">
                Create & Save Agent
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default MobileAgentsPanel;
