import { useState } from 'react';

function MobileTabManager({
  tabs = [],
  currentTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onCloseAllTabs,
  isIncognito = false,
  onToggleIncognito
}) {
  const [filterMode, setFilterMode] = useState('normal'); // 'normal' | 'incognito'

  const activeTabs = tabs.filter(t => filterMode === 'incognito' ? !!t.isPrivate : !t.isPrivate);

  return (
    <div className={`mobile-tabs-view ${filterMode === 'incognito' ? 'incognito-theme' : ''}`}>
      {/* Header */}
      <div className="mobile-tabs-header">
        <div className="tabs-header-left">
          <h2>Tabs</h2>
          <span className="tabs-badge">{activeTabs.length} open</span>
        </div>

        <div className="tabs-header-right">
          {/* Incognito mode toggle */}
          <button
            className={`tab-filter-pill ${filterMode === 'incognito' ? 'incognito-active' : ''}`}
            onClick={() => setFilterMode(filterMode === 'incognito' ? 'normal' : 'incognito')}
            title="Incognito tabs"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            <span>{filterMode === 'incognito' ? 'Private' : 'Normal'}</span>
          </button>

          {tabs.length > 1 && (
            <button
              className="tabs-close-all-btn"
              onClick={() => {
                if (window.confirm('Close all open tabs?')) {
                  onCloseAllTabs && onCloseAllTabs();
                }
              }}
              title="Close all tabs"
            >
              Close All
            </button>
          )}
        </div>
      </div>

      {/* Tabs Grid */}
      <div className="mobile-tabs-grid">
        {activeTabs.length === 0 ? (
          <div className="empty-tabs-placeholder">
            <div className="empty-tabs-icon">{filterMode === 'incognito' ? '🕵️' : '📑'}</div>
            <h4>{filterMode === 'incognito' ? 'No private tabs open' : 'No tabs open'}</h4>
            <p>{filterMode === 'incognito' ? 'Pages visited in private mode leave zero local history.' : 'Tap "+ New Tab" below to open a new session.'}</p>
          </div>
        ) : (
          activeTabs.map((tab) => {
            const isActive = tab.id === currentTabId;
            const displayTitle = tab.title || (tab.url ? new URL(tab.url).hostname.replace('www.', '') : 'New Tab');
            const domain = tab.url && tab.url !== 'about:blank' ? new URL(tab.url).hostname.replace('www.', '') : 'Start Page';

            return (
              <div
                key={tab.id}
                className={`mobile-tab-card ${isActive ? 'active-tab' : ''}`}
                onClick={() => onSelectTab(tab.id)}
              >
                {/* Header inside card */}
                <div className="mobile-tab-card-header">
                  <div className="mobile-tab-card-favicon">
                    {tab.favicon ? (
                      <img
                        src={tab.favicon}
                        alt=""
                        onError={(e) => {
                          e.target.style.display = 'none';
                          e.target.nextSibling.style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <span style={{ display: tab.favicon ? 'none' : 'flex' }}>
                      {displayTitle.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="mobile-tab-card-title">{displayTitle}</div>
                  <button
                    className="mobile-tab-close-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    title="Close Tab"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="18" y1="6" x2="6" y2="18"/>
                      <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                  </button>
                </div>

                {/* Tab Thumbnail / Preview */}
                <div className="mobile-tab-card-body">
                  <div className="tab-preview-body-content">
                    <div className="preview-domain-tag">{domain}</div>
                    <div className="preview-url-text">{tab.url || 'about:blank'}</div>
                    {tab.messages && tab.messages.length > 0 && (
                      <div className="tab-msg-count-tag">
                        ✨ {tab.messages.length} AI interaction{tab.messages.length > 1 ? 's' : ''}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Bottom Add Tab Button */}
      <div className="mobile-tabs-bottom-bar">
        <button
          className="mobile-floating-new-tab-btn"
          onClick={() => onNewTab(filterMode === 'incognito')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          <span>{filterMode === 'incognito' ? 'New Private Tab' : 'New Tab'}</span>
        </button>
      </div>
    </div>
  );
}

export default MobileTabManager;
