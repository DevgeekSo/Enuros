import { useState, useRef, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import {
  fetchBookmarks,
  syncBookmarks,
  fetchTabsAndMessages,
  upsertTab,
  dbDeleteTab,
  syncMessagesForTab
} from './supabaseSync';
import useSettings, { getSearchUrl } from './hooks/useSettings';
import MobileBrowserView from './components/MobileBrowserView';
import MobileChat from './components/MobileChat';
import MobileTabManager from './components/MobileTabManager';
import MobileSettings from './components/MobileSettings';
import MobileAgentsPanel from './components/MobileAgentsPanel';
import MobileCommunityTab from './components/MobileCommunityTab';
import MobileIntegrationsPanel from './components/MobileIntegrationsPanel';
import MobileHistoryPanel from './components/MobileHistoryPanel';
import AuthScreen from './components/AuthScreen';
import SplashScreen from './components/SplashScreen';
import './index.css';

// Get server URL from env or localStorage
const getServerUrl = () => {
  const saved = localStorage.getItem('aimy_server_url');
  if (saved && saved !== 'ws://192.168.1.100:5000') return saved;
  return import.meta.env.VITE_SERVER_URL || 'ws://localhost:5000';
};

function App() {
  // ─── State ───
  const [chatHistory, setChatHistory] = useState([
    { id: Date.now(), title: 'New Tab', url: '', messages: [], isRunning: false, isPaused: false, mode: 'browsing', isPrivate: false }
  ]);
  const [currentChatId, setCurrentChatId] = useState(chatHistory[0].id);
  const [bookmarks, setBookmarks] = useState([]);
  const [browsingHistory, setBrowsingHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('aimy_browsing_history') || '[]'); } catch { return []; }
  });
  const [pinnedSites, setPinnedSites] = useState([
    { title: 'Google', url: 'https://www.google.com', favicon: 'https://www.google.com/favicon.ico' },
    { title: 'YouTube', url: 'https://www.youtube.com', favicon: 'https://www.youtube.com/favicon.ico' },
    { title: 'GitHub', url: 'https://www.github.com', favicon: 'https://github.com/favicon.ico' },
    { title: 'Wikipedia', url: 'https://www.wikipedia.org', favicon: 'https://wikipedia.org/favicon.ico' },
    { title: 'Reddit', url: 'https://www.reddit.com', favicon: 'https://www.reddit.com/favicon.ico' },
    { title: 'Twitter/X', url: 'https://x.com', favicon: 'https://abs.twimg.com/favicons/twitter.3.ico' }
  ]);

  // Active view: 'browser' | 'chat' | 'agents' | 'community' | 'tabs' | 'bookmarks' | 'history' | 'integrations' | 'settings'
  const [activeView, setActiveView] = useState('browser');
  const [user, setUser] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const [splashProgress, setSplashProgress] = useState(0);
  const [splashStatus, setSplashStatus] = useState('Initializing Secure Core...');
  const [serverUrl, setServerUrl] = useState(getServerUrl);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState('llama-3.2-vision');

  // Live Agent HUD state
  const [agentScreenshot, setAgentScreenshot] = useState(null);
  const [agentThought, setAgentThought] = useState('');
  const [agentAction, setAgentAction] = useState('');

  // Custom agents state
  const [agents, setAgents] = useState(() => {
    try {
      const saved = localStorage.getItem('aimy_agents');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  useEffect(() => {
    localStorage.setItem('aimy_agents', JSON.stringify(agents));
  }, [agents]);

  const socketsRef = useRef({});
  const messagesEndRef = useRef(null);
  const prevChatHistoryRef = useRef([]);

  // ─── Settings ───
  const { settings, updateSetting, resetSettings } = useSettings();

  // ─── Splash Screen ───
  useEffect(() => {
    const start = Date.now();
    const duration = 2000;
    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(Math.round((elapsed / duration) * 100), 100);
      setSplashProgress(pct);
      if (pct < 30) setSplashStatus('Initializing Secure Core...');
      else if (pct < 65) setSplashStatus('Connecting AI Engine...');
      else if (pct < 90) setSplashStatus('Syncing Workspace...');
      else setSplashStatus('Launching Mobile Browser...');
      if (elapsed >= duration) {
        clearInterval(interval);
        setShowSplash(false);
      }
    }, 30);
    return () => clearInterval(interval);
  }, []);

  // ─── Auth ───
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // ─── Persist browsing history ───
  useEffect(() => {
    localStorage.setItem('aimy_browsing_history', JSON.stringify(browsingHistory));
  }, [browsingHistory]);

  // ─── Sync key (consistent with desktop) ───
  const [syncKey, setSyncKey] = useState(() => {
    let key = localStorage.getItem('aimy_sync_key');
    if (!key) {
      const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
      let k = 'sync_';
      for (let i = 0; i < 6; i++) k += chars.charAt(Math.floor(Math.random() * chars.length));
      localStorage.setItem('aimy_sync_key', k);
      key = k;
    }
    return key;
  });

  useEffect(() => {
    if (user?.email) setSyncKey(user.email);
  }, [user]);

  const tabSyncKey = `${syncKey}_mobile`;

  // ─── Supabase Cloud Sync ───
  const [isSynced, setIsSynced] = useState(false);

  useEffect(() => {
    let active = true;
    setIsSynced(false);
    async function loadData() {
      try {
        const dbBookmarks = await fetchBookmarks(syncKey);
        const dbTabs = await fetchTabsAndMessages(tabSyncKey);
        if (!active) return;
        if (dbBookmarks?.length > 0) {
          setBookmarks(dbBookmarks.map(b => ({ title: b.title, url: b.url, favicon: b.favicon || null })));
        } else if (bookmarks.length > 0) {
          await syncBookmarks(syncKey, bookmarks);
        }
        if (dbTabs?.length > 0) {
          setChatHistory(dbTabs);
          setCurrentChatId(dbTabs[0].id);
        } else if (chatHistory.length > 0) {
          for (const tab of chatHistory) {
            await upsertTab(tabSyncKey, tab);
            if (tab.messages?.length > 0) await syncMessagesForTab(tab.id, tab.messages);
          }
        }
      } catch (err) {
        console.warn('Sync failed:', err);
      } finally {
        if (active) setIsSynced(true);
      }
    }
    loadData();
    return () => { active = false; };
  }, [syncKey, tabSyncKey]);

  useEffect(() => {
    if (isSynced) syncBookmarks(syncKey, bookmarks);
  }, [bookmarks, syncKey, isSynced]);

  useEffect(() => {
    if (!isSynced) { prevChatHistoryRef.current = chatHistory; return; }
    const prev = prevChatHistoryRef.current;
    prev.forEach(prevTab => {
      if (!chatHistory.some(t => t.id === prevTab.id)) dbDeleteTab(prevTab.id);
    });
    chatHistory.forEach(tab => {
      const prevTab = prev.find(t => t.id === tab.id);
      const changed = !prevTab || prevTab.title !== tab.title || prevTab.url !== tab.url || prevTab.favicon !== tab.favicon;
      const msgsChanged = !prevTab || JSON.stringify(prevTab.messages) !== JSON.stringify(tab.messages);
      if (changed) upsertTab(tabSyncKey, tab);
      if (msgsChanged) syncMessagesForTab(tab.id, tab.messages);
    });
    prevChatHistoryRef.current = chatHistory;
  }, [chatHistory, tabSyncKey, isSynced]);

  // ─── Current active state ───
  const activeChat = chatHistory.find(c => c.id === currentChatId) || chatHistory[0];
  const messages = activeChat?.messages || [];
  const currentUrl = activeChat?.url || '';
  const isAgentRunning = !!activeChat?.isRunning;
  const isAgentPaused = !!activeChat?.isPaused;

  const getTitleFromUrl = (url) => {
    if (!url || url === 'about:blank' || url.startsWith('Starting browser')) return 'New Tab';
    try {
      const parsed = new URL(url);
      let hostname = parsed.hostname.replace('www.', '');
      return hostname.charAt(0).toUpperCase() + hostname.slice(1);
    } catch { return url; }
  };

  const addToHistory = useCallback((url, title, favicon) => {
    if (!url || url === 'about:blank' || url.startsWith('Starting browser')) return;
    setBrowsingHistory(prev => {
      const cleanUrl = url.trim();
      if (prev[0]?.url === cleanUrl) {
        return [{ ...prev[0], title: title || prev[0].title, favicon: favicon || prev[0].favicon, timestamp: Date.now() }, ...prev.slice(1)];
      }
      return [{ id: Date.now(), url: cleanUrl, title: title || getTitleFromUrl(cleanUrl), favicon, timestamp: Date.now() }, ...prev].slice(0, 500);
    });
  }, []);

  const setCurrentUrl = useCallback((urlVal) => {
    setChatHistory(prev => prev.map(chat => {
      if (chat.id === currentChatId) {
        let title = chat.title;
        if (!title || title === 'New Tab' || title.startsWith('http')) title = getTitleFromUrl(urlVal);
        addToHistory(urlVal, title, chat.favicon);
        return { ...chat, url: urlVal, title };
      }
      return chat;
    }));
  }, [currentChatId, addToHistory]);

  const loadUrl = (url) => {
    setCurrentUrl(url);
    setActiveView('browser');
  };

  const handleNewTab = (isPrivate = false) => {
    const newTab = {
      id: Date.now(),
      title: isPrivate ? 'New Private Tab' : 'New Tab',
      url: '',
      messages: [],
      isRunning: false,
      isPaused: false,
      mode: 'browsing',
      isPrivate
    };
    setChatHistory(prev => [...prev, newTab]);
    setCurrentChatId(newTab.id);
    setActiveView('browser');
  };

  const handleDeleteTab = (id) => {
    if (socketsRef.current[id]) {
      try { socketsRef.current[id].close(); } catch {}
      delete socketsRef.current[id];
    }
    if (chatHistory.length <= 1) {
      const newTab = { id: Date.now(), title: 'New Tab', url: '', messages: [], isRunning: false, isPaused: false, mode: 'browsing', isPrivate: false };
      setChatHistory([newTab]);
      setCurrentChatId(newTab.id);
      return;
    }
    if (currentChatId === id) {
      const remaining = chatHistory.filter(c => c.id !== id);
      setCurrentChatId(remaining[0].id);
    }
    setChatHistory(prev => prev.filter(c => c.id !== id));
  };

  const handleCloseAllTabs = () => {
    Object.values(socketsRef.current).forEach(ws => { try { ws.close(); } catch {} });
    socketsRef.current = {};
    const newTab = { id: Date.now(), title: 'New Tab', url: '', messages: [], isRunning: false, isPaused: false, mode: 'browsing', isPrivate: false };
    setChatHistory([newTab]);
    setCurrentChatId(newTab.id);
    setActiveView('browser');
  };

  const handleBookmarkToggle = (url, favicon = null) => {
    if (!url || url.startsWith('about:')) return;
    setBookmarks(prev => {
      if (prev.some(b => b.url === url)) return prev.filter(b => b.url !== url);
      let title = url;
      try {
        const p = new URL(url);
        title = p.hostname.replace('www.', '');
        title = title.charAt(0).toUpperCase() + title.slice(1);
      } catch {}
      return [...prev, { title, url, favicon }];
    });
  };

  const handleBookmarkDelete = (url) => {
    setBookmarks(prev => prev.filter(b => b.url !== url));
  };

  const handleHistoryDelete = (id) => {
    setBrowsingHistory(prev => prev.filter((item, idx) => (item.id || idx) !== id));
  };

  const handleClearHistory = () => {
    setBrowsingHistory([]);
  };

  const handleClearChat = () => {
    setChatHistory(prev => prev.map(c => c.id === currentChatId ? { ...c, messages: [] } : c));
  };

  const handleModeChange = (tabId, newMode) => {
    setChatHistory(prev => prev.map(chat => {
      if (chat.id === tabId) {
        const urlToSet = (newMode !== 'chat' && (!chat.url || chat.url === 'about:blank')) ? 'https://www.google.com' : chat.url;
        return { ...chat, mode: newMode, url: urlToSet };
      }
      return chat;
    }));
  };

  const selectTab = (tabId) => {
    setCurrentChatId(tabId);
    setActiveView('browser');
  };

  const isBookmarked = bookmarks.some(b => b.url === currentUrl);

  // ─── WebSocket Task Runner (Direct Bridge) ───
  const resumeTask = () => {
    const ws = socketsRef.current[currentChatId];
    if (ws) {
      ws.send(JSON.stringify({ type: 'resume' }));
      setChatHistory(prev => prev.map(chat => chat.id === currentChatId ? {
        ...chat,
        isPaused: false,
        messages: [...chat.messages, { role: 'user', text: '(Resumed action)' }]
      } : chat));
    }
  };

  const stopTask = () => {
    const ws = socketsRef.current[currentChatId];
    if (ws) {
      try { ws.send(JSON.stringify({ type: 'stop' })); ws.close(); } catch {}
      delete socketsRef.current[currentChatId];
    }
    setChatHistory(prev => prev.map(chat => chat.id === currentChatId ? {
      ...chat,
      isRunning: false,
      isPaused: false,
      messages: [...chat.messages, { role: 'ai', text: '⏹ Agent task stopped by user.', type: 'status' }]
    } : chat));
  };

  const startTask = (task, mode = 'browsing') => {
    if (!task.trim()) return;
    const targetChatId = currentChatId;

    setChatHistory(prev => prev.map(chat => {
      if (chat.id === targetChatId) {
        const isUrlBlank = !chat.url || chat.url === 'about:blank';
        return {
          ...chat,
          isRunning: true,
          isPaused: false,
          url: (mode === 'browsing' && isUrlBlank) ? 'Starting browser session...' : chat.url,
          messages: [...chat.messages, { role: 'user', text: task }]
        };
      }
      return chat;
    }));

    if (socketsRef.current[targetChatId]) {
      try { socketsRef.current[targetChatId].close(); } catch {}
    }

    try {
      const ws = new WebSocket(serverUrl);
      socketsRef.current[targetChatId] = ws;

      ws.onopen = () => {
        const chat = prevChatHistoryRef.current.find(c => c.id === targetChatId);
        ws.send(JSON.stringify({
          type: 'start',
          task,
          mode,
          chatId: targetChatId,
          model: selectedModel,
          history: chat?.messages || []
        }));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          switch (data.type) {
            case 'screenshot':
              if (data.image) setAgentScreenshot(data.image);
              if (data.url) setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, url: data.url } : c));
              break;
            case 'status':
              setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, messages: [...c.messages, { role: 'ai', text: data.text, type: 'status' }] } : c));
              break;
            case 'agent_thought':
              setAgentThought(data.thought || '');
              setAgentAction(data.action || '');
              setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, messages: [...c.messages, { role: 'ai', text: `Action: ${(data.action || '').toUpperCase()}\nThought: ${data.thought}`, type: 'running' }] } : c));
              break;
            case 'paused':
              setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, isPaused: true, messages: [...c.messages, { role: 'ai', text: `⏸️ PAUSED: ${data.message}`, type: 'paused' }] } : c));
              break;
            case 'completed':
              setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, isRunning: false, messages: [...c.messages, { role: 'ai', text: data.answer || 'Task completed.', type: 'completed' }] } : c));
              break;
            case 'error':
              setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, isRunning: false, messages: [...c.messages, { role: 'ai', text: `Error: ${data.message}`, type: 'error' }] } : c));
              break;
          }
        } catch {}
      };

      ws.onerror = () => {
        setChatHistory(prev => prev.map(c => c.id === targetChatId ? {
          ...c,
          isRunning: false,
          messages: [...c.messages, { role: 'ai', text: `Server bridge (${serverUrl}) is unreachable. Check Settings → Bridge or start backend.`, type: 'error' }]
        } : chat));
      };

      ws.onclose = () => {
        setChatHistory(prev => prev.map(c => c.id === targetChatId ? { ...c, isRunning: false } : c));
      };
    } catch (err) {
      console.warn('WebSocket connection error:', err);
    }

    if (mode === 'browsing') setActiveView('browser');
    else setActiveView('chat');
  };

  const handleAskAIAboutPage = (query) => {
    setActiveView('chat');
    startTask(query, 'chat');
  };

  const handleSummarizePage = (url) => {
    setActiveView('chat');
    startTask(`Summarize the contents, key points, and executive takeaways of this webpage: ${url}`, 'browsing');
  };

  const handleRunAgent = (agent) => {
    startTask(`Run autonomous agent ${agent.name}: ${agent.system_prompt || agent.description}`, 'browsing');
  };

  const handleChatWithAgent = (agent) => {
    setActiveView('chat');
    startTask(`Hello ${agent.name}! Let's discuss your capabilities.`, 'chat');
  };

  // ─── Cleanup ───
  useEffect(() => {
    return () => { Object.values(socketsRef.current).forEach(ws => { try { ws.close(); } catch {} }); };
  }, []);

  const updateServerUrl = (url) => {
    setServerUrl(url);
    localStorage.setItem('aimy_server_url', url);
  };

  if (showSplash) return <SplashScreen progress={splashProgress} statusText={splashStatus} />;
  if (!user) return <AuthScreen />;

  return (
    <div className="app-mobile">
      {/* Main Content Area */}
      <div className="app-mobile-content">
        {/* 1. Browser View */}
        <div className={`view-panel ${activeView === 'browser' ? 'active' : 'inactive-left'}`}>
          <MobileBrowserView
            tabId={activeChat?.id}
            currentUrl={currentUrl}
            onUrlChange={setCurrentUrl}
            isBookmarked={isBookmarked}
            onBookmarkToggle={handleBookmarkToggle}
            onTitleChange={(title) => setChatHistory(prev => prev.map(c => c.id === currentChatId ? { ...c, title } : c))}
            onFaviconChange={(favicon) => setChatHistory(prev => prev.map(c => c.id === currentChatId ? { ...c, favicon } : c))}
            isAgentRunning={isAgentRunning}
            isAgentPaused={isAgentPaused}
            agentScreenshot={agentScreenshot}
            agentThought={agentThought}
            agentAction={agentAction}
            onResumeAgent={resumeTask}
            onStopAgent={stopTask}
            onAskAIAboutPage={handleAskAIAboutPage}
            onSummarizePage={handleSummarizePage}
            pinnedSites={pinnedSites}
            onPinnedSiteClick={loadUrl}
            bookmarks={bookmarks}
            settings={settings}
            onOpenSettings={() => setActiveView('settings')}
            searchUrlResolver={(query) => getSearchUrl(settings, query)}
            tabCount={chatHistory.length}
            onTabsClick={() => setActiveView('tabs')}
            onMenuOpen={() => setMenuOpen(true)}
          />
        </div>

        {/* 2. AI Chat View */}
        <div className={`view-panel ${activeView === 'chat' ? 'active' : 'inactive-right'}`}>
          <MobileChat
            messages={messages}
            onSend={startTask}
            isAgentRunning={isAgentRunning}
            isAgentPaused={isAgentPaused}
            onResume={resumeTask}
            onStop={stopTask}
            onClearChat={handleClearChat}
            mode={activeChat?.mode || 'browsing'}
            onModeChange={(mode) => handleModeChange(currentChatId, mode)}
            messagesEndRef={messagesEndRef}
            serverUrl={serverUrl}
            selectedModel={selectedModel}
            onModelChange={setSelectedModel}
          />
        </div>

        {/* 3. AI Agents Hub View */}
        <div className={`view-panel ${activeView === 'agents' ? 'active' : 'inactive-right'}`}>
          <MobileAgentsPanel
            agents={agents}
            onCreateAgent={(newAgent) => setAgents(prev => [newAgent, ...prev])}
            onRunAgent={handleRunAgent}
            onChatWithAgent={handleChatWithAgent}
            onDeleteAgent={(id) => setAgents(prev => prev.filter(a => a.id !== id))}
            onClose={() => setActiveView('browser')}
          />
        </div>

        {/* 4. Community Hub View */}
        <div className={`view-panel ${activeView === 'community' ? 'active' : 'inactive-right'}`}>
          <MobileCommunityTab
            user={user}
            onUsePrompt={(prompt) => {
              setActiveView('chat');
              startTask(prompt, 'chat');
            }}
            onRunAgent={handleRunAgent}
          />
        </div>

        {/* 5. Tabs Manager */}
        <div className={`view-panel ${activeView === 'tabs' ? 'active' : 'inactive-right'}`}>
          <MobileTabManager
            tabs={chatHistory}
            currentTabId={currentChatId}
            onSelectTab={selectTab}
            onCloseTab={handleDeleteTab}
            onNewTab={handleNewTab}
            onCloseAllTabs={handleCloseAllTabs}
          />
        </div>

        {/* 6. Bookmarks View */}
        <div className={`view-panel ${activeView === 'bookmarks' ? 'active' : 'inactive-right'}`}>
          <div className="mobile-bookmarks-view">
            <div className="mobile-panel-header">
              <div className="mobile-panel-title-wrap">
                <button className="mobile-back-btn" onClick={() => setActiveView('browser')}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
                  </svg>
                </button>
                <div>
                  <h2>Saved Bookmarks</h2>
                  <span className="mobile-panel-sub">{bookmarks.length} saved pages</span>
                </div>
              </div>
            </div>

            {bookmarks.length === 0 ? (
              <div className="mobile-empty-panel-state">
                <div className="empty-panel-icon">⭐</div>
                <h4>No bookmarks saved yet</h4>
                <p>Tap the star icon in the top address bar while browsing to bookmark any web page.</p>
              </div>
            ) : (
              <div className="bookmarks-list">
                {bookmarks.map((bk, i) => (
                  <div key={i} className="bookmark-item" onClick={() => loadUrl(bk.url)}>
                    <div className="bookmark-favicon">
                      {bk.favicon ? (
                        <img src={bk.favicon} alt="" onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='flex'; }} />
                      ) : null}
                      <span style={{ display: bk.favicon ? 'none' : 'flex' }}>{(bk.title || 'B').charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="bookmark-info">
                      <div className="bookmark-title">{bk.title}</div>
                      <div className="bookmark-url">{bk.url}</div>
                    </div>
                    <button className="bookmark-delete" onClick={(e) => { e.stopPropagation(); handleBookmarkDelete(bk.url); }}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 7. History View */}
        <div className={`view-panel ${activeView === 'history' ? 'active' : 'inactive-right'}`}>
          <MobileHistoryPanel
            history={browsingHistory}
            onLoadUrl={loadUrl}
            onDeleteHistoryItem={handleHistoryDelete}
            onClearHistory={handleClearHistory}
            onClose={() => setActiveView('browser')}
          />
        </div>

        {/* 8. Integrations & API Keys View */}
        <div className={`view-panel ${activeView === 'integrations' ? 'active' : 'inactive-right'}`}>
          <MobileIntegrationsPanel onClose={() => setActiveView('settings')} />
        </div>

        {/* 9. Settings View */}
        <div className={`view-panel ${activeView === 'settings' ? 'active' : 'inactive-right'}`}>
          <MobileSettings
            settings={settings}
            updateSetting={updateSetting}
            resetSettings={resetSettings}
            user={user}
            serverUrl={serverUrl}
            onServerUrlChange={updateServerUrl}
            onOpenIntegrations={() => setActiveView('integrations')}
            onClose={() => setActiveView('browser')}
          />
        </div>
      </div>

      {/* Modern Mobile Bottom Navigation (5 Primary Tabs) */}
      <div className="mobile-bottom-nav">
        <button className={`nav-item ${activeView === 'browser' ? 'active' : ''}`} onClick={() => setActiveView('browser')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          </svg>
          <span>Browse</span>
        </button>

        <button className={`nav-item ${activeView === 'chat' ? 'active' : ''}`} onClick={() => setActiveView('chat')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
          {isAgentRunning && <span className="nav-item-pulse-dot" />}
          <span>AI Chat</span>
        </button>

        <button className={`nav-item ${activeView === 'agents' ? 'active' : ''}`} onClick={() => setActiveView('agents')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="10" rx="2"/>
            <circle cx="12" cy="5" r="2"/>
            <path d="M12 7v4"/>
            <line x1="8" y1="16" x2="8" y2="16"/>
            <line x1="16" y1="16" x2="16" y2="16"/>
          </svg>
          <span>Agents</span>
        </button>

        <button className={`nav-item ${activeView === 'community' ? 'active' : ''}`} onClick={() => setActiveView('community')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <span>Community</span>
        </button>

        <button className={`nav-item ${['settings', 'history', 'bookmarks', 'integrations', 'tabs'].includes(activeView) ? 'active' : ''}`} onClick={() => setMenuOpen(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
          <span>More</span>
        </button>
      </div>

      {/* Main Unified Drawer / Menu Sheet */}
      {menuOpen && (
        <>
          <div className="menu-overlay" onClick={() => setMenuOpen(false)} />
          <div className="menu-sheet">
            <div className="menu-handle" />

            <div className="menu-sheet-header-title">
              <h3>AimyBrowser Quick Menu</h3>
            </div>

            <div className="menu-quick-grid">
              <button className="menu-quick-card" onClick={() => { handleNewTab(); setMenuOpen(false); }}>
                <span className="card-icon">➕</span>
                <span>New Tab</span>
              </button>
              <button className="menu-quick-card" onClick={() => { setActiveView('tabs'); setMenuOpen(false); }}>
                <span className="card-icon">📑</span>
                <span>Tabs ({chatHistory.length})</span>
              </button>
              <button className="menu-quick-card" onClick={() => { setActiveView('bookmarks'); setMenuOpen(false); }}>
                <span className="card-icon">⭐</span>
                <span>Bookmarks</span>
              </button>
              <button className="menu-quick-card" onClick={() => { setActiveView('history'); setMenuOpen(false); }}>
                <span className="card-icon">🕒</span>
                <span>History</span>
              </button>
            </div>

            <div className="menu-divider" />

            <button className="menu-item" onClick={() => { setActiveView('integrations'); setMenuOpen(false); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
              </svg>
              <span>API Keys & Integrations</span>
            </button>

            <button className="menu-item" onClick={() => { setActiveView('settings'); setMenuOpen(false); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09"/>
              </svg>
              <span>Settings & Privacy Shield</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default App;
