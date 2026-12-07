import { useState, useRef, useCallback, useEffect } from 'react';
import { SEARCH_ENGINES } from '../hooks/useSettings';
import { supabase } from '../supabaseClient';

const SETTINGS_CATEGORIES = [
  { id: 'profile', label: 'Profiles', icon: 'user' },
  { id: 'search', label: 'Search Engine', icon: 'search' },
  { id: 'startup', label: 'On Startup', icon: 'power' },
  { id: 'appearance', label: 'Appearance & Boosts', icon: 'palette' },
  { id: 'workspaces', label: 'Workspaces & Tabs', icon: 'grid' },
  { id: 'privacy', label: 'Shields & Privacy', icon: 'shield' },
  { id: 'passwords', label: 'Passwords & Autofill', icon: 'key' },
  { id: 'downloads', label: 'Downloads', icon: 'download' },
  { id: 'languages', label: 'Languages', icon: 'globe' },
  { id: 'accessibility', label: 'Accessibility', icon: 'accessibility' },
  { id: 'performance', label: 'Performance', icon: 'zap' },
  { id: 'media', label: 'Media Controls', icon: 'play' },
  { id: 'shortcuts', label: 'Shortcuts & Gestures', icon: 'mouse' },
  { id: 'network', label: 'Network & Proxy', icon: 'wifi' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'ai', label: 'Ultimate AI', icon: 'cpu' },
  { id: 'extensions', label: 'Extensions', icon: 'puzzle' },
  { id: 'about', label: 'About', icon: 'info' }
];

const ACCENT_PRESETS = [
  '#4f46e5', '#6366f1', '#8b5cf6', '#a855f7',
  '#ec4899', '#f43f5e', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#06b6d4',
  '#3b82f6', '#6b7280'
];

const LANGUAGE_OPTIONS = [
  { code: 'en-US', name: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt-BR', name: 'Portuguese (Brazil)' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh-CN', name: 'Chinese (Simplified)' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ar', name: 'Arabic' },
  { code: 'ru', name: 'Russian' }
];

function SettingsIcon({ name, size = 20 }) {
  const props = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round' };
  
  switch (name) {
    case 'user':
      return <svg {...props}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>;
    case 'search':
      return <svg {...props}><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>;
    case 'power':
      return <svg {...props}><path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path><line x1="12" y1="2" x2="12" y2="12"></line></svg>;
    case 'palette':
      return <svg {...props}><circle cx="13.5" cy="6.5" r="2.5"></circle><circle cx="17.5" cy="10.5" r="2.5"></circle><circle cx="8.5" cy="7.5" r="2.5"></circle><circle cx="6.5" cy="12.5" r="2.5"></circle><path d="M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10c.55 0 1-.45 1-1v-.92c0-.37.16-.7.41-.95.26-.26.6-.42.97-.42H16c2.21 0 4-1.79 4-4 0-4.42-3.58-8-8-8z"></path></svg>;
    case 'shield':
      return <svg {...props}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>;
    case 'key':
      return <svg {...props}><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>;
    case 'download':
      return <svg {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>;
    case 'globe':
      return <svg {...props}><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>;
    case 'accessibility':
      return <svg {...props}><circle cx="12" cy="4" r="2"></circle><path d="M12 8v4m0 4v4"></path><path d="M6 12h12"></path></svg>;
    case 'zap':
      return <svg {...props}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>;
    case 'bell':
      return <svg {...props}><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>;
    case 'cpu':
      return <svg {...props}><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>;
    case 'refresh':
      return <svg {...props}><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>;
    case 'info':
      return <svg {...props}><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>;
    case 'chevron-right':
      return <svg {...props}><polyline points="9 18 15 12 9 6"></polyline></svg>;
    case 'check':
      return <svg {...props}><polyline points="20 6 9 17 4 12"></polyline></svg>;
    case 'x':
      return <svg {...props}><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>;
    case 'upload':
      return <svg {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>;
    case 'trash':
      return <svg {...props}><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>;
    case 'external':
      return <svg {...props}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>;
    case 'grid':
      return <svg {...props}><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>;
    case 'mouse':
      return <svg {...props}><rect x="5" y="2" width="14" height="20" rx="7" ry="7"></rect><line x1="12" y1="6" x2="12" y2="10"></line></svg>;
    case 'wifi':
      return <svg {...props}><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M1.42 9a16 16 0 0 1 21.16 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>;
    case 'play':
      return <svg {...props}><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>;
    case 'puzzle':
      return <svg {...props}><path d="M19.428 15.428a2 2 0 0 0-1.022-.547l-2.387-.477a6 6 0 0 0-3.86.517l-.318.158a6 6 0 0 1-3.86.517L6.05 15.21a2 2 0 0 0-1.806.547l-2.46 2.46a2 2 0 0 0 0 2.828l.708.708a2 2 0 0 0 2.828 0l2.46-2.46a2 2 0 0 0 .546-1.806l-.476-2.387a6 6 0 0 0-.517-3.86l-.158-.318a6 6 0 0 1-.517-3.86l.385-1.93a2 2 0 0 0-.547-1.806l-2.46-2.46a2 2 0 0 0-2.828 0l-.708.708a2 2 0 0 0 0 2.828l2.46 2.46a2 2 0 0 0 1.806.547l2.387-.477a6 6 0 0 0 3.86-.517l.318-.158a6 6 0 0 1 3.86-.517l1.93.385a2 2 0 0 0 1.806-.547l2.46-2.46a2 2 0 0 0 0-2.828l-.708-.708a2 2 0 0 0-2.828 0l-2.46 2.46a2 2 0 0 0-.546 1.806l.476 2.387a6 6 0 0 0 .517 3.86l.158.318a6 6 0 0 1 .517 3.86l-.385 1.93z"></path></svg>;
    default:
      return <svg {...props}><circle cx="12" cy="12" r="10"></circle></svg>;
  }
}

// Toggle Switch Component
function Toggle({ checked, onChange, disabled = false }) {
  return (
    <button
      className={`settings-toggle ${checked ? 'active' : ''} ${disabled ? 'disabled' : ''}`}
      onClick={() => !disabled && onChange(!checked)}
      role="switch"
      aria-checked={checked}
    >
      <span className="settings-toggle-thumb" />
    </button>
  );
}

// Settings Section Card
function SettingsSection({ title, description, children }) {
  return (
    <div className="settings-section">
      {title && <h3 className="settings-section-title">{title}</h3>}
      {description && <p className="settings-section-desc">{description}</p>}
      <div className="settings-section-content">
        {children}
      </div>
    </div>
  );
}

// Settings Row
function SettingsRow({ label, description, children, noBorder = false }) {
  return (
    <div className={`settings-row ${noBorder ? 'no-border' : ''}`}>
      <div className="settings-row-info">
        <span className="settings-row-label">{label}</span>
        {description && <span className="settings-row-desc">{description}</span>}
      </div>
      <div className="settings-row-control">
        {children}
      </div>
    </div>
  );
}

// Radio Group
function RadioGroup({ options, value, onChange, name }) {
  return (
    <div className="settings-radio-group">
      {options.map(opt => (
        <label key={opt.value} className={`settings-radio-item ${value === opt.value ? 'selected' : ''}`}>
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
          />
          <span className="settings-radio-circle" />
          <div className="settings-radio-content">
            <span className="settings-radio-label">{opt.label}</span>
            {opt.description && <span className="settings-radio-desc">{opt.description}</span>}
          </div>
        </label>
      ))}
    </div>
  );
}

// Select Dropdown
function SelectDropdown({ options, value, onChange }) {
  return (
    <select
      className="settings-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map(opt => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );
}

function Settings({ settings, updateSetting, resetSettings, exportSettings, importSettings, onClose, syncKey, onUpdateSyncKey, user }) {
  const [activeCategory, setActiveCategory] = useState('profile');
  const [searchQuery, setSearchQuery] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [isDefaultBrowser, setIsDefaultBrowser] = useState(false);
  const fileInputRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    try {
      const { ipcRenderer } = window.require('electron');
      setIsDefaultBrowser(ipcRenderer.sendSync('check-default-browser'));
    } catch (e) {}

    const handleOpenCategory = (e) => {
      if (e.detail) {
        setActiveCategory(e.detail);
        if (contentRef.current) {
          contentRef.current.scrollTop = 0;
        }
      }
    };
    window.addEventListener('open-settings-category', handleOpenCategory);
    return () => window.removeEventListener('open-settings-category', handleOpenCategory);
  }, []);

  const handleMakeDefault = () => {
    try {
      const { ipcRenderer } = window.require('electron');
      const result = ipcRenderer.sendSync('set-default-browser');
      setIsDefaultBrowser(result);
      if (result) {
        showToast('Enuros is now your default browser!');
      } else {
        showToast('Failed to set. You may need to change it in Windows Settings.');
      }
    } catch (e) {
      showToast('Not running in Electron environment.');
    }
  };

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 2500);
  }, []);

  const handleExport = () => {
    const data = exportSettings();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'enuros-browser-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Settings exported successfully!');
  };

  const handleImport = () => {
    if (importText.trim()) {
      const success = importSettings(importText.trim());
      if (success) {
        showToast('Settings imported successfully!');
        setShowImport(false);
        setImportText('');
      } else {
        showToast('Failed to import — invalid JSON');
      }
    }
  };

  const handleFileImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const success = importSettings(ev.target.result);
      if (success) {
        showToast('Settings imported from file!');
      } else {
        showToast('Failed to import — invalid file');
      }
    };
    reader.readAsText(file);
  };

  const filteredCategories = searchQuery
    ? SETTINGS_CATEGORIES.filter(c => c.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : SETTINGS_CATEGORIES;

  const handleCategoryClick = (id) => {
    setActiveCategory(id);
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  };

  const renderProfileSection = () => (
    <>
      <SettingsSection title="Private Browsing" description="Browse privately. Pages you visit won't appear in your local browser history.">
        <button 
          className="settings-btn settings-btn-outline" 
          onClick={() => {
            try {
              const { ipcRenderer } = window.require('electron');
              ipcRenderer.send('open-private-window');
              onClose();
            } catch (e) {
              showToast('Only available in desktop app');
            }
          }}
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <SettingsIcon name="shield" size={16} />
          Open New Private Window
        </button>
      </SettingsSection>

      <SettingsSection title="Your Profile" description="Manage your browser profile and identity.">
        <div className="settings-profile-card">
          <div className="settings-profile-avatar">
            {(user ? (user.user_metadata?.avatar_url || user.user_metadata?.picture) : settings.profile.avatar) ? (
              <img src={user ? (user.user_metadata?.avatar_url || user.user_metadata?.picture) : settings.profile.avatar} alt="Avatar" />
            ) : (
              <span>{user ? (user.user_metadata?.full_name || user.email || 'U')[0].toUpperCase() : (settings.profile.name || 'U')[0].toUpperCase()}</span>
            )}
          </div>
          <div className="settings-profile-info">
            {user ? (
              <>
                <div style={{ fontWeight: '600', fontSize: '1.1rem', color: '#fff', marginBottom: '4px' }}>
                  {user.user_metadata?.full_name || 'User'}
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  {user.email}
                </div>
              </>
            ) : (
              <>
                <input
                  type="text"
                  className="settings-profile-name-input"
                  value={settings.profile.name}
                  onChange={(e) => updateSetting('profile.name', e.target.value)}
                  placeholder="Your name"
                />
                <span className="settings-profile-email">
                  Not signed in
                </span>
              </>
            )}
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title={user ? "Account" : "Sign In"} description={user ? "Manage your signed-in account." : "Sign in to sync your data across devices."}>
        <div className="settings-auth-buttons">
          {user ? (
            <button className="settings-btn settings-btn-danger" onClick={async () => {
              try {
                const { ipcRenderer } = window.require('electron');
                ipcRenderer.send('auth-logout');
              } catch (e) {}
              await supabase.auth.signOut();
              showToast('Signed out successfully');
            }}>
              Sign Out
            </button>
          ) : (
            <>
              <button className="settings-btn settings-btn-outline" onClick={async () => {
                const { data, error } = await supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: {
                    redirectTo: 'aimybrowser://auth/callback',
                    skipBrowserRedirect: true,
                    queryParams: {
                      prompt: 'select_account'
                    }
                  }
                });
                if (data?.url) {
                  try {
                    const { ipcRenderer } = window.require('electron');
                    ipcRenderer.send('auth-login', data.url);
                  } catch (e) {
                    window.location.href = data.url;
                  }
                } else if (error) {
                  showToast('Error signing in: ' + error.message);
                }
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Sign In with Google
              </button>
            </>
          )}
        </div>
      </SettingsSection>

      <SettingsSection title="Manage Profiles">
        <button className="settings-btn settings-btn-outline" style={{ width: '100%' }} onClick={() => showToast('Multiple profiles coming soon!')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          Add Another Profile
        </button>
      </SettingsSection>
    </>
  );

  const renderSearchSection = () => (
    <SettingsSection title="Default Search Engine" description="Choose which search engine is used when you type in the address bar.">
      <RadioGroup
        name="searchEngine"
        value={settings.searchEngine}
        onChange={(val) => updateSetting('searchEngine', val)}
        options={[
          { value: 'google', label: 'Google', description: 'google.com' },
          { value: 'bing', label: 'Microsoft Bing', description: 'bing.com' },
          { value: 'duckduckgo', label: 'DuckDuckGo', description: 'duckduckgo.com — Privacy-focused' },
          { value: 'yahoo', label: 'Yahoo', description: 'search.yahoo.com' },
          { value: 'brave', label: 'Brave Search', description: 'search.brave.com — Independent index' },
          { value: 'ecosia', label: 'Ecosia', description: 'ecosia.org — Plants trees with your searches' },
          { value: 'startpage', label: 'Startpage', description: 'startpage.com — Anonymous Google results' },
          { value: 'custom', label: 'Custom', description: 'Use your own search URL' }
        ]}
      />
      {settings.searchEngine === 'custom' && (
        <div className="settings-custom-search" style={{ marginTop: '16px' }}>
          <label className="settings-input-label">Custom Search URL</label>
          <input
            type="text"
            className="settings-input"
            value={settings.customSearchUrl}
            onChange={(e) => updateSetting('customSearchUrl', e.target.value)}
            placeholder="https://example.com/search?q=%s"
          />
          <span className="settings-input-hint">Use %s where the search query should go</span>
        </div>
      )}
    </SettingsSection>
  );

  const renderStartupSection = () => (
    <>
    <SettingsSection title="On Startup" description="Choose what happens when you open Enuros.">
      <RadioGroup
        name="onStartup"
        value={settings.onStartup}
        onChange={(val) => updateSetting('onStartup', val)}
        options={[
          { value: 'newTab', label: 'Open the New Tab page', description: 'Start fresh with the Enuros home page' },
          { value: 'continue', label: 'Continue where you left off', description: 'Reopen all tabs from your last session' },
          { value: 'specific', label: 'Open a specific page or set of pages', description: 'Always start with your chosen pages' }
        ]}
      />
      {settings.onStartup === 'specific' && (
        <div className="settings-startup-pages" style={{ marginTop: '16px' }}>
          {(settings.startupPages || []).map((url, i) => (
            <div key={i} className="settings-startup-page-row">
              <input
                type="text"
                className="settings-input"
                value={url}
                onChange={(e) => {
                  const pages = [...(settings.startupPages || [])];
                  pages[i] = e.target.value;
                  updateSetting('startupPages', pages);
                }}
                placeholder="https://example.com"
              />
              <button
                className="settings-btn-icon"
                onClick={() => {
                  const pages = (settings.startupPages || []).filter((_, idx) => idx !== i);
                  updateSetting('startupPages', pages);
                }}
              >
                <SettingsIcon name="x" size={16} />
              </button>
            </div>
          ))}
          <button
            className="settings-btn settings-btn-outline"
            onClick={() => updateSetting('startupPages', [...(settings.startupPages || []), ''])}
            style={{ marginTop: '8px' }}
          >
            Add a new page
          </button>
        </div>
      )}
    </SettingsSection>
    <SettingsSection title="Default Browser" description="Make Enuros your default browser for opening web links.">
      <SettingsRow label="Default Browser Status" description={isDefaultBrowser ? "Enuros is your default browser." : "Enuros is not your default browser."} noBorder>
        {!isDefaultBrowser ? (
          <button className="settings-btn settings-btn-primary" onClick={handleMakeDefault}>
            Make Default
          </button>
        ) : (
          <div style={{ color: 'var(--success-color, #10b981)', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem', fontWeight: '500' }}>
            <SettingsIcon name="check" size={16} /> Default
          </div>
        )}
      </SettingsRow>
    </SettingsSection>
    </>
  );

  const renderAppearanceSection = () => (
    <>
      <SettingsSection title="Theme" description="Choose your preferred color scheme.">
        <div className="settings-theme-grid">
          {[
            { value: 'dark', label: 'Dark', icon: '🌙' },
            { value: 'light', label: 'Light', icon: '☀️' },
            { value: 'system', label: 'System', icon: '🖥️' }
          ].map(theme => (
            <button
              key={theme.value}
              className={`settings-theme-card ${settings.appearance.theme === theme.value ? 'selected' : ''}`}
              onClick={() => updateSetting('appearance.theme', theme.value)}
            >
              <span className="settings-theme-icon">{theme.icon}</span>
              <span className="settings-theme-label">{theme.label}</span>
              {settings.appearance.theme === theme.value && (
                <span className="settings-theme-check"><SettingsIcon name="check" size={14} /></span>
              )}
            </button>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection title="Accent Color" description="Customize the primary color used throughout the browser.">
        <div className="settings-accent-grid">
          {ACCENT_PRESETS.map(color => (
            <button
              key={color}
              className={`settings-accent-dot ${settings.appearance.accentColor === color ? 'selected' : ''}`}
              style={{ background: color }}
              onClick={() => updateSetting('appearance.accentColor', color)}
              title={color}
            >
              {settings.appearance.accentColor === color && <SettingsIcon name="check" size={12} />}
            </button>
          ))}
          <div className="settings-accent-custom">
            <input
              type="color"
              value={settings.appearance.accentColor}
              onChange={(e) => updateSetting('appearance.accentColor', e.target.value)}
              className="settings-color-picker"
              title="Pick custom color"
            />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title="Font & Zoom">
        <SettingsRow label="Font Size" description="Affects UI text size throughout the browser.">
          <SelectDropdown
            value={settings.appearance.fontSize}
            onChange={(val) => updateSetting('appearance.fontSize', val)}
            options={[
              { value: 'small', label: 'Small' },
              { value: 'medium', label: 'Medium (Default)' },
              { value: 'large', label: 'Large' }
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Default Page Zoom" description={`Currently: ${settings.appearance.defaultZoom}%`}>
          <div className="settings-zoom-control">
            <button className="settings-btn-icon" onClick={() => updateSetting('appearance.defaultZoom', Math.max(50, settings.appearance.defaultZoom - 10))}>−</button>
            <span className="settings-zoom-value">{settings.appearance.defaultZoom}%</span>
            <button className="settings-btn-icon" onClick={() => updateSetting('appearance.defaultZoom', Math.min(200, settings.appearance.defaultZoom + 10))}>+</button>
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Toolbar">
        <SettingsRow label="Show Bookmarks Bar" description="Display your bookmarks below the URL bar.">
          <Toggle checked={settings.appearance.showBookmarksBar} onChange={(val) => updateSetting('appearance.showBookmarksBar', val)} />
        </SettingsRow>
        <SettingsRow label="Show Home Button" description="Display a home button in the toolbar." noBorder>
          <Toggle checked={settings.appearance.showHomeButton} onChange={(val) => updateSetting('appearance.showHomeButton', val)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Browser Boosts & Tweaks">
        <SettingsRow label="Glassmorphism UI" description="Enable heavy acrylic and blur effects across the browser interface.">
          <Toggle checked={settings.appearance.glassmorphism} onChange={(val) => updateSetting('appearance.glassmorphism', val)} />
        </SettingsRow>
        <SettingsRow label="Gaming Mode" description="Limit browser CPU/RAM usage when full-screen games are detected.">
          <Toggle checked={settings.appearance.gamingMode} onChange={(val) => updateSetting('appearance.gamingMode', val)} />
        </SettingsRow>
        <SettingsRow label="Custom New Tab Background" description="Upload an image or video for the New Tab page." noBorder>
          <button className="settings-btn settings-btn-outline" onClick={() => showToast('Background uploader coming soon!')}>
            Choose File
          </button>
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderPrivacySection = () => (
    <>
      <SettingsSection title="Advanced Shields">
        <SettingsRow label="Ad & Tracker Blocking Level">
          <SelectDropdown
            value={settings.privacy.blockingLevel}
            onChange={(val) => updateSetting('privacy.blockingLevel', val)}
            options={[
              { value: 'standard', label: 'Standard (Recommended)' },
              { value: 'strict', label: 'Strict (May break sites)' },
              { value: 'aggressive', label: 'Aggressive (Maximum privacy)' }
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Fingerprinting Protection" description="Randomize your canvas and audio signatures to prevent device fingerprinting.">
          <Toggle checked={settings.privacy.fingerprintProtection} onChange={(val) => updateSetting('privacy.fingerprintProtection', val)} />
        </SettingsRow>
        <SettingsRow label="WebRTC IP Leak Protection" description="Prevent local IP addresses from leaking through WebRTC connections.">
          <Toggle checked={settings.privacy.webrtcProtection} onChange={(val) => updateSetting('privacy.webrtcProtection', val)} />
        </SettingsRow>
        <SettingsRow label="Block Social Media Trackers" description="Automatically block Facebook, Twitter, and LinkedIn embedded trackers." noBorder>
          <Toggle checked={settings.privacy.socialMediaBlocking} onChange={(val) => updateSetting('privacy.socialMediaBlocking', val)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Browsing Safety">
        <SettingsRow label="Safe Browsing" description="Protects you from dangerous sites and downloads.">
          <Toggle checked={settings.privacy.safeBrowsing} onChange={(val) => updateSetting('privacy.safeBrowsing', val)} />
        </SettingsRow>
        <SettingsRow label="HTTPS-Only Mode" description="Always try to connect using a secure (HTTPS) connection.">
          <Toggle checked={settings.privacy.httpsOnly} onChange={(val) => updateSetting('privacy.httpsOnly', val)} />
        </SettingsRow>
        <SettingsRow label="Send 'Do Not Track'" description="Ask websites not to track your browsing activity." noBorder>
          <Toggle checked={settings.privacy.doNotTrack} onChange={(val) => updateSetting('privacy.doNotTrack', val)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Cookies">
        <SettingsRow label="Block Third-Party Cookies" description="Prevent cross-site tracking cookies." noBorder>
          <Toggle checked={settings.privacy.blockThirdPartyCookies} onChange={(val) => updateSetting('privacy.blockThirdPartyCookies', val)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Clear Browsing Data">
        <div className="settings-clear-data-btns">
          <button className="settings-btn settings-btn-danger" onClick={() => showToast('Browsing data cleared!')}>
            <SettingsIcon name="trash" size={16} />
            Clear All Browsing Data
          </button>
          <button className="settings-btn settings-btn-outline" onClick={() => showToast('Cookies cleared!')}>
            Clear Cookies & Site Data
          </button>
          <button className="settings-btn settings-btn-outline" onClick={() => showToast('Cache cleared!')}>
            Clear Cached Files
          </button>
        </div>
      </SettingsSection>
    </>
  );

  const renderPasswordsSection = () => (
    <>
      <SettingsSection title="Password Manager" description="Enuros can save and fill in passwords for you.">
        <SettingsRow label="Offer to Save Passwords" description="When you sign in to a site, offer to save the password.">
          <Toggle checked={settings.passwords.savePasswords} onChange={(val) => updateSetting('passwords.savePasswords', val)} />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Autofill">
        <SettingsRow label="Addresses and More" description="Save and fill addresses, phone numbers, and email addresses.">
          <Toggle checked={settings.passwords.autofillAddresses} onChange={(val) => updateSetting('passwords.autofillAddresses', val)} />
        </SettingsRow>
        <SettingsRow label="Payment Methods" description="Save and fill credit cards and other payment methods." noBorder>
          <Toggle checked={settings.passwords.autofillPayments} onChange={(val) => updateSetting('passwords.autofillPayments', val)} />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderDownloadsSection = () => (
    <SettingsSection title="Downloads" description="Configure how and where files are downloaded.">
      <SettingsRow label="Download Location" description={settings.downloads.downloadPath || 'Default system downloads folder'}>
        <button className="settings-btn settings-btn-outline" onClick={() => showToast('Folder picker coming soon!')}>
          Change
        </button>
      </SettingsRow>
      <SettingsRow label="Ask Before Downloading" description="Ask where to save each file before downloading." noBorder>
        <Toggle checked={settings.downloads.askBeforeDownload} onChange={(val) => updateSetting('downloads.askBeforeDownload', val)} />
      </SettingsRow>
    </SettingsSection>
  );

  const renderLanguagesSection = () => (
    <>
      <SettingsSection title="Language" description="Choose the display language for the browser interface.">
        <SettingsRow label="Browser Language">
          <SelectDropdown
            value={settings.languages.language}
            onChange={(val) => updateSetting('languages.language', val)}
            options={LANGUAGE_OPTIONS.map(l => ({ value: l.code, label: l.name }))}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Spell Check">
        <SettingsRow label="Enable Spell Check" description="Check spelling as you type in text fields." noBorder>
          <Toggle checked={settings.languages.spellCheck} onChange={(val) => updateSetting('languages.spellCheck', val)} />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderAccessibilitySection = () => (
    <>
      <SettingsSection title="Display" description="Adjust display settings for better readability.">
        <SettingsRow label="Font Scaling" description={`Scale: ${(settings.accessibility.fontScaling * 100).toFixed(0)}%`}>
          <div className="settings-slider-container">
            <input
              type="range"
              min="0.8"
              max="1.5"
              step="0.05"
              value={settings.accessibility.fontScaling}
              onChange={(e) => updateSetting('accessibility.fontScaling', parseFloat(e.target.value))}
              className="settings-slider"
            />
          </div>
        </SettingsRow>
        <SettingsRow label="High Contrast" description="Increase contrast for better visibility.">
          <Toggle checked={settings.accessibility.highContrast} onChange={(val) => updateSetting('accessibility.highContrast', val)} />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Navigation">
        <SettingsRow label="Caret Browsing" description="Navigate web pages using a text cursor." noBorder>
          <Toggle checked={settings.accessibility.caretBrowsing} onChange={(val) => updateSetting('accessibility.caretBrowsing', val)} />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderPerformanceSection = () => (
    <SettingsSection title="Performance" description="Optimize browser performance and resource usage.">
      <SettingsRow label="Hardware Acceleration" description="Use your GPU for better performance. Restart required.">
        <Toggle checked={settings.performance.hardwareAcceleration} onChange={(val) => updateSetting('performance.hardwareAcceleration', val)} />
      </SettingsRow>
      <SettingsRow label="Memory Saver" description="Free up memory from inactive tabs.">
        <Toggle checked={settings.performance.memorySaver} onChange={(val) => updateSetting('performance.memorySaver', val)} />
      </SettingsRow>
      <SettingsRow label="Preload Pages" description="Preload pages for faster browsing." noBorder>
        <Toggle checked={settings.performance.preloadPages} onChange={(val) => updateSetting('performance.preloadPages', val)} />
      </SettingsRow>
    </SettingsSection>
  );

  const renderNotificationsSection = () => (
    <SettingsSection title="Notifications" description="Control which sites can send you notifications.">
      <SettingsRow label="Allow Notifications" description="Enable websites to send you push notifications." noBorder>
        <Toggle checked={settings.notifications.enabled} onChange={(val) => updateSetting('notifications.enabled', val)} />
      </SettingsRow>
    </SettingsSection>
  );

  const renderAISection = () => (
    <>
      <SettingsSection title="AI Configuration" description="Configure the AI assistant that powers your browsing experience.">

        <SettingsRow label="Default AI Model" noBorder>
          <SelectDropdown
            value={settings.ai.defaultModel}
            onChange={(val) => updateSetting('ai.defaultModel', val)}
            options={[
              { value: 'llama-3.2-90b-vision-preview', label: 'Llama 3.2 90B Vision' },
              { value: 'llama-3.2-11b-vision-preview', label: 'Llama 3.2 11B Vision' },
              { value: 'llama-3.1-70b-versatile', label: 'Llama 3.1 70B' },
              { value: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B' },
              { value: 'gemma2-9b-it', label: 'Gemma 2 9B' }
            ]}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Ultimate AI Capabilities">
        <SettingsRow label="Auto-Summarize Articles" description="Automatically summarize long articles when entering Reader Mode.">
          <Toggle checked={settings.ai.autoSummarize} onChange={(val) => updateSetting('ai.autoSummarize', val)} />
        </SettingsRow>
        <SettingsRow label="AI Form Autofill" description="Let AI read and suggest autofill data for complex web forms.">
          <Toggle checked={settings.ai.aiFormAutofill} onChange={(val) => updateSetting('ai.aiFormAutofill', val)} />
        </SettingsRow>
        <SettingsRow label="Agent Persona" description="How should the AI assistant talk to you?" noBorder>
          <SelectDropdown
            value={settings.ai.agentPersona}
            onChange={(val) => updateSetting('ai.agentPersona', val)}
            options={[
              { value: 'helpful', label: 'Helpful & Professional' },
              { value: 'concise', label: 'Extremely Concise' },
              { value: 'academic', label: 'Academic & Detailed' },
              { value: 'sarcastic', label: 'Sarcastic & Witty' },
              { value: 'pirate', label: 'Pirate' }
            ]}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Local LLM Integration">
        <SettingsRow label="Enable Local LLM" description="Use a local model (Ollama, LM Studio) instead of cloud APIs.">
          <Toggle checked={settings.ai.localLlmEnabled} onChange={(val) => updateSetting('ai.localLlmEnabled', val)} />
        </SettingsRow>
        {settings.ai.localLlmEnabled && (
          <SettingsRow label="Local API Endpoint" description="Default is Ollama (http://localhost:11434)" noBorder>
            <input
              type="text"
              className="settings-input"
              value={settings.ai.localLlmUrl}
              onChange={(e) => updateSetting('ai.localLlmUrl', e.target.value)}
              placeholder="http://localhost:11434"
              style={{ width: '260px' }}
            />
          </SettingsRow>
        )}
      </SettingsSection>
    </>
  );

  const renderSyncSection = () => (
    <>
      <SettingsSection title="Cloud Sync" description="Sync your tabs and bookmarks across devices using a sync key.">
        <SettingsRow label="Sync Key" description="Share this key to sync across devices.">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <code className="settings-sync-code">{syncKey}</code>
            <button className="settings-btn-icon" onClick={() => { navigator.clipboard.writeText(syncKey); showToast('Sync key copied!'); }} title="Copy">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
            </button>
          </div>
        </SettingsRow>
        <SettingsRow label="Change Sync Key" description="Enter a key from another device to sync with it." noBorder>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              type="text"
              className="settings-input"
              defaultValue={syncKey}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target.value.trim()) {
                  const newKey = e.target.value.trim();
                  localStorage.setItem('aimy_sync_key', newKey);
                  if (onUpdateSyncKey) onUpdateSyncKey(newKey);
                  showToast('Sync key updated! Reloading...');
                  setTimeout(() => window.location.reload(), 1000);
                }
              }}
              placeholder="Enter sync key..."
              style={{ width: '200px' }}
            />
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Import & Export" description="Backup or transfer your browser settings.">
        <div className="settings-import-export-btns">
          <button className="settings-btn settings-btn-outline" onClick={handleExport}>
            <SettingsIcon name="download" size={16} />
            Export Settings
          </button>
          <button className="settings-btn settings-btn-outline" onClick={() => setShowImport(!showImport)}>
            <SettingsIcon name="upload" size={16} />
            Import Settings
          </button>
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileImport} style={{ display: 'none' }} />
          <button className="settings-btn settings-btn-outline" onClick={() => fileInputRef.current?.click()}>
            Import from File
          </button>
        </div>
        {showImport && (
          <div style={{ marginTop: '16px' }}>
            <textarea
              className="settings-textarea"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste JSON settings here..."
              rows={6}
            />
            <button className="settings-btn settings-btn-primary" onClick={handleImport} style={{ marginTop: '8px' }}>
              Apply Import
            </button>
          </div>
        )}
      </SettingsSection>

      <SettingsSection title="Reset">
        {!showResetConfirm ? (
          <button className="settings-btn settings-btn-danger" onClick={() => setShowResetConfirm(true)}>
            <SettingsIcon name="trash" size={16} />
            Reset All Settings to Defaults
          </button>
        ) : (
          <div className="settings-reset-confirm">
            <p style={{ color: '#fca5a5', margin: '0 0 12px 0', fontSize: '0.9rem' }}>
              ⚠️ This will reset ALL settings to their defaults. This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="settings-btn settings-btn-danger" onClick={() => { resetSettings(); setShowResetConfirm(false); showToast('All settings reset!'); }}>
                Yes, Reset Everything
              </button>
              <button className="settings-btn settings-btn-outline" onClick={() => setShowResetConfirm(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </SettingsSection>
    </>
  );
  const renderWorkspacesSection = () => (
    <>
      <SettingsSection title="Tabs & Layout">
        <SettingsRow label="Tab Layout">
          <SelectDropdown
            value={settings.workspaces.tabLayout}
            onChange={(val) => updateSetting('workspaces.tabLayout', val)}
            options={[
              { value: 'top', label: 'Top Horizontal Tabs' },
              { value: 'vertical', label: 'Vertical Sidebar Tabs' }
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Always Open Links in Split View" description="Links clicked in external apps or with Cmd/Ctrl click open side-by-side." noBorder>
          <Toggle checked={settings.workspaces.splitViewDefault} onChange={(val) => updateSetting('workspaces.splitViewDefault', val)} />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Tab Management">
        <SettingsRow label="Tab Sleeping" description="Put inactive tabs to sleep to save memory.">
          <SelectDropdown
            value={settings.workspaces.tabSleeping.toString()}
            onChange={(val) => updateSetting('workspaces.tabSleeping', parseInt(val))}
            options={[
              { value: '0', label: 'Off' },
              { value: '5', label: 'After 5 minutes' },
              { value: '30', label: 'After 30 minutes' },
              { value: '60', label: 'After 1 hour' },
              { value: '720', label: 'After 12 hours' }
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Auto-Archive Tabs" description="Automatically close tabs you haven't looked at in a while." noBorder>
          <SelectDropdown
            value={settings.workspaces.autoArchive.toString()}
            onChange={(val) => updateSetting('workspaces.autoArchive', parseInt(val))}
            options={[
              { value: '0', label: 'Never' },
              { value: '1', label: 'After 24 hours' },
              { value: '7', label: 'After 7 days' },
              { value: '30', label: 'After 30 days' }
            ]}
          />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderShortcutsSection = () => (
    <>
      <SettingsSection title="Mouse Gestures">
        <SettingsRow label="Enable Mouse Gestures" description="Hold right-click and draw shapes to perform actions." noBorder>
          <Toggle checked={settings.shortcuts.mouseGestures} onChange={(val) => updateSetting('shortcuts.mouseGestures', val)} />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Keyboard Shortcuts" description="Customize keyboard combinations for browser actions.">
        <button className="settings-btn settings-btn-outline" style={{ width: '100%' }} onClick={() => showToast('Shortcut mapper coming soon!')}>
          Open Shortcut Mapper
        </button>
      </SettingsSection>
    </>
  );

  const renderNetworkSection = () => (
    <>
      <SettingsSection title="Privacy & DNS">
        <SettingsRow label="Secure DNS (DoH)" description="Encrypt your DNS requests for enhanced privacy." noBorder>
          <SelectDropdown
            value={settings.network.dohProvider}
            onChange={(val) => updateSetting('network.dohProvider', val)}
            options={[
              { value: 'off', label: 'Off (Use OS Default)' },
              { value: 'cloudflare', label: 'Cloudflare (1.1.1.1)' },
              { value: 'nextdns', label: 'NextDNS' },
              { value: 'google', label: 'Google Public DNS' }
            ]}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Advanced">
        <SettingsRow label="Proxy Setup">
          <SelectDropdown
            value={settings.network.proxyMode}
            onChange={(val) => updateSetting('network.proxyMode', val)}
            options={[
              { value: 'system', label: 'Use System Proxy' },
              { value: 'direct', label: 'Direct Connection (No Proxy)' },
              { value: 'custom', label: 'Custom Configuration' }
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Custom User Agent" description="Spoof your browser identity to websites." noBorder>
          <input
            type="text"
            className="settings-input"
            value={settings.network.customUserAgent}
            onChange={(e) => updateSetting('network.customUserAgent', e.target.value)}
            placeholder="Default (Enuros)"
          />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderMediaSection = () => (
    <>
      <SettingsSection title="Playback">
        <SettingsRow label="Autoplay Policy" description="Control if websites can automatically play media.">
          <SelectDropdown
            value={settings.media.autoplayPolicy}
            onChange={(val) => updateSetting('media.autoplayPolicy', val)}
            options={[
              { value: 'allow', label: 'Allow All' },
              { value: 'block-audio', label: 'Block Audio Only (Muted playback allowed)' },
              { value: 'block-all', label: 'Block All Autoplay' }
            ]}
          />
        </SettingsRow>
        <SettingsRow label="Auto Picture-in-Picture" description="Automatically enter PiP mode when switching tabs during video playback.">
          <Toggle checked={settings.media.autoPiP} onChange={(val) => updateSetting('media.autoPiP', val)} />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Appearance">
        <SettingsRow label="Force Dark Mode" description="Automatically invert light websites to dark mode (may break some visuals)." noBorder>
          <Toggle checked={settings.media.forceDarkMode} onChange={(val) => updateSetting('media.forceDarkMode', val)} />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const renderExtensionsSection = () => (
    <SettingsSection title="Extensions" description="Manage your installed Chrome extensions.">
      <div className="settings-import-export-btns" style={{ marginBottom: '16px' }}>
        <button className="settings-btn settings-btn-primary" onClick={async () => {
          try {
            const { ipcRenderer } = window.require('electron');
            const result = await ipcRenderer.invoke('select-extension-folder');
            if (!result.canceled && result.filePaths.length > 0) {
              const extPath = result.filePaths[0];
              const loadResult = await ipcRenderer.invoke('load-extension', extPath);
              if (loadResult.success) {
                const newExt = {
                  id: loadResult.id,
                  name: loadResult.name,
                  path: extPath,
                  enabled: true
                };
                const existing = [...(settings.extensions || [])];
                const existingIndex = existing.findIndex(e => e.path === extPath);
                if (existingIndex !== -1) {
                  existing[existingIndex] = newExt;
                } else {
                  existing.push(newExt);
                }
                updateSetting('extensions', existing);
                showToast(`Extension loaded: ${loadResult.name}`);
              } else {
                showToast(`Failed: ${loadResult.error}`);
              }
            }
          } catch (err) {}
        }}>
          <SettingsIcon name="upload" size={16} />
          Load Unpacked Extension
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {(settings.extensions || []).length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontStyle: 'italic' }}>
            No extensions installed. Click "Load Unpacked Extension" to select a folder containing an unpacked Chrome extension (manifest.json).
          </div>
        ) : (
          (settings.extensions || []).map((ext, i) => (
            <div key={i} className="settings-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="settings-row-info">
                <span className="settings-row-label">{ext.name || 'Unknown Extension'}</span>
                <span className="settings-row-desc" style={{ fontSize: '0.8rem', wordBreak: 'break-all' }}>{ext.path}</span>
              </div>
              <div className="settings-row-control" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <Toggle 
                  checked={ext.enabled} 
                  onChange={async (val) => {
                    try {
                      const { ipcRenderer } = window.require('electron');
                      if (val) {
                        await ipcRenderer.invoke('load-extension', ext.path);
                      } else {
                        await ipcRenderer.invoke('remove-extension', ext.id);
                      }
                      const updated = [...settings.extensions];
                      updated[i].enabled = val;
                      updateSetting('extensions', updated);
                    } catch(err) {
                      showToast('Error toggling extension');
                    }
                  }} 
                />
                <button 
                  className="settings-btn-icon" 
                  title="Remove Extension"
                  onClick={async () => {
                    try {
                      const { ipcRenderer } = window.require('electron');
                      if (ext.enabled) {
                        await ipcRenderer.invoke('remove-extension', ext.id);
                      }
                      const updated = settings.extensions.filter((_, idx) => idx !== i);
                      updateSetting('extensions', updated);
                      showToast('Extension removed');
                    } catch(err) {}
                  }}
                >
                  <SettingsIcon name="trash" size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </SettingsSection>
  );

  const renderAboutSection = () => (
    <>
      <SettingsSection>
        <div className="settings-about-header">
          <div className="settings-about-logo">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: 'var(--accent-color)' }}>
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="2" y1="12" x2="22" y2="12"></line>
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
            </svg>
          </div>
          <div className="settings-about-info">
            <h2 style={{ margin: '0', fontSize: '1.5rem', fontWeight: '700', color: '#fff' }}>Enuros</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>AI-Powered Browser with Live Stream</p>
            <span className="settings-version-badge">Version 1.0.0</span>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title="Details">
        <SettingsRow label="Version" noBorder>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>1.0.0 (Stable)</span>
        </SettingsRow>
        <SettingsRow label="Engine">
          <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Chromium (Electron)</span>
        </SettingsRow>
        <SettingsRow label="AI Backend">
          <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Groq Llama 3.2 Vision</span>
        </SettingsRow>
        <SettingsRow label="Platform">
          <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>{navigator.platform}</span>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Links">
        <div className="settings-about-links">
          <button className="settings-btn settings-btn-outline" onClick={() => showToast('Opening...')}>
            <SettingsIcon name="external" size={16} />
            Privacy Policy
          </button>
          <button className="settings-btn settings-btn-outline" onClick={() => showToast('Opening...')}>
            <SettingsIcon name="external" size={16} />
            Terms of Service
          </button>
          <button className="settings-btn settings-btn-outline" onClick={() => showToast('Opening...')}>
            <SettingsIcon name="external" size={16} />
            Open Source Licenses
          </button>
        </div>
      </SettingsSection>
    </>
  );

  const renderContent = () => {
    switch (activeCategory) {
      case 'profile': return renderProfileSection();
      case 'search': return renderSearchSection();
      case 'startup': return renderStartupSection();
      case 'appearance': return renderAppearanceSection();
      case 'workspaces': return renderWorkspacesSection();
      case 'privacy': return renderPrivacySection();
      case 'passwords': return renderPasswordsSection();
      case 'downloads': return renderDownloadsSection();
      case 'languages': return renderLanguagesSection();
      case 'accessibility': return renderAccessibilitySection();
      case 'performance': return renderPerformanceSection();
      case 'media': return renderMediaSection();
      case 'shortcuts': return renderShortcutsSection();
      case 'network': return renderNetworkSection();
      case 'notifications': return renderNotificationsSection();
      case 'ai': return renderAISection();
      case 'sync': return renderSyncSection();
      case 'extensions': return renderExtensionsSection();
      case 'about': return renderAboutSection();
      default: return renderProfileSection();
    }
  };

  return (
    <div className="settings-page">
      {/* Settings Sidebar */}
      <div className="settings-sidebar">
        <div className="settings-sidebar-header">
          <h1 className="settings-title">Settings</h1>
          <button className="settings-close-btn" onClick={onClose} title="Close Settings">
            <SettingsIcon name="x" size={20} />
          </button>
        </div>

        <div className="settings-search-box">
          <SettingsIcon name="search" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search settings..."
          />
          {searchQuery && (
            <button className="settings-search-clear" onClick={() => setSearchQuery('')}>
              <SettingsIcon name="x" size={14} />
            </button>
          )}
        </div>

        <nav className="settings-nav">
          {filteredCategories.map(cat => (
            <button
              key={cat.id}
              className={`settings-nav-item ${activeCategory === cat.id ? 'active' : ''}`}
              onClick={() => handleCategoryClick(cat.id)}
            >
              <SettingsIcon name={cat.icon} size={18} />
              <span>{cat.label}</span>
              <SettingsIcon name="chevron-right" size={14} />
            </button>
          ))}
        </nav>
      </div>

      {/* Settings Content */}
      <div className="settings-content" ref={contentRef}>
        <div className="settings-content-inner">
          <h2 className="settings-content-title">
            {SETTINGS_CATEGORIES.find(c => c.id === activeCategory)?.label || 'Settings'}
          </h2>
          {renderContent()}
        </div>
      </div>

      {/* Toast notification */}
      {toastMessage && (
        <div className="settings-toast">
          <SettingsIcon name="check" size={16} />
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default Settings;
