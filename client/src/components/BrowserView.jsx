import { useState, useEffect, useRef, useCallback } from 'react';
import ContextMenu from './ContextMenu';

const normalizeUrl = (url) => {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    let path = parsed.pathname;
    if (path.endsWith('/')) {
      path = path.slice(0, -1);
    }
    let host = parsed.hostname.replace(/^www\./, '');
    return `${parsed.protocol}//${host}${path}${parsed.search}`;
  } catch (e) {
    return url.trim().toLowerCase().replace(/\/$/, '');
  }
};

function BrowserView({ 
  tabId,
  currentUrl, 
  isAgentRunning, 
  onUrlChange, 
  isBookmarked, 
  onBookmarkToggle,
  onTitleChange,
  onFaviconChange,
  onLoadingChange,
  isActive,
  onNewTab,
  onDeepSearch,
  onAskAI,
  zoomLevel = 1.0,
  onZoomChange,
  findBarOpen = false,
  findQuery = '',
  setFindQuery,
  setFindBarOpen,
  bookmarks = [],
  currentFavicon,
  isPrivateWindow,
  downloads = {},
  setCenterView,
  isPinned,
  onPinToggle,
  onOpenSettings,
  showBookmarksBar = true,
  searchUrlResolver,
  settings,
  onSearchSubmit
}) {
  const webviewRef = useRef(null);
  const lastLoadedUrlRef = useRef('');
  const browserContentRef = useRef(null);
  const findInputRef = useRef(null);

  const [ttsState, setTtsState] = useState({
    active: false,
    text: '',
    paused: false,
    utterance: null
  });

  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  const zoomLevelRef = useRef(zoomLevel);
  useEffect(() => {
    zoomLevelRef.current = zoomLevel;
  }, [zoomLevel]);

  const visualZoomStateRef = useRef({ scale: 1, x: 0, y: 0 });

  const applyZoom = useCallback(() => {
    try {
      const webview = webviewRef.current;
      if (webview && webview.isConnected) {
        const factor = zoomLevelRef.current;
        if (typeof webview.send === 'function') {
          webview.send('set-zoom', factor);
        } else if (typeof webview.setZoomFactor === 'function') {
          webview.setZoomFactor(factor);
        }
      }
    } catch (e) {
      // webview not ready yet
    }
  }, []);

  const [inputVal, setInputVal] = useState(currentUrl || '');
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState({ visible: false, x: 0, y: 0, data: null });

  const closeContextMenu = useCallback(() => {
    setCtxMenu({ visible: false, x: 0, y: 0, data: null });
  }, []);

  // Zoom Menu State
  const [showZoomMenu, setShowZoomMenu] = useState(false);
  const zoomMenuRef = useRef(null);

  // Three-dot menu state
  const [showMainMenu, setShowMainMenu] = useState(false);
  const mainMenuRef = useRef(null);

  // Translate Modal State
  const [showTranslateModal, setShowTranslateModal] = useState(false);
  const [sourceLanguage, setSourceLanguage] = useState('auto');
  const [targetLanguage, setTargetLanguage] = useState('en');

  // Site Info & Load Error States
  const [showSiteInfo, setShowSiteInfo] = useState(false);
  const [loadError, setLoadError] = useState(null);
  
  // Can Go Back / Forward state (tracked for UI buttons & swipe validation)
  const [canGoBackState, setCanGoBackState] = useState(false);
  const [canGoForwardState, setCanGoForwardState] = useState(false);

  // Swipe to Back / Forward Visual Indicator State
  const [swipeIndicator, setSwipeIndicator] = useState({
    visible: false,
    direction: 'back',
    progress: 0,
    armed: false,
    triggered: false,
    blocked: false
  });
  
  const [sitePerms, setSitePerms] = useState({ camera: true, microphone: true, geolocation: true, notifications: true });

  const updateCurrentPermissions = useCallback(() => {
    try {
      const { ipcRenderer } = window.require('electron');
      let domain = 'Local Resource';
      try {
        domain = new URL(currentUrlRef.current).hostname;
      } catch (e) {}
      
      if (domain && domain !== 'Local Resource') {
        const rules = ipcRenderer.sendSync('get-site-permissions', domain) || {};
        setSitePerms({
          camera: rules.camera !== false,
          microphone: rules.microphone !== false,
          geolocation: rules.geolocation !== false,
          notifications: rules.notifications !== false
        });
      } else {
        setSitePerms({ camera: true, microphone: true, geolocation: true, notifications: true });
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (showSiteInfo) {
      updateCurrentPermissions();
    }
  }, [showSiteInfo, updateCurrentPermissions]);

  const handleTogglePerm = (permKey, currentVal) => {
    const newVal = !currentVal;
    setSitePerms(prev => ({ ...prev, [permKey]: newVal }));
    try {
      const { ipcRenderer } = window.require('electron');
      let domain = 'Local Resource';
      try {
        domain = new URL(currentUrlRef.current).hostname;
      } catch (e) {}
      if (domain && domain !== 'Local Resource') {
        ipcRenderer.send('set-site-permission', domain, permKey, newVal);
      }
    } catch (e) {}
  };

  const handleResetPerms = () => {
    try {
      const { ipcRenderer } = window.require('electron');
      let domain = 'Local Resource';
      try {
        domain = new URL(currentUrlRef.current).hostname;
      } catch (e) {}
      if (domain && domain !== 'Local Resource') {
        ipcRenderer.send('reset-site-permissions', domain);
        setSitePerms({ camera: true, microphone: true, geolocation: true, notifications: true });
        alert('Permissions for this site have been reset to default values.');
        setShowSiteInfo(false);
      }
    } catch (e) {}
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (showZoomMenu && zoomMenuRef.current && !zoomMenuRef.current.contains(e.target)) {
        setShowZoomMenu(false);
      }
      if (showMainMenu && mainMenuRef.current && !mainMenuRef.current.contains(e.target)) {
        setShowMainMenu(false);
      }
      if (showSiteInfo && !e.target.closest('.browser-url-bar')) {
        setShowSiteInfo(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showZoomMenu, showMainMenu, showSiteInfo]);

  const onLoadingChangeRef = useRef(onLoadingChange);
  useEffect(() => {
    onLoadingChangeRef.current = onLoadingChange;
  }, [onLoadingChange]);

  const [preloadPath] = useState(() => {
    try {
      const { ipcRenderer } = window.require('electron');
      return 'file://' + ipcRenderer.sendSync('get-preload-path');
    } catch (e) {
      return '';
    }
  });

  const currentUrlRef = useRef(currentUrl);
  useEffect(() => {
    currentUrlRef.current = currentUrl;
  }, [currentUrl]);

  useEffect(() => {
    if (!isFocused) {
      setInputVal(currentUrl || '');
    }
  }, [currentUrl, isFocused]);

  // Hook 2: Sync settings changes to the active webview
  useEffect(() => {
    const webview = webviewRef.current;
    if (webview && typeof webview.send === 'function') {
      try {
        webview.send('force-dark-mode', !!settings?.appearance?.forceDarkMode);
      } catch (err) {
        // webview might not be ready
      }
    }
  }, [settings?.appearance?.forceDarkMode]);

  // Handle Find in Page
  useEffect(() => {
    if (isActive) {
      applyZoom();
    }
  }, [zoomLevel, isActive, applyZoom]);

  // Focus find bar when opened
  useEffect(() => {
    if (findBarOpen && findInputRef.current) {
      findInputRef.current.focus();
      findInputRef.current.select();
    } else if (!findBarOpen && webviewRef.current) {
      try {
        webviewRef.current.stopFindInPage('clearSelection');
      } catch(e) {}
    }
  }, [findBarOpen]);

  const handleFindNext = useCallback((forward = true) => {
    if (!findQuery || !webviewRef.current) return;
    try {
      webviewRef.current.findInPage(findQuery, {
        forward,
        findNext: true
      });
    } catch(e) {}
  }, [findQuery]);

  useEffect(() => {
    if (!isFocused || !inputVal.trim() || inputVal === currentUrl) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    
    // simple check to avoid fetching for clear URLs
    if (inputVal.startsWith('http://') || inputVal.startsWith('https://')) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const delayDebounceFn = setTimeout(() => {
      const callbackName = 'jsonpCallback_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      window[callbackName] = (data) => {
        if (data && data[1]) {
          const suggestionsList = data[1].map(item => item[0]);
          setSuggestions(suggestionsList.slice(0, 8));
          setShowSuggestions(true);
          setSelectedIndex(-1);
        }
        delete window[callbackName];
        
        const script = document.getElementById(callbackName);
        if (script) script.remove();
      };

      const script = document.createElement('script');
      script.id = callbackName;
      script.src = `https://suggestqueries.google.com/complete/search?client=youtube&q=${encodeURIComponent(inputVal)}&jsonp=${callbackName}`;
      document.body.appendChild(script);
    }, 200);

    return () => clearTimeout(delayDebounceFn);
  }, [inputVal, isFocused, currentUrl]);

  const submitUrl = (inputStr) => {
    let trimmed = inputStr.trim();
    if (!trimmed) return;
    setLoadError(null);

    let targetUrl;
    const hasSpace = trimmed.includes(' ');
    const hasDot = trimmed.includes('.');
    const startsWithProtocol = trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('file://') || trimmed.startsWith('about:');

    if (startsWithProtocol) {
      targetUrl = trimmed;
    } else if (hasDot && !hasSpace) {
      targetUrl = `https://${trimmed}`;
    } else {
      if (onSearchSubmit) {
        onSearchSubmit(trimmed);
      }
      if (searchUrlResolver) {
        targetUrl = searchUrlResolver(trimmed);
      } else {
        targetUrl = `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
      }
    }

    const webview = webviewRef.current;
    if (webview && typeof webview.loadURL === 'function') {
      lastLoadedUrlRef.current = targetUrl;
      webview.loadURL(targetUrl).catch(() => {});
    }

    onUrlChange(targetUrl);
  };

  const handleUrlSubmit = (e) => {
    if (e.key === 'Enter') {
      let submitVal = inputVal;
      if (showSuggestions && selectedIndex >= 0 && selectedIndex < suggestions.length) {
        submitVal = suggestions[selectedIndex];
        setInputVal(submitVal);
      }
      setShowSuggestions(false);
      submitUrl(submitVal);
      e.target.blur();
    } else if (e.key === 'ArrowDown') {
      if (showSuggestions && suggestions.length > 0) {
        e.preventDefault();
        setSelectedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : prev));
      }
    } else if (e.key === 'ArrowUp') {
      if (showSuggestions && suggestions.length > 0) {
        e.preventDefault();
        setSelectedIndex(prev => (prev > -1 ? prev - 1 : -1));
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSelectedIndex(-1);
    }
  };

  const handleFocus = (e) => {
    setIsFocused(true);
    e.target.select();
  };

  const handleBlur = () => {
    setIsFocused(false);
    setShowSuggestions(false);
    setInputVal(currentUrl || '');
  };

  const updateNavButtons = useCallback(() => {
    try {
      const wv = webviewRef.current;
      if (wv) {
        if (typeof wv.canGoBack === 'function') setCanGoBackState(wv.canGoBack());
        if (typeof wv.canGoForward === 'function') setCanGoForwardState(wv.canGoForward());
      }
    } catch (e) {}
  }, []);

  const handleBack = useCallback(() => {
    try {
      const webview = webviewRef.current;
      if (!webview) return;
      if (typeof webview.canGoBack === 'function' && webview.canGoBack()) {
        webview.goBack();
      } else {
        webview.executeJavaScript('window.history.back()').catch(() => {});
      }
      setTimeout(updateNavButtons, 200);
    } catch (e) {
      try {
        webviewRef.current?.executeJavaScript('window.history.back()').catch(() => {});
      } catch (err) {}
    }
  }, [updateNavButtons]);

  const handleForward = useCallback(() => {
    try {
      const webview = webviewRef.current;
      if (!webview) return;
      if (typeof webview.canGoForward === 'function' && webview.canGoForward()) {
        webview.goForward();
      } else {
        webview.executeJavaScript('window.history.forward()').catch(() => {});
      }
      setTimeout(updateNavButtons, 200);
    } catch (e) {
      try {
        webviewRef.current?.executeJavaScript('window.history.forward()').catch(() => {});
      } catch (err) {}
    }
  }, [updateNavButtons]);

  // Container-level wheel gesture fallback
  useEffect(() => {
    const el = browserContentRef.current;
    if (!el) return;

    let localAccum = 0;
    let localTimer = null;
    let localDir = null;

    const onContainerWheel = (e) => {
      if (e.ctrlKey) return;
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);

      if (absY > absX * 1.3) return;

      const wv = webviewRef.current;
      const canBack = wv && typeof wv.canGoBack === 'function' ? wv.canGoBack() : false;
      const canFwd = wv && typeof wv.canGoForward === 'function' ? wv.canGoForward() : false;

      if (e.deltaX < 0) {
        if (localDir !== 'back') { localAccum = 0; localDir = 'back'; }
        localAccum += absX;
        const armed = localAccum >= 68;
        setSwipeIndicator({
          visible: true,
          direction: 'back',
          progress: canBack ? Math.min(localAccum / 68, 1) : 0.3,
          armed: canBack && armed,
          triggered: false,
          blocked: !canBack
        });
      } else if (e.deltaX > 0) {
        if (localDir !== 'forward') { localAccum = 0; localDir = 'forward'; }
        localAccum += absX;
        const armed = localAccum >= 68;
        setSwipeIndicator({
          visible: true,
          direction: 'forward',
          progress: canFwd ? Math.min(localAccum / 68, 1) : 0.3,
          armed: canFwd && armed,
          triggered: false,
          blocked: !canFwd
        });
      }

      clearTimeout(localTimer);
      localTimer = setTimeout(() => {
        if (localDir && localAccum >= 68) {
          if (localDir === 'back' && canBack) {
            handleBack();
            setSwipeIndicator(prev => ({ ...prev, progress: 1, triggered: true, armed: true }));
            setTimeout(() => setSwipeIndicator(prev => ({ ...prev, visible: false })), 300);
          } else if (localDir === 'forward' && canFwd) {
            handleForward();
            setSwipeIndicator(prev => ({ ...prev, progress: 1, triggered: true, armed: true }));
            setTimeout(() => setSwipeIndicator(prev => ({ ...prev, visible: false })), 300);
          } else {
            setSwipeIndicator(prev => ({ ...prev, visible: false }));
          }
        } else {
          setSwipeIndicator(prev => ({ ...prev, visible: false }));
        }
        localAccum = 0;
        localDir = null;
      }, 120);
    };

    el.addEventListener('wheel', onContainerWheel, { passive: true });
    return () => {
      el.removeEventListener('wheel', onContainerWheel);
      clearTimeout(localTimer);
    };
  }, [handleBack, handleForward]);

  // Hook 1: Handle webview navigation events and state synchronization
  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview) return;

    let attached = false;
    let intervalId = null;

    const checkAndSyncUrl = () => {
      try {
        if (typeof webview.getURL === 'function') {
          const webUrl = webview.getURL();
          if (
            webUrl && 
            webUrl !== 'about:blank' && 
            !webUrl.startsWith('chrome-error://') &&
            webUrl !== currentUrlRef.current
          ) {
            lastLoadedUrlRef.current = webUrl;
            onUrlChange(webUrl);
          }
        }
        
        if (typeof webview.getTitle === 'function') {
          const webTitle = webview.getTitle();
          if (webTitle && webTitle.trim() !== '' && webTitle !== 'about:blank' && !webTitle.startsWith('chrome-error://')) {
            onTitleChange(webTitle);
          }
        }
      } catch (e) {}
    };

    const handleStartLoading = () => {
      setIsLoading(true);
      setIsFinished(false);
      setLoadError(null);
      onLoadingChangeRef.current?.(true);
    };

    const handleStopLoading = () => {
      setIsFinished(true);
    };

    const handleFailLoad = (e) => {
      handleStopLoading();
      if (e.isMainFrame && e.errorCode !== -3) {
        setLoadError({
          code: e.errorCode,
          desc: e.errorDescription,
          url: e.validatedURL
        });
      }
    };

    const handleNewWindow = (e) => {
      try {
        const url = e.url;
        if (typeof onNewTab === 'function') {
          onNewTab(url);
        } else {
          lastLoadedUrlRef.current = url;
          webview.loadURL(url).catch(() => {});
        }
      } catch (err) {}
    };

    const handleFaviconUpdated = (e) => {
      if (e.favicons && e.favicons.length > 0 && typeof onFaviconChange === 'function') {
        onFaviconChange(e.favicons[0]);
      }
    };

    const fetchFavicon = () => {
      try {
        if (typeof webview.executeJavaScript === 'function') {
          webview.executeJavaScript(`
            (function() {
              const link = document.querySelector("link[rel~='icon']");
              if (link && link.href) return link.href;
              return window.location.origin + '/favicon.ico';
            })()
          `).then((favicon) => {
            if (favicon && favicon !== 'null/favicon.ico' && typeof onFaviconChange === 'function') {
              onFaviconChange(favicon);
            }
          }).catch(() => {});
        }
      } catch(e) {}
    };

    const onDomReady = () => {
      checkAndSyncUrl();
      fetchFavicon();
      if (isActiveRef.current) {
        applyZoom();
      }
      // Apply dark mode if enabled
      if (webviewRef.current && settings?.appearance?.forceDarkMode) {
        try {
          webviewRef.current.send('force-dark-mode', true);
        } catch(e) {}
      }

      // Hide Google Translate proxy top bar
      if (webviewRef.current) {
        try {
          if (typeof webviewRef.current.getURL === 'function') {
            const url = webviewRef.current.getURL();
            if (url && url.includes('translate.goog')) {
              webviewRef.current.insertCSS(`
                .VIpgJd-Zvi9od-aZ2wEe-wOHMyf,
                .VIpgJd-Zvi9od-aZ2wEe-wOHMyf-ti6hGc,
                iframe.skiptranslate,
                #gt-nvframe {
                  display: none !important;
                  opacity: 0 !important;
                  visibility: hidden !important;
                }
                html { margin-top: 0 !important; padding-top: 0 !important; }
                body { margin-top: 0 !important; padding-top: 0 !important; top: 0 !important; }
              `);
            }
          }
        } catch (e) {}
      }
    };

    const onFrameFinishLoad = () => {
      checkAndSyncUrl();
      fetchFavicon();
      if (isActiveRef.current) {
        applyZoom();
      }
    };

    const onDidFinishLoad = () => {
      if (isActiveRef.current) {
        applyZoom();
      }
      // Apply dark mode if enabled
      if (webviewRef.current && settings?.appearance?.forceDarkMode) {
        try {
          webviewRef.current.send('force-dark-mode', true);
        } catch(e) {}
      }
    };

    // IPC message handler for context menu data from the webview
    const handleIpcMessage = (e) => {
      if (e.channel === 'context-menu-data') {
        const data = e.args?.[0];
        if (!data) return;

        // Get webview position relative to browser-content
        const wvRect = webview.getBoundingClientRect();
        const containerRect = browserContentRef.current?.getBoundingClientRect() || wvRect;

        // Determine canGoBack/canGoForward
        let canGoBack = false;
        let canGoForward = false;
        try {
          canGoBack = typeof webview.canGoBack === 'function' && webview.canGoBack();
          canGoForward = typeof webview.canGoForward === 'function' && webview.canGoForward();
        } catch(err) {}

        const menuX = data.clickX + (wvRect.left - containerRect.left);
        const menuY = data.clickY + (wvRect.top - containerRect.top);

        setCtxMenu({
          visible: true,
          x: menuX,
          y: menuY,
          data: { ...data, canGoBack, canGoForward }
        });
      } else if (e.channel === 'webview-zoom-in') {
        if (typeof onZoomChange === 'function') {
          onZoomChange(Math.min(zoomLevelRef.current + 0.1, 3.0));
        }
      } else if (e.channel === 'webview-zoom-out') {
        if (typeof onZoomChange === 'function') {
          onZoomChange(Math.max(zoomLevelRef.current - 0.1, 0.3));
        }
      } else if (e.channel === 'webview-zoom-reset') {
        if (typeof onZoomChange === 'function') {
          onZoomChange(1.0);
        }
      } else if (e.channel === 'webview-visual-zoom') {
        const data = e.args[0];
        const prevScale = visualZoomStateRef.current.scale;
        
        let zoomFactor = Math.exp(-data.deltaY * 0.01);
        let newScale = prevScale * zoomFactor;
        newScale = Math.min(Math.max(1, newScale), 5); // 1x to 5x
        
        const ratio = newScale / prevScale;
        
        let tx = visualZoomStateRef.current.x;
        let ty = visualZoomStateRef.current.y;
        
        tx = data.x - (data.x - tx) * ratio;
        ty = data.y - (data.y - ty) * ratio;
        
        const wv = webviewRef.current;
        if (wv) {
           const boundsX = wv.clientWidth * (1 - newScale);
           const boundsY = wv.clientHeight * (1 - newScale);
           
           tx = Math.max(boundsX, Math.min(0, tx));
           ty = Math.max(boundsY, Math.min(0, ty));
           
           visualZoomStateRef.current = { scale: newScale, x: tx, y: ty };
           wv.style.transform = `translate(${tx}px, ${ty}px) scale(${newScale})`;
           wv.style.transformOrigin = '0 0';
           wv.style.willChange = 'transform';
           try { wv.send('update-visual-zoom', newScale); } catch(err){}
        }
      } else if (e.channel === 'webview-visual-pan') {
        const data = e.args[0];
        let { scale, x, y } = visualZoomStateRef.current;
        if (scale <= 1) return;
        
        x -= data.deltaX;
        y -= data.deltaY;
        
        const wv = webviewRef.current;
        if (wv) {
           const boundsX = wv.clientWidth * (1 - scale);
           const boundsY = wv.clientHeight * (1 - scale);
           
           x = Math.max(boundsX, Math.min(0, x));
           y = Math.max(boundsY, Math.min(0, y));
           
           visualZoomStateRef.current = { scale, x, y };
           wv.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        }
      } else if (e.channel === 'gesture-nav' || e.channel === 'gesture-nav-commit') {
        const dir = e.args?.[0];

        if (dir === 'back') {
          handleBack();
          setSwipeIndicator({
            visible: true,
            direction: 'back',
            progress: 1,
            armed: true,
            triggered: true,
            blocked: false
          });
          setTimeout(() => {
            setSwipeIndicator(prev => ({ ...prev, visible: false }));
          }, 350);
        } else if (dir === 'forward') {
          handleForward();
          setSwipeIndicator({
            visible: true,
            direction: 'forward',
            progress: 1,
            armed: true,
            triggered: true,
            blocked: false
          });
          setTimeout(() => {
            setSwipeIndicator(prev => ({ ...prev, visible: false }));
          }, 350);
        }
      } else if (e.channel === 'gesture-nav-progress') {
        const data = e.args?.[0];
        if (data) {
          setSwipeIndicator({
            visible: true,
            direction: data.direction || 'back',
            progress: data.progress || 0,
            armed: !!data.armed,
            triggered: false,
            blocked: false
          });
        }
      } else if (e.channel === 'gesture-nav-cancel') {
        setSwipeIndicator(prev => ({
          ...prev,
          progress: 0,
          armed: false,
          triggered: false
        }));
        setTimeout(() => {
          setSwipeIndicator(prev => ({ ...prev, visible: false }));
        }, 160);
      }
    };

    const attachListeners = () => {
      if (attached) return;

      try {
        if (typeof webview.getURL === 'function') {
          const activeUrl = webview.getURL();

          webview.addEventListener('did-navigate', () => { checkAndSyncUrl(); updateNavButtons(); });
          webview.addEventListener('did-navigate-in-page', () => { checkAndSyncUrl(); updateNavButtons(); });
          webview.addEventListener('did-start-loading', handleStartLoading);
          webview.addEventListener('did-stop-loading', () => { handleStopLoading(); updateNavButtons(); });
          webview.addEventListener('did-fail-load', handleFailLoad);
          webview.addEventListener('new-window', handleNewWindow);
          webview.addEventListener('page-favicon-updated', handleFaviconUpdated);
          webview.addEventListener('dom-ready', () => { onDomReady(); updateNavButtons(); });
          webview.addEventListener('did-frame-finish-load', () => { onFrameFinishLoad(); updateNavButtons(); });
          webview.addEventListener('did-finish-load', () => { onDidFinishLoad(); updateNavButtons(); });
          webview.addEventListener('ipc-message', handleIpcMessage);

          attached = true;
          
          updateNavButtons();
          fetchFavicon();

          if (activeUrl === 'about:blank' && currentUrlRef.current && (
            currentUrlRef.current.startsWith('http://') || 
            currentUrlRef.current.startsWith('https://') || 
            currentUrlRef.current.startsWith('file://') || 
            currentUrlRef.current.startsWith('about:')
          )) {
            lastLoadedUrlRef.current = currentUrlRef.current;
            webview.loadURL(currentUrlRef.current).catch(() => {});
          }
        }
      } catch (err) {}
    };

    attachListeners();

    intervalId = setInterval(() => {
      attachListeners();
      if (isActive) {
        checkAndSyncUrl();
      }
    }, 500);

    return () => {
      if (intervalId) clearInterval(intervalId);
      try {
        webview.removeEventListener('did-navigate', checkAndSyncUrl);
        webview.removeEventListener('did-navigate-in-page', checkAndSyncUrl);
        webview.removeEventListener('did-start-loading', handleStartLoading);
        webview.removeEventListener('did-stop-loading', handleStopLoading);
        webview.removeEventListener('did-fail-load', handleFailLoad);
        webview.removeEventListener('new-window', handleNewWindow);
        webview.removeEventListener('page-favicon-updated', handleFaviconUpdated);
        webview.removeEventListener('dom-ready', onDomReady);
        webview.removeEventListener('did-frame-finish-load', onFrameFinishLoad);
        webview.removeEventListener('did-finish-load', onDidFinishLoad);
        webview.removeEventListener('ipc-message', handleIpcMessage);
      } catch (e) {}
    };
  }, [isActive]);

  // Hook to handle transition from finished loading to completely hidden progress bar
  useEffect(() => {
    if (isFinished) {
      const timer = setTimeout(() => {
        setIsLoading(false);
        setIsFinished(false);
        onLoadingChangeRef.current?.(false);
      }, 500); // Allow fadeout transition to run
      return () => clearTimeout(timer);
    }
  }, [isFinished]);

  // Hook 2: Load new URLs when requested externally
  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !currentUrl) return;

    const isValidUrl = 
      currentUrl.startsWith('http://') || 
      currentUrl.startsWith('https://') || 
      currentUrl.startsWith('file://') || 
      currentUrl.startsWith('about:');
    if (!isValidUrl) return;

    const loadExternalUrl = () => {
      try {
        if (typeof webview.loadURL === 'function') {
          const activeUrl = webview.getURL();
          
          const normCurrent = normalizeUrl(currentUrl);
          const normActive = normalizeUrl(activeUrl);
          const normLastLoaded = normalizeUrl(lastLoadedUrlRef.current);

          if (normCurrent !== normActive && normCurrent !== normLastLoaded) {
            console.log("[BrowserView Log] Loading external URL:", currentUrl);
            lastLoadedUrlRef.current = currentUrl;
            webview.loadURL(currentUrl).catch(() => {});
          }
          return true;
        }
      } catch (e) {}
      return false;
    };

    if (!loadExternalUrl()) {
      let retries = 0;
      const interval = setInterval(() => {
        if (loadExternalUrl() || retries > 15) {
          clearInterval(interval);
        }
        retries++;
      }, 200);
      return () => clearInterval(interval);
    }
  }, [currentUrl]);

  const isActiveRef = useRef(isActive);
  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  // Hook 3: Listen for main-process hardware back/forward button commands
  useEffect(() => {
    if (!isActive) return;
    try {
      const { ipcRenderer } = window.require('electron');
      
      const onBrowserBack = () => {
        handleBack();
      };
      const onBrowserForward = () => {
        handleForward();
      };

      const onShortcutReload = () => {
        if (webviewRef.current) {
          try { webviewRef.current.reload(); } catch(e) {}
        }
      };

      const onShortcutHardReload = () => {
        if (webviewRef.current) {
          try { webviewRef.current.reloadIgnoringCache(); } catch(e) {}
        }
      };

      const onShortcutStop = () => {
        if (webviewRef.current) {
          try { webviewRef.current.stop(); } catch(e) {}
        }
      };

      const onShortcutFindNext = () => {
        if (findBarOpen) {
          handleFindNext(true);
        }
      };

      const onShortcutFindPrev = () => {
        if (findBarOpen) {
          handleFindNext(false);
        }
      };

      const onShortcutPrint = () => {
        if (webviewRef.current) {
          try { webviewRef.current.print(); } catch(e) {}
        }
      };

      const onShortcutSavePage = () => {
        if (webviewRef.current) {
          try {
            webviewRef.current.executeJavaScript(`
              (function() {
                var html = document.documentElement.outerHTML;
                var blob = new Blob([html], {type: 'text/html'});
                var a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = (document.title || 'page') + '.html';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
              })()
            `);
          } catch(e) {}
        }
      };

      const onShortcutDevtools = () => {
        if (webviewRef.current) {
          try {
            if (webviewRef.current.isDevToolsOpened()) {
              webviewRef.current.closeDevTools();
            } else {
              webviewRef.current.openDevTools();
            }
          } catch(e) {}
        }
      };

      const onShortcutViewSource = () => {
        if (webviewRef.current && typeof onNewTab === 'function') {
          try {
            const url = webviewRef.current.getURL();
            if (url && !url.startsWith('view-source:')) {
              onNewTab('view-source:' + url);
            }
          } catch(e) {}
        }
      };

      ipcRenderer.on('browser-back', onBrowserBack);
      ipcRenderer.on('browser-forward', onBrowserForward);
      ipcRenderer.on('shortcut-reload', onShortcutReload);
      ipcRenderer.on('shortcut-hard-reload', onShortcutHardReload);
      ipcRenderer.on('shortcut-stop', onShortcutStop);
      ipcRenderer.on('shortcut-find-next', onShortcutFindNext);
      ipcRenderer.on('shortcut-find-prev', onShortcutFindPrev);
      ipcRenderer.on('shortcut-print', onShortcutPrint);
      ipcRenderer.on('shortcut-save-page', onShortcutSavePage);
      ipcRenderer.on('shortcut-devtools', onShortcutDevtools);
      ipcRenderer.on('shortcut-view-source', onShortcutViewSource);

      return () => {
        ipcRenderer.removeListener('browser-back', onBrowserBack);
        ipcRenderer.removeListener('browser-forward', onBrowserForward);
        ipcRenderer.removeListener('shortcut-reload', onShortcutReload);
        ipcRenderer.removeListener('shortcut-hard-reload', onShortcutHardReload);
        ipcRenderer.removeListener('shortcut-stop', onShortcutStop);
        ipcRenderer.removeListener('shortcut-find-next', onShortcutFindNext);
        ipcRenderer.removeListener('shortcut-find-prev', onShortcutFindPrev);
        ipcRenderer.removeListener('shortcut-print', onShortcutPrint);
        ipcRenderer.removeListener('shortcut-save-page', onShortcutSavePage);
        ipcRenderer.removeListener('shortcut-devtools', onShortcutDevtools);
        ipcRenderer.removeListener('shortcut-view-source', onShortcutViewSource);
      };
    } catch (e) {}
  }, [findBarOpen, handleFindNext, onNewTab, isActive]);



  const handleReload = () => {
    try {
      const webview = webviewRef.current;
      if (webview && typeof webview.reload === 'function') {
        webview.reload();
      }
    } catch (e) {}
  };

  // ── Context Menu Action Handler ──
  const handleContextAction = useCallback((actionId, data) => {
    const webview = webviewRef.current;
    if (!webview) return;

    const execJS = (code) => {
      try { webview.executeJavaScript(code).catch(() => {}); } catch(e) {}
    };

    const copyToClipboard = (text) => {
      try {
        const { clipboard } = window.require('electron');
        clipboard.writeText(text);
      } catch(e) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
    };

    switch (actionId) {
      // ── Link actions ──
      case 'openLinkNewTab':
        if (data.href && typeof onNewTab === 'function') onNewTab(data.href);
        break;
      case 'openLinkNewWindow':
        try {
          const { ipcRenderer } = window.require('electron');
          ipcRenderer.send('detach-tab', data.href, Date.now(), undefined, undefined);
        } catch(e) {}
        break;
      case 'copyLinkAddress':
        copyToClipboard(data.href || '');
        break;
      case 'copyLinkText':
        copyToClipboard(data.linkText || '');
        break;
      case 'bookmarkLink':
        if (data.href) onBookmarkToggle(data.href, null);
        break;

      // ── Image actions ──
      case 'openImageNewTab':
        if (data.src && typeof onNewTab === 'function') onNewTab(data.src);
        break;
      case 'saveImageAs':
        execJS(`
          (function() {
            var a = document.createElement('a');
            a.href = ${JSON.stringify(data.src || '')};
            a.download = '';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          })()
        `);
        break;
      case 'copyImageAddress':
        copyToClipboard(data.src || '');
        break;
      case 'copyImage':
        execJS(`
          (function() {
            try {
              var img = document.querySelector('img[src="' + ${JSON.stringify(data.src || '')} + '"]:not([src=""])');
              if (!img) return;
              var canvas = document.createElement('canvas');
              canvas.width = img.naturalWidth;
              canvas.height = img.naturalHeight;
              var ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0);
              canvas.toBlob(function(blob) {
                if (blob) {
                  navigator.clipboard.write([new ClipboardItem({'image/png': blob})]).catch(function(){});
                }
              }, 'image/png');
            } catch(e) {}
          })()
        `);
        break;
      case 'searchGoogleImage':
        if (data.src && typeof onNewTab === 'function') {
          onNewTab('https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(data.src));
        }
        break;

      // ── Video / Audio actions ──
      case 'openMediaNewTab':
        if (data.src && typeof onNewTab === 'function') onNewTab(data.src);
        break;
      case 'saveMediaAs':
        execJS(`
          (function() {
            var a = document.createElement('a');
            a.href = ${JSON.stringify(data.src || '')};
            a.download = '';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          })()
        `);
        break;
      case 'copyMediaAddress':
        copyToClipboard(data.src || '');
        break;
      case 'toggleControls':
        execJS(`
          (function() {
            var m = document.querySelector('video, audio');
            if (m) m.controls = !m.controls;
          })()
        `);
        break;
      case 'pictureInPicture':
        execJS(`
          (function() {
            var v = document.querySelector('video');
            if (v) {
              if (document.pictureInPictureElement) {
                document.exitPictureInPicture().catch(function(){});
              } else {
                v.requestPictureInPicture().catch(function(){});
              }
            }
          })()
        `);
        break;

      // ── Text selection / edit actions ──
      case 'copy':
        execJS('document.execCommand("copy")');
        break;
      case 'cut':
        execJS('document.execCommand("cut")');
        break;
      case 'paste':
        execJS('document.execCommand("paste")');
        break;
      case 'pasteAsPlainText':
        try {
          const { clipboard } = window.require('electron');
          const text = clipboard.readText();
          execJS(`document.execCommand('insertText', false, ${JSON.stringify(text)})`);
        } catch(e) {}
        break;
      case 'selectAll':
        execJS('document.execCommand("selectAll")');
        break;
      case 'undo':
        execJS('document.execCommand("undo")');
        break;
      case 'redo':
        execJS('document.execCommand("redo")');
        break;

      // ── Search / Open selection ──
      case 'searchGoogle':
        if (data.selectedText && typeof onNewTab === 'function') {
          onNewTab('https://www.google.com/search?q=' + encodeURIComponent(data.selectedText));
        }
        break;
      case 'openSelectionNewTab':
        if (data.selectedText && typeof onNewTab === 'function') {
          let url = data.selectedText.trim();
          if (!url.startsWith('http')) url = 'https://' + url;
          onNewTab(url);
        }
        break;

      // ── Page actions ──
      case 'back':
        handleBack();
        break;
      case 'forward':
        handleForward();
        break;
      case 'reload':
        handleReload();
        break;
      case 'bookmarkPage':
        onBookmarkToggle(currentUrl, currentFavicon);
        break;
      case 'pinPage':
        onPinToggle(
          currentUrl,
          typeof webview.getTitle === 'function' ? webview.getTitle() : currentUrl,
          currentFavicon
        );
        break;
      case 'savePageAs':
        execJS(`
          (function() {
            var html = document.documentElement.outerHTML;
            var blob = new Blob([html], {type: 'text/html'});
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = (document.title || 'page') + '.html';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          })()
        `);
        break;
      case 'print':
        try { webview.print(); } catch(e) {}
        break;
      case 'viewPageSource':
        if (typeof onNewTab === 'function' && data.pageUrl) {
          onNewTab('view-source:' + data.pageUrl);
        }
        break;
      case 'inspectElement':
        try {
          webview.openDevTools();
          if (data.clickX !== undefined && data.clickY !== undefined) {
            webview.inspectElement(Math.round(data.clickX), Math.round(data.clickY));
          }
        } catch(e) {}
        break;

      // ── AI actions ──
      case 'askAI':
      case 'askAIPage':
        if (typeof onAskAI === 'function') {
          const prompt = data.selectedText
            ? `Analyze this text from the page: "${data.selectedText}"`
            : `Analyze the current page: ${data.pageTitle || data.pageUrl}`;
          onAskAI(prompt);
        }
        break;
      case 'summarizeSelection':
        if (typeof onAskAI === 'function' && data.selectedText) {
          onAskAI(`Summarize the following text: "${data.selectedText}"`);
        }
        break;
      case 'deepSearchPage':
        if (typeof onDeepSearch === 'function') onDeepSearch();
        break;

      default:
        break;
    }
  }, [currentUrl, currentFavicon, onNewTab, onBookmarkToggle, onPinToggle, onAskAI, onDeepSearch]);

  const isHttps = currentUrl && currentUrl.startsWith('https://');
  const isLocalFile = currentUrl && currentUrl.startsWith('file://');
  const isInternal = !currentUrl || currentUrl === 'about:blank' || currentUrl.startsWith('about:') || currentUrl.startsWith('aimybrowser://') || currentUrl.startsWith('enuros://');

  return (
    <div className="browser-container">
      <div className="browser-header">
        {/* Navigation Controls */}
        <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
          <button 
            onClick={handleBack} 
            className="browser-nav-btn"
            title="Back"
            disabled={!canGoBackState}
            style={{ opacity: canGoBackState ? 1 : 0.35, cursor: canGoBackState ? 'pointer' : 'default', transition: 'opacity 0.2s ease' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
          </button>
          <button 
            onClick={handleForward} 
            className="browser-nav-btn"
            title="Forward"
            disabled={!canGoForwardState}
            style={{ opacity: canGoForwardState ? 1 : 0.35, cursor: canGoForwardState ? 'pointer' : 'default', transition: 'opacity 0.2s ease' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </button>
          <button 
            onClick={handleReload} 
            className="browser-nav-btn"
            title="Reload"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 4v6h-6"></path>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </button>
        </div>

        <div className="browser-url-bar" style={{ position: 'relative' }}>
           <button 
            onClick={() => setShowSiteInfo(prev => !prev)}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isHttps || isInternal ? '#10b981' : isLocalFile ? '#3b82f6' : '#ef4444',
              borderRadius: '6px',
              transition: 'background 0.2s',
              marginRight: '6px',
              flexShrink: 0
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            title="View Site Information"
          >
            {isHttps || isInternal ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
            ) : isLocalFile ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
                <polyline points="13 2 13 9 20 9"></polyline>
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="16" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12.01" y2="8"></line>
              </svg>
            )}
          </button>

          {showSiteInfo && (
            <div 
              className="site-info-dropdown"
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                marginTop: '8px',
                width: '320px',
                background: '#18181b',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
                zIndex: 9999,
                color: '#e8eaed',
                fontSize: '0.85rem',
                lineHeight: '1.4',
                whiteSpace: 'normal',
                textAlign: 'left'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '10px' }}>
                <div style={{ fontWeight: 600, fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '240px' }}>
                  {(() => {
                    if (!currentUrl || currentUrl === 'about:blank') {
                      return 'Local Page';
                    }
                    try {
                      return new URL(currentUrl).hostname || 'Local Resource';
                    } catch(e) {
                      return currentUrl;
                    }
                  })()}
                </div>
                <button 
                  onClick={() => setShowSiteInfo(false)}
                  style={{ background: 'transparent', border: 'none', color: '#9ca3af', cursor: 'pointer', padding: 0 }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ 
                  color: isHttps || isInternal ? '#10b981' : isLocalFile ? '#3b82f6' : '#ef4444',
                  marginTop: '2px',
                  flexShrink: 0
                }}>
                  {isHttps || isInternal ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                  ) : isLocalFile ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                  )}
                </div>
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {isHttps 
                      ? 'Connection is secure' 
                      : isLocalFile 
                      ? 'Local File' 
                      : isInternal 
                      ? 'Secure Local Page' 
                      : 'Connection is not secure'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#9ca3af', marginTop: '2px' }}>
                    {isHttps 
                      ? 'Your information (for example, passwords or credit card numbers) is private when it is sent to this site.'
                      : isLocalFile
                      ? 'This page is loaded from your local device and has sandbox exceptions enabled.'
                      : isInternal
                      ? 'This is a secure internal browser page. It does not send or receive sensitive data over the internet.'
                      : 'You should not enter any sensitive information on this site (for example, passwords or credit cards), because it could be stolen by attackers.'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '12px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.72rem', color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                  Permissions
                </div>
                
                {/* Camera Permission Toggle */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2 2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                    <span>Camera</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', color: sitePerms.camera ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                      {sitePerms.camera ? 'Allowed' : 'Blocked'}
                    </span>
                    <button
                      onClick={() => handleTogglePerm('camera', sitePerms.camera)}
                      style={{
                        width: '36px',
                        height: '20px',
                        borderRadius: '10px',
                        background: sitePerms.camera ? 'var(--accent-color, #4f46e5)' : '#3f3f46',
                        border: 'none',
                        position: 'relative',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'background 0.2s ease',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#ffffff',
                        position: 'absolute',
                        top: '2px',
                        left: sitePerms.camera ? '18px' : '2px',
                        transition: 'left 0.2s cubic-bezier(0.25, 0.8, 0.25, 1)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                      }} />
                    </button>
                  </div>
                </div>

                {/* Microphone Permission Toggle */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v1a7 7 0 0 1-14 0v-1"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                    <span>Microphone</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', color: sitePerms.microphone ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                      {sitePerms.microphone ? 'Allowed' : 'Blocked'}
                    </span>
                    <button
                      onClick={() => handleTogglePerm('microphone', sitePerms.microphone)}
                      style={{
                        width: '36px',
                        height: '20px',
                        borderRadius: '10px',
                        background: sitePerms.microphone ? 'var(--accent-color, #4f46e5)' : '#3f3f46',
                        border: 'none',
                        position: 'relative',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'background 0.2s ease',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#ffffff',
                        position: 'absolute',
                        top: '2px',
                        left: sitePerms.microphone ? '18px' : '2px',
                        transition: 'left 0.2s cubic-bezier(0.25, 0.8, 0.25, 1)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                      }} />
                    </button>
                  </div>
                </div>

                {/* Location Permission Toggle */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                    <span>Location</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', color: sitePerms.geolocation ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                      {sitePerms.geolocation ? 'Allowed' : 'Blocked'}
                    </span>
                    <button
                      onClick={() => handleTogglePerm('geolocation', sitePerms.geolocation)}
                      style={{
                        width: '36px',
                        height: '20px',
                        borderRadius: '10px',
                        background: sitePerms.geolocation ? 'var(--accent-color, #4f46e5)' : '#3f3f46',
                        border: 'none',
                        position: 'relative',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'background 0.2s ease',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#ffffff',
                        position: 'absolute',
                        top: '2px',
                        left: sitePerms.geolocation ? '18px' : '2px',
                        transition: 'left 0.2s cubic-bezier(0.25, 0.8, 0.25, 1)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                      }} />
                    </button>
                  </div>
                </div>

                {/* Notifications Permission Toggle */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                    <span>Notifications</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', color: sitePerms.notifications ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                      {sitePerms.notifications ? 'Allowed' : 'Blocked'}
                    </span>
                    <button
                      onClick={() => handleTogglePerm('notifications', sitePerms.notifications)}
                      style={{
                        width: '36px',
                        height: '20px',
                        borderRadius: '10px',
                        background: sitePerms.notifications ? 'var(--accent-color, #4f46e5)' : '#3f3f46',
                        border: 'none',
                        position: 'relative',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'background 0.2s ease',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#ffffff',
                        position: 'absolute',
                        top: '2px',
                        left: sitePerms.notifications ? '18px' : '2px',
                        transition: 'left 0.2s cubic-bezier(0.25, 0.8, 0.25, 1)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                      }} />
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '12px', marginTop: '4px' }}>
                <button 
                  onClick={handleResetPerms}
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    color: '#e8eaed',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    textAlign: 'center',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
                >
                  Reset permissions
                </button>
              </div>
            </div>
          )}
          <input 
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={handleUrlSubmit}
            onFocus={handleFocus}
            onBlur={handleBlur}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#e8eaed',
              fontSize: '0.82rem',
              width: '100%',
              padding: 0
            }}
            placeholder="Search Google or enter Website URL..."
          />
          
          {showSuggestions && suggestions.length > 0 && (
            <div className="search-suggestions">
              {suggestions.map((suggestion, index) => (
                <button 
                  key={index}
                  className={`suggestion-item ${index === selectedIndex ? 'selected' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault(); // Prevents input blur
                    setInputVal(suggestion);
                    setShowSuggestions(false);
                    submitUrl(suggestion);
                  }}
                >
                  <svg className="suggestion-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                  </svg>
                  {suggestion}
                </button>
              ))}
            </div>
          )}
          <button 
            className={`bookmark-btn ${isBookmarked ? 'active' : ''}`}
            onClick={() => onBookmarkToggle(currentUrl, currentFavicon)}
            title={isBookmarked ? "Remove Bookmark" : "Bookmark this page"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={isBookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
          </button>

          <button 
            className={`pin-btn ${isPinned ? 'active' : ''}`}
            onClick={() => onPinToggle(currentUrl, typeof webviewRef.current?.getTitle === 'function' ? webviewRef.current.getTitle() : currentUrl, currentFavicon)}
            title={isPinned ? "Unpin from Homepage" : "Pin to Homepage"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={isPinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="17" x2="12" y2="22"></line>
              <path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.58A2 2 0 0 1 15 9.18V5a3 3 0 0 0-6 0v4.18a2 2 0 0 1-.78 1.24l-2.78 3.58a2 2 0 0 0-.44 1.24z"></path>
            </svg>
          </button>
        </div>

        <button 
          className="deepsearch-btn"
          onClick={onDeepSearch}
          title="Deep Search & Analyze Page"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            <path d="M11 8v6"></path>
            <path d="M8 11h6"></path>
          </svg>
        </button>
        
        <button 
          className="extension-btn"
          onClick={() => {
            setCenterView('settings');
            // Delay the event to allow Settings component to mount and attach listener
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('open-settings-category', { detail: 'extensions' }));
            }, 50);
          }}
          title="Manage Extensions"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19.428 15.428a2 2 0 0 0-1.022-.547l-2.387-.477a6 6 0 0 0-3.86.517l-.318.158a6 6 0 0 1-3.86.517L6.05 15.21a2 2 0 0 0-1.806.547l-2.46 2.46a2 2 0 0 0 0 2.828l.708.708a2 2 0 0 0 2.828 0l2.46-2.46a2 2 0 0 0 .546-1.806l-.476-2.387a6 6 0 0 0-.517-3.86l-.158-.318a6 6 0 0 1-.517-3.86l.385-1.93a2 2 0 0 0-.547-1.806l-2.46-2.46a2 2 0 0 0-2.828 0l-.708.708a2 2 0 0 0 0 2.828l2.46 2.46a2 2 0 0 0 1.806.547l2.387-.477a6 6 0 0 0 3.86-.517l.318-.158a6 6 0 0 1 3.86-.517l1.93.385a2 2 0 0 0 1.806-.547l2.46-2.46a2 2 0 0 0 0-2.828l-.708-.708a2 2 0 0 0-2.828 0l-2.46 2.46a2 2 0 0 0-.546 1.806l.476 2.387a6 6 0 0 0 .517 3.86l.158.318a6 6 0 0 1 .517 3.86l-.385 1.93z"></path>
          </svg>
        </button>

        {/* Zoom Level Indicator & Control Button */}
        <div ref={zoomMenuRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <button 
            className={`zoom-control-btn ${zoomLevel !== 1.0 ? 'zoomed' : ''}`}
            onClick={() => setShowZoomMenu(prev => !prev)}
            title="Zoom controls"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              <line x1="8" y1="11" x2="14" y2="11"></line>
              <line x1="11" y1="8" x2="11" y2="14"></line>
            </svg>
            {Math.round(zoomLevel * 100)}%
          </button>

          {showZoomMenu && (
            <div 
              className="zoom-menu-dropdown"
              style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: '8px',
                background: '#18181b',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '10px',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
                zIndex: 9999,
                whiteSpace: 'nowrap',
                animation: 'fadeIn 0.15s ease-out'
              }}
            >
              <button
                onClick={() => onZoomChange && onZoomChange(Math.max(zoomLevel - 0.1, 0.3))}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: 'none',
                  color: '#e8eaed',
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 'bold',
                  fontSize: '14px',
                  transition: 'all 0.2s'
                }}
                title="Zoom Out"
              >
                -
              </button>
              
              <span style={{ fontSize: '13px', fontWeight: '600', minWidth: '40px', textAlign: 'center', color: '#e8eaed' }}>
                {Math.round(zoomLevel * 100)}%
              </span>

              <button
                onClick={() => onZoomChange && onZoomChange(Math.min(zoomLevel + 0.1, 3.0))}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: 'none',
                  color: '#e8eaed',
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 'bold',
                  fontSize: '14px',
                  transition: 'all 0.2s'
                }}
                title="Zoom In"
              >
                +
              </button>

              <button
                onClick={() => onZoomChange && onZoomChange(1.0)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#8b5cf6',
                  fontSize: '11px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  transition: 'all 0.2s'
                }}
              >
                Reset
              </button>
            </div>
          )}
        </div>
        
        <div style={{ position: 'relative' }}>
          <button 
            className={`download-btn ${Object.values(downloads).some(d => d.state === 'progressing') ? 'progressing' : ''}`}
            onClick={() => setCenterView('downloads')}
            title="Downloads"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
          </button>
        </div>

        {/* Three-Dot Menu Button */}
        <div ref={mainMenuRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <button
            className="three-dot-menu-btn"
            onClick={() => setShowMainMenu(prev => !prev)}
            title="More options"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="12" cy="19" r="2"></circle>
            </svg>
          </button>

          {showMainMenu && (
            <div className="three-dot-dropdown">
              {/* Navigation */}
              <button className="tdm-item" onClick={() => { if (typeof onNewTab === 'function') onNewTab('about:blank'); setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                <span>New Tab</span>
                <span className="tdm-shortcut">Ctrl+T</span>
              </button>
              <button className="tdm-item" onClick={() => { try { const { ipcRenderer } = window.require('electron'); ipcRenderer.send('detach-tab', currentUrl || 'about:blank', Date.now()); } catch(e){} setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                <span>New Window</span>
              </button>
              <button className="tdm-item" onClick={() => { try { const { ipcRenderer } = window.require('electron'); ipcRenderer.send('open-private-window'); } catch(e){} setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                  <line x1="1" y1="1" x2="23" y2="23"></line>
                </svg>
                <span>New Private Window</span>
                <span className="tdm-shortcut">Ctrl+Shift+N</span>
              </button>

              <div className="tdm-separator" />

              {/* History & Bookmarks - Hidden in Private Window */}
              {!isPrivateWindow && (
                <>
                  <button className="tdm-item" onClick={() => { setCenterView('history'); setShowMainMenu(false); }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                    <span>History</span>
                  </button>
                  <button className="tdm-item" onClick={() => { setCenterView('bookmarks'); setShowMainMenu(false); }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                    <span>Bookmarks</span>
                    <span className="tdm-shortcut">Ctrl+D</span>
                  </button>
                  <button className="tdm-item" onClick={() => { setCenterView('downloads'); setShowMainMenu(false); }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    <span>Downloads</span>
                    <span className="tdm-shortcut">Ctrl+J</span>
                  </button>
                  <div className="tdm-separator" />
                </>
              )}

              <div className="tdm-zoom-row">
                <span className="tdm-zoom-label">Zoom</span>
                <div className="tdm-zoom-controls">
                  <button className="tdm-zoom-btn" onClick={() => onZoomChange && onZoomChange(Math.max(zoomLevel - 0.1, 0.3))}>−</button>
                  <span className="tdm-zoom-value">{Math.round(zoomLevel * 100)}%</span>
                  <button className="tdm-zoom-btn" onClick={() => onZoomChange && onZoomChange(Math.min(zoomLevel + 0.1, 3.0))}>+</button>
                </div>
              </div>

              <div className="tdm-separator" />

              {/* Page Actions */}
              <button className="tdm-item" onClick={() => { try { webviewRef.current?.print(); } catch(e){} setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                <span>Print</span>
                <span className="tdm-shortcut">Ctrl+P</span>
              </button>
              <button className="tdm-item" onClick={() => { setFindBarOpen(true); setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                <span>Find in Page</span>
                <span className="tdm-shortcut">Ctrl+F</span>
              </button>
              <button className="tdm-item" onClick={() => { try { const html = 'data:text/html'; webviewRef.current?.executeJavaScript(`(function(){var h=document.documentElement.outerHTML;var b=new Blob([h],{type:'text/html'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=(document.title||'page')+'.html';document.body.appendChild(a);a.click();document.body.removeChild(a);})()`); } catch(e){} setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
                <span>Save Page As</span>
                <span className="tdm-shortcut">Ctrl+S</span>
              </button>

              <div className="tdm-separator" />

              {/* AI / Page Tools */}
              <button className="tdm-item" onClick={() => { 
                try {
                  webviewRef.current?.executeJavaScript(`
                    JSON.stringify({
                      text: document.body.innerText,
                      lang: document.documentElement.lang || navigator.language
                    })
                  `).then(res => {
                    const data = JSON.parse(res);
                    if (data.text) {
                      const sliced = data.text.slice(0, 5000);
                      if (window.speechSynthesis.speaking) {
                        window.speechSynthesis.cancel();
                      }
                      const msg = new SpeechSynthesisUtterance(sliced);
                      
                      if (data.lang) {
                        msg.lang = data.lang;
                        const voices = window.speechSynthesis.getVoices();
                        const exactVoice = voices.find(v => v.lang.toLowerCase() === data.lang.toLowerCase());
                        if (exactVoice) {
                          msg.voice = exactVoice;
                        } else {
                          const shortLang = data.lang.split('-')[0].toLowerCase();
                          const prefixVoice = voices.find(v => v.lang.toLowerCase().startsWith(shortLang));
                          if (prefixVoice) msg.voice = prefixVoice;
                        }
                      }

                      msg.onend = () => {
                        setTtsState(prev => ({ ...prev, active: false, utterance: null }));
                      };
                      msg.onerror = () => {
                        setTtsState(prev => ({ ...prev, active: false, utterance: null }));
                      };

                      setTtsState({
                        active: true,
                        text: sliced,
                        paused: false,
                        utterance: msg
                      });

                      window.speechSynthesis.speak(msg);
                    }
                  }).catch(e => console.error(e));
                } catch(e){}
                setShowMainMenu(false); 
              }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                <span>Read Aloud</span>
              </button>
              <button className="tdm-item" onClick={() => { 
                if (webviewRef.current) {
                  try {
                    webviewRef.current.executeJavaScript(`document.documentElement.lang || 'auto'`).then((lang) => {
                      let detected = 'auto';
                      if (lang && typeof lang === 'string') {
                        const shortLang = lang.split('-')[0].toLowerCase();
                        const supported = ['en', 'es', 'fr', 'de', 'ja', 'ru', 'hi', 'ar', 'pt'];
                        if (supported.includes(shortLang)) {
                          detected = shortLang;
                        } else if (shortLang === 'zh') {
                          detected = 'zh-CN';
                        }
                      }
                      setSourceLanguage(detected);
                      setShowTranslateModal(true);
                      setShowMainMenu(false);
                    }).catch(() => {
                      setSourceLanguage('auto');
                      setShowTranslateModal(true);
                      setShowMainMenu(false);
                    });
                  } catch (e) {
                    setSourceLanguage('auto');
                    setShowTranslateModal(true);
                    setShowMainMenu(false);
                  }
                } else {
                  setSourceLanguage('auto');
                  setShowTranslateModal(true);
                  setShowMainMenu(false); 
                }
              }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
                <span>Translate</span>
              </button>
              <button className="tdm-item" onClick={() => { 
                if (typeof onAskAI === 'function') onAskAI('Summarize the content of this page.');
                setShowMainMenu(false); 
              }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="21" y1="10" x2="3" y2="10"></line><line x1="21" y1="6" x2="3" y2="6"></line><line x1="21" y1="14" x2="3" y2="14"></line><line x1="21" y1="18" x2="3" y2="18"></line></svg>
                <span>Summarize</span>
              </button>

              <div className="tdm-separator" />

              {/* Developer Tools */}
              <button className="tdm-item" onClick={() => { try { if (webviewRef.current?.isDevToolsOpened()) { webviewRef.current.closeDevTools(); } else { webviewRef.current?.openDevTools(); } } catch(e){} setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
                <span>Developer Tools</span>
                <span className="tdm-shortcut">F12</span>
              </button>
              <button className="tdm-item" onClick={() => { if (typeof onNewTab === 'function' && webviewRef.current) { try { const url = webviewRef.current.getURL(); if (url && !url.startsWith('view-source:')) onNewTab('view-source:' + url); } catch(e){} } setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                <span>View Page Source</span>
                <span className="tdm-shortcut">Ctrl+U</span>
              </button>

              <div className="tdm-separator" />

              {/* Settings */}
              <button className="tdm-item" onClick={() => { if (onOpenSettings) onOpenSettings(); setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
                <span>Settings</span>
              </button>
              <button className="tdm-item" onClick={() => { if (onOpenSettings) onOpenSettings(); setShowMainMenu(false); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                <span>About Enuros</span>
              </button>
            </div>
          )}
        </div>
      </div>
      
      {/* Bookmarks Bar */}
      {!isPrivateWindow && showBookmarksBar && bookmarks && bookmarks.length > 0 && (
        <div className="bookmarks-bar" style={{
          display: 'flex', alignItems: 'center', padding: '6px 12px', background: '#141416', borderBottom: '1px solid #2d2d30', gap: '16px', overflowX: 'auto',
          minHeight: '28px'
        }}>
          {bookmarks.map((b, i) => (
            <button 
              key={i}
              onClick={() => {
                setInputVal(b.url);
                if (webviewRef.current) webviewRef.current.loadURL(b.url).catch(()=>{});
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', background: 'transparent', border: 'none', color: '#e8eaed', fontSize: '0.75rem', cursor: 'pointer', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '6px'
              }}
              onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
              onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              title={b.title}
            >
              {b.favicon ? (
                <img src={b.favicon} alt="" style={{width: '14px', height: '14px', borderRadius: '2px'}} />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
              )}
              {b.title}
            </button>
          ))}
        </div>
      )}

      <div ref={browserContentRef} className="browser-content" style={{ padding: 0, overflow: 'hidden', display: 'flex', width: '100%', height: '100%', position: 'relative' }}>
        {isAgentRunning && (
          <div className="ai-scanning-overlay">
            <div className="ai-scanning-border"></div>
            <div className="ai-scanning-glow"></div>
          </div>
        )}
        <webview 
          ref={webviewRef}
          src="about:blank" 
          id={`ai-browser-view-${tabId || 'default'}`}
          preload={preloadPath}
          allowpopups="true"
          disablewebsecurity="true"
          useragent={settings?.network?.customUserAgent || `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0 AimyChatId/${tabId}`}
          style={{ 
            width: '100%', 
            height: '100%', 
            border: 'none', 
            flex: 1,
            transform: swipeIndicator.visible
              ? (swipeIndicator.direction === 'back'
                  ? `translateX(${swipeIndicator.progress * 38}px)`
                  : `translateX(-${swipeIndicator.progress * 38}px)`)
              : 'none',
            transition: swipeIndicator.triggered 
              ? 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1)' 
              : (swipeIndicator.visible ? 'transform 0.04s ease-out' : 'transform 0.2s ease-out')
          }}
        ></webview>

        {/* Enuros Native Swipe-to-Back and Swipe-to-Forward Indicator */}
        {swipeIndicator.visible && (
          <div 
            className="swipe-nav-overlay"
            style={{
              position: 'absolute',
              top: '50%',
              [swipeIndicator.direction === 'back' ? 'left' : 'right']: '0px',
              transform: `translateY(-50%) translateX(${
                swipeIndicator.direction === 'back'
                  ? `${-54 + swipeIndicator.progress * 86}px`
                  : `${54 - swipeIndicator.progress * 86}px`
              }) scale(${swipeIndicator.triggered ? 1.15 : (swipeIndicator.armed ? 1.08 : (0.88 + swipeIndicator.progress * 0.12))})`,
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              background: swipeIndicator.blocked
                ? 'rgba(30, 30, 36, 0.85)'
                : swipeIndicator.triggered
                  ? 'linear-gradient(135deg, #10b981, #059669)'
                  : swipeIndicator.armed
                    ? 'linear-gradient(135deg, #6366f1, #4f46e5)'
                    : 'rgba(20, 20, 26, 0.88)',
              border: `1.5px solid ${
                swipeIndicator.blocked
                  ? 'rgba(239, 68, 68, 0.35)'
                  : swipeIndicator.triggered
                    ? 'rgba(16, 185, 129, 0.9)'
                    : swipeIndicator.armed
                      ? 'rgba(255, 255, 255, 0.45)'
                      : 'rgba(255, 255, 255, 0.16)'
              }`,
              boxShadow: swipeIndicator.blocked
                ? '0 4px 20px rgba(0, 0, 0, 0.4)'
                : swipeIndicator.triggered
                  ? '0 0 35px rgba(16, 185, 129, 0.8), 0 8px 32px rgba(0, 0, 0, 0.6)'
                  : swipeIndicator.armed
                    ? '0 0 28px rgba(99, 102, 241, 0.7), 0 8px 28px rgba(0, 0, 0, 0.5)'
                    : '0 8px 30px rgba(0, 0, 0, 0.5), 0 0 1px rgba(255, 255, 255, 0.1)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: swipeIndicator.blocked ? '#94a3b8' : '#ffffff',
              zIndex: 999999,
              pointerEvents: 'none',
              opacity: swipeIndicator.visible ? (swipeIndicator.blocked ? 0.65 : Math.max(0.2, Math.min(1, swipeIndicator.progress * 1.4))) : 0,
              transition: swipeIndicator.triggered
                ? 'transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275), background 0.2s ease, opacity 0.25s ease'
                : 'transform 0.08s ease-out, background 0.15s ease, opacity 0.12s ease'
            }}
          >
            {swipeIndicator.direction === 'back' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: swipeIndicator.armed ? 'scale(1.15)' : 'none', transition: 'transform 0.15s ease' }}>
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: swipeIndicator.armed ? 'scale(1.15)' : 'none', transition: 'transform 0.15s ease' }}>
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            )}
          </div>
        )}

        {loadError && (
          <div 
            className="browser-error-panel"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              background: 'rgba(20, 20, 22, 0.95)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
              color: '#e8eaed',
              textAlign: 'center',
              zIndex: 999,
              whiteSpace: 'normal'
            }}
          >
            <div style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              borderRadius: '50%',
              width: '64px',
              height: '64px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ef4444',
              marginBottom: '20px'
            }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>
            
            <h3 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 8px 0', color: '#ffffff' }}>
              This site can’t be reached
            </h3>
            
            <p style={{ fontSize: '0.9rem', color: '#9ca3af', maxWidth: '440px', margin: '0 0 24px 0', lineHeight: '1.6' }}>
              {loadError.desc || 'An error occurred while attempting to load this web page.'} ({loadError.code})
            </p>
            
            <div style={{ display: 'flex', gap: '12px' }}>
              <button 
                onClick={() => {
                  setLoadError(null);
                  if (webviewRef.current) {
                    webviewRef.current.reload();
                  }
                }}
                style={{
                  background: 'var(--accent-color, #4f46e5)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(79, 70, 229, 0.35)',
                  transition: 'all 0.2s'
                }}
              >
                Reload Page
              </button>
              
              <button 
                onClick={() => setLoadError(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  color: '#e8eaed',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Go Back
              </button>
            </div>
          </div>
        )}

        {ttsState.active && (
          <div className="tts-overlay" style={{
            position: 'absolute',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '90%',
            maxWidth: '600px',
            background: 'rgba(20, 20, 22, 0.95)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            padding: '16px 20px',
            color: '#e8eaed',
            boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            backdropFilter: 'blur(10px)'
          }}>
            <div style={{ maxHeight: '120px', overflowY: 'auto', fontSize: '14px', lineHeight: '1.6', color: '#ccc', textAlign: 'center' }}>
              {ttsState.text}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', alignItems: 'center' }}>
              <button 
                onClick={() => {
                  window.speechSynthesis.cancel();
                  if (ttsState.utterance) {
                    window.speechSynthesis.speak(ttsState.utterance);
                    setTtsState(prev => ({ ...prev, paused: false }));
                  }
                }}
                style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', transition: 'background 0.2s' }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.2)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
                title="Replay"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><polyline points="23 20 23 14 17 14"></polyline><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path></svg>
              </button>
              
              <button 
                onClick={() => {
                  if (ttsState.paused) {
                    window.speechSynthesis.resume();
                    setTtsState(prev => ({ ...prev, paused: false }));
                  } else {
                    window.speechSynthesis.pause();
                    setTtsState(prev => ({ ...prev, paused: true }));
                  }
                }}
                style={{ background: 'var(--accent-primary, #007bff)', border: 'none', borderRadius: '50%', width: '52px', height: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0, 123, 255, 0.4)', transition: 'transform 0.1s' }}
                onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.95)'}
                onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                title={ttsState.paused ? "Play" : "Pause"}
              >
                {ttsState.paused ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                )}
              </button>

              <button 
                onClick={() => {
                  window.speechSynthesis.cancel();
                  setTtsState(prev => ({ ...prev, active: false, utterance: null }));
                }}
                style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', transition: 'background 0.2s' }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.2)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
                title="Stop"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12"></rect></svg>
              </button>
            </div>
          </div>
        )}

        {/* Click-away overlay — covers the webview to catch clicks that would otherwise be swallowed */}
        {ctxMenu.visible && (
          <div
            className="ctx-menu-overlay"
            onClick={closeContextMenu}
            onContextMenu={(e) => {
              e.preventDefault();
              closeContextMenu();
            }}
          />
        )}

        {/* Context Menu */}
        <ContextMenu
          visible={ctxMenu.visible}
          x={ctxMenu.x}
          y={ctxMenu.y}
          contextData={ctxMenu.data}
          onClose={closeContextMenu}
          onAction={handleContextAction}
          containerRef={browserContentRef}
        />

        {/* Find in Page Bar */}
        <div style={{
          position: 'absolute',
          top: '16px',
          right: '16px',
          background: 'rgba(28, 28, 30, 0.9)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '8px',
          padding: '6px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
          transform: `translateY(${findBarOpen ? '0' : '-100px'})`,
          opacity: findBarOpen ? 1 : 0,
          visibility: findBarOpen ? 'visible' : 'hidden',
          transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
          zIndex: 9998
        }}>
          <input
            ref={findInputRef}
            type="text"
            value={findQuery}
            onChange={(e) => {
              const q = e.target.value;
              setFindQuery(q);
              if (q && webviewRef.current) {
                try {
                  webviewRef.current.findInPage(q, { findNext: false });
                } catch(err) {}
              } else if (!q && webviewRef.current) {
                try {
                  webviewRef.current.stopFindInPage('clearSelection');
                } catch(err) {}
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleFindNext(!e.shiftKey);
              } else if (e.key === 'Escape') {
                setFindBarOpen(false);
              }
            }}
            placeholder="Find in page..."
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#e8eaed',
              fontSize: '13px',
              width: '180px'
            }}
          />
          <div style={{ width: '1px', height: '16px', background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
          <button
            onClick={() => handleFindNext(false)}
            style={{ background: 'transparent', border: 'none', color: '#9ca3af', cursor: 'pointer', padding: '4px' }}
            title="Previous (Shift+Enter)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>
          </button>
          <button
            onClick={() => handleFindNext(true)}
            style={{ background: 'transparent', border: 'none', color: '#9ca3af', cursor: 'pointer', padding: '4px' }}
            title="Next (Enter)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </button>
          <button
            onClick={() => setFindBarOpen(false)}
            style={{ background: 'transparent', border: 'none', color: '#9ca3af', cursor: 'pointer', padding: '4px', marginLeft: '4px' }}
            title="Close"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        {/* Translate Modal */}
        {showTranslateModal && (
          <div style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'rgba(28, 28, 30, 0.95)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '8px',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            zIndex: 9999,
            animation: 'fadeIn 0.2s ease-out'
          }}>
            <span style={{ color: '#e8eaed', fontSize: '13px', fontWeight: '500' }}>Translate:</span>
            
            <select 
              value={sourceLanguage}
              onChange={(e) => setSourceLanguage(e.target.value)}
              style={{
                background: 'rgba(0,0,0,0.2)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'white',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '13px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="auto" style={{background: '#1c1c1e'}}>Detect Language</option>
              <option value="en" style={{background: '#1c1c1e'}}>English</option>
              <option value="es" style={{background: '#1c1c1e'}}>Spanish</option>
              <option value="fr" style={{background: '#1c1c1e'}}>French</option>
              <option value="de" style={{background: '#1c1c1e'}}>German</option>
              <option value="zh-CN" style={{background: '#1c1c1e'}}>Chinese (Simplified)</option>
              <option value="ja" style={{background: '#1c1c1e'}}>Japanese</option>
              <option value="ru" style={{background: '#1c1c1e'}}>Russian</option>
              <option value="hi" style={{background: '#1c1c1e'}}>Hindi</option>
              <option value="ar" style={{background: '#1c1c1e'}}>Arabic</option>
              <option value="pt" style={{background: '#1c1c1e'}}>Portuguese</option>
            </select>

            <span style={{ color: '#9ca3af', fontSize: '13px' }}>to</span>

            <select 
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              style={{
                background: 'rgba(0,0,0,0.2)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'white',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '13px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="en" style={{background: '#1c1c1e'}}>English</option>
              <option value="es" style={{background: '#1c1c1e'}}>Spanish</option>
              <option value="fr" style={{background: '#1c1c1e'}}>French</option>
              <option value="de" style={{background: '#1c1c1e'}}>German</option>
              <option value="zh-CN" style={{background: '#1c1c1e'}}>Chinese (Simplified)</option>
              <option value="ja" style={{background: '#1c1c1e'}}>Japanese</option>
              <option value="ru" style={{background: '#1c1c1e'}}>Russian</option>
              <option value="hi" style={{background: '#1c1c1e'}}>Hindi</option>
              <option value="ar" style={{background: '#1c1c1e'}}>Arabic</option>
              <option value="pt" style={{background: '#1c1c1e'}}>Portuguese</option>
            </select>
            <button
              onClick={() => {
                const url = webviewRef.current?.getURL();
                if (url) {
                  try {
                    let finalUrl = url;
                    const urlObj = new URL(url);
                    
                    if (urlObj.hostname === 'translate.google.com' && urlObj.pathname === '/translate') {
                      finalUrl = urlObj.searchParams.get('u') || finalUrl;
                    } else if (urlObj.hostname.includes('.translate.goog')) {
                      const origHost = urlObj.hostname.replace(/\.translate\.goog$/, '').replace(/-/g, '.');
                      finalUrl = urlObj.protocol + '//' + origHost + urlObj.pathname + urlObj.search;
                      const finalUrlObj = new URL(finalUrl);
                      finalUrlObj.searchParams.delete('_x_tr_sl');
                      finalUrlObj.searchParams.delete('_x_tr_tl');
                      finalUrlObj.searchParams.delete('_x_tr_hl');
                      finalUrlObj.searchParams.delete('_x_tr_pto');
                      finalUrl = finalUrlObj.toString();
                    }

                    const tUrl = `https://translate.google.com/translate?sl=${sourceLanguage}&tl=${targetLanguage}&u=${encodeURIComponent(finalUrl)}`;
                    webviewRef.current.loadURL(tUrl);
                  } catch (e) {
                    const tUrl = `https://translate.google.com/translate?sl=${sourceLanguage}&tl=${targetLanguage}&u=${encodeURIComponent(url)}`;
                    webviewRef.current.loadURL(tUrl);
                  }
                }
                setShowTranslateModal(false);
              }}
              style={{
                background: '#8b5cf6',
                color: 'white',
                border: 'none',
                padding: '4px 12px',
                borderRadius: '4px',
                fontSize: '13px',
                cursor: 'pointer',
                fontWeight: '500',
                transition: 'background 0.2s'
              }}
              onMouseOver={(e) => e.target.style.background = '#7c3aed'}
              onMouseOut={(e) => e.target.style.background = '#8b5cf6'}
            >
              Translate
            </button>
            <button
              onClick={() => setShowTranslateModal(false)}
              style={{
                background: 'transparent',
                color: '#9ca3af',
                border: 'none',
                padding: '4px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Close"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default BrowserView;
