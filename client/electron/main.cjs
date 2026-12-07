const { app, BrowserWindow, ipcMain, webContents, globalShortcut, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');

app.name = 'Enuros';

// Persistent Site Permissions Configuration
const permissionsFilePath = path.join(app.getPath('userData'), 'site-permissions.json');
let sitePermissions = {};
try {
  if (fs.existsSync(permissionsFilePath)) {
    sitePermissions = JSON.parse(fs.readFileSync(permissionsFilePath, 'utf8'));
  }
} catch (e) {
  console.error('Failed to load site permissions:', e);
}

const saveSitePermissions = () => {
  try {
    fs.writeFileSync(permissionsFilePath, JSON.stringify(sitePermissions, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to save site permissions:', e);
  }
};

ipcMain.on('set-site-permission', (event, domain, permissionKey, allowed) => {
  if (!sitePermissions[domain]) {
    sitePermissions[domain] = {};
  }
  sitePermissions[domain][permissionKey] = allowed;
  saveSitePermissions();
});

ipcMain.on('get-site-permissions', (event, domain) => {
  event.returnValue = sitePermissions[domain] || {};
});

ipcMain.on('reset-site-permissions', (event, domain) => {
  delete sitePermissions[domain];
  saveSitePermissions();
});

// Disable hardware acceleration to resolve GPU/network process crashes
// app.disableHardwareAcceleration();

process.on('uncaughtException', (error) => {
  if (error.code === 'ERR_ABORTED') {
    // Ignore aborted navigations in webviews
    return;
  }
  console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('enuros', process.execPath, [path.resolve(process.argv[1])]);
    app.setAsDefaultProtocolClient('aimybrowser', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('enuros');
  app.setAsDefaultProtocolClient('aimybrowser');
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', (event, commandLine, workingDirectory) => {
  const mainWindow = BrowserWindow.getAllWindows()[0];
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();

    const args = commandLine.slice(app.isPackaged ? 1 : 2);
    const fileOrUrlArg = args.find(arg => !arg.startsWith('--') && arg !== '.');
    if (fileOrUrlArg) {
      if (fileOrUrlArg.toLowerCase().startsWith('enuros://auth/callback') || fileOrUrlArg.toLowerCase().startsWith('aimybrowser://auth/callback')) {
        mainWindow.webContents.send('auth-callback', fileOrUrlArg);
        return;
      }
      let newUrl = '';
      if (fileOrUrlArg.startsWith('http://') || fileOrUrlArg.startsWith('https://') || fileOrUrlArg.startsWith('file://')) {
        newUrl = fileOrUrlArg;
      } else {
        try {
          if (path.isAbsolute(fileOrUrlArg) || fs.existsSync(path.resolve(workingDirectory, fileOrUrlArg))) {
            const { pathToFileURL } = require('url');
            newUrl = pathToFileURL(path.resolve(workingDirectory, fileOrUrlArg)).href;
          }
        } catch (e) {}
      }
      if (newUrl) {
        mainWindow.webContents.send('open-new-tab', newUrl);
      }
    }
  }
});

// Synchronous IPC handler to provide the absolute path to the webview preload script
ipcMain.on('get-preload-path', (event) => {
  event.returnValue = path.join(__dirname, 'preload.js');
});

app.on('open-url', (event, url) => {
  event.preventDefault();
  const mainWindow = BrowserWindow.getAllWindows()[0];
  if (mainWindow) {
    if (url.startsWith('enuros://auth/callback') || url.startsWith('aimybrowser://auth/callback')) {
      mainWindow.webContents.send('auth-callback', url);
    }
  }
});

ipcMain.on('open-external', (event, url) => {
  shell.openExternal(url);
});

ipcMain.on('auth-logout', async () => {
  try {
    const { session } = require('electron');
    await session.defaultSession.clearStorageData({
      storages: ['cookies', 'localstorage'],
      origin: 'https://accounts.google.com'
    });
  } catch (e) {
    console.error('Failed to clear auth logout session:', e);
  }
});

ipcMain.on('auth-login', (event, authUrl) => {
  let targetUrl = authUrl;
  try {
    const parsed = new URL(authUrl);
    if (!parsed.searchParams.has('prompt')) {
      parsed.searchParams.set('prompt', 'select_account');
      targetUrl = parsed.toString();
    }
  } catch (e) {}

  const authWindow = new BrowserWindow({
    width: 600,
    height: 800,
    title: 'Sign In',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    }
  });

  authWindow.setMenu(null);
  authWindow.loadURL(targetUrl);

  const handleRedirect = (url) => {
    if (url && (url.startsWith('enuros://auth/callback') || url.startsWith('aimybrowser://auth/callback'))) {
      const mainWindow = BrowserWindow.getAllWindows().find(w => w !== authWindow);
      if (mainWindow) {
        mainWindow.webContents.send('auth-callback', url);
      }
      authWindow.close();
    }
  };

  authWindow.webContents.on('will-redirect', (e, url) => {
    handleRedirect(url);
  });
  
  authWindow.webContents.on('will-navigate', (e, url) => {
    handleRedirect(url);
  });

  authWindow.webContents.on('did-navigate', (e, url) => {
    handleRedirect(url);
  });

  authWindow.webContents.on('did-fail-load', (e, errorCode, errorDescription, validatedURL) => {
    handleRedirect(validatedURL);
  });
});

// Enable Remote Debugging so Puppeteer can connect
app.commandLine.appendSwitch('remote-debugging-port', '9222');

// Enable Touchpad / Trackpad two-finger swipe gestures for back/forward navigation
app.commandLine.appendSwitch('enable-features', 'TouchpadOverscrollHistoryNavigation');

function createWindow(initialUrl = '', isDetached = false, x = undefined, y = undefined, tabId = '', isPrivateWindow = false) {
  const win = new BrowserWindow({
    title: 'Enuros',
    x: x ? x - 400 : undefined, // Center the window around the cursor horizontally
    y: y ? y - 20 : undefined,
    width: isDetached ? 1000 : 1400,
    height: isDetached ? 700 : 900,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#141416',
      symbolColor: '#e8eaed',
      height: 38
    },
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true // Critical for embedding the real browser
    }
  });

  win.setMenu(null); // Completely remove the File, Edit, View, Window menu bar
  
  if (!isDetached) {
    win.maximize(); // Launch the main application maximized
  }

  // Forward hardware mouse back/forward button commands to renderer
  win.on('app-command', (e, cmd) => {
    if (cmd === 'browser-backward') {
      win.webContents.send('browser-back');
    } else if (cmd === 'browser-forward') {
      win.webContents.send('browser-forward');
    }
  });

  // Forward gesture navigation command from preload script to renderer
  const onGestureNav = (e, cmd) => {
    if (cmd === 'back') {
      win.webContents.send('browser-back');
    } else if (cmd === 'forward') {
      win.webContents.send('browser-forward');
    }
  };
  ipcMain.on('gesture-nav', onGestureNav);

  // ── Window Merging Logic ──
  // When the window is moved, check if the cursor is over another window's tab bar
  win.on('moved', () => {
    try {
      const point = screen.getCursorScreenPoint();
      const windows = BrowserWindow.getAllWindows();
      for (const targetWin of windows) {
        if (targetWin === win || targetWin.isDestroyed() || win.isDestroyed()) continue;
        const bounds = targetWin.getBounds();
        // The tab bar is approximately the top 45 pixels of the window
        if (point.x >= bounds.x && point.x <= bounds.x + bounds.width &&
            point.y >= bounds.y && point.y <= bounds.y + 45) {
          // User dropped this window onto targetWin's tab bar! Merge it.
          win.webContents.send('request-tabs-for-merge', targetWin.id);
          break;
        }
      }
    } catch (e) {}
  });

  // Clean up IPC listener on window close to avoid memory leaks
  win.on('closed', () => {
    ipcMain.removeListener('gesture-nav', onGestureNav);
  });

  // ── Keyboard Shortcut Handler ──
  // Intercepts shortcuts BEFORE they reach webview content, so they always work
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    const ctrl = input.control || input.meta; // Ctrl on Windows/Linux, Cmd on Mac
    const shift = input.shift;
    const alt = input.alt;
    const key = input.key.toLowerCase();

    // ── Tab Management ──
    if (ctrl && key === 't' && !shift) {
      event.preventDefault();
      win.webContents.send('shortcut-new-tab');
      return;
    }
    if (ctrl && key === 'w' && !shift) {
      event.preventDefault();
      win.webContents.send('shortcut-close-tab');
      return;
    }
    if (ctrl && shift && key === 'n') {
      event.preventDefault();
      createWindow('', false, undefined, undefined, '', true);
      return;
    }
    if (ctrl && shift && key === 't') {
      event.preventDefault();
      // Reopen last closed tab (handled in renderer if history is tracked)
      win.webContents.send('shortcut-reopen-tab');
      return;
    }
    if (ctrl && key === 'tab') {
      event.preventDefault();
      win.webContents.send('shortcut-next-tab');
      return;
    }
    if (ctrl && shift && key === 'tab') {
      event.preventDefault();
      win.webContents.send('shortcut-prev-tab');
      return;
    }
    // Ctrl+1 through Ctrl+9 to switch tabs
    if (ctrl && !shift && !alt && input.key >= '1' && input.key <= '9') {
      event.preventDefault();
      win.webContents.send('shortcut-switch-tab', parseInt(input.key, 10));
      return;
    }

    // ── Navigation ──
    if (alt && key === 'arrowleft') {
      event.preventDefault();
      win.webContents.send('browser-back');
      return;
    }
    if (alt && key === 'arrowright') {
      event.preventDefault();
      win.webContents.send('browser-forward');
      return;
    }
    if ((ctrl && key === 'r') || key === 'f5') {
      event.preventDefault();
      win.webContents.send('shortcut-reload');
      return;
    }
    if ((ctrl && shift && key === 'r') || (shift && key === 'f5')) {
      event.preventDefault();
      win.webContents.send('shortcut-hard-reload');
      return;
    }
    if (key === 'escape') {
      win.webContents.send('shortcut-stop');
      return;
    }

    // ── URL Bar Focus ──
    if (ctrl && key === 'l') {
      event.preventDefault();
      win.webContents.send('shortcut-focus-url');
      return;
    }
    if (key === 'f6') {
      event.preventDefault();
      win.webContents.send('shortcut-focus-url');
      return;
    }

    // ── Zoom ──
    if (ctrl && (key === '=' || key === '+')) {
      event.preventDefault();
      win.webContents.send('shortcut-zoom-in');
      return;
    }
    if (ctrl && key === '-') {
      event.preventDefault();
      win.webContents.send('shortcut-zoom-out');
      return;
    }
    if (ctrl && key === '0') {
      event.preventDefault();
      win.webContents.send('shortcut-zoom-reset');
      return;
    }

    // ── Find in Page ──
    if (ctrl && key === 'f' && !shift) {
      event.preventDefault();
      win.webContents.send('shortcut-find');
      return;
    }
    if (ctrl && key === 'g') {
      event.preventDefault();
      win.webContents.send('shortcut-find-next');
      return;
    }
    if (ctrl && shift && key === 'g') {
      event.preventDefault();
      win.webContents.send('shortcut-find-prev');
      return;
    }

    // ── Bookmark ──
    if (ctrl && key === 'd' && !shift) {
      event.preventDefault();
      win.webContents.send('shortcut-bookmark');
      return;
    }

    // ── Print ──
    if (ctrl && key === 'p') {
      event.preventDefault();
      win.webContents.send('shortcut-print');
      return;
    }

    // ── Save Page ──
    if (ctrl && key === 's' && !shift) {
      event.preventDefault();
      win.webContents.send('shortcut-save-page');
      return;
    }

    // ── DevTools ──
    if (key === 'f12') {
      event.preventDefault();
      win.webContents.send('shortcut-devtools');
      return;
    }
    if (ctrl && shift && key === 'i') {
      event.preventDefault();
      win.webContents.send('shortcut-devtools');
      return;
    }
    if (ctrl && shift && key === 'j') {
      event.preventDefault();
      win.webContents.send('shortcut-devtools');
      return;
    }

    // ── View Source ──
    if (ctrl && key === 'u') {
      event.preventDefault();
      win.webContents.send('shortcut-view-source');
      return;
    }

    // ── Fullscreen ──
    if (key === 'f11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    // ── Downloads ──
    if (ctrl && key === 'j') {
      event.preventDefault();
      win.webContents.send('shortcut-downloads');
      return;
    }

    // ── Home / New Tab Page ──
    if (alt && key === 'home') {
      event.preventDefault();
      win.webContents.send('shortcut-home');
      return;
    }
  });

  // Load the React app
  let loadUrl = '';
  if (app.isPackaged) {
    const queryParams = `?initialUrl=${encodeURIComponent(initialUrl)}${tabId ? `&tabId=${tabId}` : ''}${isPrivateWindow ? '&isPrivateWindow=true' : ''}`;
    const { pathToFileURL } = require('url');
    loadUrl = pathToFileURL(path.join(__dirname, '../dist/index.html')).href + (queryParams === '?' ? '' : queryParams);
  } else {
    const queryParams = `?initialUrl=${encodeURIComponent(initialUrl)}${tabId ? `&tabId=${tabId}` : ''}${isPrivateWindow ? '&isPrivateWindow=true' : ''}`;
    loadUrl = `http://localhost:5173${queryParams === '?' ? '' : queryParams}`;
  }
  win.webContents.on('did-fail-load', (e, errorCode, errorDescription, validatedURL) => {
    if (!app.isPackaged && validatedURL && validatedURL.includes('localhost:5173')) {
      setTimeout(() => {
        if (!win.isDestroyed()) {
          win.loadURL(loadUrl);
        }
      }, 1000);
    }
  });

  win.loadURL(loadUrl);
}

ipcMain.on('detach-tab', (event, url, tabId, x, y) => {
  createWindow(url || '', true, x, y, tabId);
});

ipcMain.on('open-private-window', () => {
  createWindow('', false, undefined, undefined, '', true);
});

ipcMain.on('get-cursor-screen-point', (event) => {
  event.returnValue = screen.getCursorScreenPoint();
});

let ghostWin = null;

ipcMain.on('show-drag-ghost', (event, title, x, y) => {
  if (ghostWin && !ghostWin.isDestroyed()) {
    ghostWin.destroy();
  }
  ghostWin = new BrowserWindow({
    width: 240,
    height: 160,
    x: x + 15,
    y: y + 15,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    focusable: false,
    skipTaskbar: true,
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  });
  
  const html = `
    <html>
      <body style="margin: 0; padding: 0; background: transparent; overflow: hidden; font-family: sans-serif;">
        <div style="width: 240px; height: 160px; background: rgba(30,30,34,0.7); border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; box-shadow: 0 8px 30px rgba(0,0,0,0.4); display: flex; flex-direction: column;">
          <div style="height: 32px; background: rgba(20,20,22,0.9); border-radius: 8px 8px 0 0; display: flex; align-items: center; padding: 0 8px;">
            <div style="background: rgba(255,255,255,0.1); border-radius: 4px; padding: 4px 8px; font-size: 12px; color: white; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;">${title.replace(/</g, '&lt;')}</div>
          </div>
          <div style="flex: 1;"></div>
        </div>
      </body>
    </html>
  `;
  ghostWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
});

ipcMain.on('update-drag-ghost', (event, x, y) => {
  if (ghostWin && !ghostWin.isDestroyed()) {
    ghostWin.setPosition(x + 15, y + 15);
  }
});

ipcMain.on('hide-drag-ghost', (event) => {
  if (ghostWin && !ghostWin.isDestroyed()) {
    ghostWin.destroy();
    ghostWin = null;
  }
});

ipcMain.on('tab-dropped-at', (event, x, y, tabData, sourceWindowId, isOnlyTab) => {
  const windows = BrowserWindow.getAllWindows();
  let droppedOnWindow = null;

  for (const win of windows) {
    if (win.id === sourceWindowId) continue;
    const bounds = win.getBounds();
    // Check if (x, y) is inside this window's bounds
    if (x >= bounds.x && x <= bounds.x + bounds.width &&
        y >= bounds.y && y <= bounds.y + bounds.height) {
      droppedOnWindow = win;
      break;
    }
  }

  if (droppedOnWindow) {
    // Send the tab data to the target window
    droppedOnWindow.webContents.send('receive-tab', tabData);
    // Tell the source window it was merged
    event.reply('tab-merge-success', tabData.id);
  } else {
    if (isOnlyTab) {
      // Just move the source window to the dropped position
      const win = BrowserWindow.fromId(sourceWindowId);
      if (win) {
         win.setPosition(x - Math.floor(win.getBounds().width / 2), y - 20);
      }
    } else {
      // Detach into a new window
      createWindow(tabData.url || '', true, x, y, tabData.id);
      event.reply('tab-detach-success', tabData.id);
    }
  }
});

ipcMain.on('execute-merge-windows', (event, targetWindowId, tabsData) => {
  const targetWin = BrowserWindow.fromId(targetWindowId);
  if (targetWin && !targetWin.isDestroyed()) {
    targetWin.webContents.send('receive-merged-tabs', tabsData);
  }
  const sourceWin = BrowserWindow.fromWebContents(event.sender);
  if (sourceWin && !sourceWin.isDestroyed()) {
    sourceWin.close();
  }
});

ipcMain.on('get-window-id', (event) => {
  event.returnValue = event.sender.id;
});

ipcMain.on('set-default-browser', (event) => {
  app.setAsDefaultProtocolClient('http');
  app.setAsDefaultProtocolClient('https');
  event.returnValue = app.isDefaultProtocolClient('http');
});

ipcMain.on('check-default-browser', (event) => {
  event.returnValue = app.isDefaultProtocolClient('http');
});

ipcMain.on('remove-tab', (event, targetWindowId, tabId) => {
  const targetContents = webContents.fromId(targetWindowId);
  if (targetContents) {
    targetContents.send('trigger-remove-tab', tabId);
  }
});

ipcMain.on('close-window', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    win.close();
  }
});

ipcMain.handle('select-extension-folder', async (event) => {
  const { dialog } = require('electron');
  const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    properties: ['openDirectory'],
    title: 'Select Unpacked Extension Folder'
  });
  return result;
});

ipcMain.handle('load-extension', async (event, extPath) => {
  try {
    const { session } = require('electron');
    const ext = await session.defaultSession.loadExtension(extPath, { allowFileAccess: true });
    return { success: true, id: ext.id, name: ext.name };
  } catch (err) {
    console.error('Failed to load extension:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('remove-extension', async (event, extId) => {
  try {
    const { session } = require('electron');
    session.defaultSession.removeExtension(extId);
    return { success: true };
  } catch (err) {
    console.error('Failed to remove extension:', err);
    return { success: false, error: err.message };
  }
});

app.whenReady().then(() => {
  let startupUrl = '';
  let authCallbackUrl = '';
  const args = process.argv.slice(app.isPackaged ? 1 : 2);
  const fileOrUrlArg = args.find(arg => !arg.startsWith('--') && arg !== '.');

  if (fileOrUrlArg) {
    if (fileOrUrlArg.startsWith('aimybrowser://auth/callback') || fileOrUrlArg.startsWith('enuros://auth/callback')) {
      authCallbackUrl = fileOrUrlArg;
    } else if (fileOrUrlArg.startsWith('http://') || fileOrUrlArg.startsWith('https://') || fileOrUrlArg.startsWith('file://')) {
      startupUrl = fileOrUrlArg;
    } else {
      try {
        if (path.isAbsolute(fileOrUrlArg) || fs.existsSync(fileOrUrlArg)) {
          const { pathToFileURL } = require('url');
          startupUrl = pathToFileURL(path.resolve(fileOrUrlArg)).href;
        }
      } catch (e) {}
    }
  }

  createWindow(startupUrl);

  if (authCallbackUrl) {
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.once('did-finish-load', () => {
        mainWindow.webContents.send('auth-callback', authCallbackUrl);
      });
    }
  }

  const { session } = require('electron');
  session.defaultSession.on('will-download', (event, item, webContents) => {
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (!mainWindow) return;

    // Generate a unique ID for this download
    const downloadId = Date.now().toString() + Math.random().toString(36).substr(2, 5);
    const fileName = item.getFilename();
    const totalBytes = item.getTotalBytes();

    // Send initial download state
    mainWindow.webContents.send('download-update', {
      id: downloadId,
      fileName,
      totalBytes,
      receivedBytes: 0,
      state: 'progressing'
    });

    item.on('updated', (event, state) => {
      if (state === 'interrupted') {
        mainWindow.webContents.send('download-update', {
          id: downloadId,
          state: 'interrupted'
        });
      } else if (state === 'progressing') {
        if (item.isPaused()) {
          mainWindow.webContents.send('download-update', {
            id: downloadId,
            state: 'paused'
          });
        } else {
          mainWindow.webContents.send('download-update', {
            id: downloadId,
            receivedBytes: item.getReceivedBytes(),
            state: 'progressing'
          });
        }
      }
    });

    item.once('done', (event, state) => {
      mainWindow.webContents.send('download-update', {
        id: downloadId,
        state: state // 'completed', 'cancelled', 'interrupted'
      });
    });
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  app.on('web-contents-created', (event, contents) => {
    try {
      contents.session.setPermissionRequestHandler((webContents, permission, callback, details) => {
        try {
          const url = webContents.getURL();
          let domain = '';
          try {
            domain = new URL(url).hostname;
          } catch (e) {}

          const rules = sitePermissions[domain] || {};

          if (permission === 'media' && details && details.mediaTypes) {
            const reqCamera = details.mediaTypes.includes('video');
            const reqMic = details.mediaTypes.includes('audio');

            if (reqCamera && rules.camera === false) return callback(false);
            if (reqMic && rules.microphone === false) return callback(false);
            return callback(true);
          }

          if (permission === 'geolocation' && rules.geolocation === false) return callback(false);
          if (permission === 'notifications' && rules.notifications === false) return callback(false);

          const allowed = ['media', 'geolocation', 'notifications', 'pointerLock', 'fullscreen', 'openExternal', 'mediaKeySystem'];
          if (allowed.includes(permission)) {
            return callback(true);
          }
          callback(false);
        } catch (err) {
          callback(true); // default fallback to allow
        }
      });

      contents.session.setPermissionCheckHandler((webContents, permission, origin, details) => {
        try {
          let domain = '';
          try {
            domain = new URL(origin).hostname;
          } catch (e) {}

          const rules = sitePermissions[domain] || {};

          if (permission === 'media' && details && details.mediaTypes) {
            const reqCamera = details.mediaTypes.includes('video');
            const reqMic = details.mediaTypes.includes('audio');

            if (reqCamera && rules.camera === false) return false;
            if (reqMic && rules.microphone === false) return false;
            return true;
          }

          if (permission === 'geolocation' && rules.geolocation === false) return false;
          if (permission === 'notifications' && rules.notifications === false) return false;

          const allowed = ['media', 'geolocation', 'notifications', 'pointerLock', 'fullscreen', 'openExternal', 'mediaKeySystem'];
          return allowed.includes(permission);
        } catch (err) {
          return true;
        }
      });
    } catch (e) {
      console.error('Failed to set permission handlers:', e);
    }

    contents.setWindowOpenHandler(({ url }) => {
      const mainWindow = BrowserWindow.getAllWindows()[0];
      if (mainWindow) {
        mainWindow.webContents.send('open-new-tab', url);
      }
      return { action: 'deny' };
    });
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
