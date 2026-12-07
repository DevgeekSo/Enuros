import { useState, useEffect } from 'react';

const INTEGRATION_DEFS = [
  {
    id: 'groq',
    name: 'Groq Cloud',
    icon: '⚡',
    category: 'AI Provider',
    description: 'Ultra-fast Llama 3.2 Vision and text inference engine.',
    keyName: 'aimy_groq_api_key',
    placeholder: 'gsk_...'
  },
  {
    id: 'openai',
    name: 'OpenAI GPT-4o',
    icon: '🤖',
    category: 'AI Provider',
    description: 'Direct GPT-4o and o1 reasoning model connection.',
    keyName: 'aimy_openai_api_key',
    placeholder: 'sk-proj-...'
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    icon: '🧠',
    category: 'AI Provider',
    description: 'Claude 3.5 Sonnet advanced code and vision capabilities.',
    keyName: 'aimy_anthropic_api_key',
    placeholder: 'sk-ant-...'
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    icon: '✨',
    category: 'AI Provider',
    description: 'Gemini 1.5 Pro multimodal and huge context window support.',
    keyName: 'aimy_gemini_api_key',
    placeholder: 'AIzaSy...'
  },
  {
    id: 'webhook',
    name: 'Webhooks & Discord',
    icon: '🔔',
    category: 'Alerts',
    description: 'Send autonomous task notifications and completed briefs.',
    keyName: 'aimy_webhook_url',
    placeholder: 'https://discord.com/api/webhooks/...'
  }
];

function MobileIntegrationsPanel({ onClose }) {
  const [keys, setKeys] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [tempValue, setTempValue] = useState('');
  const [showSavedToast, setShowSavedToast] = useState(false);

  useEffect(() => {
    const loaded = {};
    INTEGRATION_DEFS.forEach(item => {
      loaded[item.id] = localStorage.getItem(item.keyName) || '';
    });
    setKeys(loaded);
  }, []);

  const handleStartEdit = (item) => {
    setEditingId(item.id);
    setTempValue(keys[item.id] || '');
  };

  const handleSave = (item) => {
    localStorage.setItem(item.keyName, tempValue.trim());
    setKeys(prev => ({ ...prev, [item.id]: tempValue.trim() }));
    setEditingId(null);
    setShowSavedToast(true);
    setTimeout(() => setShowSavedToast(false), 2000);
  };

  const handleRemove = (item) => {
    localStorage.removeItem(item.keyName);
    setKeys(prev => ({ ...prev, [item.id]: '' }));
    setEditingId(null);
  };

  const connectedCount = Object.values(keys).filter(Boolean).length;

  return (
    <div className="mobile-integrations-view">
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
            <h2>Integrations & Keys</h2>
            <span className="mobile-panel-sub">{connectedCount} of {INTEGRATION_DEFS.length} Connected</span>
          </div>
        </div>
      </div>

      {showSavedToast && (
        <div className="mobile-toast-notification">
          <span>✓ Integration key saved successfully</span>
        </div>
      )}

      {/* Info card */}
      <div className="mobile-integrations-banner">
        <p>Connect your own API keys for unlimited AI browsing, or rely on the default Aimy Cloud server bridge.</p>
      </div>

      {/* Integrations List */}
      <div className="mobile-integrations-list">
        {INTEGRATION_DEFS.map((item) => {
          const isConfigured = !!keys[item.id];
          const isEditing = editingId === item.id;

          return (
            <div key={item.id} className={`mobile-integ-card ${isConfigured ? 'connected' : ''}`}>
              <div className="integ-card-head">
                <div className="integ-icon">{item.icon}</div>
                <div className="integ-meta">
                  <h4>{item.name}</h4>
                  <span className="integ-category">{item.category}</span>
                </div>
                <span className={`integ-status-pill ${isConfigured ? 'connected' : 'inactive'}`}>
                  {isConfigured ? 'Connected' : 'Not Set'}
                </span>
              </div>

              <p className="integ-desc">{item.description}</p>

              {isEditing ? (
                <div className="integ-edit-box">
                  <input
                    type="password"
                    placeholder={item.placeholder}
                    value={tempValue}
                    onChange={(e) => setTempValue(e.target.value)}
                    autoFocus
                  />
                  <div className="integ-edit-actions">
                    <button className="btn-save-key" onClick={() => handleSave(item)}>Save Key</button>
                    {isConfigured && (
                      <button className="btn-remove-key" onClick={() => handleRemove(item)}>Remove</button>
                    )}
                    <button className="btn-cancel-key" onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="integ-bottom-row">
                  <span className="integ-masked-key">
                    {isConfigured ? '••••••••••••••••' : 'No API key configured'}
                  </span>
                  <button className="btn-configure-integ" onClick={() => handleStartEdit(item)}>
                    {isConfigured ? 'Edit' : 'Connect'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default MobileIntegrationsPanel;
