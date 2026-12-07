import { useState, useRef, useEffect } from 'react';

const AI_MODELS = [
  { id: 'llama-3.2-vision', name: 'Llama 3.2 Vision (Groq)', badge: 'Fastest', icon: '⚡' },
  { id: 'claude-3-5-sonnet', name: 'Claude 3.5 Sonnet', badge: 'Smartest', icon: '🧠' },
  { id: 'gpt-4o', name: 'GPT-4o (OpenAI)', badge: 'Omni', icon: '🤖' },
  { id: 'deepseek-r1', name: 'DeepSeek R1', badge: 'Reasoning', icon: '🔬' }
];

function MobileChat({
  messages = [],
  onSend,
  isAgentRunning,
  isAgentPaused,
  onResume,
  onStop,
  onClearChat,
  mode = 'browsing',
  onModeChange,
  messagesEndRef,
  serverUrl,
  selectedModel = 'llama-3.2-vision',
  onModelChange
}) {
  const [input, setInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showModePicker, setShowModePicker] = useState(false);
  const [copiedCodeIdx, setCopiedCodeIdx] = useState(null);
  const [expandedThoughts, setExpandedThoughts] = useState({});

  const inputRef = useRef(null);
  const recognitionRef = useRef(null);

  // Initialize SpeechRecognition if available on Android WebKit
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
          const transcript = Array.from(event.results)
            .map((result) => result[0].transcript)
            .join('');
          setInput(transcript);
        };

        recognition.onerror = () => setIsRecording(false);
        recognition.onend = () => setIsRecording(false);

        recognitionRef.current = recognition;
      } catch {}
    }
  }, []);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      alert('Speech recognition is not supported on this browser/device.');
      return;
    }
    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (err) {
        console.error('Speech recognition error:', err);
      }
    }
  };

  const handleSend = (e) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isAgentRunning) return;
    onSend(trimmed, mode);
    setInput('');
  };

  const handleQuickPrompt = (promptText) => {
    if (isAgentRunning) return;
    onSend(promptText, mode);
  };

  const toggleThought = (idx) => {
    setExpandedThoughts(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleCopyText = (text, idx) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedCodeIdx(idx);
    setTimeout(() => setCopiedCodeIdx(null), 1800);
  };

  const quickPrompts = [
    { icon: '✨', label: 'Summarize today', prompt: 'Summarize the top global technology, AI, and business headlines today.' },
    { icon: '🔍', label: 'Compare laptops', prompt: 'Find the top 3 ultraportable laptops for programming and compare battery life, weight, and price.' },
    { icon: '✈️', label: 'Plan weekend trip', prompt: 'Plan an ideal 2-day weekend travel itinerary with top attractions, food spots, and travel tips.' },
    { icon: '💻', label: 'Write web scraper', prompt: 'Write a modern Python script using Playwright to extract news article titles from a website.' }
  ];

  // Helper to format text with basic markdown (bold, lists, code blocks)
  const renderFormattedText = (rawText, msgIdx) => {
    if (!rawText) return null;

    // Check for code blocks ```...```
    const parts = rawText.split(/(```[\s\S]*?```)/g);

    return parts.map((part, pIdx) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const lines = part.slice(3, -3).trim().split('\n');
        const lang = lines[0].trim().match(/^[a-z0-9_-]+$/i) ? lines[0].trim() : '';
        const codeContent = lang ? lines.slice(1).join('\n') : lines.join('\n');
        const codeKey = `${msgIdx}-${pIdx}`;

        return (
          <div key={pIdx} className="mobile-code-block">
            <div className="mobile-code-header">
              <span className="code-lang">{lang || 'CODE'}</span>
              <button
                className="code-copy-btn"
                onClick={() => handleCopyText(codeContent, codeKey)}
              >
                {copiedCodeIdx === codeKey ? '✓ Copied' : 'Copy'}
              </button>
            </div>
            <pre className="code-pre">
              <code>{codeContent}</code>
            </pre>
          </div>
        );
      }

      // Normal text with bold **word** and newlines
      const lines = part.split('\n');
      return (
        <div key={pIdx} className="formatted-paragraph">
          {lines.map((line, lIdx) => {
            const formattedLine = line.split(/(\*\*.*?\*\*)/g).map((seg, sIdx) => {
              if (seg.startsWith('**') && seg.endsWith('**')) {
                return <strong key={sIdx}>{seg.slice(2, -2)}</strong>;
              }
              return seg;
            });

            return (
              <p key={lIdx} className={line.startsWith('- ') || line.startsWith('• ') ? 'bullet-line' : 'text-line'}>
                {formattedLine}
              </p>
            );
          })}
        </div>
      );
    });
  };

  const currentModelObj = AI_MODELS.find(m => m.id === selectedModel) || AI_MODELS[0];

  return (
    <div className="mobile-chat-container">
      {/* Top chat bar */}
      <div className="mobile-chat-header">
        <div className="mobile-chat-header-title">
          <div className="mobile-ai-avatar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2 2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/>
              <rect x="4" y="8" width="16" height="12" rx="2"/>
              <circle cx="9" cy="13" r="1.5"/>
              <circle cx="15" cy="13" r="1.5"/>
              <line x1="9" y1="17" x2="15" y2="17"/>
            </svg>
          </div>
          <div>
            <h3>Enuros Assistant</h3>
            <span className="mobile-chat-subtitle">
              {isAgentRunning ? '⚡ Running agent...' : isAgentPaused ? '⏸ Waiting for confirmation' : '● Ready to browse & chat'}
            </span>
          </div>
        </div>

        {/* Action Controls right */}
        <div className="mobile-chat-header-actions">
          {/* Mode Pill */}
          <button
            className="mobile-header-pill"
            onClick={() => setShowModePicker(true)}
            title="Change Mode"
          >
            <span>{mode === 'browsing' ? '🌐 Browser' : mode === 'research' ? '🔬 Research' : mode === 'automation' ? '⚡ Auto' : '💬 Chat'}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9"/></svg>
          </button>

          {/* Model Pill */}
          <button
            className="mobile-header-pill model-pill"
            onClick={() => setShowModelPicker(true)}
            title="Select AI Model"
          >
            <span>{currentModelObj.icon} {currentModelObj.badge}</span>
          </button>

          {/* Clear chat button */}
          {messages.length > 0 && (
            <button
              className="mobile-chat-clear-btn"
              onClick={onClearChat}
              title="Clear chat"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="mobile-messages-scroll-area">
        {messages.length === 0 ? (
          <div className="mobile-chat-empty-state">
            <div className="mobile-empty-icon-wrap">
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <h4>Autonomous Web & AI Assistant</h4>
            <p>Give Enuros instructions to browse, search, automate tasks, or explain any web page.</p>

            <div className="mobile-quick-prompts-grid">
              {quickPrompts.map((qp, i) => (
                <button
                  key={i}
                  className="mobile-quick-prompt-btn"
                  onClick={() => handleQuickPrompt(qp.prompt)}
                >
                  <span className="qp-icon">{qp.icon}</span>
                  <span className="qp-label">{qp.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mobile-messages-list">
            {messages.map((msg, index) => {
              const isUser = msg.role === 'user';
              const isStatus = msg.type === 'status';
              const isRunning = msg.type === 'running';
              const isError = msg.type === 'error';
              const isPaused = msg.type === 'paused';
              const textContent = msg.text || msg.content || '';

              if (isStatus) {
                return (
                  <div key={index} className="mobile-msg-status-pill">
                    <span className="status-dot" />
                    <span>{textContent}</span>
                  </div>
                );
              }

              if (isRunning) {
                const isExpanded = !!expandedThoughts[index];
                return (
                  <div key={index} className="mobile-thought-accordion">
                    <button className="thought-header" onClick={() => toggleThought(index)}>
                      <span className="thought-icon">⚙️</span>
                      <span className="thought-title">Agent Action & Reasoning</span>
                      <span className="thought-arrow">{isExpanded ? '▲' : '▼'}</span>
                    </button>
                    {isExpanded && (
                      <div className="thought-body">
                        <pre>{textContent}</pre>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={index} className={`mobile-msg-bubble-wrap ${isUser ? 'user-wrap' : 'ai-wrap'}`}>
                  {!isUser && (
                    <div className="msg-avatar-small">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2 2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/>
                        <rect x="4" y="8" width="16" height="12" rx="2"/>
                      </svg>
                    </div>
                  )}
                  <div className={`mobile-msg-bubble ${isUser ? 'user-msg' : isError ? 'error-msg' : 'ai-msg'}`}>
                    <div className="msg-content-wrapper">
                      {isUser ? (
                        <div className="msg-text">{textContent}</div>
                      ) : (
                        renderFormattedText(textContent, index)
                      )}
                    </div>

                    {!isUser && textContent && (
                      <div className="msg-footer-actions">
                        <button
                          className="msg-copy-btn"
                          onClick={() => handleCopyText(textContent, `msg-${index}`)}
                          title="Copy response"
                        >
                          {copiedCodeIdx === `msg-${index}` ? '✓ Copied' : '📋 Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Agent paused for user input card */}
            {isAgentPaused && (
              <div className="mobile-agent-paused-card">
                <div className="paused-header">
                  <span className="paused-pulse" />
                  <h4>Action Requires Confirmation</h4>
                </div>
                <p>The AI agent paused before executing a sensitive web action. Confirm to proceed.</p>
                <div className="paused-actions">
                  <button className="btn-resume-primary" onClick={onResume}>
                    Proceed & Resume
                  </button>
                </div>
              </div>
            )}

            {/* Thinking / Running indicator */}
            {isAgentRunning && !isAgentPaused && (
              <div className="mobile-agent-thinking-indicator">
                <div className="thinking-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="thinking-text">Enuros is actively browsing & reasoning...</span>
                <button className="stop-agent-btn" onClick={onStop}>Stop</button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input bar */}
      <div className="mobile-chat-input-bar">
        <form onSubmit={handleSend} className="mobile-chat-form">
          <button
            type="button"
            className={`mobile-input-action-btn ${isRecording ? 'recording-active' : ''}`}
            onClick={toggleRecording}
            title={isRecording ? 'Stop voice recording' : 'Voice input'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" y1="19" x2="12" y2="23"/>
              <line x1="8" y1="23" x2="16" y2="23"/>
            </svg>
          </button>

          <input
            ref={inputRef}
            type="text"
            className="mobile-chat-input"
            placeholder={
              isRecording ? 'Listening to voice...' :
              isAgentRunning ? 'Agent is working on browser task...' :
              mode === 'browsing' ? 'Ask AI to browse or automate...' :
              mode === 'research' ? 'Ask a research question...' :
              'Ask Enuros anything...'
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isAgentRunning}
          />

          <button
            type="submit"
            className={`mobile-send-btn ${input.trim() && !isAgentRunning ? 'active' : ''}`}
            disabled={!input.trim() || isAgentRunning}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="22" y1="2" x2="11" y2="13"/>
              <polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </form>
      </div>

      {/* Model Picker Sheet */}
      {showModelPicker && (
        <div className="mobile-modal-overlay" onClick={() => setShowModelPicker(false)}>
          <div className="mobile-bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-handle" />
            <div className="mobile-sheet-header">
              <h3>Select AI Model</h3>
              <button className="mobile-sheet-close" onClick={() => setShowModelPicker(false)}>✕</button>
            </div>
            <div className="model-picker-list">
              {AI_MODELS.map((model) => (
                <button
                  key={model.id}
                  className={`model-picker-item ${selectedModel === model.id ? 'active' : ''}`}
                  onClick={() => {
                    if (onModelChange) onModelChange(model.id);
                    setShowModelPicker(false);
                  }}
                >
                  <span className="model-item-icon">{model.icon}</span>
                  <div className="model-item-info">
                    <strong>{model.name}</strong>
                    <span className="model-item-badge">{model.badge}</span>
                  </div>
                  {selectedModel === model.id && <span className="model-check">✓</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mode Picker Sheet */}
      {showModePicker && (
        <div className="mobile-modal-overlay" onClick={() => setShowModePicker(false)}>
          <div className="mobile-bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-handle" />
            <div className="mobile-sheet-header">
              <h3>Choose Assistant Mode</h3>
              <button className="mobile-sheet-close" onClick={() => setShowModePicker(false)}>✕</button>
            </div>
            <div className="mode-picker-list">
              <button
                className={`mode-picker-card ${mode === 'browsing' ? 'active' : ''}`}
                onClick={() => {
                  if (onModeChange) onModeChange('browsing');
                  setShowModePicker(false);
                }}
              >
                <div className="mode-icon">🌐</div>
                <div className="mode-info">
                  <strong>Autonomous Web Agent</strong>
                  <span>Navigates the browser, clicks, and extracts live data</span>
                </div>
              </button>

              <button
                className={`mode-picker-card ${mode === 'chat' ? 'active' : ''}`}
                onClick={() => {
                  if (onModeChange) onModeChange('chat');
                  setShowModePicker(false);
                }}
              >
                <div className="mode-icon">💬</div>
                <div className="mode-info">
                  <strong>Direct AI Chat</strong>
                  <span>Fast conversational assistant with zero browser latency</span>
                </div>
              </button>

              <button
                className={`mode-picker-card ${mode === 'research' ? 'active' : ''}`}
                onClick={() => {
                  if (onModeChange) onModeChange('research');
                  setShowModePicker(false);
                }}
              >
                <div className="mode-icon">🔬</div>
                <div className="mode-info">
                  <strong>Deep Research</strong>
                  <span>Multi-step search, cross-reference, and detailed brief</span>
                </div>
              </button>

              <button
                className={`mode-picker-card ${mode === 'automation' ? 'active' : ''}`}
                onClick={() => {
                  if (onModeChange) onModeChange('automation');
                  setShowModePicker(false);
                }}
              >
                <div className="mode-icon">⚡</div>
                <div className="mode-info">
                  <strong>Workflow & Automations</strong>
                  <span>Run and schedule repetitive browsing tasks</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MobileChat;
