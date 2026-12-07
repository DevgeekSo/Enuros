import { useState, useEffect, useRef } from 'react';

function Chat({ 
  messages, 
  onSend, 
  isAgentRunning, 
  isAgentPaused, 
  onResume, 
  messagesEndRef, 
  isMinimized,
  onMinimizeToggle,
  currentUrl,
  centerView = 'chat',
  setCenterView,
  chatHistory = [],
  bookmarks = [],
  downloads = {},
  currentChatId,
  onLoadChat,
  onLoadUrl,
  onDeleteChat,
  onBookmarkDelete,
  pinnedSites = [],
  onPinToggle,
  automations,
  setAutomations,
  updateAutomationSchedule,
  onDeleteAutomation,
  browsingHistory = [],
  onHistoryDelete,
  onClearHistory,
  searches = [],
  onClearSearches,
  mode = 'browsing',
  onModeChange
}) {
  const [input, setInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isModeDropdownOpen, setIsModeDropdownOpen] = useState(false);
  const [showResponses, setShowResponses] = useState(true);
  const [listSearchQuery, setListSearchQuery] = useState('');
  const [currentPhraseIdx, setCurrentPhraseIdx] = useState(0);
  const [fade, setFade] = useState(true);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleModalAutomation, setScheduleModalAutomation] = useState(null);
  const [scheduleType, setScheduleType] = useState('none'); // 'none', 'interval', 'daily'
  const [scheduleValue, setScheduleValue] = useState('');

  const phrases = [
    "What can the AI Browser do for you today?",
    "Search and summarize the web instantly.",
    "Let AI automate your browsing workflows.",
    "Ask me to research any topic or website.",
    "Summarize files, write code, or query databases."
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        setCurrentPhraseIdx((prev) => (prev + 1) % phrases.length);
        setFade(true);
      }, 500);
    }, 4500);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setListSearchQuery('');
  }, [centerView]);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const animationFrameRef = useRef(null);
  
  const hasSpokenRef = useRef(false);
  const shouldRestartRef = useRef(false);
  const autoRestartCountRef = useRef(0);

  // Clean up recording stream and audio context on component unmount
  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, []);

  const cleanupAudio = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  };

  const startRecording = async () => {
    try {
      cleanupAudio(); // Ensure any previous session is cleaned up
      audioChunksRef.current = [];
      hasSpokenRef.current = false;
      shouldRestartRef.current = false;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        cleanupAudio();
        
        if (hasSpokenRef.current) {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          await transcribeAudio(audioBlob);
        } else if (shouldRestartRef.current) {
          if (autoRestartCountRef.current < 3) {
            autoRestartCountRef.current += 1;
            console.log(`No speech detected. Auto-restarting mic (attempt ${autoRestartCountRef.current}/3)...`);
            setTimeout(() => {
              startRecording();
            }, 300);
          } else {
            console.log('Voice listening idle timeout after 3 attempts.');
            setIsRecording(false);
          }
        } else {
          setIsRecording(false);
        }
      };

      // Set up Web Audio API for Silence/Voice Detection (VAD)
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      
      let lastActiveTime = Date.now();
      const SILENCE_TIMEOUT = 2500; // Auto stop after 2.5s of silence
      const INITIAL_TIMEOUT = 5000; // Auto restart after 5s of no voice at all
      const VOLUME_THRESHOLD = 15;   // Audio activity threshold (0-255)

      const checkAudioActivity = () => {
        if (!streamRef.current || !streamRef.current.active) return;
        
        analyser.getByteFrequencyData(dataArray);
        
        // Calculate average volume in the frequency bands
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const averageVolume = sum / bufferLength;
        const now = Date.now();

        if (averageVolume > VOLUME_THRESHOLD) {
          lastActiveTime = now;
          hasSpokenRef.current = true;
        }

        // 1. If user spoke and then stayed silent for 2.5s -> stop and transcribe
        if (hasSpokenRef.current && (now - lastActiveTime > SILENCE_TIMEOUT)) {
          console.log('Speech completed. Processing request...');
          stopRecording(false);
          return;
        }

        // 2. If user hasn't spoken at all for 5s -> stop and request auto-restart
        if (!hasSpokenRef.current && (now - lastActiveTime > INITIAL_TIMEOUT)) {
          console.log('No speech detected. Triggering auto-restart...');
          stopRecording(true);
          return;
        }

        animationFrameRef.current = requestAnimationFrame(checkAudioActivity);
      };

      mediaRecorder.start();
      setIsRecording(true);
      animationFrameRef.current = requestAnimationFrame(checkAudioActivity);

    } catch (error) {
      console.error('Error starting audio recording:', error);
      alert('Could not access microphone. Please check system / app microphone permissions.');
      setIsRecording(false);
    }
  };

  const stopRecording = (shouldRestart = false) => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      shouldRestartRef.current = shouldRestart;
      mediaRecorderRef.current.stop();
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording(false);
    } else {
      autoRestartCountRef.current = 0; // Reset auto restart count on manual launch
      startRecording();
    }
  };

  const transcribeAudio = async (audioBlob) => {
    setIsTranscribing(true);

    try {
      const buffer = await audioBlob.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );

      const wsUrl = (import.meta.env.VITE_SERVER_URL || 'ws://localhost:5000').replace(/^http/, 'ws');
      const ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'transcribe', audioBase64: base64 }));
      };
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'transcribe_result') {
          if (data.text) {
            setInput(prev => prev ? `${prev} ${data.text.trim()}` : data.text.trim());
          }
          setIsTranscribing(false);
          ws.close();
        } else if (data.type === 'transcribe_error') {
          console.error('Transcription error:', data.message);
          alert(`Transcription failed: ${data.message}`);
          setIsTranscribing(false);
          ws.close();
        }
      };
      ws.onerror = () => {
        alert('WebSocket error during transcription');
        setIsTranscribing(false);
      };
    } catch (error) {
      console.error('Transcription error:', error);
      alert(`Transcription failed: ${error.message}`);
      setIsTranscribing(false);
    }
  };

  const handleSend = () => {
    if (input.trim() && !isAgentRunning) {
      setShowResponses(true);
      onSend(input, mode);
      setInput('');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  return (
    <div className={`chat-container ${centerView !== 'chat' ? 'list-active' : ''}`}>
      {centerView === 'chat' ? (
        <>
          {messages.length === 0 && (!currentUrl || currentUrl === 'about:blank' || currentUrl.startsWith('Starting browser')) && (
            <div className="new-tab-content" style={{ position: 'absolute', top: '120px', left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', pointerEvents: 'auto', zIndex: 1 }}>
              {/* Animated greeting text above pinned icons */}
              <div className={`new-tab-greeting ${fade ? 'fade-in' : 'fade-out'}`}>
                {phrases[currentPhraseIdx]}
              </div>

              {/* Pinned Options Grid */}
              {pinnedSites && pinnedSites.length > 0 && (
                <div className="homepage-pinned-grid">
                  {pinnedSites.map((site, index) => (
                    <div 
                      key={index} 
                      className="homepage-pinned-item"
                      onClick={() => onLoadUrl(site.url)}
                      title={site.title}
                    >
                      <div className="homepage-pinned-icon">
                        {site.favicon ? (
                          <img src={site.favicon} alt="" onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }} />
                        ) : null}
                        <span style={{ display: site.favicon ? 'none' : 'flex' }}>
                          {site.title.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <span className="homepage-pinned-title">{site.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className={`chat-view-content ${isMinimized ? 'minimized' : ''}`} style={{ zIndex: 2 }}>
            {showResponses && messages.length > 0 && (
              <div 
                className="chat-messages-area"
              >
                {messages.filter((msg, idx) => {
                  // Hide transient status messages unless it's the very last message and the agent is running
                  if (msg.type === 'status' || msg.type === 'running') {
                    return idx === messages.length - 1 && isAgentRunning;
                  }
                  return true;
                }).map((msg, idx) => (
                  <div 
                    key={idx}
                    className={`message-row ${msg.role}`}
                  >
                    <div className="message-content">
                      <div className={`avatar ${msg.role}`}>
                        {msg.role === 'user' ? 'U' : 'AI'}
                      </div>
                      <div className={`message-text ${msg.type && msg.type !== 'completed' ? msg.type : ''}`}>
                        {msg.text}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} style={{ height: '40px' }} />
              </div>
            )}

          <div className="input-area">
            {isAgentPaused && (
              <div style={{ maxWidth: '800px', margin: '0 auto 16px auto', display: 'flex', justifyContent: 'center' }}>
                <button 
                  onClick={onResume}
                  style={{
                    backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '8px',
                    padding: '12px 24px', fontSize: '1rem', fontWeight: 600, cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)', display: 'flex', alignItems: 'center', gap: '8px'
                  }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                  </svg>
                  Resume Automation
                </button>
              </div>
            )}
            <div className={`input-box ${isAgentRunning ? 'running' : ''}`}>
              <button
                type="button"
                className={`chat-toggle-btn ${showResponses ? 'enabled' : 'disabled'}`}
                onClick={() => setShowResponses(!showResponses)}
                title={showResponses ? "Disable Chat Responses" : "Enable Chat Responses"}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
              </button>
              
              <div className="mode-dropdown-container" style={{ position: 'absolute', left: '42px', top: '50%', transform: 'translateY(-50%)', zIndex: 100 }}>
                <button
                  type="button"
                  className={`mode-toggle-btn ${mode}`}
                  onClick={() => setIsModeDropdownOpen(!isModeDropdownOpen)}
                  disabled={isAgentRunning || isAgentPaused}
                  title="Select Mode"
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '0 6px', borderRadius: '8px', height: '28px', border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', transition: 'all 0.2s' }}
                >
                  {mode === 'chat' ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                    </svg>
                  ) : mode === 'browsing' ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="2" y1="12" x2="22" y2="12"></line>
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                    </svg>
                  ) : mode === 'research' ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                    </svg>
                  )}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.7 }}>
                    <polyline points="6 9 12 15 18 9"></polyline>
                  </svg>
                </button>

                {isModeDropdownOpen && (
                  <>
                    <div 
                      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99 }} 
                      onClick={() => setIsModeDropdownOpen(false)} 
                    />
                    <div style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 12px)',
                      left: 0,
                      background: 'var(--bg-panel)',
                      backdropFilter: 'blur(16px)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '12px',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      minWidth: '180px',
                      zIndex: 100,
                      boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
                    }}>
                      <button 
                        onClick={() => { onModeChange?.('chat'); setIsModeDropdownOpen(false); }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: mode === 'chat' ? 'rgba(255,255,255,0.1)' : 'transparent', border: 'none', color: '#fff', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.2s'
                        }}
                        onMouseOver={(e) => { if (mode !== 'chat') e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                        onMouseOut={(e) => { if (mode !== 'chat') e.currentTarget.style.background = 'transparent' }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Chat</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>General conversation</span>
                        </div>
                      </button>
                      
                      <button 
                        onClick={() => { onModeChange?.('browsing'); setIsModeDropdownOpen(false); }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: mode === 'browsing' ? 'rgba(255,255,255,0.1)' : 'transparent', border: 'none', color: '#fff', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.2s'
                        }}
                        onMouseOver={(e) => { if (mode !== 'browsing') e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                        onMouseOut={(e) => { if (mode !== 'browsing') e.currentTarget.style.background = 'transparent' }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="2" y1="12" x2="22" y2="12"></line>
                          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Browser</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>AI web surfing</span>
                        </div>
                      </button>
                      
                      <button 
                        onClick={() => { onModeChange?.('research'); setShowResponses(true); setIsModeDropdownOpen(false); }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: mode === 'research' ? 'rgba(255,255,255,0.1)' : 'transparent', border: 'none', color: '#fff', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.2s'
                        }}
                        onMouseOver={(e) => { if (mode !== 'research') e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                        onMouseOut={(e) => { if (mode !== 'research') e.currentTarget.style.background = 'transparent' }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Deep Research</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Detailed analysis</span>
                        </div>
                      </button>
                      
                      <button 
                        onClick={() => { onModeChange?.('automation'); setIsModeDropdownOpen(false); }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: mode === 'automation' ? 'rgba(255,255,255,0.1)' : 'transparent', border: 'none', color: '#fff', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.2s'
                        }}
                        onMouseOver={(e) => { if (mode !== 'automation') e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                        onMouseOut={(e) => { if (mode !== 'automation') e.currentTarget.style.background = 'transparent' }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Automation</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Save macros & tasks</span>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>
              <input 
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isAgentPaused 
                    ? "Agent is paused. Resume to continue..." 
                    : isRecording 
                    ? "Recording voice... Click mic icon to transcribe."
                    : isTranscribing
                    ? "Transcribing..."
                    : mode === 'chat'
                    ? "Message AI assistant..."
                    : mode === 'research'
                    ? "Ask a question about this page, or ask generally..."
                    : mode === 'automation'
                    ? "Describe an automation task to save and run..."
                    : "Ask the AI to browse the web..."
                }
                disabled={isAgentRunning || isAgentPaused || isTranscribing}
              />
              <button
                type="button"
                className={`mic-button ${isRecording ? 'listening' : ''}`}
                onClick={toggleRecording}
                disabled={isAgentRunning || isAgentPaused || isTranscribing}
                title={
                  isRecording 
                    ? "Stop recording and transcribe" 
                    : isTranscribing 
                    ? "Transcribing..." 
                    : "Speak command"
                }
              >
                {isTranscribing ? (
                  <div 
                    className="spinner" 
                    style={{ 
                      width: '16px', 
                      height: '16px', 
                      border: '2px solid rgba(255,255,255,0.1)', 
                      borderTopColor: 'var(--accent-color)' 
                    }} 
                  />
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path>
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                    <line x1="12" y1="19" x2="12" y2="22"></line>
                  </svg>
                )}
              </button>
              <button 
                className="send-btn"
                onClick={handleSend}
                disabled={isAgentRunning || isAgentPaused || !input.trim() || isRecording || isTranscribing}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              </button>
            </div>
          </div>
        </div>
        </>
      ) : centerView === 'tabs' ? (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Recent Tabs</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          
          <div className="list-search-container">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="Search recent tabs..." 
              value={listSearchQuery}
              onChange={(e) => setListSearchQuery(e.target.value)}
            />
            {listSearchQuery && (
              <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            )}
          </div>

          <div className="list-items-container">
            {chatHistory.filter(chat => 
              (chat.title || 'Untitled Tab').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).map((chat) => (
              <div 
                key={chat.id} 
                className={`tab-list-card ${currentChatId === chat.id ? 'active' : ''}`}
                onClick={() => onLoadChat(chat)}
              >
                <div className="tab-card-left">
                  <div className="tab-card-icon" style={chat.favicon ? { background: 'transparent' } : {}}>
                    {chat.favicon ? (
                      <img src={chat.favicon} alt="" style={{width: '20px', height: '20px', borderRadius: '4px'}} />
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                      </svg>
                    )}
                  </div>
                  <div className="tab-card-info">
                    <div className="tab-card-title">{chat.title || 'Untitled Tab'}</div>
                    <div className="tab-card-url">{chat.url && chat.url !== 'about:blank' ? chat.url : 'Blank Session'}</div>
                  </div>
                </div>
                <div className="tab-card-right">
                  {chat.messages && chat.messages.length > 0 && (
                    <span className="tab-card-badge">
                      {chat.messages.length} msg{chat.messages.length > 1 ? 's' : ''}
                    </span>
                  )}
                  <button 
                    className="tab-card-delete-btn" 
                    onClick={(e) => onDeleteChat(chat.id, e)}
                    title="Delete Tab"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                  </button>
                </div>
              </div>
            ))}

            {chatHistory.filter(chat => 
              (chat.title || 'Untitled Tab').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="list-empty-state">
                {listSearchQuery ? 'No matching tabs found' : 'No recent tabs'}
              </div>
            )}
          </div>
        </div>
      ) : centerView === 'automations' ? (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Automations</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          <div className="list-search-container">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="Search automations..." 
              value={listSearchQuery}
              onChange={(e) => setListSearchQuery(e.target.value)}
            />
            {listSearchQuery && (
              <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            )}
          </div>

          <div className="list-items-container">
            {(automations || []).filter(a => 
              (a.task || '').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).map((a) => (
              <div key={a.id} className="tab-list-card" style={{ cursor: 'default', display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', lineHeight: '1.4', whiteSpace: 'pre-wrap' }}>
                  {a.task}
                </div>
                {a.scheduleType && a.scheduleType !== 'none' && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10"></circle>
                      <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    Scheduled: {a.scheduleType === 'interval' ? `Every ${a.scheduleValue} minutes` : a.scheduleType === 'daily' ? `Daily at ${a.scheduleValue}` : a.scheduleType === 'specific' ? `On ${new Date(a.scheduleValue).toLocaleString()}` : ''}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <button 
                    onClick={() => {
                      setScheduleModalAutomation(a);
                      setScheduleType(a.scheduleType || 'none');
                      setScheduleValue(a.scheduleValue || '');
                      setScheduleModalOpen(true);
                    }}
                    style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', border: 'none', padding: '6px 16px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 500 }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                      <line x1="16" y1="2" x2="16" y2="6"></line>
                      <line x1="8" y1="2" x2="8" y2="6"></line>
                      <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    Schedule
                  </button>
                  <button 
                    onClick={() => {
                      setCenterView('chat');
                      onSend(a.task, 'browsing');
                    }}
                    style={{ background: 'rgba(79, 70, 229, 0.2)', color: '#818cf8', border: 'none', padding: '6px 16px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 500 }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                      <polygon points="5 3 19 12 5 21 5 3"></polygon>
                    </svg>
                    Run
                  </button>
                  <button 
                    onClick={() => {
                      if (onDeleteAutomation) {
                        onDeleteAutomation(a.id);
                      } else {
                        setAutomations(prev => prev.filter(item => item.id !== a.id));
                      }
                    }}
                    style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                    title="Delete Automation"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                </div>
              </div>
            ))}

            {(automations || []).filter(a => 
              (a.task || '').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="list-empty-state">
                {listSearchQuery ? 'No matching automations found' : 'No saved automations'}
              </div>
            )}
          </div>

          {scheduleModalOpen && scheduleModalAutomation && (
            <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ background: 'var(--bg-panel)', padding: '24px', borderRadius: '12px', width: '400px', border: '1px solid var(--border-color)', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)' }}>
                <h3 style={{ marginTop: 0, marginBottom: '16px' }}>Schedule Automation</h3>
                <div style={{ marginBottom: '16px', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  Task: {scheduleModalAutomation.task.substring(0, 50)}{scheduleModalAutomation.task.length > 50 ? '...' : ''}
                </div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.9rem' }}>Schedule Type</label>
                  <select 
                    value={scheduleType} 
                    onChange={(e) => {
                      setScheduleType(e.target.value);
                      if (e.target.value === 'none') setScheduleValue('');
                      else if (e.target.value === 'interval' && !scheduleValue) setScheduleValue('60');
                      else if (e.target.value === 'daily' && !scheduleValue) setScheduleValue('09:00');
                      else if (e.target.value === 'specific') {
                        const d = new Date();
                        d.setHours(d.getHours() + 1);
                        const isoStr = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                        setScheduleValue(isoStr);
                      }
                    }}
                    style={{ width: '100%', padding: '8px', borderRadius: '6px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-color)' }}
                  >
                    <option value="none">No Schedule</option>
                    <option value="interval">Run every X minutes</option>
                    <option value="daily">Run daily at specific time</option>
                    <option value="specific">Run once at specific date and time</option>
                  </select>
                </div>
                {scheduleType !== 'none' && (
                  <div style={{ marginBottom: '24px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.9rem' }}>
                      {scheduleType === 'interval' ? 'Minutes between runs' : scheduleType === 'daily' ? 'Time of day (HH:MM)' : 'Date and Time'}
                    </label>
                    <input 
                      type={scheduleType === 'interval' ? 'number' : scheduleType === 'daily' ? 'time' : 'datetime-local'}
                      value={scheduleValue}
                      onChange={(e) => setScheduleValue(e.target.value)}
                      min={scheduleType === 'interval' ? "1" : undefined}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-color)' }}
                    />
                  </div>
                )}
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                  <button 
                    onClick={() => {
                      setScheduleModalOpen(false);
                      setScheduleModalAutomation(null);
                    }}
                    style={{ background: 'transparent', color: 'var(--text-main)', border: '1px solid var(--border-color)', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={() => {
                      if (scheduleType !== 'none' && !scheduleValue) {
                        alert('Please provide a valid schedule value.');
                        return;
                      }
                      
                      let nextRun = null;
                      if (scheduleType === 'interval') {
                        nextRun = Date.now() + (parseInt(scheduleValue, 10) * 60 * 1000);
                      } else if (scheduleType === 'daily') {
                        const now = new Date();
                        const [hours, mins] = scheduleValue.split(':').map(Number);
                        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, mins, 0);
                        if (next <= now) {
                          next.setDate(next.getDate() + 1); // tomorrow if time already passed
                        }
                        nextRun = next.getTime();
                      } else if (scheduleType === 'specific') {
                        nextRun = new Date(scheduleValue).getTime();
                      }

                      updateAutomationSchedule(scheduleModalAutomation.id, {
                        type: scheduleType,
                        value: scheduleValue,
                        nextRun: nextRun
                      });
                      
                      setScheduleModalOpen(false);
                      setScheduleModalAutomation(null);
                    }}
                    style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Save Schedule
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : centerView === 'bookmarks' ? (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Library</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          {/* Unified Library Tab Switcher */}
          <div className="library-nav-tabs">
            <button className="active" onClick={() => setCenterView('bookmarks')}>Bookmarks</button>
            <button className="" onClick={() => setCenterView('pinned')}>Pinned</button>
            <button className="" onClick={() => setCenterView('downloads')}>Downloads</button>
            <button className="" onClick={() => setCenterView('history')}>History</button>
          </div>

          <div className="list-search-container">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="Search bookmarks..." 
              value={listSearchQuery}
              onChange={(e) => setListSearchQuery(e.target.value)}
            />
            {listSearchQuery && (
              <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            )}
          </div>

          <div className="bookmark-grid">
            {bookmarks.filter(b => 
              b.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || 
              b.url.toLowerCase().includes(listSearchQuery.toLowerCase())
            ).map((bookmark, idx) => {
              let initial = bookmark.title.charAt(0).toUpperCase();
              return (
                <div 
                  key={`bookmark-${idx}`} 
                  className="bookmark-card"
                  onClick={() => onLoadUrl(bookmark.url)}
                >
                  <button 
                    className="bookmark-card-delete-btn"
                    onClick={(e) => onBookmarkDelete(bookmark.url, e)}
                    title="Delete Bookmark"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                  
                  <div className="bookmark-card-icon" style={bookmark.favicon ? { background: 'transparent' } : {}}>
                    {bookmark.favicon ? (
                      <img src={bookmark.favicon} alt="" style={{width: '24px', height: '24px', borderRadius: '4px'}} />
                    ) : initial}
                  </div>
                  <div className="bookmark-card-title" title={bookmark.title}>{bookmark.title}</div>
                  <div className="bookmark-card-url" title={bookmark.url}>{bookmark.url}</div>
                </div>
              );
            })}

            {bookmarks.filter(b => 
              b.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || 
              b.url.toLowerCase().includes(listSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="list-empty-state" style={{ gridColumn: '1 / -1' }}>
                {listSearchQuery ? 'No matching bookmarks found' : 'No bookmarks saved'}
              </div>
            )}
          </div>
        </div>
      ) : centerView === 'downloads' ? (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Library</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          {/* Unified Library Tab Switcher */}
          <div className="library-nav-tabs">
            <button className="" onClick={() => setCenterView('bookmarks')}>Bookmarks</button>
            <button className="" onClick={() => setCenterView('pinned')}>Pinned</button>
            <button className="active" onClick={() => setCenterView('downloads')}>Downloads</button>
            <button className="" onClick={() => setCenterView('history')}>History</button>
          </div>

          <div className="list-search-container">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="Search downloads..." 
              value={listSearchQuery}
              onChange={(e) => setListSearchQuery(e.target.value)}
            />
            {listSearchQuery && (
              <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            )}
          </div>

          <div className="list-items-container">
            {Object.values(downloads || {}).filter(d => 
              (d.fileName || '').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).map((d) => (
              <div key={d.id} className="tab-list-card" style={{ cursor: 'default' }}>
                <div className="tab-card-left" style={{ flex: 1, marginRight: '16px', display: 'flex', alignItems: 'center' }}>
                  <div className="tab-card-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                      <polyline points="7 10 12 15 17 10"></polyline>
                      <line x1="12" y1="15" x2="12" y2="3"></line>
                    </svg>
                  </div>
                  <div className="tab-card-info" style={{ flex: 1 }}>
                    <div className="tab-card-title">{d.fileName || 'Unknown file'}</div>
                    <div style={{ width: '100%', height: '4px', background: '#374151', borderRadius: '2px', overflow: 'hidden', marginTop: '6px' }}>
                      <div style={{ 
                        height: '100%', 
                        width: `${Math.max(0, Math.min(100, (d.receivedBytes / d.totalBytes) * 100))}%`, 
                        background: d.state === 'completed' ? '#10b981' : d.state === 'interrupted' || d.state === 'cancelled' ? '#ef4444' : '#3b82f6',
                        transition: 'width 0.2s'
                      }} />
                    </div>
                  </div>
                </div>
                <div className="tab-card-right" style={{ minWidth: '80px', display: 'flex', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: d.state === 'completed' ? '#10b981' : d.state === 'interrupted' || d.state === 'cancelled' ? '#ef4444' : '#9ca3af' }}>
                    {d.state === 'progressing' ? `${Math.round((d.receivedBytes / d.totalBytes) * 100) || 0}%` : d.state.charAt(0).toUpperCase() + d.state.slice(1)}
                  </span>
                </div>
              </div>
            ))}

            {Object.values(downloads || {}).filter(d => 
              (d.fileName || '').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="list-empty-state">
                {listSearchQuery ? 'No matching downloads found' : 'No downloads yet'}
              </div>
            )}
          </div>
        </div>
      ) : centerView === 'pinned' ? (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Library</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          {/* Unified Library Tab Switcher */}
          <div className="library-nav-tabs">
            <button className="" onClick={() => setCenterView('bookmarks')}>Bookmarks</button>
            <button className="active" onClick={() => setCenterView('pinned')}>Pinned</button>
            <button className="" onClick={() => setCenterView('downloads')}>Downloads</button>
            <button className="" onClick={() => setCenterView('history')}>History</button>
          </div>

          <div className="list-search-container">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="Search pinned options..." 
              value={listSearchQuery}
              onChange={(e) => setListSearchQuery(e.target.value)}
            />
            {listSearchQuery && (
              <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            )}
          </div>

          <div className="bookmark-grid">
            {pinnedSites.filter(p => 
              p.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || 
              p.url.toLowerCase().includes(listSearchQuery.toLowerCase())
            ).map((site, idx) => {
              let initial = site.title.charAt(0).toUpperCase();
              return (
                <div 
                  key={`pinned-${idx}`} 
                  className="bookmark-card"
                  onClick={() => onLoadUrl(site.url)}
                >
                  <button 
                    className="bookmark-card-delete-btn"
                    onClick={(e) => onPinToggle(site.url, site.title, e)}
                    title="Remove Pin"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                  
                  <div className="bookmark-card-icon" style={site.favicon ? { background: 'transparent' } : {}}>
                    {site.favicon ? (
                      <img src={site.favicon} alt="" style={{width: '24px', height: '24px', borderRadius: '4px'}} />
                    ) : initial}
                  </div>
                  <div className="bookmark-card-title" title={site.title}>{site.title}</div>
                  <div className="bookmark-card-url" title={site.url}>{site.url}</div>
                </div>
              );
            })}

            {pinnedSites.filter(p => 
              p.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || 
              p.url.toLowerCase().includes(listSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="list-empty-state" style={{ gridColumn: '1 / -1' }}>
                {listSearchQuery ? 'No matching pinned options found' : 'No pinned options yet'}
              </div>
            )}
          </div>
        </div>
      ) : centerView === 'history' ? (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Library</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          {/* Unified Library Tab Switcher */}
          <div className="library-nav-tabs">
            <button className="" onClick={() => setCenterView('bookmarks')}>Bookmarks</button>
            <button className="" onClick={() => setCenterView('pinned')}>Pinned</button>
            <button className="" onClick={() => setCenterView('downloads')}>Downloads</button>
            <button className="active" onClick={() => setCenterView('history')}>History</button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '12px' }}>
            <div className="list-search-container" style={{ flex: 1, marginBottom: 0, marginRight: 0 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input 
                type="text" 
                placeholder="Search browsing history..." 
                value={listSearchQuery}
                onChange={(e) => setListSearchQuery(e.target.value)}
              />
              {listSearchQuery && (
                <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              )}
            </div>
            
            {browsingHistory && browsingHistory.length > 0 && (
              <button 
                onClick={onClearHistory}
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: '#fca5a5',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px 16px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.2s',
                  height: '46px',
                  flexShrink: 0
                }}
                onMouseOver={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.25)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.15)'}
              >
                Clear History
              </button>
            )}
          </div>

          <div className="list-items-container">
            {browsingHistory.filter(h => 
              (h.title || '').toLowerCase().includes(listSearchQuery.toLowerCase()) || 
              (h.url || '').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).map((item) => (
              <div 
                key={item.id} 
                className="tab-list-card"
                onClick={() => onLoadUrl(item.url)}
              >
                <div className="tab-card-left">
                  <div className="tab-card-icon" style={item.favicon ? { background: 'transparent' } : {}}>
                    {item.favicon ? (
                      <img src={item.favicon} alt="" style={{width: '20px', height: '20px', borderRadius: '4px'}} />
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="12" y1="8" x2="12" y2="12"></line>
                        <line x1="12" y1="16" x2="12.01" y2="16"></line>
                      </svg>
                    )}
                  </div>
                  <div className="tab-card-info">
                    <div className="tab-card-title">{item.title || 'Untitled Site'}</div>
                    <div className="tab-card-url" title={item.url}>{item.url}</div>
                  </div>
                </div>
                <div className="tab-card-right">
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <button 
                    className="tab-card-delete-btn" 
                    onClick={(e) => {
                      e.stopPropagation();
                      onHistoryDelete(item.id);
                    }}
                    title="Remove from History"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                </div>
              </div>
            ))}

            {browsingHistory.filter(h => 
              (h.title || '').toLowerCase().includes(listSearchQuery.toLowerCase()) || 
              (h.url || '').toLowerCase().includes(listSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="list-empty-state">
                {listSearchQuery ? 'No matching history found' : 'No browsing history yet'}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="center-list-panel">
          <div className="center-list-header">
            <h2>Search</h2>
            <button className="center-list-close-btn" onClick={() => setCenterView('chat')} title="Close and return to chat">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          <div className="list-search-container">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="Search tabs and bookmarks..." 
              value={listSearchQuery}
              onChange={(e) => setListSearchQuery(e.target.value)}
              autoFocus
            />
            {listSearchQuery && (
              <button className="clear-search-btn" onClick={() => setListSearchQuery('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            {/* Tabs Search Results Section */}
            <div>
              <h3 style={{ fontSize: '1rem', color: '#ffffff', marginBottom: '12px', fontWeight: 600 }}>
                {listSearchQuery ? `Tabs (${chatHistory.filter(chat => (chat.title || 'Untitled Tab').toLowerCase().includes(listSearchQuery.toLowerCase())).length})` : 'Recent Tabs'}
              </h3>
              <div className="list-items-container">
                {(listSearchQuery 
                  ? chatHistory.filter(chat => (chat.title || 'Untitled Tab').toLowerCase().includes(listSearchQuery.toLowerCase()))
                  : chatHistory.slice(0, 3)
                ).map((chat) => (
                  <div 
                    key={`search-tab-${chat.id}`} 
                    className={`tab-list-card ${currentChatId === chat.id ? 'active' : ''}`}
                    onClick={() => onLoadChat(chat)}
                  >
                    <div className="tab-card-left">
                      <div className="tab-card-icon" style={chat.favicon ? { background: 'transparent' } : {}}>
                        {chat.favicon ? (
                          <img src={chat.favicon} alt="" style={{width: '20px', height: '20px', borderRadius: '4px'}} />
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                          </svg>
                        )}
                      </div>
                      <div className="tab-card-info">
                        <div className="tab-card-title">{chat.title || 'Untitled Tab'}</div>
                        <div className="tab-card-url">{chat.url && chat.url !== 'about:blank' ? chat.url : 'Blank Session'}</div>
                      </div>
                    </div>
                    <div className="tab-card-right">
                      {chat.messages && chat.messages.length > 0 && (
                        <span className="tab-card-badge">
                          {chat.messages.length} msg{chat.messages.length > 1 ? 's' : ''}
                        </span>
                      )}
                      <button 
                        className="tab-card-delete-btn" 
                        onClick={(e) => onDeleteChat(chat.id, e)}
                        title="Delete Tab"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polyline points="3 6 5 6 21 6"></polyline>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}

                {(listSearchQuery 
                  ? chatHistory.filter(chat => (chat.title || 'Untitled Tab').toLowerCase().includes(listSearchQuery.toLowerCase()))
                  : chatHistory.slice(0, 3)
                ).length === 0 && (
                  <div className="list-empty-state" style={{ padding: '24px' }}>
                    {listSearchQuery ? 'No matching tabs found' : 'No recent tabs'}
                  </div>
                )}
              </div>
            </div>

            {/* Bookmarks Search Results Section */}
            <div>
              <h3 style={{ fontSize: '1rem', color: '#ffffff', marginBottom: '12px', fontWeight: 600 }}>
                {listSearchQuery ? `Bookmarks (${bookmarks.filter(b => b.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || b.url.toLowerCase().includes(listSearchQuery.toLowerCase())).length})` : 'Recent Bookmarks'}
              </h3>
              <div className="bookmark-grid">
                {(listSearchQuery 
                  ? bookmarks.filter(b => b.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || b.url.toLowerCase().includes(listSearchQuery.toLowerCase()))
                  : bookmarks.slice(0, 4)
                ).map((bookmark, idx) => {
                  let initial = bookmark.title.charAt(0).toUpperCase();
                  return (
                    <div 
                      key={`search-bookmark-${idx}`} 
                      className="bookmark-card"
                      onClick={() => onLoadUrl(bookmark.url)}
                    >
                      <button 
                        className="bookmark-card-delete-btn"
                        onClick={(e) => onBookmarkDelete(bookmark.url, e)}
                        title="Delete Bookmark"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="18" y1="6" x2="6" y2="18"></line>
                          <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                      </button>
                      
                      <div className="bookmark-card-icon" style={bookmark.favicon ? { background: 'transparent' } : {}}>
                        {bookmark.favicon ? (
                          <img src={bookmark.favicon} alt="" style={{width: '24px', height: '24px', borderRadius: '4px'}} />
                        ) : initial}
                      </div>
                      <div className="bookmark-card-title" title={bookmark.title}>{bookmark.title}</div>
                      <div className="bookmark-card-url" title={bookmark.url}>{bookmark.url}</div>
                    </div>
                  );
                })}

                {(listSearchQuery 
                  ? bookmarks.filter(b => b.title.toLowerCase().includes(listSearchQuery.toLowerCase()) || b.url.toLowerCase().includes(listSearchQuery.toLowerCase()))
                  : bookmarks.slice(0, 4)
                ).length === 0 && (
                  <div className="list-empty-state" style={{ gridColumn: '1 / -1', padding: '24px' }}>
                    {listSearchQuery ? 'No matching bookmarks found' : 'No bookmarks saved'}
                  </div>
                )}
              </div>
            </div>

            {/* Searches Section */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <h3 style={{ fontSize: '1rem', color: '#ffffff', margin: 0, fontWeight: 600 }}>
                  {listSearchQuery ? `Searches (${searches.filter(s => (s.query || '').toLowerCase().includes(listSearchQuery.toLowerCase())).length})` : 'Recent Searches'}
                </h3>
                {searches && searches.length > 0 && onClearSearches && (
                  <button
                    onClick={onClearSearches}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      transition: 'color 0.2s'
                    }}
                    onMouseOver={(e) => e.currentTarget.style.color = '#ef4444'}
                    onMouseOut={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                  >
                    Clear Searches
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(listSearchQuery
                  ? searches.filter(s => (s.query || '').toLowerCase().includes(listSearchQuery.toLowerCase()))
                  : searches.slice(0, 15)
                ).map((s, idx) => (
                  <button
                    key={`search-item-${s.id || idx}`}
                    onClick={() => onLoadUrl(`https://www.google.com/search?q=${encodeURIComponent(s.query)}`)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 14px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '20px',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.background = 'rgba(99, 102, 241, 0.15)';
                      e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.4)';
                      e.currentTarget.style.color = '#ffffff';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                      e.currentTarget.style.borderColor = 'var(--border-color)';
                      e.currentTarget.style.color = 'var(--text-main)';
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)' }}>
                      <circle cx="11" cy="11" r="8"></circle>
                      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    <span>{s.query}</span>
                  </button>
                ))}

                {(listSearchQuery
                  ? searches.filter(s => (s.query || '').toLowerCase().includes(listSearchQuery.toLowerCase()))
                  : searches
                ).length === 0 && (
                  <div className="list-empty-state" style={{ width: '100%', padding: '16px' }}>
                    {listSearchQuery ? 'No matching searches found' : 'No recent searches recorded'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Chat;
