import { useState } from 'react';
import { supabase } from '../supabaseClient';

const SEARCH_ENGINES = [
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  { id: 'brave', name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
  { id: 'bing', name: 'Microsoft Bing', url: 'https://www.bing.com/search?q=%s' },
  { id: 'ecosia', name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' }
];

function MobileSettings({
  settings = {},
  updateSetting,
  resetSettings,
  user,
  serverUrl,
  onServerUrlChange,
  onOpenIntegrations,
  onClose
}) {
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'ai' | 'privacy' | 'server' | 'about'
  const [tempServerUrl, setTempServerUrl] = useState(serverUrl || '');
  const [testStatus, setTestStatus] = useState(null); // null | 'testing' | 'success' | 'failed'
  const [showSavedNotification, setShowSavedNotification] = useState(false);

  const handleSaveServerUrl = (e) => {
    e.preventDefault();
    if (onServerUrlChange) {
      onServerUrlChange(tempServerUrl.trim());
      setShowSavedNotification(true);
      setTimeout(() => setShowSavedNotification(false), 2000);
    }
  };

  const handleTestConnection = () => {
    setTestStatus('testing');
    try {
      const ws = new WebSocket(tempServerUrl.trim());
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        setTestStatus('failed');
      }, 4000);

      ws.onopen = () => {
        clearTimeout(timer);
        setTestStatus('success');
        try { ws.close(); } catch {}
      };
      ws.onerror = () => {
        clearTimeout(timer);
        setTestStatus('failed');
      };
    } catch {
      setTestStatus('failed');
    }
  };

  const handleLogout = async () => {
    if (window.confirm('Sign out of your Enuros account?')) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.error('Logout error:', err);
      }
    }
  };

  const handleClearData = () => {
    if (window.confirm('Clear all local browser history, cached settings, and tab data?')) {
      localStorage.clear();
      window.location.reload();
    }
  };

  return (
    <div className="mobile-settings-view">
      {/* Header */}
      <div className="mobile-settings-header">
        <button className="mobile-settings-back-btn" onClick={onClose}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="19" y1="12" x2="5" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
        </button>
        <h2>Settings</h2>
        <div style={{ width: 24 }} />
      </div>

      {showSavedNotification && (
        <div className="mobile-toast-notification">
          <span>✓ Settings saved successfully</span>
        </div>
      )}

      {/* User profile banner */}
      {user && (
        <div className="mobile-user-card">
          <div className="mobile-user-avatar">
            {user.email ? user.email.charAt(0).toUpperCase() : 'U'}
          </div>
          <div className="mobile-user-info">
            <div className="mobile-user-email">{user.email}</div>
            <div className="mobile-user-status">● Supabase Cloud Sync Active</div>
          </div>
          <button className="mobile-user-logout-btn" onClick={handleLogout} title="Sign Out">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </button>
        </div>
      )}

      {/* Category Tabs */}
      <div className="mobile-settings-tabs-bar">
        <button
          className={`settings-tab-btn ${activeTab === 'general' ? 'active' : ''}`}
          onClick={() => setActiveTab('general')}
        >
          General
        </button>
        <button
          className={`settings-tab-btn ${activeTab === 'ai' ? 'active' : ''}`}
          onClick={() => setActiveTab('ai')}
        >
          AI Config
        </button>
        <button
          className={`settings-tab-btn ${activeTab === 'privacy' ? 'active' : ''}`}
          onClick={() => setActiveTab('privacy')}
        >
          Shield
        </button>
        <button
          className={`settings-tab-btn ${activeTab === 'server' ? 'active' : ''}`}
          onClick={() => setActiveTab('server')}
        >
          Bridge
        </button>
        <button
          className={`settings-tab-btn ${activeTab === 'about' ? 'active' : ''}`}
          onClick={() => setActiveTab('about')}
        >
          About
        </button>
      </div>

      {/* Tab Contents */}
      <div className="mobile-settings-content">
        {/* ─── GENERAL TAB ─── */}
        {activeTab === 'general' && (
          <div className="settings-section">
            <div className="settings-group">
              <label className="settings-group-label">Default Search Engine</label>
              <div className="search-engines-list">
                {SEARCH_ENGINES.map((se) => (
                  <div
                    key={se.id}
                    className={`search-engine-row ${(settings.searchEngine || 'google') === se.id ? 'active' : ''}`}
                    onClick={() => updateSetting && updateSetting('searchEngine', se.id)}
                  >
                    <div className="se-name">{se.name}</div>
                    {(settings.searchEngine || 'google') === se.id && (
                      <span className="se-check">✓</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="settings-group">
              <label className="settings-group-label">Quick Actions</label>
              <button className="settings-action-row-btn" onClick={onOpenIntegrations}>
                <div className="action-row-left">
                  <span>🔑 API Keys & Integrations</span>
                  <small>Groq, OpenAI, Claude, Gemini, Webhooks</small>
                </div>
                <span className="action-row-arrow">→</span>
              </button>
            </div>
          </div>
        )}

        {/* ─── AI CONFIG TAB ─── */}
        {activeTab === 'ai' && (
          <div className="settings-section">
            <div className="settings-group">
              <label className="settings-group-label">Autonomous Agent Vision Quality</label>
              <div className="settings-toggle-row">
                <div>
                  <div className="toggle-title">High-FPS Live Stream</div>
                  <div className="toggle-desc">Streams browser viewport at higher resolution for precise clicks</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.highFpsVision !== false}
                  onChange={(e) => updateSetting && updateSetting('highFpsVision', e.target.checked)}
                />
              </div>
            </div>

            <div className="settings-group">
              <label className="settings-group-label">Agent Safeguards</label>
              <div className="settings-toggle-row">
                <div>
                  <div className="toggle-title">Confirm Sensitive Actions</div>
                  <div className="toggle-desc">Pauses agent before purchase buttons, form submissions, or delete actions</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.confirmSensitive !== false}
                  onChange={(e) => updateSetting && updateSetting('confirmSensitive', e.target.checked)}
                />
              </div>
            </div>
          </div>
        )}

        {/* ─── PRIVACY & SHIELD TAB ─── */}
        {activeTab === 'privacy' && (
          <div className="settings-section">
            <div className="settings-group">
              <label className="settings-group-label">Enuros Privacy Shield</label>
              <div className="settings-toggle-row">
                <div>
                  <div className="toggle-title">Block Intrusive Trackers & Ads</div>
                  <div className="toggle-desc">Blocks cross-site trackers, ad banners, and popups</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.adBlocker !== false}
                  onChange={(e) => updateSetting && updateSetting('adBlocker', e.target.checked)}
                />
              </div>

              <div className="settings-toggle-row">
                <div>
                  <div className="toggle-title">Always Use HTTPS</div>
                  <div className="toggle-desc">Automatically upgrades unencrypted HTTP requests to secure HTTPS</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.forceHttps !== false}
                  onChange={(e) => updateSetting && updateSetting('forceHttps', e.target.checked)}
                />
              </div>
            </div>

            <div className="settings-group">
              <label className="settings-group-label">Data Management</label>
              <button className="settings-danger-btn" onClick={handleClearData}>
                Clear Cache, Local History & Reset
              </button>
            </div>
          </div>
        )}

        {/* ─── SERVER BRIDGE TAB ─── */}
        {activeTab === 'server' && (
          <div className="settings-section">
            <div className="settings-group">
              <label className="settings-group-label">Autonomous Browser Server (WebSocket)</label>
              <p className="settings-group-sub">
                Connects mobile client to the desktop or cloud headless browser backend running Playwright and Groq Vision.
              </p>

              <form onSubmit={handleSaveServerUrl} className="server-url-form">
                <input
                  type="text"
                  placeholder="ws://192.168.1.100:5000"
                  value={tempServerUrl}
                  onChange={(e) => setTempServerUrl(e.target.value)}
                />
                <div className="server-form-actions">
                  <button type="button" className="btn-test-connection" onClick={handleTestConnection}>
                    {testStatus === 'testing' ? 'Testing...' : 'Test Connection'}
                  </button>
                  <button type="submit" className="btn-save-server">
                    Save Server URL
                  </button>
                </div>
              </form>

              {testStatus === 'success' && (
                <div className="test-result success">
                  ✓ Successfully connected to autonomous server bridge!
                </div>
              )}
              {testStatus === 'failed' && (
                <div className="test-result failed">
                  ✕ Could not connect to {tempServerUrl}. Ensure server is running on the same network or cloud.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── ABOUT TAB ─── */}
        {activeTab === 'about' && (
          <div className="settings-section about-section">
            <div className="about-hero">
              <div className="about-logo">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/>
                  <polygon points="12 8 8 12 12 16 16 12 12 8"/>
                </svg>
              </div>
              <h3>Enuros Browser Mobile</h3>
              <span className="about-version">Version 1.0.0 (Android APK Edition)</span>
              <p className="about-desc">
                Autonomous AI web browser powered by Groq Llama 3.2 Vision, Playwright browser automation, and Supabase realtime synchronization.
              </p>
            </div>

            <div className="about-links-list">
              <div className="about-row">
                <span>Core Engine</span>
                <strong>Capacitor 7 + React 19 + Vite</strong>
              </div>
              <div className="about-row">
                <span>AI Vision</span>
                <strong>Groq Llama 3.2 11B / 90B Vision</strong>
              </div>
              <div className="about-row">
                <span>Database & Sync</span>
                <strong>Supabase Postgres & Realtime</strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default MobileSettings;
