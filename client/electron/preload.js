const { ipcRenderer, contextBridge, webFrame } = require('electron');

ipcRenderer.on('set-zoom', (event, zoomLevel) => {
  try {
    if (webFrame && typeof webFrame.setZoomFactor === 'function') {
      webFrame.setZoomFactor(zoomLevel);
    }
  } catch (e) {
    console.error("[Preload] Error setting zoom:", e);
  }
});

// Parse and inject Aimy Chat ID from user agent as early as possible
try {
  const match = navigator.userAgent.match(/AimyChatId\/(\d+)/);
  if (match) {
    const chatId = parseInt(match[1], 10);
    window.__aimy_chat_id = chatId;
    console.log("[Preload] Extracted AimyChatId:", window.__aimy_chat_id);
    
    if (contextBridge && contextBridge.exposeInMainWorld) {
      contextBridge.exposeInMainWorld('__aimy_chat_id', chatId);
    }
  }
} catch (err) {
  console.error("[Preload] Error parsing AimyChatId:", err);
}

let accumulateX = 0;
let lastWheelTime = 0;
let lastNavTime = 0;
let isSwipeActive = false;
let currentSwipeDir = null;
let resetTimer = null;
let gestureStartTime = 0;

const SWIPE_THRESHOLD = 42; // Fast, effortless 42px threshold for trackpad gestures
const NAV_COOLDOWN = 600;    // Cooldown between triggers (ms)

function getScrollLeft() {
  return window.scrollX || (document.documentElement ? document.documentElement.scrollLeft : 0) || (document.body ? document.body.scrollLeft : 0) || 0;
}

function getMaxScrollLeft() {
  const docWidth = Math.max(
    document.documentElement ? document.documentElement.scrollWidth : 0,
    document.body ? document.body.scrollWidth : 0,
    window.innerWidth
  );
  return Math.max(0, docWidth - window.innerWidth);
}

function isAtLeftEdge() {
  return getScrollLeft() <= 6;
}

function isAtRightEdge() {
  return getScrollLeft() >= getMaxScrollLeft() - 8;
}

function commitNavigation(direction) {
  lastNavTime = Date.now();
  accumulateX = 0;
  isSwipeActive = false;
  currentSwipeDir = null;

  try {
    ipcRenderer.sendToHost('gesture-nav-commit', direction);
  } catch(e) {}
  try {
    ipcRenderer.send('gesture-nav', direction);
  } catch(e) {}
}

function cancelNavigation() {
  accumulateX = 0;
  isSwipeActive = false;
  currentSwipeDir = null;

  try {
    ipcRenderer.sendToHost('gesture-nav-cancel');
  } catch(e) {}
}

let scrollbarStyle = null;
window.__aimy_visual_zoom_scale = 1;

ipcRenderer.on('update-visual-zoom', (event, scale) => {
  window.__aimy_visual_zoom_scale = scale;
  
  if (scale > 1) {
    if (!scrollbarStyle) {
      scrollbarStyle = document.createElement('style');
      scrollbarStyle.id = 'aimy-visual-zoom-scrollbar';
      document.documentElement.appendChild(scrollbarStyle);
    }
    
    const size = 16 / scale;
    const radius = 8 / scale;
    const border = 3 / scale;
    
    scrollbarStyle.textContent = `
      ::-webkit-scrollbar {
        width: ${size}px !important;
        height: ${size}px !important;
        background-color: transparent !important;
      }
      ::-webkit-scrollbar-track {
        background-color: transparent !important;
      }
      ::-webkit-scrollbar-thumb {
        background-color: rgba(128, 128, 128, 0.4) !important;
        border-radius: ${radius}px !important;
        border: ${border}px solid transparent !important;
        background-clip: padding-box !important;
      }
      ::-webkit-scrollbar-thumb:hover {
        background-color: rgba(128, 128, 128, 0.6) !important;
      }
      ::-webkit-scrollbar-corner {
        background-color: transparent !important;
      }
    `;
  } else {
    if (scrollbarStyle) {
      scrollbarStyle.remove();
      scrollbarStyle = null;
    }
  }
});

// ── Trackpad Wheel / Overscroll Gesture Listener ──
window.addEventListener('wheel', (e) => {
  if (e.ctrlKey) {
    e.preventDefault();
    try {
      ipcRenderer.sendToHost('webview-visual-zoom', {
        deltaY: e.deltaY,
        x: e.clientX,
        y: e.clientY
      });
    } catch(err) {}
    return;
  }
  
  if (window.__aimy_visual_zoom_scale && window.__aimy_visual_zoom_scale > 1) {
    e.preventDefault();
    try {
      ipcRenderer.sendToHost('webview-visual-pan', {
        deltaX: e.deltaX,
        deltaY: e.deltaY
      });
    } catch(err) {}
    return;
  }

  const now = Date.now();
  if (now - lastNavTime < NAV_COOLDOWN) {
    return;
  }

  // Normalize delta for different devices and modes (Windows line mode vs pixel mode)
  const deltaMultiplier = e.deltaMode === 1 ? 32 : (e.deltaMode === 2 ? 400 : 1);
  const deltaX = e.deltaX * deltaMultiplier;
  const deltaY = e.deltaY * deltaMultiplier;
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);

  // If user is scrolling vertically and no swipe in progress, ignore
  if (!isSwipeActive && absY > absX * 1.25) {
    return;
  }

  const atLeft = isAtLeftEdge();
  const atRight = isAtRightEdge();

  // Swiping left-to-right (fingers moving right: deltaX is negative) -> Back
  if (deltaX < 0 && atLeft) {
    if (currentSwipeDir !== 'back') {
      accumulateX = 0;
      currentSwipeDir = 'back';
      gestureStartTime = now;
    }
    accumulateX += absX;
    isSwipeActive = true;
    lastWheelTime = now;

    const progress = Math.min(accumulateX / SWIPE_THRESHOLD, 1);
    const isArmed = accumulateX >= SWIPE_THRESHOLD;

    try {
      ipcRenderer.sendToHost('gesture-nav-progress', {
        direction: 'back',
        progress: progress,
        armed: isArmed
      });
    } catch(err) {}

    // Immediate commit if user completes a decisive stroke
    if (accumulateX >= SWIPE_THRESHOLD * 1.35) {
      commitNavigation('back');
      return;
    }
  }
  // Swiping right-to-left (fingers moving left: deltaX is positive) -> Forward
  else if (deltaX > 0 && atRight) {
    if (currentSwipeDir !== 'forward') {
      accumulateX = 0;
      currentSwipeDir = 'forward';
      gestureStartTime = now;
    }
    accumulateX += absX;
    isSwipeActive = true;
    lastWheelTime = now;

    const progress = Math.min(accumulateX / SWIPE_THRESHOLD, 1);
    const isArmed = accumulateX >= SWIPE_THRESHOLD;

    try {
      ipcRenderer.sendToHost('gesture-nav-progress', {
        direction: 'forward',
        progress: progress,
        armed: isArmed
      });
    } catch(err) {}

    // Immediate commit if user completes a decisive stroke
    if (accumulateX >= SWIPE_THRESHOLD * 1.35) {
      commitNavigation('forward');
      return;
    }
  }

  // When trackpad wheel stream ends (finger lifted), commit if threshold was reached
  clearTimeout(resetTimer);
  resetTimer = setTimeout(() => {
    if (isSwipeActive && Date.now() - lastNavTime >= NAV_COOLDOWN) {
      const duration = Date.now() - gestureStartTime;
      const isQuickFlick = duration < 320 && accumulateX >= (SWIPE_THRESHOLD * 0.65);
      const isPastThreshold = accumulateX >= SWIPE_THRESHOLD;

      if ((isPastThreshold || isQuickFlick) && currentSwipeDir) {
        commitNavigation(currentSwipeDir);
      } else {
        cancelNavigation();
      }
    }
  }, 90);
}, { capture: true, passive: false });

// ── Touchscreen Swipe Navigation Listeners ──
let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;
let isTouchNav = false;
let touchDirection = null;

window.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1) {
    isTouchNav = false;
    return;
  }
  const touch = e.touches[0];
  touchStartX = touch.clientX;
  touchStartY = touch.clientY;
  touchStartTime = Date.now();
  touchDirection = null;

  const atLeft = isAtLeftEdge();
  const atRight = isAtRightEdge();

  const nearLeftEdge = touchStartX <= 70 && atLeft;
  const nearRightEdge = touchStartX >= (window.innerWidth - 70) && atRight;

  isTouchNav = nearLeftEdge || nearRightEdge;
}, { capture: true, passive: true });

window.addEventListener('touchmove', (e) => {
  if (!isTouchNav || e.touches.length !== 1) return;
  const touch = e.touches[0];
  const diffX = touch.clientX - touchStartX;
  const diffY = touch.clientY - touchStartY;

  // If vertical movement dominates, cancel touch navigation
  if (Math.abs(diffY) > Math.abs(diffX) * 1.3) {
    isTouchNav = false;
    cancelNavigation();
    return;
  }

  if (diffX > 0 && isAtLeftEdge()) {
    touchDirection = 'back';
    const progress = Math.min(diffX / SWIPE_THRESHOLD, 1.25);
    try {
      ipcRenderer.sendToHost('gesture-nav-progress', {
        direction: 'back',
        progress: Math.min(progress, 1),
        armed: diffX >= SWIPE_THRESHOLD
      });
    } catch(err) {}
  } else if (diffX < 0 && isAtRightEdge()) {
    touchDirection = 'forward';
    const progress = Math.min(Math.abs(diffX) / SWIPE_THRESHOLD, 1.25);
    try {
      ipcRenderer.sendToHost('gesture-nav-progress', {
        direction: 'forward',
        progress: Math.min(progress, 1),
        armed: Math.abs(diffX) >= SWIPE_THRESHOLD
      });
    } catch(err) {}
  }
}, { capture: true, passive: true });

window.addEventListener('touchend', (e) => {
  if (!isTouchNav) return;
  isTouchNav = false;
  const touch = e.changedTouches[0];
  if (!touch) return;
  const diffX = touch.clientX - touchStartX;
  const diffY = touch.clientY - touchStartY;
  const duration = Date.now() - touchStartTime;

  const isFlick = duration < 300 && Math.abs(diffX) > 40;
  const isPastThreshold = Math.abs(diffX) >= SWIPE_THRESHOLD;

  if ((isFlick || isPastThreshold) && Math.abs(diffX) > Math.abs(diffY)) {
    if (diffX > 0 && isAtLeftEdge()) {
      commitNavigation('back');
    } else if (diffX < 0 && isAtRightEdge()) {
      commitNavigation('forward');
    }
  } else {
    cancelNavigation();
  }
}, { capture: true, passive: true });

// ── Context Menu Handler ──
// Captures right-click events and sends rich element data to the host (BrowserView)
document.addEventListener('contextmenu', function(e) {
  e.preventDefault();

  var el = e.target;
  var data = {
    tagName: el.tagName || '',
    href: '',
    linkText: '',
    src: '',
    alt: el.alt || '',
    selectedText: (window.getSelection() || '').toString() || '',
    isEditable: false,
    isImage: false,
    isVideo: false,
    isAudio: false,
    isLink: false,
    isMedia: false,
    pageUrl: window.location.href,
    pageTitle: document.title,
    clickX: e.clientX,
    clickY: e.clientY,
  };

  // Walk up the DOM to find links, images, video, audio
  var walk = el;
  for (var i = 0; i < 10 && walk; i++) {
    if (walk.tagName === 'A' && walk.href) {
      data.isLink = true;
      data.href = walk.href;
      data.linkText = (walk.textContent || '').trim().slice(0, 100);
    }
    if (walk.tagName === 'IMG' && walk.src) {
      data.isImage = true;
      data.src = walk.src;
      data.alt = walk.alt || '';
    }
    if (walk.tagName === 'VIDEO') {
      data.isVideo = true;
      data.isMedia = true;
      data.src = walk.currentSrc || walk.src || '';
    }
    if (walk.tagName === 'AUDIO') {
      data.isAudio = true;
      data.isMedia = true;
      data.src = walk.currentSrc || walk.src || '';
    }
    if (walk.tagName === 'SOURCE' && walk.src) {
      data.src = walk.src;
      var parentMedia = walk.closest('video,audio');
      if (parentMedia) {
        data.isVideo = parentMedia.tagName === 'VIDEO';
        data.isAudio = parentMedia.tagName === 'AUDIO';
        data.isMedia = true;
      }
    }
    walk = walk.parentElement;
  }

  // Editable detection
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) {
    data.isEditable = true;
  }
  var closest = el.closest && el.closest('[contenteditable="true"]');
  if (closest) data.isEditable = true;

  // Send to host renderer via IPC
  try {
    ipcRenderer.sendToHost('context-menu-data', data);
  } catch(err) {
    console.warn('[Preload ContextMenu] Could not sendToHost:', err);
  }
}, true);

window.addEventListener('keydown', (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl) {
    if (e.key === '=' || e.key === '+') {
      e.preventDefault();
      try {
        ipcRenderer.sendToHost('webview-zoom-in');
      } catch (err) {}
    } else if (e.key === '-') {
      e.preventDefault();
      try {
        ipcRenderer.sendToHost('webview-zoom-out');
      } catch (err) {}
    } else if (e.key === '0') {
      e.preventDefault();
      try {
        ipcRenderer.sendToHost('webview-zoom-reset');
      } catch (err) {}
    }
  }
}, true);

// ── Dark Mode Enforcer ──
let darkModeStyle = null;

ipcRenderer.on('force-dark-mode', (event, enabled) => {
  if (enabled) {
    if (!darkModeStyle) {
      darkModeStyle = document.createElement('style');
      darkModeStyle.id = 'aimy-force-dark-mode';
      darkModeStyle.textContent = `
        html, body {
          filter: invert(1) hue-rotate(180deg) contrast(0.9) !important;
          background-color: #ffffff !important;
        }
        img, video, canvas, svg, picture {
          filter: invert(1) hue-rotate(180deg) !important;
        }
      `;
      document.documentElement.appendChild(darkModeStyle);
    }
  } else {
    if (darkModeStyle) {
      darkModeStyle.remove();
      darkModeStyle = null;
    }
  }
});

// ── Chrome Web Store Native Button Interceptor ──
const initChromeWebStoreInterceptor = () => {
  const host = window.location.hostname;
  if (host === 'chromewebstore.google.com' || host === 'chrome.google.com') {
    console.log("[AimyBrowser] Initializing Chrome Web Store Native Interceptor...");
    
    // Listen for clicks on the native "Add to Chrome" / "Get extension" buttons
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      
      const text = (btn.innerText || '').toLowerCase();
      // Look for the native install buttons
      if (text.includes('add to chrome') || text.includes('get extension') || text.includes('add extension')) {
        
        // Extract the 32-character extension ID from the URL
        const match = window.location.pathname.match(/\/detail\/[^/]+\/([a-z]{32})/);
        if (match) {
          e.preventDefault();
          e.stopPropagation();
          
          const extId = match[1];
          console.log("[AimyBrowser] Intercepted native install for Extension ID:", extId);
          
          if (confirm("Download this extension for AimyBrowser?\n\nThis will download the .crx file. You can then extract it and load it via Settings -> Extensions.")) {
            // Direct download URL for Chrome Extensions
            const downloadUrl = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=122.0.0.0&acceptformat=crx2,crx3&x=id%3D${extId}%26uc`;
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = `extension-${extId}.crx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          }
        }
      }
    }, true); // Use capture phase to intercept before Google's JS handlers
  }
};

// Ensure it runs regardless of current document state
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChromeWebStoreInterceptor);
} else {
  initChromeWebStoreInterceptor();
}
