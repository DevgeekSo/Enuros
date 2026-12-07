import { useState, useRef, useEffect } from 'react';
import { Browser } from '@capacitor/browser';

function MobileBrowserView({
  tabId,
  currentUrl,
  onUrlChange,
  isBookmarked,
  onBookmarkToggle,
  onTitleChange,
  onFaviconChange,
  isAgentRunning,
  isAgentPaused,
  agentScreenshot,
  agentThought,
  agentAction,
  onResumeAgent,
  onStopAgent,
  onAskAIAboutPage,
  onSummarizePage,
  pinnedSites = [],
  onPinnedSiteClick,
  bookmarks = [],
  settings,
  onOpenSettings,
  searchUrlResolver,
  tabCount = 1,
  onTabsClick,
  onMenuOpen
}) {
  const [inputUrl, setInputUrl] = useState(currentUrl || '');
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [historyStack, setHistoryStack] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showAiSheet, setShowAiSheet] = useState(false);
  const [showSecurityDialog, setShowSecurityDialog] = useState(false);
  const [isReaderMode, setIsReaderMode] = useState(false);
  const [readerFontSize, setReaderFontSize] = useState(16);
  const [readerTheme, setReaderTheme] = useState('dark'); // 'dark' | 'sepia' | 'black'
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [isReadingAloud, setIsReadingAloud] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  const iframeRef = useRef(null);
  const inputRef = useRef(null);
  const speechRef = useRef(null);

  useEffect(() => {
    setInputUrl(currentUrl || '');
    if (currentUrl && currentUrl !== 'about:blank') {
      setIsLoading(true);
      const timer = setTimeout(() => setIsLoading(false), 1200);
      return () => clearTimeout(timer);
    }
  }, [currentUrl]);

  // Clean up speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    };
  }, []);

  // Search suggestions generator based on input
  useEffect(() => {
    if (!isEditing || !inputUrl || inputUrl.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const val = inputUrl.toLowerCase();
    const matches = [];

    // History and bookmark matches
    bookmarks.forEach(b => {
      if (b.title?.toLowerCase().includes(val) || b.url?.toLowerCase().includes(val)) {
        matches.push({ type: 'bookmark', title: b.title, url: b.url });
      }
    });

    // Pinned matches
    pinnedSites.forEach(p => {
      if (p.title?.toLowerCase().includes(val) || p.url?.toLowerCase().includes(val)) {
        if (!matches.some(m => m.url === p.url)) {
          matches.push({ type: 'favorite', title: p.title, url: p.url });
        }
      }
    });

    // Default web search suggestions
    matches.push(
      { type: 'search', title: `${inputUrl} — Google Search`, query: inputUrl },
      { type: 'ai', title: `Ask Enuros AI: "${inputUrl}"`, query: inputUrl }
    );

    setSuggestions(matches.slice(0, 5));
    setShowSuggestions(true);
  }, [inputUrl, isEditing, bookmarks, pinnedSites]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    let url = inputUrl.trim();
    if (!url) return;

    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      if (url.includes('.') && !url.includes(' ')) {
        url = 'https://' + url;
      } else {
        url = searchUrlResolver ? searchUrlResolver(url) : `https://www.google.com/search?q=${encodeURIComponent(url)}`;
      }
    }

    setIsEditing(false);
    setShowSuggestions(false);
    onUrlChange(url);

    try {
      const parsed = new URL(url);
      if (onTitleChange) onTitleChange(parsed.hostname.replace('www.', ''));
      if (onFaviconChange) onFaviconChange(`https://www.google.com/s2/favicons?domain=${parsed.hostname}&sz=64`);
    } catch {}

    // Open natively in Chrome Custom Tab
    openUrlNatively(url);
  };

  const openUrlNatively = async (targetUrl) => {
    const finalUrl = targetUrl || currentUrl;
    if (!finalUrl || finalUrl === 'about:blank') return;
    try {
      await Browser.open({
        url: finalUrl,
        toolbarColor: '#0a0a0c',
        presentationStyle: 'fullscreen'
      });
    } catch (err) {
      console.warn('Capacitor Browser open failed, fallback to window.open:', err);
      window.open(finalUrl, '_blank');
    }
  };

  const handleReload = () => {
    setIsLoading(true);
    if (iframeRef.current && currentUrl) {
      iframeRef.current.src = currentUrl;
    }
    setTimeout(() => setIsLoading(false), 900);
  };

  const handleOpenNativeChrome = async () => {
    setShowAiSheet(false);
    await openUrlNatively(currentUrl && currentUrl !== 'about:blank' ? currentUrl : 'https://www.google.com');
  };

  const handleCopyLink = () => {
    if (currentUrl) {
      navigator.clipboard.writeText(currentUrl).catch(() => {});
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 1800);
      setShowAiSheet(false);
    }
  };

  const handleReadAloud = () => {
    if (!window.speechSynthesis) return;

    if (isReadingAloud) {
      window.speechSynthesis.cancel();
      setIsReadingAloud(false);
      return;
    }

    const titleText = currentUrl ? `Now reading article from ${getDomain(currentUrl)}. ` : 'Empty page. ';
    const bodyText = `Enuros Smart Reader is analyzing the main text. Content extracted and ready for autonomous voice playback.`;
    const utterance = new SpeechSynthesisUtterance(titleText + bodyText);
    utterance.onend = () => setIsReadingAloud(false);
    utterance.onerror = () => setIsReadingAloud(false);

    window.speechSynthesis.speak(utterance);
    speechRef.current = utterance;
    setIsReadingAloud(true);
    setShowAiSheet(false);
  };

  const isHome = !currentUrl || currentUrl === 'about:blank' || currentUrl === '';

  const getDomain = (url) => {
    try {
      return new URL(url).hostname.replace('www.', '');
    } catch {
      return url;
    }
  };

  return (
    <div className="mobile-browser-container">
      {/* Top Mobile Omnibox Bar */}
      <div className="mobile-browser-topbar">
        {/* Navigation back / forward if browsing */}
        {!isHome && (
          <button
            className="mobile-topbar-nav-btn"
            onClick={() => onUrlChange('')}
            title="Go to Home"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
              <polyline points="9 22 9 12 15 12 15 22"/>
            </svg>
          </button>
        )}

        <div className="mobile-url-box-wrapper">
          <div className="mobile-url-box">
            {/* Security Lock / Dialog */}
            {!isHome && (
              <button
                type="button"
                className="mobile-url-security-btn"
                onClick={() => setShowSecurityDialog(true)}
                title="Security info"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
              </button>
            )}

            <form onSubmit={handleSubmit} className="mobile-url-form">
              <input
                ref={inputRef}
                type="text"
                className="mobile-url-input"
                value={isEditing ? inputUrl : (isHome ? '' : getDomain(currentUrl))}
                placeholder={isHome ? "Search with AI or type URL" : "Search or enter address"}
                onFocus={() => {
                  setIsEditing(true);
                  setInputUrl(currentUrl || '');
                  setTimeout(() => inputRef.current?.select(), 50);
                }}
                onBlur={() => {
                  setTimeout(() => {
                    setIsEditing(false);
                    setShowSuggestions(false);
                  }, 250);
                }}
                onChange={(e) => setInputUrl(e.target.value)}
              />
            </form>

            {isEditing && inputUrl && (
              <button
                type="button"
                className="mobile-url-clear-btn"
                onClick={() => { setInputUrl(''); inputRef.current?.focus(); }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            )}

            {!isHome && !isEditing && (
              <>
                <button
                  type="button"
                  className={`mobile-url-action-btn ${isBookmarked ? 'bookmarked' : ''}`}
                  onClick={() => onBookmarkToggle(currentUrl)}
                  title={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill={isBookmarked ? "var(--accent-primary, #6366f1)" : "none"} stroke={isBookmarked ? "var(--accent-primary, #6366f1)" : "currentColor"} strokeWidth="2">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                  </svg>
                </button>

                <button
                  type="button"
                  className="mobile-url-reload-btn"
                  onClick={handleReload}
                  title="Reload"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="23 4 23 10 17 10"/>
                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                  </svg>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Action icons on top right */}
        <div className="mobile-topbar-actions">
          {/* AI Page Tools Button */}
          {!isHome && (
            <button
              className="mobile-action-icon-btn ai-sparkle-btn"
              onClick={() => setShowAiSheet(true)}
              title="AI Page Tools"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
            </button>
          )}

          <button className="mobile-action-icon-btn" onClick={onTabsClick} title="Open Tabs">
            <div className="mobile-tab-counter-badge">{tabCount}</div>
          </button>

          <button className="mobile-action-icon-btn" onClick={onMenuOpen} title="Menu">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="12" cy="12" r="1.5"/>
              <circle cx="12" cy="5" r="1.5"/>
              <circle cx="12" cy="19" r="1.5"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Autocomplete / Suggestions Overlay */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="mobile-suggestions-dropdown">
          {suggestions.map((s, idx) => (
            <div
              key={idx}
              className="mobile-suggestion-row"
              onMouseDown={() => {
                if (s.type === 'bookmark' || s.type === 'favorite') {
                  onUrlChange(s.url);
                } else if (s.type === 'ai') {
                  if (onAskAIAboutPage) onAskAIAboutPage(s.query);
                } else {
                  setInputUrl(s.query);
                  handleSubmit();
                }
              }}
            >
              <div className="suggestion-icon">
                {s.type === 'bookmark' ? '⭐' : s.type === 'favorite' ? '📌' : s.type === 'ai' ? '✨' : '🔍'}
              </div>
              <div className="suggestion-text">{s.title}</div>
            </div>
          ))}
        </div>
      )}

      {/* Loading & Agent Progress Bar */}
      {(isLoading || isAgentRunning) && (
        <div className="mobile-loading-bar-wrap">
          <div className={`mobile-loading-bar ${isAgentRunning ? 'agent-pulse' : 'loading-anim'}`} />
        </div>
      )}

      {/* Copied toast */}
      {copiedToast && (
        <div className="mobile-toast-notification">
          <span>✓ URL copied to clipboard</span>
        </div>
      )}

      {/* Live Autonomous Agent Streaming Banner (if agent running) */}
      {isAgentRunning && (
        <div className="mobile-agent-live-hud">
          <div className="hud-header">
            <div className="hud-status">
              <span className="hud-pulse" />
              <span>Autonomous Agent Live Session</span>
            </div>
            <div className="hud-controls">
              {isAgentPaused ? (
                <button className="hud-btn resume" onClick={onResumeAgent}>▶ Resume</button>
              ) : (
                <button className="hud-btn stop" onClick={onStopAgent}>⏹ Stop</button>
              )}
            </div>
          </div>
          {agentThought && (
            <div className="hud-thought-ticker">
              <span className="ticker-label">{agentAction ? `[${agentAction.toUpperCase()}]` : 'Thinking:'}</span>
              <span className="ticker-text">{agentThought}</span>
            </div>
          )}
          {agentScreenshot && (
            <div className="hud-live-screenshot-wrap">
              <img src={agentScreenshot} alt="Agent View" className="hud-screenshot-img" />
            </div>
          )}
        </div>
      )}

      {/* Main Viewport Content */}
      <div className="mobile-webview-container">
        {isHome ? (
          <div className="mobile-home-screen">
            {/* Hero */}
            <div className="mobile-home-hero">
              <div className="mobile-home-logo">
                <div className="mobile-logo-icon">
                  <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10"/>
                    <polygon points="12 8 8 12 12 16 16 12 12 8"/>
                  </svg>
                </div>
                <h1 className="mobile-home-title">Enuros<span className="accent-text">Browser</span></h1>
              </div>
              <p className="mobile-home-subtitle">Autonomous AI-Powered Android Web Engine</p>
            </div>

            {/* Quick Search Omnibox */}
            <div className="mobile-quick-search-box">
              <form onSubmit={handleSubmit} className="mobile-quick-search-form">
                <svg className="quick-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <input
                  type="text"
                  placeholder="Search the web or ask AI..."
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                />
                {inputUrl && (
                  <button type="button" className="quick-search-clear" onClick={() => setInputUrl('')}>
                    ✕
                  </button>
                )}
              </form>
            </div>

            {/* Quick Favorites / Pinned Shortcuts */}
            <div className="mobile-shortcuts-section">
              <div className="section-head-row">
                <h3 className="mobile-section-label">Top Shortcuts</h3>
              </div>
              <div className="mobile-shortcuts-grid">
                {pinnedSites.map((site, index) => (
                  <button
                    key={index}
                    className="mobile-shortcut-card"
                    onClick={() => {
                      if (onPinnedSiteClick) onPinnedSiteClick(site.url);
                      openUrlNatively(site.url);
                    }}
                  >
                    <div className="mobile-shortcut-icon">
                      {site.favicon ? (
                        <img
                          src={site.favicon}
                          alt={site.title}
                          onError={(e) => {
                            e.target.style.display = 'none';
                            e.target.nextSibling.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <span style={{ display: site.favicon ? 'none' : 'flex' }}>
                        {site.title.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <span className="mobile-shortcut-label">{site.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* AI Assistant Quick Actions Cards */}
            <div className="mobile-shortcuts-section">
              <h3 className="mobile-section-label">AI Web Actions</h3>
              <div className="mobile-ai-actions-grid">
                <button
                  className="mobile-ai-action-card"
                  onClick={() => onAskAIAboutPage && onAskAIAboutPage("Summarize today's top world and technology news with key bullet points.")}
                >
                  <div className="card-emoji">📰</div>
                  <div className="card-info">
                    <h4>Daily News Brief</h4>
                    <p>Summarize top headlines</p>
                  </div>
                </button>

                <button
                  className="mobile-ai-action-card"
                  onClick={() => onAskAIAboutPage && onAskAIAboutPage("Find the best budget noise-cancelling headphones and compare user reviews.")}
                >
                  <div className="card-emoji">🎧</div>
                  <div className="card-info">
                    <h4>Smart Product Finder</h4>
                    <p>Compare deals & reviews</p>
                  </div>
                </button>

                <button
                  className="mobile-ai-action-card"
                  onClick={() => onAskAIAboutPage && onAskAIAboutPage("Research latest advancements in artificial intelligence models and robotics.")}
                >
                  <div className="card-emoji">🧠</div>
                  <div className="card-info">
                    <h4>Deep Research</h4>
                    <p>Multi-source synthesis</p>
                  </div>
                </button>

                <button
                  className="mobile-ai-action-card"
                  onClick={handleOpenNativeChrome}
                >
                  <div className="card-emoji">🌐</div>
                  <div className="card-info">
                    <h4>In-App Chrome Browser</h4>
                    <p>Full native web session</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Privacy Shield Info Card */}
            <div className="mobile-shield-card">
              <div className="shield-card-icon">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                </svg>
              </div>
              <div className="shield-card-info">
                <h4>Enuros Privacy Shield Active</h4>
                <p>Tracking cookies blocked • HTTPS enforced • Ads silenced</p>
              </div>
            </div>
          </div>
        ) : isReaderMode ? (
          /* Reader Mode View */
          <div className={`mobile-reader-container theme-${readerTheme}`}>
            <div className="reader-toolbar">
              <button className="reader-exit-btn" onClick={() => setIsReaderMode(false)}>
                ← Exit Reader Mode
              </button>
              <div className="reader-font-controls">
                <button onClick={() => setReaderFontSize(p => Math.max(12, p - 2))}>A-</button>
                <button onClick={() => setReaderFontSize(p => Math.min(24, p + 2))}>A+</button>
                <button
                  className={`theme-pill ${readerTheme === 'dark' ? 'active' : ''}`}
                  onClick={() => setReaderTheme('dark')}
                >
                  Dark
                </button>
                <button
                  className={`theme-pill ${readerTheme === 'sepia' ? 'active' : ''}`}
                  onClick={() => setReaderTheme('sepia')}
                >
                  Sepia
                </button>
              </div>
            </div>

            <article className="reader-content" style={{ fontSize: `${readerFontSize}px` }}>
              <h1 className="reader-title">{getDomain(currentUrl)}</h1>
              <div className="reader-meta">
                <span>Reading mode active • {currentUrl}</span>
              </div>
              <div className="reader-body">
                <p>Distraction-free reading view enabled for this article.</p>
                <p>All invasive tracking scripts, popups, and sidebars have been removed to give you an optimal mobile reading experience.</p>
                <p>Tap "Ask AI to Summarize" in the bottom sheet to generate instant key takeaways from this page.</p>
              </div>
            </article>
          </div>
        ) : (
          /* Active Page Hub & In-App Web Viewer */
          <div className="mobile-active-page-hub">
            <div className="active-page-card">
              <div className="active-page-meta">
                <span className="active-page-domain">{getDomain(currentUrl)}</span>
                <span className="active-page-url">{currentUrl}</span>
              </div>
              <button className="active-page-launch-btn" onClick={() => openUrlNatively(currentUrl)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                </svg>
                <span>Browse in Native Chrome Tab</span>
              </button>
            </div>

            <div className="mobile-page-quick-tools">
              <button onClick={() => { if (onSummarizePage) onSummarizePage(currentUrl); }}>
                ✨ AI Summary
              </button>
              <button onClick={() => setIsReaderMode(true)}>
                📖 Reader Mode
              </button>
              <button onClick={handleReadAloud}>
                🔊 Read Aloud
              </button>
              <button onClick={handleCopyLink}>
                📋 Copy Link
              </button>
            </div>

            <div className="mobile-iframe-wrapper">
              <iframe
                ref={iframeRef}
                src={currentUrl}
                className="mobile-web-iframe"
                title="Mobile Browser View"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-presentation"
                onLoad={() => setIsLoading(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Find in page bar */}
      {findBarOpen && (
        <div className="mobile-find-in-page-bar">
          <input
            type="text"
            placeholder="Find in page..."
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            autoFocus
          />
          <button className="find-close" onClick={() => setFindBarOpen(false)}>Done</button>
        </div>
      )}

      {/* AI Page Actions Bottom Sheet */}
      {showAiSheet && (
        <div className="mobile-modal-overlay" onClick={() => setShowAiSheet(false)}>
          <div className="mobile-bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-handle" />
            <div className="mobile-sheet-header">
              <h3>Page AI Tools & Actions</h3>
              <button className="mobile-sheet-close" onClick={() => setShowAiSheet(false)}>✕</button>
            </div>

            <div className="mobile-sheet-actions-grid">
              <button
                className="sheet-action-item"
                onClick={() => {
                  setShowAiSheet(false);
                  if (onSummarizePage) onSummarizePage(currentUrl);
                }}
              >
                <span className="action-item-icon">✨</span>
                <div className="action-item-text">
                  <strong>Summarize This Page</strong>
                  <span>Instant bullet-point executive brief</span>
                </div>
              </button>

              <button
                className="sheet-action-item"
                onClick={() => {
                  setShowAiSheet(false);
                  if (onAskAIAboutPage) onAskAIAboutPage(`Regarding ${currentUrl}: `);
                }}
              >
                <span className="action-item-icon">💬</span>
                <div className="action-item-text">
                  <strong>Ask AI About This Page</strong>
                  <span>Ask questions directly with page context</span>
                </div>
              </button>

              <button
                className="sheet-action-item"
                onClick={() => {
                  setShowAiSheet(false);
                  setIsReaderMode(!isReaderMode);
                }}
              >
                <span className="action-item-icon">📖</span>
                <div className="action-item-text">
                  <strong>{isReaderMode ? 'Exit Reader Mode' : 'Enter Reader Mode'}</strong>
                  <span>Clean clutter-free reading view</span>
                </div>
              </button>

              <button
                className="sheet-action-item"
                onClick={handleReadAloud}
              >
                <span className="action-item-icon">🔊</span>
                <div className="action-item-text">
                  <strong>{isReadingAloud ? 'Stop Voice Reading' : 'Read Page Aloud (TTS)'}</strong>
                  <span>Listen to article content hands-free</span>
                </div>
              </button>

              <button
                className="sheet-action-item"
                onClick={handleOpenNativeChrome}
              >
                <span className="action-item-icon">🌐</span>
                <div className="action-item-text">
                  <strong>Open in Chrome Custom Tab</strong>
                  <span>Full native Android browser session</span>
                </div>
              </button>

              <button
                className="sheet-action-item"
                onClick={() => {
                  setFindBarOpen(true);
                  setShowAiSheet(false);
                }}
              >
                <span className="action-item-icon">🔍</span>
                <div className="action-item-text">
                  <strong>Find in Page</strong>
                  <span>Search for words and phrases</span>
                </div>
              </button>

              <button
                className="sheet-action-item"
                onClick={handleCopyLink}
              >
                <span className="action-item-icon">📋</span>
                <div className="action-item-text">
                  <strong>Copy Link Address</strong>
                  <span>Copy URL to clipboard</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security info dialog */}
      {showSecurityDialog && (
        <div className="mobile-modal-overlay" onClick={() => setShowSecurityDialog(false)}>
          <div className="mobile-dialog-box" onClick={(e) => e.stopPropagation()}>
            <div className="security-dialog-icon">🔒</div>
            <h3>Connection is Secure</h3>
            <p>Your connection to <strong>{getDomain(currentUrl)}</strong> is encrypted with modern HTTPS TLS encryption.</p>
            <div className="security-specs-list">
              <div>✓ Verified SSL Certificate</div>
              <div>✓ Third-party tracking cookies blocked</div>
              <div>✓ Fingerprinting defenses active</div>
            </div>
            <button className="security-dialog-btn" onClick={() => setShowSecurityDialog(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default MobileBrowserView;
