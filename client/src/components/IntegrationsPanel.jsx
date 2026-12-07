import { useState, useEffect } from 'react';
import ToolIcon from './ToolIcon';

/**
 * IntegrationsPanel — Clean, native integrations hub matching Aimy's platform UI.
 */
function IntegrationsPanel({
  integrations = [],
  onConnect,
  onDisconnect,
  onRefresh,
  setCenterView,
  isLoading = false
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [connectingId, setConnectingId] = useState(null);
  const [visibleCount, setVisibleCount] = useState(60);

  // Auto-refresh when window is focused
  useEffect(() => {
    const handleFocus = () => {
      if (onRefresh) onRefresh();
    };
    window.addEventListener('focus', handleFocus);
    const interval = setInterval(() => {
      if (onRefresh) onRefresh();
    }, 6000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [onRefresh]);

  // Reset pagination when search or category changes
  useEffect(() => {
    setVisibleCount(60);
  }, [searchQuery, filterCategory]);

  const categories = ['all', ...new Set(integrations.map(i => i.category).filter(Boolean))];

  const filtered = integrations.filter(i => {
    const matchesSearch = (i.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (i.id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (i.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (i.popularActions || []).some(a => a.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = filterCategory === 'all' || i.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const displayed = filtered.slice(0, visibleCount);

  const handleConnect = async (integrationId) => {
    setConnectingId(integrationId);
    try {
      await onConnect(integrationId);
    } finally {
      setConnectingId(null);
    }
  };

  return (
    <div className="center-list-panel platform-integrations-panel">
      {/* Platform Native Header */}
      <div className="center-list-header">
        <div>
          <h2>Integrations</h2>
          <p className="platform-panel-subtitle">
            Connect your accounts to empower AI agents with {integrations.length > 50 ? `${integrations.length}+ tools & services` : 'external capabilities'}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onRefresh && (
            <button 
              className="center-list-close-btn" 
              onClick={onRefresh} 
              title="Refresh connections"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 4v6h-6"></path>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
              </svg>
            </button>
          )}
          <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </div>

      {/* Toolbar: Search + Categories */}
      <div className="platform-toolbar">
        <div className="list-search-container" style={{ margin: 0, flex: 1 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="text"
            placeholder="Search integrations (YouTube, Gmail, GitHub, Slack...)"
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
          {categories.map(cat => (
            <button
              key={cat}
              className={`platform-filter-tab ${filterCategory === cat ? 'active' : ''}`}
              onClick={() => setFilterCategory(cat)}
            >
              {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Native Cards Grid */}
      <div className="platform-cards-grid">
        {displayed.map(integ => (
          <div key={integ.id} className={`platform-card ${integ.is_connected ? 'active' : ''}`}>
            <div className="platform-card-header">
              <div className="platform-card-icon-box">
                <ToolIcon id={integ.id} name={integ.name} logo={integ.logo} size={22} />
              </div>
              <div className="platform-card-title-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="platform-card-title">{integ.name}</span>
                  {integ.is_connected && (
                    <span className="platform-connected-dot" title="Connected">
                      Active
                    </span>
                  )}
                </div>
                <span className="platform-card-category">
                  {integ.category} {integ.toolsCount ? `• ${integ.toolsCount} actions` : ''}
                </span>
              </div>
            </div>

            <p className="platform-card-desc">{integ.description}</p>

            {integ.is_connected && integ.account_info && (
              <div className="platform-account-badge">
                {integ.account_info.name || integ.account_info.email || 'Connected'}
              </div>
            )}

            <div className="platform-card-footer">
              {integ.is_connected ? (
                <button 
                  className="platform-btn ghost danger"
                  onClick={() => onDisconnect(integ.id)}
                >
                  Disconnect
                </button>
              ) : (
                <button 
                  className="platform-btn primary"
                  onClick={() => handleConnect(integ.id)}
                  disabled={connectingId === integ.id}
                >
                  {connectingId === integ.id ? 'Connecting...' : 'Connect'}
                </button>
              )}
            </div>
          </div>
        ))}

        {visibleCount < filtered.length && (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '24px 0 12px' }}>
            <button 
              className="platform-btn ghost"
              onClick={() => setVisibleCount(prev => prev + 60)}
              style={{ padding: '8px 24px', fontSize: '13px' }}
            >
              Load More Tools ({displayed.length} of {filtered.length})
            </button>
          </div>
        )}

        {filtered.length === 0 && (
          <div className="platform-empty-state">
            <p>No integrations matching "{searchQuery}"</p>
            {searchQuery && (
              <button 
                className="platform-btn ghost" 
                onClick={() => setSearchQuery('')}
                style={{ marginTop: '10px' }}
              >
                Clear Search
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default IntegrationsPanel;
