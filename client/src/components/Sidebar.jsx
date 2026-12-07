function Sidebar({ 
  onNewChat, 
  isExpanded, 
  onToggleExpand, 
  centerView, 
  setCenterView,
  chatHistory = [],
  currentChatId,
  onLoadChat,
  onDeleteChat,
  user,
  isPrivateWindow
}) {
  const handleNavClick = (view) => {
    // If clicking the active view, toggle back to chat
    if (centerView === view) {
      setCenterView('chat');
    } else {
      setCenterView(view);
    }
  };

  const handleNewTabClick = () => {
    onNewChat();
    setCenterView('chat');
  };

  return (
    <div className={`sidebar-rail ${isExpanded ? 'expanded' : 'collapsed'}`}>
      {/* App Logo Section */}
      <div className="rail-logo-section">
        <div className="rail-logo-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ color: 'var(--accent-color)' }}>
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="2" y1="12" x2="22" y2="12"></line>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
          </svg>
        </div>
        <span className="rail-logo-text">Enuros</span>
      </div>



      {/* New Tab Button */}
      <button 
        className="rail-new-btn" 
        onClick={handleNewTabClick} 
        title="New Tab"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
        <span className="rail-btn-text">New Tab</span>
      </button>

      {/* Navigation Group */}
      <div className="rail-nav-group">
        <button 
          className={`rail-nav-btn ${centerView === 'search' ? 'active' : ''}`}
          onClick={() => handleNavClick('search')}
          title="Search"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <span className="rail-btn-text">Search</span>
        </button>

        {!isPrivateWindow && (
          <>
            <button 
              className={`rail-nav-btn ${centerView === 'tabs' ? 'active' : ''}`}
              onClick={() => handleNavClick('tabs')}
              title="Recent Tabs"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="3" y1="9" x2="21" y2="9"></line>
                <line x1="9" y1="21" x2="9" y2="9"></line>
              </svg>
              <span className="rail-btn-text">Recent Tabs</span>
            </button>

            <button 
              className={`rail-nav-btn ${centerView === 'bookmarks' ? 'active' : ''}`}
              onClick={() => handleNavClick('bookmarks')}
              title="Bookmarks"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
              </svg>
              <span className="rail-btn-text">Bookmarks</span>
            </button>

            <button 
              className={`rail-nav-btn ${centerView === 'agents' || centerView === 'agent-chat' ? 'active' : ''}`}
              onClick={() => handleNavClick('agents')}
              title="AI Agents"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="10" rx="2"></rect>
                <circle cx="12" cy="5" r="2"></circle>
                <path d="M12 7v4"></path>
                <line x1="8" y1="16" x2="8" y2="16" strokeWidth="3" strokeLinecap="round"></line>
                <line x1="16" y1="16" x2="16" y2="16" strokeWidth="3" strokeLinecap="round"></line>
              </svg>
              <span className="rail-btn-text">AI Agents</span>
            </button>

            <button 
              className={`rail-nav-btn ${centerView === 'integrations' ? 'active' : ''}`}
              onClick={() => handleNavClick('integrations')}
              title="Integrations"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z"></path>
                <path d="M2 17l10 5 10-5"></path>
                <path d="M2 12l10 5 10-5"></path>
              </svg>
              <span className="rail-btn-text">Integrations</span>
            </button>

            <button 
              className={`rail-nav-btn ${centerView === 'automations' ? 'active' : ''}`}
              onClick={() => handleNavClick('automations')}
              title="Automations"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
              </svg>
              <span className="rail-btn-text">Automations</span>
            </button>

            <button 
              className={`rail-nav-btn ${centerView === 'community' ? 'active' : ''}`}
              onClick={() => handleNavClick('community')}
              title="Community"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
              </svg>
              <span className="rail-btn-text">Community</span>
            </button>

            <button 
              className={`rail-nav-btn ${centerView === 'pinned' ? 'active' : ''}`}
              onClick={() => handleNavClick('pinned')}
              title="Pinned Options"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="17" x2="12" y2="22"></line>
                <path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.58A2 2 0 0 1 15 9.18V5a3 3 0 0 0-6 0v4.18a2 2 0 0 1-.78 1.24l-2.78 3.58a2 2 0 0 0-.44 1.24z"></path>
              </svg>
              <span className="rail-btn-text">Pinned Options</span>
            </button>
          </>
        )}
      </div>

      {/* Recent Tabs list - only visible when expanded */}
      {isExpanded && !isPrivateWindow && (
        <div className="rail-history-section">
          <div className="rail-history-title">Recent Tabs</div>
          <div className="rail-history-list">
            {chatHistory.map((chat) => (
              <div 
                key={`rail-chat-${chat.id}`}
                className={`rail-history-item ${currentChatId === chat.id ? 'active' : ''}`}
                onClick={() => {
                  onLoadChat(chat);
                  setCenterView('chat'); // Reset center view to chat when loading a tab
                }}
                title={chat.title}
              >
                {chat.favicon ? (
                  <img 
                    src={chat.favicon} 
                    alt="" 
                    className="rail-history-icon" 
                    style={{ width: '16px', height: '16px', borderRadius: '2px', objectFit: 'contain' }} 
                    onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
                  />
                ) : null}
                <svg 
                  className="rail-history-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  style={{ display: chat.favicon ? 'none' : 'block' }}
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <span className="rail-history-item-text">{chat.title || 'Untitled Tab'}</span>
                
                <button 
                  className="rail-history-delete-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteChat(chat.id, e);
                  }}
                  title="Delete Tab"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              </div>
            ))}
            {chatHistory.length === 0 && (
              <div className="rail-history-empty">No recent tabs</div>
            )}
          </div>
        </div>
      )}

      {/* Settings Button */}
      <div style={{ marginTop: 'auto', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: '8px' }}>
        <button 
          className={`rail-nav-btn ${centerView === 'settings' ? 'active' : ''}`}
          onClick={() => handleNavClick('settings')}
          title="Settings"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span className="rail-btn-text">Settings</span>
        </button>
      </div>

      {/* User Profile Footer */}
      <div 
        className="rail-user-footer"
        title={!isExpanded ? `${user ? user.user_metadata?.full_name || user.email : 'Developer'} (100 credits • Free tier)` : ""}
        onClick={() => handleNavClick('settings')}
        style={{ cursor: 'pointer' }}
      >
        <div className="rail-user-avatar">
          {user && (user.user_metadata?.avatar_url || user.user_metadata?.picture) ? (
            <img 
              src={user.user_metadata.avatar_url || user.user_metadata.picture} 
              alt="Avatar" 
              style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} 
            />
          ) : (
            <span>{user ? (user.user_metadata?.full_name || user.email || 'U')[0].toUpperCase() : 'D'}</span>
          )}
        </div>
        {isExpanded && (
          <div className="rail-user-info">
            <div className="rail-user-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user ? user.user_metadata?.full_name || user.email : 'Developer'}
            </div>
            <div className="rail-user-meta">
              <span className="rail-user-credits">100 credits</span>
              <span className="rail-user-separator">•</span>
              <span className="rail-user-plan">Free tier</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Sidebar;
