import { useState, useEffect, useRef } from 'react';
import ToolIcon from './ToolIcon';

/**
 * AgentChat — Clean, native chat interface aligned with Aimy's platform design language.
 */
function AgentChat({
  agent,
  user,
  onBack,
  onRunAgent,
  setCenterView,
  wsRef
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const SERVER_URL = (import.meta.env.VITE_SERVER_URL || 'http://localhost:5000').replace(/^ws/, 'http');

  useEffect(() => {
    if (agent?.id && user?.id) {
      loadHistory();
    } else {
      setIsLoadingHistory(false);
    }
  }, [agent?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const res = await fetch(`${SERVER_URL}/api/agents/${agent.id}/messages?user_id=${user.id}&limit=100`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.map(m => ({
          id: m.id,
          role: m.role,
          content: m.content,
          metadata: m.metadata,
          created_at: m.created_at
        })));
      }
    } catch (e) {
      console.warn('Failed to load agent chat history:', e);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const sendMessage = async (overrideText = null) => {
    const text = (overrideText !== null ? overrideText : input).trim();
    if (!text || isThinking) return;

    const userMsg = { role: 'user', content: text, created_at: new Date().toISOString() };
    setMessages(prev => [...prev.filter(m => m.role !== 'system'), userMsg]);
    if (overrideText === null) setInput('');
    setIsThinking(true);

    try {
      const historyToSend = messages
        .filter(m => m.role !== 'system')
        .slice(-20);

      const res = await fetch(`${SERVER_URL}/api/agents/${agent.id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id || 'default_user',
          message: text,
          history: historyToSend
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Server returned status ${res.status}`);
      }

      const data = await res.json();

      const agentMsg = {
        role: 'agent',
        content: data.response || 'Task completed.',
        metadata: { actions: data.actions },
        created_at: new Date().toISOString()
      };
      setMessages(prev => [...prev, agentMsg]);
    } catch (error) {
      setMessages(prev => [...prev, {
        role: 'system',
        content: error.message || 'Failed to get agent response',
        failedPrompt: text,
        created_at: new Date().toISOString()
      }]);
    } finally {
      setIsThinking(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Clean Markdown Parser
  const renderContent = (content) => {
    if (!content) return '';

    let html = content;

    // Tables
    const tableRegex = /((?:\|[^\n]+\|\r?\n)+)/g;
    html = html.replace(tableRegex, (match) => {
      const lines = match.trim().split(/\r?\n/).filter(l => l.trim().startsWith('|'));
      if (lines.length < 2) return match;

      let tableHtml = '<div class="agent-table-wrapper"><table class="agent-markdown-table">';
      let isHeader = true;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.includes('---')) {
          isHeader = false;
          continue;
        }
        const cells = line.split('|').slice(1, -1);
        tableHtml += '<tr>';
        cells.forEach(cell => {
          const tag = isHeader ? 'th' : 'td';
          tableHtml += `<${tag}>${cell.trim()}</${tag}>`;
        });
        tableHtml += '</tr>';
      }
      tableHtml += '</table></div>';
      return tableHtml;
    });

    // Links: [Text](url)
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="agent-link">$1 <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display:inline-block;vertical-align:middle;margin-left:2px"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg></a>');

    // Headers
    html = html.replace(/^### (.*$)/gim, '<h4 class="agent-msg-h4">$1</h4>');
    html = html.replace(/^## (.*$)/gim, '<h3 class="agent-msg-h3">$1</h3>');
    html = html.replace(/^# (.*$)/gim, '<h2 class="agent-msg-h2">$1</h2>');

    // Code blocks & inline code
    html = html.replace(/```([a-z]*)([\s\S]*?)```/g, '<pre class="agent-code-block"><code>$2</code></pre>');
    html = html.replace(/`([^`]+)`/g, '<code class="agent-inline-code">$1</code>');

    // Bold & Italics
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // Unordered lists
    html = html.replace(/^\s*[-*]\s+(.*$)/gim, '<li class="agent-list-item">$1</li>');

    // Newlines
    html = html.replace(/\n/g, '<br/>');

    return html;
  };

  const integrationsList = agent?.integration_ids?.length > 0
    ? agent.integration_ids
    : ['youtube'];

  return (
    <div className="agent-chat-wrapper platform-style">
      {/* Clean Native Header */}
      <div className="agent-chat-header-bar platform">
        <div className="agent-chat-header-left">
          <button className="center-list-close-btn" onClick={onBack} title="Back to Agents">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>

          <div className="agent-platform-avatar">
            {agent?.avatar || '🤖'}
          </div>

          <div className="agent-platform-meta">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="agent-platform-title">{agent?.name || 'Agent'}</span>
              <span className="agent-platform-status">
                {isThinking ? 'Thinking...' : 'Online'}
              </span>
            </div>
            <span className="agent-platform-desc">
              {agent?.description || agent?.system_prompt?.substring(0, 70) + '...'}
            </span>
          </div>
        </div>

        <div className="agent-chat-header-right">
          {integrationsList.map(integ => (
            <span key={integ} className="platform-tag" title={`Integration: ${integ}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <ToolIcon id={integ} size={13} />
              <span style={{ textTransform: 'capitalize' }}>{integ}</span>
            </span>
          ))}

          {onRunAgent && (
            <button
              className="platform-btn ghost"
              onClick={() => onRunAgent(agent.id)}
              title="Run Agent Task"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
              Run
            </button>
          )}

          <button
            className="center-list-close-btn"
            onClick={() => setCenterView('chat')}
            title="Close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="agent-chat-messages-container">
        {isLoadingHistory && (
          <div className="agent-chat-loading-state">
            <div className="agent-modern-spinner"></div>
            <span>Loading messages...</span>
          </div>
        )}

        {!isLoadingHistory && messages.length === 0 && (
          <div className="agent-platform-empty">
            <div className="empty-avatar">{agent?.avatar || '🤖'}</div>
            <h3>Chat with {agent?.name || 'Agent'}</h3>
            <p>Ask anything. This agent can use its connected tools to assist you.</p>

            <div className="agent-quick-suggestions">
              <button onClick={() => sendMessage('Search Automate your agent')}>
                📺 Automate your agent
              </button>
              <button onClick={() => sendMessage('What can you do?')}>
                ❓ Capabilities
              </button>
              <button onClick={() => sendMessage('Show me your latest results')}>
                ⚡ Latest results
              </button>
            </div>
          </div>
        )}

        {/* Message Stream */}
        {messages.map((msg, idx) => (
          <div key={idx} className={`agent-message-row ${msg.role}`}>
            <div className="agent-message-content-wrapper">
              {msg.role === 'system' ? (
                /* Native Error Notice */
                <div className="agent-platform-error">
                  <span>{msg.content}</span>
                  {msg.failedPrompt && (
                    <button
                      className="platform-btn ghost"
                      onClick={() => sendMessage(msg.failedPrompt)}
                      style={{ marginTop: '6px', padding: '4px 10px', fontSize: '11px' }}
                    >
                      Retry
                    </button>
                  )}
                </div>
              ) : (
                /* Native Message Bubble */
                <div className={`agent-message-bubble ${msg.role}`}>
                  {msg.metadata?.actions?.length > 0 && (
                    <div className="agent-actions-banner">
                      {msg.metadata.actions.map((act, aIdx) => {
                        const toolName = act.tool || act.action || '';
                        const toolId = toolName.toLowerCase().startsWith('youtube') ? 'youtube'
                          : toolName.toLowerCase().startsWith('gmail') ? 'gmail'
                            : toolName.toLowerCase().startsWith('slack') ? 'slack'
                              : toolName.toLowerCase().startsWith('github') ? 'github'
                                : toolName.toLowerCase().startsWith('discord') ? 'discord'
                                  : toolName.toLowerCase().startsWith('twitter') ? 'twitter'
                                    : 'tool';
                        return (
                          <span key={aIdx} className={`action-pill ${act.success ? 'success' : 'failed'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <ToolIcon id={toolId} size={13} />
                            <span>{act.tool || act.action}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div
                    className="agent-bubble-text"
                    dangerouslySetInnerHTML={{ __html: renderContent(msg.content) }}
                  />

                  <div className="agent-bubble-footer">
                    <span className="agent-bubble-timestamp">{formatTime(msg.created_at)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {isThinking && (
          <div className="agent-message-row agent">
            <div className="agent-message-content-wrapper">
              <div className="agent-message-bubble agent thinking">
                <div className="thinking-wave">
                  <span></span><span></span><span></span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Native Platform Bottom Input Bar */}
      <div className="agent-chat-footer">
        <div className="agent-platform-input-box">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Message ${agent?.name || 'Agent'}...`}
            disabled={isThinking}
          />
          <button
            className="agent-platform-send-btn"
            onClick={() => sendMessage()}
            disabled={!input.trim() || isThinking}
            title="Send Message"
          >
            {isThinking ? (
              <div className="agent-btn-spinner"></div>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"></line>
                <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AgentChat;
