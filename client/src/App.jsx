import { useState, useRef, useEffect, useCallback } from 'react';
import Chat from './components/Chat';
import BrowserView from './components/BrowserView';
import Sidebar from './components/Sidebar';
import Settings from './components/Settings';
import CommunityTab from './components/CommunityTab';
import useSettings, { getSearchUrl } from './hooks/useSettings';
import { supabase } from './supabaseClient';
import './index.css';
import SplashScreen from './components/SplashScreen';
import AuthScreen from './components/AuthScreen';
import AgentsPanel from './components/AgentsPanel';
import IntegrationsPanel from './components/IntegrationsPanel';
import AgentChat from './components/AgentChat';
import {
  fetchBookmarks,
  syncBookmarks,
  fetchBrowsingHistory,
  addHistoryEntry,
  deleteHistoryEntry,
  clearBrowsingHistory,
  fetchSearches,
  addSearchEntry,
  clearSearches,
  fetchAutomations,
  saveAutomation,
  deleteAutomation,
  fetchTabsAndMessages,
  upsertTab,
  dbDeleteTab,
  syncMessagesForTab,
  fetchTabById
} from './supabaseSync';

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  horizontalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const SERVER_HTTP_URL = (import.meta.env.VITE_SERVER_URL || 'http://localhost:5000').replace(/^ws/, 'http');
const SERVER_WS_URL = (import.meta.env.VITE_SERVER_URL || 'ws://localhost:5000').replace(/^http/, 'ws');

function SortableTab({ tab, isActive, onClick, onClose, onDoubleClick, onContextMenu }) {
  const lastClickTimeRef = useRef(0);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tab.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`app-tab ${isActive ? 'active' : ''} ${isDragging ? 'dragging' : ''}`}
      {...attributes}
      {...listeners}
      onPointerDown={(e) => {
        // Allow pointer down to trigger drag
        if (listeners && listeners.onPointerDown) {
          listeners.onPointerDown(e);
        }
      }}
      onClick={(e) => {
        const now = Date.now();
        if (now - lastClickTimeRef.current < 300) {
          // Double click detected
          if (onDoubleClick) onDoubleClick(e);
          lastClickTimeRef.current = 0; // Reset
        } else {
          // Single click
          lastClickTimeRef.current = now;
          onClick();
        }
      }}
      onContextMenu={(e) => {
        if (onContextMenu) onContextMenu(e, tab);
      }}
    >
      <span className="app-tab-icon">
        {tab.isLoading ? (
          <div className="tab-loading-spinner" title="Loading..."></div>
        ) : (
          <>
            {tab.favicon ? (
              <img 
                src={tab.favicon} 
                alt="" 
                style={{ width: '16px', height: '16px', borderRadius: '3px' }} 
                onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
              />
            ) : null}
            <svg 
              width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              style={{ display: tab.favicon ? 'none' : 'block' }}
            >
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="2" y1="12" x2="22" y2="12"></line>
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
            </svg>
          </>
        )}
      </span>
      <span className="app-tab-title" title={tab.isLoading ? 'Loading...' : (tab.title || 'New Tab')}>
        {tab.isLoading ? 'Loading...' : (tab.title || 'New Tab')}
      </span>

      <button 
        className="app-tab-close-btn"
        onPointerDown={(e) => e.stopPropagation()} // Prevent dragging when clicking close
        onClick={(e) => onClose(tab.id, e)}
        title="Close Tab"
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
  );
}


function App() {
  const initialTabId = new URLSearchParams(window.location.search).get('tabId') || '';
  const [defaultTabId] = useState(() => (initialTabId ? parseInt(initialTabId, 10) : Date.now()));
  const initialUrl = new URLSearchParams(window.location.search).get('initialUrl') || '';
  const isPrivateWindow = new URLSearchParams(window.location.search).get('isPrivateWindow') === 'true';
  const initialTitle = initialUrl ? (function() {
    try {
      const parsed = new URL(initialUrl);
      let hostname = parsed.hostname.replace('www.', '');
      return hostname.charAt(0).toUpperCase() + hostname.slice(1);
    } catch (e) {
      return initialUrl;
    }
  })() : (isPrivateWindow ? 'New Private Tab' : 'New Tab');

  const [chatHistory, setChatHistory] = useState([
    { id: defaultTabId, title: initialTitle, url: initialUrl, messages: [], isRunning: false, isPaused: false, mode: 'browsing', isPrivate: isPrivateWindow }
  ]);
  const [currentChatId, setCurrentChatId] = useState(defaultTabId);
  const [bookmarks, setBookmarks] = useState([]);
  const [automations, setAutomations] = useState([]);
  const [browsingHistory, setBrowsingHistory] = useState([]);
  const [searches, setSearches] = useState([]);

  // AI Agents & Integrations state (strictly per-user)
  const [agents, setAgents] = useState([]);
  const [activeAgent, setActiveAgent] = useState(null);
  const [integrations, setIntegrations] = useState([]);
  const [isLoadingIntegrations, setIsLoadingIntegrations] = useState(false);

  const [isChatMinimized, setIsChatMinimized] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false); // Default to collapsed rail
  const [downloads, setDownloads] = useState({});
  const [centerView, setCenterView] = useState('chat'); // 'chat' | 'tabs' | 'bookmarks' | 'search'
  const [mobileActiveView, setMobileActiveView] = useState('chat'); // 'chat' | 'browser'
  const [pinnedSites, setPinnedSites] = useState([
    { title: 'Google', url: 'https://www.google.com', favicon: 'https://www.google.com/favicon.ico' },
    { title: 'YouTube', url: 'https://www.youtube.com', favicon: 'https://www.youtube.com/favicon.ico' },
    { title: 'GitHub', url: 'https://www.github.com', favicon: 'https://github.com/favicon.ico' },
    { title: 'Wikipedia', url: 'https://www.wikipedia.org', favicon: 'https://wikipedia.org/favicon.ico' }
  ]);
  const [draggedTabId, setDraggedTabId] = useState(null);
  const [dragOverTabId, setDragOverTabId] = useState(null);
  const [showZoomIndicator, setShowZoomIndicator] = useState(false);
  const zoomTimeoutRef = useRef(null);
  const [user, setUser] = useState(null);
  const userRef = useRef(null);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const [showSplash, setShowSplash] = useState(true);
  const [splashProgress, setSplashProgress] = useState(0);
  const [splashStatus, setSplashStatus] = useState('Initializing Secure Core...');

  useEffect(() => {
    const startTime = Date.now();
    const duration = 2200; // 2.2 seconds total minimum splash duration
    
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progressPercent = Math.min(Math.round((elapsed / duration) * 100), 100);
      
      setSplashProgress(progressPercent);
      
      if (progressPercent < 30) {
        setSplashStatus('Initializing Secure Core...');
      } else if (progressPercent < 65) {
        setSplashStatus('Checking Authentication Session...');
      } else if (progressPercent < 90) {
        setSplashStatus('Syncing Bookmarks & Workspace...');
      } else {
        setSplashStatus('Launching Sandbox...');
      }
      
      if (elapsed >= duration) {
        clearInterval(interval);
        setShowSplash(false);
      }
    }, 30);

    return () => clearInterval(interval);
  }, []);

  const [tabContextMenu, setTabContextMenu] = useState({ visible: false, x: 0, y: 0, tabId: null });

  useEffect(() => {
    const closeTabMenu = () => setTabContextMenu(prev => ({ ...prev, visible: false }));
    const handleKey = (e) => { if (e.key === 'Escape') closeTabMenu(); };
    if (tabContextMenu.visible) {
      document.addEventListener('mousedown', closeTabMenu);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', closeTabMenu);
      document.removeEventListener('keydown', handleKey);
    };
  }, [tabContextMenu.visible]);

  const openTabMenu = useCallback((e, tab) => {
    if (e) e.preventDefault();
    setTabContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY + 10,
      tabId: tab.id
    });
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    try {
      const { ipcRenderer } = window.require('electron');
      const handleAuthCallback = async (event, url) => {
        try {
          console.log("Received auth callback:", url);
          const parsedUrl = new URL(url);
          
          const code = parsedUrl.searchParams.get('code');
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) console.error('Error exchanging code:', error);
            else console.log("Session set from code!");
            return;
          }

          const hash = parsedUrl.hash.substring(1);
          if (hash) {
            const params = new URLSearchParams(hash);
            const access_token = params.get('access_token');
            const refresh_token = params.get('refresh_token');
            if (access_token && refresh_token) {
              const { error } = await supabase.auth.setSession({ access_token, refresh_token });
              if (error) console.error('Error setting session:', error);
              else console.log("Session set from access_token!");
            }
          }
        } catch (err) {
          console.error('Failed to parse auth callback URL', err);
        }
      };
      
      ipcRenderer.on('auth-callback', handleAuthCallback);
      return () => ipcRenderer.off('auth-callback', handleAuthCallback);
    } catch (e) {}
  }, []);

  // Settings hook
  const { settings, updateSetting, getSetting, resetSettings, exportSettings, importSettings } = useSettings();

  useEffect(() => {
    // Load enabled extensions on startup
    const loadExtensions = async () => {
      try {
        const { ipcRenderer } = window.require('electron');
        const extensions = settings.extensions || [];
        for (const ext of extensions) {
          if (ext.enabled) {
            await ipcRenderer.invoke('load-extension', ext.path);
          }
        }
      } catch (e) {
        console.warn('Failed to load extensions on startup:', e);
      }
    };
    loadExtensions();
  }, []); // Run once on mount

  const triggerZoomIndicator = useCallback(() => {
    setShowZoomIndicator(true);
    if (zoomTimeoutRef.current) {
      clearTimeout(zoomTimeoutRef.current);
    }
    zoomTimeoutRef.current = setTimeout(() => {
      setShowZoomIndicator(false);
    }, 1500);
  }, []);
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [activeTabDragId, setActiveTabDragId] = useState(null);
  const [isDetachedDrag, setIsDetachedDrag] = useState(false);
  const closedTabsRef = useRef([]);
  const urlBarRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const isTabDetachedRef = useRef(false);

  const tabDragModifier = ({ transform }) => {
    if (!isTabDetachedRef.current && Math.abs(transform.y) > 40) {
      isTabDetachedRef.current = true;
    } else if (isTabDetachedRef.current && Math.abs(transform.y) < 20) {
      isTabDetachedRef.current = false;
    }
    
    if (isTabDetachedRef.current) {
      return {
        ...transform,
        y: transform.y > 0 ? transform.y - 20 : transform.y + 20
      };
    }
    return {
      ...transform,
      y: 0,
    };
  };

  const handleDragStart = (event) => {
    isTabDetachedRef.current = false;
    setIsDetachedDrag(false);
    setActiveTabDragId(event.active.id);
  };

  const handleDragMove = (event) => {
    if (!isDetachedDrag && isTabDetachedRef.current) {
      setIsDetachedDrag(true);
    } else if (isDetachedDrag && !isTabDetachedRef.current) {
      setIsDetachedDrag(false);
    }
  };

  const handleDragCancel = () => {
    setActiveTabDragId(null);
    setIsDetachedDrag(false);
    try {
      const { ipcRenderer } = window.require('electron');
      ipcRenderer.send('hide-drag-ghost');
    } catch(e) {}
  };

  const handleDragEnd = (event) => {
    setActiveTabDragId(null);
    setIsDetachedDrag(false);
    const { active, over } = event;

    if (isTabDetachedRef.current) {
      isTabDetachedRef.current = false; // Reset
      const tab = chatHistory.find(t => t.id === active.id);
      try {
        const { ipcRenderer } = window.require('electron');
        ipcRenderer.send('hide-drag-ghost');
        if (tab) {
          const point = ipcRenderer.sendSync('get-cursor-screen-point');
          ipcRenderer.send('tab-dropped-at', point.x, point.y, tab, myWindowId, chatHistory.length === 1);
        }
      } catch (e) {}
      return;
    }

    if (over && active.id !== over.id) {
      setChatHistory((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  useEffect(() => {
    let animationFrame;
    if (isDetachedDrag && activeTabDragId) {
      try {
        const tab = chatHistory.find(t => t.id === activeTabDragId);
        const title = tab ? (tab.title || 'New Tab') : 'New Tab';
        const { ipcRenderer } = window.require('electron');
        const point = ipcRenderer.sendSync('get-cursor-screen-point');
        ipcRenderer.send('show-drag-ghost', title, point.x, point.y);

        const trackMouse = () => {
          const p = ipcRenderer.sendSync('get-cursor-screen-point');
          ipcRenderer.send('update-drag-ghost', p.x, p.y);
          animationFrame = requestAnimationFrame(trackMouse);
        };
        animationFrame = requestAnimationFrame(trackMouse);
      } catch (e) {}
    } else {
      try {
        const { ipcRenderer } = window.require('electron');
        ipcRenderer.send('hide-drag-ghost');
      } catch (e) {}
    }
    return () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
    };
  }, [isDetachedDrag, activeTabDragId, chatHistory]);

  const getWindowId = () => {
    try {
      const { ipcRenderer } = window.require('electron');
      return ipcRenderer.sendSync('get-window-id');
    } catch (e) {
      return 'main';
    }
  };

  const [myWindowId] = useState(() => getWindowId());

  const transferredTabsRef = useRef(new Set());

  const userId = user?.id || null;
  const tabSyncKey = userId ? `${userId}_win_${myWindowId}` : `guest_win_${myWindowId}`;

  const [isSynced, setIsSynced] = useState(false);
  const prevChatHistoryRef = useRef([]);
  const socketsRef = useRef({});
  const messagesEndRef = useRef(null);

  const prevUserRef = useRef(user);

  // When user explicitly logs out, wipe sensitive state and revert to clean slate
  useEffect(() => {
    if (prevUserRef.current && !user) {
      setBookmarks([]);
      setBrowsingHistory([]);
      setAutomations([]);
      setSearches([]);
      setAgents([]);
      setIntegrations([]);
      setActiveAgent(null);
      setChatHistory([
        { id: defaultTabId, title: initialTitle, url: initialUrl, messages: [], isRunning: false, isPaused: false, mode: 'browsing', isPrivate: isPrivateWindow }
      ]);
      setCurrentChatId(defaultTabId);
      setIsSynced(false);
    }
    prevUserRef.current = user;
  }, [user]);

  // Load user data upon authentication (or guest data when offline/guest)
  useEffect(() => {
    let active = true;
    setIsSynced(false);

    async function loadData() {
      try {
        const uid = user?.id || 'guest';
        console.log(`[MultiUser Sync] Loading data for ${uid} (window: ${myWindowId})`);
        
        // 1. Fetch user bookmarks
        const dbBookmarks = await fetchBookmarks(uid);
        if (active && dbBookmarks) {
          setBookmarks(dbBookmarks);
        }
        
        // 2. Fetch user browsing history
        const dbHistory = await fetchBrowsingHistory(uid);
        if (active && dbHistory) {
          setBrowsingHistory(dbHistory);
        }

        // 3. Fetch user searches
        const dbSearches = await fetchSearches(uid);
        if (active && dbSearches) {
          setSearches(dbSearches);
        }

        // 4. Fetch user automations
        const dbAutomations = await fetchAutomations(uid);
        if (active && dbAutomations) {
          setAutomations(dbAutomations);
        }

        // 5. Fetch tabs & messages
        let dbTabs = null;
        const detachedTabId = new URLSearchParams(window.location.search).get('tabId');
        if (detachedTabId) {
          const detachedTab = await fetchTabById(uid, detachedTabId);
          if (detachedTab) {
            dbTabs = [detachedTab];
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }

        if (!dbTabs) {
          dbTabs = await fetchTabsAndMessages(uid, tabSyncKey);
        }
        
        if (!active) return;

        if (dbTabs && dbTabs.length > 0) {
          setChatHistory(dbTabs);
          setCurrentChatId(dbTabs[0].id);
        } else {
          // Push initial tab for this user session if none exists
          if (chatHistory.length > 0) {
            for (const tab of chatHistory) {
              await upsertTab(uid, tabSyncKey, tab);
              if (tab.messages && tab.messages.length > 0) {
                await syncMessagesForTab(uid, tab.id, tab.messages);
              }
            }
          }
        }
      } catch (err) {
        console.warn('[MultiUser Sync] Load failed:', err);
      } finally {
        if (active) {
          setIsSynced(true);
        }
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [user?.id, tabSyncKey]);

  // Sync bookmarks changes
  useEffect(() => {
    if (!isSynced || !user?.id) return;
    syncBookmarks(user.id, bookmarks);
  }, [bookmarks, user?.id, isSynced]);

  // Sync tab state changes
  useEffect(() => {
    if (!isSynced || !user?.id) {
      prevChatHistoryRef.current = chatHistory;
      return;
    }

    const prev = prevChatHistoryRef.current;
    
    // Find deleted tabs
    prev.forEach(prevTab => {
      const exists = chatHistory.some(t => t.id === prevTab.id);
      if (!exists) {
        if (transferredTabsRef.current.has(prevTab.id)) {
          transferredTabsRef.current.delete(prevTab.id);
        } else {
          dbDeleteTab(user.id, prevTab.id);
        }
      }
    });

    // Find new or updated tabs
    chatHistory.forEach(tab => {
      const prevTab = prev.find(t => t.id === tab.id);
      
      const hasChanged = !prevTab ||
        prevTab.title !== tab.title ||
        prevTab.url !== tab.url ||
        prevTab.favicon !== tab.favicon ||
        prevTab.isRunning !== tab.isRunning ||
        prevTab.isPaused !== tab.isPaused;

      const messagesChanged = !prevTab || JSON.stringify(prevTab.messages) !== JSON.stringify(tab.messages);

      if (hasChanged) {
        upsertTab(user.id, tabSyncKey, tab);
      }

      if (messagesChanged) {
        syncMessagesForTab(user.id, tab.id, tab.messages);
      }
    });

    prevChatHistoryRef.current = chatHistory;
  }, [chatHistory, tabSyncKey, isSynced, user?.id]);

  useEffect(() => {
    try {
      const { ipcRenderer } = window.require('electron');

      const handleTriggerRemoveTab = (event, tabId) => {
        transferredTabsRef.current.add(tabId);
        setChatHistory(prev => {
          const remainingTabs = prev.filter(chat => chat.id !== tabId);
          if (remainingTabs.length === 0) {
            setTimeout(() => {
              try {
                const { ipcRenderer } = window.require('electron');
                ipcRenderer.send('close-window');
              } catch (err) {
                window.close();
              }
            }, 0);
            return prev;
          }
          
          setCurrentChatId(currentId => {
            if (currentId === tabId) {
              return remainingTabs[0].id;
            }
            return currentId;
          });

          return remainingTabs;
        });
      };

      ipcRenderer.on('trigger-remove-tab', handleTriggerRemoveTab);
      return () => ipcRenderer.removeListener('trigger-remove-tab', handleTriggerRemoveTab);
    } catch (e) {}
  }, []);

  useEffect(() => {
    try {
      const { ipcRenderer } = window.require('electron');

      const handleReceiveTab = (event, tabData) => {
        setChatHistory(prev => {
          let newTab = { ...tabData };
          if (prev.some(t => t.id === newTab.id)) {
            newTab.id = Date.now();
          }
          setTimeout(() => {
            setCurrentChatId(newTab.id);
            setCenterView('chat');
          }, 0);
          return [...prev, newTab];
        });
      };

      const handleTabRemove = (event, tabId) => {
        setChatHistory(prev => {
          if (prev.length <= 1) {
            setTimeout(() => {
              try {
                const { ipcRenderer } = window.require('electron');
                ipcRenderer.send('close-window');
              } catch (err) {
                window.close();
              }
            }, 0);
            return prev;
          }
          const remainingTabs = prev.filter(chat => chat.id !== tabId);
          setTimeout(() => {
            setCurrentChatId(currentId => {
              if (currentId === tabId) {
                return remainingTabs[0].id;
              }
              return currentId;
            });
          }, 0);
          return remainingTabs;
        });
        
        if (socketsRef.current[tabId]) {
          socketsRef.current[tabId].close();
          delete socketsRef.current[tabId];
        }
      };

      const handleRequestTabsForMerge = (event, targetWindowId) => {
        try {
          const { ipcRenderer } = window.require('electron');
          // We need to send our current chatHistory to the target window
          ipcRenderer.send('execute-merge-windows', targetWindowId, chatHistory);
        } catch (e) {}
      };

      const handleReceiveMergedTabs = (event, tabsData) => {
        setChatHistory(prev => {
          // Generate new unique IDs for incoming tabs to avoid conflicts
          const newTabs = tabsData.map(t => ({ ...t, id: Date.now() + Math.floor(Math.random() * 10000) }));
          setTimeout(() => {
            if (newTabs.length > 0) {
              setCurrentChatId(newTabs[0].id);
              setCenterView('chat');
            }
          }, 0);
          return [...prev, ...newTabs];
        });
      };

      ipcRenderer.on('receive-tab', handleReceiveTab);
      ipcRenderer.on('tab-merge-success', handleTabRemove);
      ipcRenderer.on('tab-detach-success', handleTabRemove);
      ipcRenderer.on('request-tabs-for-merge', handleRequestTabsForMerge);
      ipcRenderer.on('receive-merged-tabs', handleReceiveMergedTabs);

      return () => {
        ipcRenderer.removeListener('receive-tab', handleReceiveTab);
        ipcRenderer.removeListener('tab-merge-success', handleTabRemove);
        ipcRenderer.removeListener('tab-detach-success', handleTabRemove);
        ipcRenderer.removeListener('request-tabs-for-merge', handleRequestTabsForMerge);
        ipcRenderer.removeListener('receive-merged-tabs', handleReceiveMergedTabs);
      };
    } catch (e) {}
  }, [chatHistory]);

  const activeChat = chatHistory.find(c => c.id === currentChatId) || chatHistory[0];
  const messages = activeChat?.messages || [];
  const currentUrl = activeChat?.url || '';
  const isAgentRunning = !!activeChat?.isRunning;
  const isAgentPaused = !!activeChat?.isPaused;
  const activeZoomLevel = activeChat?.zoomLevel || 1.0;

  const getTitleFromUrl = (url) => {
    if (!url || url === 'about:blank') return 'New Tab';
    if (url.startsWith('Starting browser') || url.startsWith('about:')) return 'New Tab';
    if (url.startsWith('file://')) {
      try {
        const decoded = decodeURIComponent(url);
        const parts = decoded.split(/[/\\]/);
        const lastPart = parts[parts.length - 1];
        return lastPart || 'Local File';
      } catch (e) {
        return 'Local File';
      }
    }
    try {
      const parsed = new URL(url);
      let hostname = parsed.hostname.replace('www.', '');
      if (!hostname) return url;
      return hostname.charAt(0).toUpperCase() + hostname.slice(1);
    } catch (e) {
      return url;
    }
  };

  const addToHistory = useCallback((url, title, favicon) => {
    if (!url || url === 'about:blank' || url.startsWith('Starting browser') || url.startsWith('about:')) return;
    
    setBrowsingHistory(prev => {
      const cleanUrl = url.trim();
      const lastItem = prev[0];
      if (lastItem && lastItem.url === cleanUrl) {
        return [
          { ...lastItem, title: title || lastItem.title, favicon: favicon || lastItem.favicon, timestamp: Date.now() },
          ...prev.slice(1)
        ];
      }
      
      const newHistoryItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        url: cleanUrl,
        title: title || getTitleFromUrl(cleanUrl),
        favicon: favicon || null,
        timestamp: Date.now()
      };

      if (userRef.current?.id) {
        addHistoryEntry(userRef.current.id, newHistoryItem).catch(e => console.warn('addHistoryEntry failed', e));
      }
      
      return [newHistoryItem, ...prev].slice(0, 1000);
    });
  }, []);

  const handleHistoryDelete = useCallback((id) => {
    setBrowsingHistory(prev => prev.filter(h => h.id !== id));
    if (userRef.current?.id) {
      deleteHistoryEntry(userRef.current.id, id).catch(() => {});
    }
  }, []);

  const handleClearHistory = useCallback(() => {
    setBrowsingHistory([]);
    if (userRef.current?.id) {
      clearBrowsingHistory(userRef.current.id).catch(() => {});
    }
  }, []);

  const handleDeleteAutomation = useCallback((id) => {
    setAutomations(prev => prev.filter(item => item.id !== id));
    if (userRef.current?.id) {
      deleteAutomation(userRef.current.id, id).catch(() => {});
    }
  }, []);

  const handleSearchSubmit = useCallback((query) => {
    if (!query || !query.trim()) return;
    const trimmed = query.trim();
    setSearches(prev => [{ id: Date.now(), query: trimmed, created_at: new Date().toISOString() }, ...prev]);
    if (userRef.current?.id) {
      addSearchEntry(userRef.current.id, trimmed).catch(() => {});
    }
  }, []);

  const handleClearSearches = useCallback(() => {
    setSearches([]);
    if (userRef.current?.id) {
      clearSearches(userRef.current.id).catch(() => {});
    }
  }, []);

  const setCurrentUrl = useCallback((urlVal) => {
    setChatHistory(prev => prev.map(chat => {
      if (chat.id === currentChatId) {
        let title = chat.title;
        if (!title || title === 'New Tab' || title === 'New Private Tab' || title.startsWith('http') || title.startsWith('file')) {
          title = getTitleFromUrl(urlVal);
        }
        if (!chat.isPrivate) {
          addToHistory(urlVal, title, chat.favicon);
        }
        return { ...chat, url: urlVal, title };
      }
      return chat;
    }));
  }, [currentChatId, addToHistory]);

  const setMessages = useCallback((messagesValOrFn) => {
    setChatHistory(prev => prev.map(chat => {
      if (chat.id === currentChatId) {
        const nextMessages = typeof messagesValOrFn === 'function'
          ? messagesValOrFn(chat.messages)
          : messagesValOrFn;
        return { ...chat, messages: nextMessages };
      }
      return chat;
    }));
  }, [currentChatId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadUrl = (url) => {
    setCurrentUrl(url);
    setChatHistory(prev => prev.map(chat => {
      if (chat.id === currentChatId) {
        return { ...chat, isRunning: false, isPaused: false };
      }
      return chat;
    }));
    if (socketsRef.current[currentChatId]) {
      socketsRef.current[currentChatId].close();
      delete socketsRef.current[currentChatId];
    }
    setCenterView('chat');
    setMobileActiveView('browser');
  };

  const handleBookmarkToggle = (url, favicon = null) => {
    if (!url || url.startsWith('about:') || url.startsWith('Starting browser')) return;
    
    setBookmarks(prev => {
      const exists = prev.some(b => b.url === url);
      if (exists) {
        return prev.filter(b => b.url !== url);
      } else {
        let title = url;
        try {
          const parsed = new URL(url);
          title = parsed.hostname.replace('www.', '');
          title = title.charAt(0).toUpperCase() + title.slice(1);
        } catch (e) {}
        return [...prev, { title, url, favicon }];
      }
    });
  };

  const handlePinToggle = (url, title = '', favicon = null) => {
    if (!url || url.startsWith('about:') || url.startsWith('Starting browser')) return;
    
    setPinnedSites(prev => {
      const exists = prev.some(p => p.url === url || p.url.replace(/\/$/, '') === url.replace(/\/$/, ''));
      if (exists) {
        return prev.filter(p => p.url !== url && p.url.replace(/\/$/, '') !== url.replace(/\/$/, ''));
      } else {
        let displayTitle = title;
        if (!displayTitle) {
          try {
            const parsed = new URL(url);
            displayTitle = parsed.hostname.replace('www.', '');
            displayTitle = displayTitle.charAt(0).toUpperCase() + displayTitle.slice(1);
          } catch (e) {
            displayTitle = url;
          }
        }
        return [...prev, { title: displayTitle, url, favicon }];
      }
    });
  };

  const isBookmarked = bookmarks.some(b => b.url === currentUrl);

  const handleNewChat = () => {
    const newTab = {
      id: Date.now(),
      title: isPrivateWindow ? 'New Private Tab' : 'New Tab',
      url: '',
      messages: [],
      isRunning: false,
      isPaused: false,
      mode: 'browsing',
      isPrivate: isPrivateWindow
    };
    setChatHistory(prev => [...prev, newTab]);
    setCurrentChatId(newTab.id);
    setCenterView('chat');
  };

  const handleModeChange = (tabId, newMode) => {
    setChatHistory(prev => prev.map(chat => {
      if (chat.id === tabId) {
        const urlToSet = (newMode !== 'chat' && (!chat.url || chat.url === 'about:blank' || chat.url === 'Starting browser session...')) 
          ? 'https://www.google.com' 
          : chat.url;
        return { 
          ...chat, 
          mode: newMode,
          url: urlToSet
        };
      }
      return chat;
    }));
  };

  const loadChat = (chat) => {
    setCurrentChatId(chat.id);
    setCenterView('chat');
    setMobileActiveView('chat');
  };

  const handleDeleteChat = (id, e) => {
    if (e) e.stopPropagation();
    if (socketsRef.current[id]) {
      socketsRef.current[id].close();
      delete socketsRef.current[id];
    }
    if (chatHistory.length <= 1) {
      setTimeout(() => {
        try {
          const { ipcRenderer } = window.require('electron');
          ipcRenderer.send('close-window');
        } catch (err) {
          window.close();
        }
      }, 0);
      return;
    }
    if (currentChatId === id) {
      const remainingTabs = chatHistory.filter(chat => chat.id !== id);
      const nextTab = remainingTabs[0];
      setCurrentChatId(nextTab.id);
    }
    setChatHistory(prev => prev.filter(chat => chat.id !== id));
  };

  const handleBookmarkDelete = (url, e) => {
    if (e) e.stopPropagation();
    setBookmarks(prev => prev.filter(b => b.url !== url));
  };



  const resumeTask = () => {
    const ws = socketsRef.current[currentChatId];
    if (ws) {
      ws.send(JSON.stringify({ type: 'resume' }));
      setChatHistory(prev => prev.map(chat => {
        if (chat.id === currentChatId) {
          return {
            ...chat,
            isPaused: false,
            messages: [...chat.messages, { role: 'user', text: '(Human interaction completed. Resuming...)' }]
          };
        }
        return chat;
      }));
    }
  };

  const startTask = (task, mode = 'browsing', explicitChatId = null) => {
    if (!task.trim()) return;

    let executeMode = mode;
    if (mode === 'automation') {
      const newAuto = { id: Date.now(), task };
      setAutomations(prev => {
        if (!prev.some(a => a.task === task)) {
          if (userRef.current?.id) {
            saveAutomation(userRef.current.id, newAuto).catch(() => {});
          }
          return [...prev, newAuto];
        }
        return prev;
      });
      executeMode = 'browsing'; // Run it as a standard browser task
    }


    const targetChatId = explicitChatId || currentChatId;

    setChatHistory(prev => prev.map(chat => {
      if (chat.id === targetChatId) {
        const isUrlBlank = !chat.url || chat.url === 'about:blank';
        return {
          ...chat,
          isRunning: true,
          isPaused: false,
          url: (executeMode === 'browsing' && isUrlBlank) ? 'Starting browser session...' : chat.url,
          messages: [...chat.messages, { role: 'user', text: task }]
        };
      }
      return chat;
    }));

    if (socketsRef.current[targetChatId]) {
      socketsRef.current[targetChatId].close();
    }

    const ws = new WebSocket(SERVER_WS_URL);
    socketsRef.current[targetChatId] = ws;

    ws.onopen = () => {
      const chat = prevChatHistoryRef.current.find(c => c.id === targetChatId);
      const historyToSend = chat ? chat.messages : [];
      ws.send(JSON.stringify({ type: 'start', task, mode: executeMode, chatId: targetChatId, history: historyToSend }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);

      switch(data.type) {
        case 'screenshot':
          if (data.url) {
            setChatHistory(prev => prev.map(chat => {
              if (chat.id === targetChatId) {
                return { ...chat, url: data.url };
              }
              return chat;
            }));
          }
          break;
        case 'status':
          setChatHistory(prev => prev.map(chat => {
            if (chat.id === targetChatId) {
              return { ...chat, messages: [...chat.messages, { role: 'ai', text: data.text, type: 'status' }] };
            }
            return chat;
          }));
          break;
        case 'agent_thought':
          setChatHistory(prev => prev.map(chat => {
            if (chat.id === targetChatId) {
              return { 
                ...chat, 
                messages: [...chat.messages, { 
                  role: 'ai', 
                  text: `Action: ${data.action.toUpperCase()}\nThought: ${data.thought}`,
                  type: 'running'
                }]
              };
            }
            return chat;
          }));
          break;
        case 'paused':
          setChatHistory(prev => prev.map(chat => {
            if (chat.id === targetChatId) {
              return { 
                ...chat, 
                isPaused: true,
                messages: [...chat.messages, { role: 'ai', text: `⏸️ PAUSED: ${data.message}\n\nPlease interact with the native browser window directly to resolve this, then click 'Resume Automation' below.`, type: 'paused' }]
              };
            }
            return chat;
          }));
          break;
        case 'completed':
          setChatHistory(prev => prev.map(chat => {
            if (chat.id === targetChatId) {
              return { 
                ...chat, 
                isRunning: false,
                messages: [...chat.messages, { role: 'ai', text: data.answer, type: 'completed' }]
              };
            }
            return chat;
          }));
          break;
        case 'error':
          setChatHistory(prev => prev.map(chat => {
            if (chat.id === targetChatId) {
              return { 
                ...chat, 
                isRunning: false,
                messages: [...chat.messages, { role: 'ai', text: `Error: ${data.message}`, type: 'error' }]
              };
            }
            return chat;
          }));
          break;
        default:
          break;
      }
    };

    ws.onerror = () => {
      setChatHistory(prev => prev.map(chat => {
        if (chat.id === targetChatId) {
          return { 
            ...chat, 
            isRunning: false,
            messages: [...chat.messages, { role: 'ai', text: 'WebSocket connection failed. Is the server running?', type: 'error' }]
          };
        }
        return chat;
      }));
    };

    ws.onclose = () => {
      setChatHistory(prev => prev.map(chat => {
        if (chat.id === targetChatId) {
          return { ...chat, isRunning: false };
        }
        return chat;
      }));
    };

    if (mode === 'browsing') {
      setMobileActiveView('browser');
    }
  };

  useEffect(() => {
    return () => {
      Object.values(socketsRef.current).forEach(ws => {
        try {
          ws.close();
        } catch (e) {}
      });
      if (zoomTimeoutRef.current) {
        clearTimeout(zoomTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      const { ipcRenderer } = window.require('electron');
      const onOpenNewTab = (e, url) => {
        if (typeof url === 'string' && url) {
          const newTabId = Date.now();
          
          let title = 'New Tab';
          if (url && url !== 'about:blank' && !url.startsWith('Starting browser') && !url.startsWith('about:')) {
            try {
              const parsed = new URL(url);
              let hostname = parsed.hostname.replace('www.', '');
              title = hostname.charAt(0).toUpperCase() + hostname.slice(1);
            } catch (err) {
              title = url;
            }
          }

          setChatHistory(prev => [...prev, {
            id: newTabId,
            title: title,
            url: url,
            messages: [],
            isRunning: false,
            isPaused: false
          }]);
          setCurrentChatId(newTabId);
          setCenterView('chat');
          setMobileActiveView('browser');
        }
      };

      ipcRenderer.on('open-new-tab', onOpenNewTab);
      
      const onDownloadUpdate = (e, data) => {
        setDownloads(prev => ({
          ...prev,
          [data.id]: {
            ...prev[data.id],
            ...data
          }
        }));
      };
      ipcRenderer.on('download-update', onDownloadUpdate);

      return () => {
        ipcRenderer.removeListener('open-new-tab', onOpenNewTab);
        ipcRenderer.removeListener('download-update', onDownloadUpdate);
      };
    } catch (e) {}
  }, []);

  // ── Keyboard Shortcut IPC Listeners ──
  useEffect(() => {
    try {
      const { ipcRenderer } = window.require('electron');

      const onNewTab = () => handleNewChat();

      const onCloseTab = () => {
        // Save to closed tabs history before deleting
        const tab = chatHistory.find(c => c.id === currentChatId);
        if (tab && tab.url) {
          closedTabsRef.current.push({ ...tab });
          if (closedTabsRef.current.length > 20) closedTabsRef.current.shift();
        }
        handleDeleteChat(currentChatId, null);
      };

      const onReopenTab = () => {
        const lastClosed = closedTabsRef.current.pop();
        if (lastClosed) {
          const reopenedTab = {
            ...lastClosed,
            id: Date.now(),
            isRunning: false,
            isPaused: false,
            messages: []
          };
          setChatHistory(prev => [...prev, reopenedTab]);
          setCurrentChatId(reopenedTab.id);
          setCenterView('chat');
        }
      };

      const onNextTab = () => {
        const idx = chatHistory.findIndex(c => c.id === currentChatId);
        const nextIdx = (idx + 1) % chatHistory.length;
        setCurrentChatId(chatHistory[nextIdx].id);
      };

      const onPrevTab = () => {
        const idx = chatHistory.findIndex(c => c.id === currentChatId);
        const prevIdx = (idx - 1 + chatHistory.length) % chatHistory.length;
        setCurrentChatId(chatHistory[prevIdx].id);
      };

      const onSwitchTab = (e, tabNum) => {
        if (tabNum === 9) {
          // Ctrl+9 always selects the last tab
          setCurrentChatId(chatHistory[chatHistory.length - 1].id);
        } else if (tabNum <= chatHistory.length) {
          setCurrentChatId(chatHistory[tabNum - 1].id);
        }
      };

      const onReload = () => {
        // Forwarded to BrowserView via the shortcut-reload IPC
        // BrowserView listens for this directly
      };

      const onFocusUrl = () => {
        // Focus the URL bar input
        const urlInput = document.querySelector('.browser-url-bar input');
        if (urlInput) {
          urlInput.focus();
          urlInput.select();
        }
      };

      const onZoomIn = () => {
        setChatHistory(prev => prev.map(chat => {
          if (chat.id === currentChatId) {
            const currentZoom = chat.zoomLevel || 1.0;
            const newZoom = Math.min(currentZoom + 0.1, 3.0);
            return { ...chat, zoomLevel: newZoom };
          }
          return chat;
        }));
        triggerZoomIndicator();
      };

      const onZoomOut = () => {
        setChatHistory(prev => prev.map(chat => {
          if (chat.id === currentChatId) {
            const currentZoom = chat.zoomLevel || 1.0;
            const newZoom = Math.max(currentZoom - 0.1, 0.3);
            return { ...chat, zoomLevel: newZoom };
          }
          return chat;
        }));
        triggerZoomIndicator();
      };

      const onZoomReset = () => {
        setChatHistory(prev => prev.map(chat => {
          if (chat.id === currentChatId) {
            return { ...chat, zoomLevel: 1.0 };
          }
          return chat;
        }));
        triggerZoomIndicator();
      };

      const onFind = () => setFindBarOpen(prev => !prev);
      const onFindNext = () => {}; // Handled in BrowserView
      const onFindPrev = () => {}; // Handled in BrowserView

      const onBookmark = () => handleBookmarkToggle(currentUrl);
      const onPrint = () => {}; // Handled in BrowserView
      const onSavePage = () => {}; // Handled in BrowserView
      const onDevtools = () => {}; // Handled in BrowserView
      const onViewSource = () => {}; // Handled in BrowserView
      const onStop = () => {}; // Handled in BrowserView
      const onHardReload = () => {}; // Handled in BrowserView

      const onDownloads = () => setCenterView('downloads');
      const onHome = () => {
        setChatHistory(prev => prev.map(chat => {
          if (chat.id === currentChatId) {
            return { ...chat, url: '', isRunning: false };
          }
          return chat;
        }));
      };

       ipcRenderer.on('shortcut-new-tab', onNewTab);
      ipcRenderer.on('shortcut-close-tab', onCloseTab);
      ipcRenderer.on('shortcut-reopen-tab', onReopenTab);
      ipcRenderer.on('shortcut-next-tab', onNextTab);
      ipcRenderer.on('shortcut-prev-tab', onPrevTab);
      ipcRenderer.on('shortcut-switch-tab', onSwitchTab);
      ipcRenderer.on('shortcut-focus-url', onFocusUrl);
      ipcRenderer.on('shortcut-zoom-in', onZoomIn);
      ipcRenderer.on('shortcut-zoom-out', onZoomOut);
      ipcRenderer.on('shortcut-zoom-reset', onZoomReset);
      ipcRenderer.on('shortcut-find', onFind);
      ipcRenderer.on('shortcut-bookmark', onBookmark);
      ipcRenderer.on('shortcut-downloads', onDownloads);
      ipcRenderer.on('shortcut-home', onHome);

      return () => {
        ipcRenderer.removeListener('shortcut-new-tab', onNewTab);
        ipcRenderer.removeListener('shortcut-close-tab', onCloseTab);
        ipcRenderer.removeListener('shortcut-reopen-tab', onReopenTab);
        ipcRenderer.removeListener('shortcut-next-tab', onNextTab);
        ipcRenderer.removeListener('shortcut-prev-tab', onPrevTab);
        ipcRenderer.removeListener('shortcut-switch-tab', onSwitchTab);
        ipcRenderer.removeListener('shortcut-focus-url', onFocusUrl);
        ipcRenderer.removeListener('shortcut-zoom-in', onZoomIn);
        ipcRenderer.removeListener('shortcut-zoom-out', onZoomOut);
        ipcRenderer.removeListener('shortcut-zoom-reset', onZoomReset);
        ipcRenderer.removeListener('shortcut-find', onFind);
        ipcRenderer.removeListener('shortcut-bookmark', onBookmark);
        ipcRenderer.removeListener('shortcut-downloads', onDownloads);
        ipcRenderer.removeListener('shortcut-home', onHome);
      };
    } catch (e) {}
  }, [chatHistory, currentChatId, currentUrl, triggerZoomIndicator]);

  const updateAutomationSchedule = (automationId, schedule) => {
    setAutomations(prev => prev.map(a => {
      if (a.id === automationId) {
        const updated = { ...a, scheduleType: schedule.type, scheduleValue: schedule.value, nextRun: schedule.nextRun, lastRun: null };
        if (userRef.current?.id) {
          saveAutomation(userRef.current.id, updated).catch(() => {});
        }
        return updated;
      }
      return a;
    }));
  };

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setAutomations(prev => {
        let hasChanges = false;
        const updated = prev.map(a => {
          if (a.scheduleType && a.scheduleType !== 'none' && a.nextRun && now >= a.nextRun) {
            hasChanges = true;
            
            // Create a background tab for the automation
            const newTabId = Date.now() + Math.floor(Math.random() * 1000);
            setChatHistory(ch => [...ch, { 
              id: newTabId, 
              title: 'Scheduled Automation', 
              url: 'about:blank', 
              messages: [], 
              isRunning: false, 
              isPaused: false, 
              mode: 'browsing' 
            }]);

            // Start the task on the next tick so the tab exists in state
            setTimeout(() => {
              startTask(a.task, 'browsing', newTabId);
            }, 500);

            // Calculate next run time
            let newNextRun = now;
            let newScheduleType = a.scheduleType;
            let newScheduleValue = a.scheduleValue;

            if (a.scheduleType === 'interval') {
              newNextRun = now + (parseInt(a.scheduleValue, 10) * 60 * 1000);
            } else if (a.scheduleType === 'daily') {
              newNextRun = now + (24 * 60 * 60 * 1000); // Add 24 hours
            } else if (a.scheduleType === 'specific') {
              newNextRun = null;
              newScheduleType = 'none';
              newScheduleValue = '';
            }

            return { ...a, lastRun: now, nextRun: newNextRun, scheduleType: newScheduleType, scheduleValue: newScheduleValue };
          }
          return a;
        });
        return hasChanges ? updated : prev;
      });
    }, 10000); // Check every 10 seconds

    return () => clearInterval(interval);
  }, []);

  // ── Agent & Integration Handlers ──
  const fetchAgents = useCallback(async () => {
    try {
      const userId = user?.id || 'default_user';
      const res = await fetch(`${SERVER_HTTP_URL}/api/agents?user_id=${userId}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setAgents(data);
        }
      }
    } catch (e) {
      console.warn('Failed to fetch agents:', e);
    }
  }, [user]);

  const fetchIntegrations = useCallback(async () => {
    try {
      setIsLoadingIntegrations(true);
      const userId = user?.id || 'default_user';
      const res = await fetch(`${SERVER_HTTP_URL}/api/integrations?user_id=${userId}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setIntegrations(data);
        }
      }
    } catch (e) {
      console.warn('Failed to fetch integrations:', e);
    } finally {
      setIsLoadingIntegrations(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAgents();
    fetchIntegrations();

    const handleOAuthMessage = (event) => {
      if (event.data?.type === 'oauth-success') {
        console.log('[OAuth] Connection completed successfully:', event.data.provider);
        fetchIntegrations();
      }
    };
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [fetchAgents, fetchIntegrations]);

  const handleCreateAgent = async (agentData) => {
    try {
      const userId = user?.id || 'default_user';
      const res = await fetch(`${SERVER_HTTP_URL}/api/agents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...agentData, user_id: userId })
      });
      if (res.ok) {
        const newAgent = await res.json();
        setAgents(prev => [newAgent, ...prev.filter(a => a.id !== newAgent.id)]);
      } else {
        const fallback = {
          id: 'agent_' + Date.now(),
          ...agentData,
          user_id: userId,
          created_at: new Date().toISOString()
        };
        setAgents(prev => [fallback, ...prev]);
      }
    } catch (e) {
      console.warn('Error creating agent via API, saving locally:', e);
      const fallback = {
        id: 'agent_' + Date.now(),
        ...agentData,
        user_id: user?.id || 'default_user',
        created_at: new Date().toISOString()
      };
      setAgents(prev => [fallback, ...prev]);
    }
    fetchAgents();
  };

  const handleUpdateAgent = async (agentId, agentData) => {
    try {
      const res = await fetch(`${SERVER_HTTP_URL}/api/agents/${agentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agentData)
      });
      if (res.ok) {
        const updated = await res.json();
        setAgents(prev => prev.map(a => a.id === agentId ? { ...a, ...updated } : a));
      }
    } catch (e) {
      console.warn('Failed to update agent via API:', e);
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, ...agentData } : a));
    }
    fetchAgents();
  };

  const handleDeleteAgent = async (agentId) => {
    try {
      await fetch(`${SERVER_HTTP_URL}/api/agents/${agentId}`, { method: 'DELETE' });
    } catch (e) {}
    setAgents(prev => prev.filter(a => a.id !== agentId));
  };

  const handleRunAgent = async (agentId) => {
    try {
      const res = await fetch(`${SERVER_HTTP_URL}/api/agents/${agentId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user?.id || 'default_user' })
      });
      const result = await res.json();
      return result;
    } catch (e) {
      console.error('Run agent error:', e);
      throw e;
    }
  };

  const handleChatWithAgent = (agent) => {
    setActiveAgent(agent);
    setCenterView('agent-chat');
  };

  const handleConnectIntegration = async (integrationId) => {
    try {
      const userId = user?.id || 'default_user';
      const res = await fetch(`${SERVER_HTTP_URL}/auth/${integrationId}/connect?user_id=${userId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.auth_url) {
          window.open(data.auth_url, '_blank', 'width=600,height=700');
        }
      }
    } catch (e) {
      console.warn('Failed to connect integration:', e);
    }
  };

  const handleDisconnectIntegration = async (integrationId) => {
    try {
      const userId = user?.id || 'default_user';
      await fetch(`${SERVER_HTTP_URL}/auth/${integrationId}/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId })
      });
      fetchIntegrations();
    } catch (e) {
      console.warn('Failed to disconnect integration:', e);
    }
  };

  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

  if (showSplash) {
    return <SplashScreen progress={splashProgress} statusText={splashStatus} />;
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <div className={`app-container ${isSidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'} ${isPrivateWindow ? 'is-private' : ''}`} data-mobile-view={mobileActiveView} data-ui-density={settings?.appearance?.uiDensity || 'comfortable'}>
      {/* Custom Title Bar/Status Bar with Tabs */}
      <div className="app-title-bar">
        <div className="app-title-bar-left">
          {/* macOS window controls spacer */}
          {isMac && <div style={{ width: 80, flexShrink: 0 }} />}
        </div>

        {settings?.workspaces?.tabLayout !== 'sidebar' && (
          <button 
            className="app-sidebar-toggle-btn"
            onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
            title={isSidebarExpanded ? "Collapse Sidebar" : "Expand Sidebar"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              {isSidebarExpanded ? (
                <polyline points="15 18 9 12 15 6"></polyline>
              ) : (
                <polyline points="9 18 15 12 9 6"></polyline>
              )}
            </svg>
          </button>
        )}

        {settings?.workspaces?.tabLayout !== 'sidebar' && (
          <div 
            className="app-tabs-list"
            onWheel={(e) => {
              if (e.deltaY !== 0) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
          >
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
              onDragCancel={handleDragCancel}
              modifiers={[tabDragModifier]}
            >
              <SortableContext
                items={chatHistory.map(tab => tab.id)}
                strategy={horizontalListSortingStrategy}
              >
                {chatHistory.map((tab) => (
                  <SortableTab
                    key={tab.id}
                    tab={tab}
                    isActive={currentChatId === tab.id}
                    onClick={() => loadChat(tab)}
                    onClose={handleDeleteChat}
                    onContextMenu={openTabMenu}
                  />
                ))}
              </SortableContext>
              <DragOverlay dropAnimation={null}>
                {activeTabDragId && !isDetachedDrag ? (
                  <SortableTab
                    tab={{ ...chatHistory.find(t => t.id === activeTabDragId), id: 'overlay-' + activeTabDragId }}
                    isActive={currentChatId === activeTabDragId}
                    onClick={() => {}}
                    onClose={() => {}}
                    onContextMenu={() => {}}
                  />
                ) : null}
              </DragOverlay>
            </DndContext>
            
            <button 
              className="app-add-tab-btn" 
              onClick={handleNewChat}
              title="New Tab"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            </button>
          </div>
        )}

        {isPrivateWindow && (
          <div className="private-window-indicator" title="Private Browsing" style={{ display: 'flex', alignItems: 'center', color: '#9ca3af', marginRight: '12px' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
              <line x1="1" y1="1" x2="23" y2="23"></line>
            </svg>
            <span style={{ fontSize: '12px', marginLeft: '6px', fontWeight: '500' }}>Private</span>
          </div>
        )}

        {/* Windows controls spacer */}
        {!isMac && <div style={{ width: 140, flexShrink: 0 }} />}
      </div>

      <div className={`main-layout ${isSidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
        <Sidebar 
          onNewChat={handleNewChat} 
          isExpanded={isSidebarExpanded}
          onToggleExpand={() => setIsSidebarExpanded(!isSidebarExpanded)}
          centerView={centerView}
          setCenterView={setCenterView}
          chatHistory={chatHistory}
          currentChatId={currentChatId}
          onLoadChat={loadChat}
          onDeleteChat={handleDeleteChat}
          user={user}
          isPrivateWindow={isPrivateWindow}
        />
        
        <div className="content-wrapper">
          <Chat 
            isMinimized={isChatMinimized}
            onMinimizeToggle={() => setIsChatMinimized(!isChatMinimized)}
            messages={messages} 
            mode={activeChat?.mode || 'browsing'}
            onModeChange={(newMode) => handleModeChange(currentChatId, newMode)}
            onSend={startTask} 
            isAgentRunning={isAgentRunning} 
            isAgentPaused={isAgentPaused}
            onResume={resumeTask}
            messagesEndRef={messagesEndRef}
            currentUrl={currentUrl}
            centerView={centerView}
            setCenterView={setCenterView}
            chatHistory={chatHistory}
            bookmarks={bookmarks}
            downloads={downloads}
            currentChatId={currentChatId}
            onLoadChat={loadChat}
            onLoadUrl={loadUrl}
            onDeleteChat={handleDeleteChat}
            onBookmarkDelete={handleBookmarkDelete}
            pinnedSites={pinnedSites}
            onPinToggle={handlePinToggle}
            automations={automations}
            setAutomations={setAutomations}
            updateAutomationSchedule={updateAutomationSchedule}
            onDeleteAutomation={handleDeleteAutomation}
            browsingHistory={browsingHistory}
            onHistoryDelete={handleHistoryDelete}
            onClearHistory={handleClearHistory}
            searches={searches}
            onClearSearches={handleClearSearches}
          />
          
          <button 
            className="chat-trigger-btn"
            style={{ zIndex: 600 }}
            onClick={() => setIsChatMinimized(!isChatMinimized)}
            title={isChatMinimized ? "Show Chatbox" : "Hide Chatbox"}
          >
            {isChatMinimized ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="18 15 12 9 6 15"></polyline>
              </svg>
            )}
          </button>

          {/* Settings Page */}
          {centerView === 'settings' && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, background: 'var(--bg-main)' }}>
              <Settings
                settings={settings}
                updateSetting={updateSetting}
                resetSettings={resetSettings}
                exportSettings={exportSettings}
                importSettings={importSettings}
                onClose={() => setCenterView('chat')}
                syncKey={tabSyncKey}
                onUpdateSyncKey={() => {}}
                user={user}
              />
            </div>
          )}

          {/* Community Page */}
          {centerView === 'community' && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 900, background: 'var(--bg-main)' }}>
              <CommunityTab
                user={user}
                onClose={() => setCenterView('chat')}
              />
            </div>
          )}

          {/* AI Agents Page */}
          {centerView === 'agents' && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 950, background: 'var(--bg-main)' }}>
              <AgentsPanel
                agents={agents}
                onCreateAgent={handleCreateAgent}
                onUpdateAgent={handleUpdateAgent}
                onDeleteAgent={handleDeleteAgent}
                onRunAgent={handleRunAgent}
                onChatWithAgent={handleChatWithAgent}
                integrations={integrations}
                setCenterView={setCenterView}
                user={user}
                onRefreshAgents={fetchAgents}
              />
            </div>
          )}

          {/* Integrations Page */}
          {centerView === 'integrations' && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 950, background: 'var(--bg-main)' }}>
              <IntegrationsPanel
                integrations={integrations}
                onConnect={handleConnectIntegration}
                onDisconnect={handleDisconnectIntegration}
                onRefresh={fetchIntegrations}
                setCenterView={setCenterView}
                isLoading={isLoadingIntegrations}
              />
            </div>
          )}

          {/* Dedicated Agent Chat Page */}
          {centerView === 'agent-chat' && activeAgent && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 950, background: 'var(--bg-main)' }}>
              <AgentChat
                agent={activeAgent}
                user={user}
                onBack={() => setCenterView('agents')}
                onRunAgent={handleRunAgent}
                setCenterView={setCenterView}
              />
            </div>
          )}

          <div className="right-panel" style={{ position: 'relative' }}>
            {chatHistory.map((tab) => {
              const isCurrent = currentChatId === tab.id;
              return (
                <div 
                  key={tab.id}
                  style={{
                    position: isCurrent ? 'relative' : 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    visibility: isCurrent ? 'visible' : 'hidden',
                    opacity: isCurrent ? 1 : 0,
                    pointerEvents: isCurrent ? 'auto' : 'none'
                  }}
                >
                  <BrowserView 
                    tabId={tab.id}
                    currentUrl={tab.url} 
                    currentFavicon={tab.favicon}
                    bookmarks={bookmarks}
                    downloads={downloads}
                    settings={settings}
                    isPrivateWindow={isPrivateWindow}
                    isAgentRunning={tab.isRunning && isCurrent}
                    onUrlChange={(urlVal) => {
                      setChatHistory(prev => prev.map(chat => {
                        if (chat.id === tab.id) {
                          let title = chat.title;
                          if (!title || title === 'New Tab' || title === 'New Private Tab' || title.startsWith('http') || title.startsWith('file')) {
                            title = getTitleFromUrl(urlVal);
                          }
                          if (!chat.isPrivate) {
                            addToHistory(urlVal, title, chat.favicon);
                          }
                          return { ...chat, url: urlVal, title };
                        }
                        return chat;
                      }));
                    }}
                    isBookmarked={bookmarks.some(b => b.url === tab.url)}
                    onBookmarkToggle={handleBookmarkToggle}
                    isPinned={pinnedSites.some(p => p.url === tab.url || p.url.replace(/\/$/, '') === tab.url.replace(/\/$/, ''))}
                    onPinToggle={handlePinToggle}
                    onSearchSubmit={handleSearchSubmit}
                    setCenterView={setCenterView}
                    onOpenSettings={() => setCenterView('settings')}
                    onTitleChange={(newTitle) => {
                      setChatHistory(prev => prev.map(chat => {
                        if (chat.id === tab.id) {
                          if (!chat.isPrivate) {
                            addToHistory(chat.url, newTitle, chat.favicon);
                          }
                          return { ...chat, title: newTitle };
                        }
                        return chat;
                      }));
                    }}
                    onFaviconChange={(favicon) => {
                      setChatHistory(prev => prev.map(chat => {
                        if (chat.id === tab.id) {
                          if (!chat.isPrivate) {
                            addToHistory(chat.url, chat.title, favicon);
                          }
                          return { ...chat, favicon };
                        }
                        return chat;
                      }));
                    }}
                    onLoadingChange={(loading) => {
                      setChatHistory(prev => prev.map(chat => {
                        if (chat.id === tab.id) {
                          return { ...chat, isLoading: loading };
                        }
                        return chat;
                      }));
                    }}
                    isActive={isCurrent}
                    onNewTab={(url) => {
                      if (typeof url === 'string' && url) {
                        const newTabId = Date.now();
                        
                        let title = isPrivateWindow ? 'New Private Tab' : 'New Tab';
                        if (url && url !== 'about:blank' && !url.startsWith('Starting browser') && !url.startsWith('about:')) {
                          try {
                            const parsed = new URL(url);
                            let hostname = parsed.hostname.replace('www.', '');
                            title = hostname.charAt(0).toUpperCase() + hostname.slice(1);
                          } catch (e) {
                            title = url;
                          }
                        }

                        setChatHistory(prev => [...prev, {
                          id: newTabId,
                          title: title,
                          url: url,
                          messages: [],
                          isRunning: false,
                          isPaused: false,
                          isPrivate: isPrivateWindow || tab.isPrivate
                        }]);
                        setCurrentChatId(newTabId);
                        setCenterView('chat');
                        setMobileActiveView('browser');
                      }
                    }}
                    onDeepSearch={() => {
                      setCenterView('chat');
                      startTask('Please analyze this page and provide a detailed summary of its contents.', 'research');
                    }}
                    onAskAI={(prompt) => {
                      setCenterView('chat');
                      setMobileActiveView('chat');
                      startTask(prompt, 'research');
                    }}
                    zoomLevel={tab.zoomLevel || 1.0}
                    onZoomChange={(newZoom) => {
                      setChatHistory(prev => prev.map(chat => {
                        if (chat.id === tab.id) {
                          return { ...chat, zoomLevel: newZoom };
                        }
                        return chat;
                      }));
                      triggerZoomIndicator();
                    }}
                    findBarOpen={findBarOpen}
                    findQuery={findQuery}
                    setFindQuery={setFindQuery}
                    setFindBarOpen={setFindBarOpen}
                    showBookmarksBar={settings.appearance.showBookmarksBar}
                    searchUrlResolver={(query) => getSearchUrl(settings, query)}
                  />
                </div>
              );
            })}
            
            {/* Zoom Indicator */}
            <div style={{
              position: 'absolute',
              top: '20px',
              left: '50%',
              transform: `translateX(-50%) translateY(${showZoomIndicator ? '0' : '-20px'})`,
              opacity: showZoomIndicator ? 1 : 0,
              visibility: showZoomIndicator ? 'visible' : 'hidden',
              background: 'rgba(28, 28, 30, 0.85)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '20px',
              padding: '6px 16px',
              color: '#e8eaed',
              fontSize: '14px',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
              transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              zIndex: 9999,
              pointerEvents: 'none'
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                <line x1="11" y1="8" x2="11" y2="14"></line>
                <line x1="8" y1="11" x2="14" y2="11"></line>
              </svg>
              {Math.round(activeZoomLevel * 100)}%
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <div className="mobile-bottom-nav">
        <button 
          className={`mobile-nav-item ${mobileActiveView === 'chat' && centerView === 'chat' ? 'active' : ''}`}
          onClick={() => {
            setMobileActiveView('chat');
            setCenterView('chat');
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
          <span>AI Chat</span>
        </button>

        <button 
          className={`mobile-nav-item ${mobileActiveView === 'browser' ? 'active' : ''}`}
          onClick={() => setMobileActiveView('browser')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="2" y1="12" x2="22" y2="12"></line>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
          </svg>
          <span>Browser</span>
        </button>

        <button 
          className={`mobile-nav-item ${mobileActiveView === 'chat' && centerView === 'tabs' ? 'active' : ''}`}
          onClick={() => {
            setMobileActiveView('chat');
            setCenterView('tabs');
          }}
        >
          <div className="mobile-nav-tab-badge-wrapper">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
              <line x1="9" y1="21" x2="9" y2="9"></line>
            </svg>
            {chatHistory.length > 0 && (
              <span className="mobile-nav-badge">{chatHistory.length}</span>
            )}
          </div>
          <span>Tabs</span>
        </button>

        <button 
          className={`mobile-nav-item ${mobileActiveView === 'chat' && (centerView === 'bookmarks' || centerView === 'downloads' || centerView === 'search') ? 'active' : ''}`}
          onClick={() => {
            setMobileActiveView('chat');
            setCenterView('bookmarks');
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
          <span>Library</span>
        </button>
      </div>

      {tabContextMenu.visible && (
        <div
          className="ctx-menu ctx-menu-enter"
          style={{
            position: 'absolute',
            left: Math.min(tabContextMenu.x, window.innerWidth - 200),
            top: tabContextMenu.y,
            zIndex: 999999
          }}
          onContextMenu={e => e.preventDefault()}
          onMouseDown={e => e.stopPropagation()}
        >
          <div className="ctx-menu-section">
            <button 
              className="ctx-menu-item"
              onClick={() => {
                const tab = chatHistory.find(t => t.id === tabContextMenu.tabId);
                if (tab) {
                  const newTab = { ...tab, id: Date.now(), title: tab.title + ' (Copy)' };
                  setChatHistory(prev => [...prev, newTab]);
                  setCurrentChatId(newTab.id);
                  setCenterView('chat');
                }
                setTabContextMenu(prev => ({ ...prev, visible: false }));
              }}
            >
              <span className="ctx-menu-item-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </span>
              <span className="ctx-menu-item-label">Duplicate Tab</span>
            </button>

            <button 
              className="ctx-menu-item"
              onClick={() => {
                const tab = chatHistory.find(t => t.id === tabContextMenu.tabId);
                if (tab) handlePinToggle(tab.url, tab.title, tab.favicon);
                setTabContextMenu(prev => ({ ...prev, visible: false }));
              }}
            >
              <span className="ctx-menu-item-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.58A2 2 0 0 1 15 9.18V5a3 3 0 0 0-6 0v4.18a2 2 0 0 1-.78 1.24l-2.78 3.58a2 2 0 0 0-.44 1.24z"/></svg>
              </span>
              <span className="ctx-menu-item-label">Pin to Homepage</span>
            </button>

            <div className="ctx-menu-separator" />
            
            <button 
              className="ctx-menu-item"
              onClick={() => {
                handleDeleteChat(tabContextMenu.tabId);
                setTabContextMenu(prev => ({ ...prev, visible: false }));
              }}
            >
              <span className="ctx-menu-item-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </span>
              <span className="ctx-menu-item-label">Close Tab</span>
            </button>

            <button 
              className="ctx-menu-item"
              onClick={() => {
                const otherTabs = chatHistory.filter(t => t.id !== tabContextMenu.tabId);
                otherTabs.forEach(t => handleDeleteChat(t.id));
                setTabContextMenu(prev => ({ ...prev, visible: false }));
              }}
            >
              <span className="ctx-menu-item-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
              </span>
              <span className="ctx-menu-item-label">Close Other Tabs</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
