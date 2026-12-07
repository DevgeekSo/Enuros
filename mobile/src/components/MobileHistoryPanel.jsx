import { useState } from 'react';

function MobileHistoryPanel({
  history = [],
  onLoadUrl,
  onDeleteHistoryItem,
  onClearHistory,
  onClose
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredHistory = history.filter(item =>
    (item.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.url || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatTimestamp = (ts) => {
    if (!ts) return '';
    const date = new Date(ts);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="mobile-history-view">
      {/* Header */}
      <div className="mobile-panel-header">
        <div className="mobile-panel-title-wrap">
          <button className="mobile-back-btn" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="19" y1="12" x2="5" y2="12"/>
              <polyline points="12 19 5 12 12 5"/>
            </svg>
          </button>
          <div>
            <h2>Browsing History</h2>
            <span className="mobile-panel-sub">{history.length} visited pages</span>
          </div>
        </div>
        {history.length > 0 && (
          <button
            className="mobile-clear-history-btn"
            onClick={() => {
              if (window.confirm('Clear all browsing history?')) {
                onClearHistory && onClearHistory();
              }
            }}
          >
            Clear All
          </button>
        )}
      </div>

      {/* Search */}
      <div className="mobile-search-bar-wrap">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8"/>
          <line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          type="text"
          placeholder="Search browsing history..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button className="mobile-clear-btn" onClick={() => setSearchQuery('')}>✕</button>
        )}
      </div>

      {/* History Items List */}
      <div className="mobile-history-list">
        {filteredHistory.length === 0 ? (
          <div className="mobile-empty-panel-state">
            <div className="empty-panel-icon">🕒</div>
            <h4>No browsing history</h4>
            <p>{searchQuery ? 'No results matched your search.' : 'Pages you visit while browsing will appear here.'}</p>
          </div>
        ) : (
          filteredHistory.map((item, index) => (
            <div
              key={item.id || index}
              className="mobile-history-card"
              onClick={() => onLoadUrl(item.url)}
            >
              <div className="history-favicon">
                {item.favicon ? (
                  <img
                    src={item.favicon}
                    alt=""
                    onError={(e) => {
                      e.target.style.display = 'none';
                      e.target.nextSibling.style.display = 'flex';
                    }}
                  />
                ) : null}
                <span style={{ display: item.favicon ? 'none' : 'flex' }}>
                  {(item.title || item.url || 'W').charAt(0).toUpperCase()}
                </span>
              </div>

              <div className="history-info">
                <div className="history-title">{item.title || item.url}</div>
                <div className="history-url">{item.url}</div>
              </div>

              <div className="history-trailing">
                <span className="history-time">{formatTimestamp(item.timestamp)}</span>
                <button
                  className="history-delete-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteHistoryItem && onDeleteHistoryItem(item.id || index);
                  }}
                  title="Remove from history"
                >
                  ✕
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default MobileHistoryPanel;
