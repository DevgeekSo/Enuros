const puppeteer = require('puppeteer');
const { supabase, supabaseAdmin } = require('./supabaseClient');
const supabaseClient = supabaseAdmin || supabase;

// Map of active co-browsing sessions: workspaceId -> sessionObject
const activeSessions = new Map();

/**
 * Broadcast open tabs and active tab state to all session users
 */
function broadcastTabs(workspaceId, session) {
  const tabsList = session.tabs.map(t => ({
    id: t.id,
    title: t.title,
    url: t.url
  }));
  broadcastToSession(workspaceId, {
    type: 'cobrowse-tabs-changed',
    tabs: tabsList,
    activeTabId: session.activeTabId
  });
}

/**
 * Start CDP screencast for the active page
 */
async function startTabScreencast(workspaceId, session, tabId) {
  // Stop existing screencast if any
  if (session.screencastClient) {
    try {
      await session.screencastClient.send('Page.stopScreencast');
      await session.screencastClient.detach();
    } catch (e) {}
    session.screencastClient = null;
  }

  const tab = session.tabs.find(t => t.id === tabId);
  if (!tab || !tab.page || tab.page.isClosed()) return;

  try {
    const client = await tab.page.target().createCDPSession();
    session.screencastClient = client;

    await client.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 95,
      everyNthFrame: 1
    });

    client.on('Page.screencastFrame', async (event) => {
      try {
        const { data, sessionId } = event;
        // Only broadcast if this tab is still the active one
        if (session.activeTabId === tabId) {
          broadcastToSession(workspaceId, { type: 'cobrowse-frame', frame: data });
        }
        await client.send('Page.screencastFrameAck', { sessionId });
      } catch (err) {}
    });
  } catch (err) {
    console.warn('Failed to start CDP screencast for tab:', tabId, err.message);
  }
}

/**
 * Bind navigation and load events to keep tab metadata synchronized
 */
function setupPageListeners(workspaceId, session, tabId, page) {
  const updateTabDetails = async () => {
    try {
      if (page.isClosed()) return;
      const url = page.url();
      const title = await page.title() || 'New Tab';
      const tab = session.tabs.find(t => t.id === tabId);
      if (tab && (tab.url !== url || tab.title !== title)) {
        tab.url = url;
        tab.title = title;
        broadcastTabs(workspaceId, session);
        
        if (session.activeTabId === tabId) {
          broadcastToSession(workspaceId, { type: 'cobrowse-url-changed', url });
        }
      }
    } catch (e) {}
  };

  page.on('framenavigated', updateTabDetails);
  page.on('domcontentloaded', updateTabDetails);
  page.on('load', updateTabDetails);
}

/**
 * Handle a new collaborative browsing WebSocket connection.
 * @param {Object} ws The WebSocket client
 * @param {Object} payload The message payload
 */
async function handleCoBrowseMessage(ws, payload) {
  const { action, workspaceId } = payload;

  if (action === 'start') {
    // Start a co-browsing session
    if (activeSessions.has(workspaceId)) {
      const session = activeSessions.get(workspaceId);
      // Add this socket to listeners
      session.sockets.add(ws);
      console.log(`Attached socket to existing co-browse session for workspace: ${workspaceId}`);
      // Send the current URL and tabs list immediately
      try {
        const activeTab = session.tabs.find(t => t.id === session.activeTabId);
        if (activeTab) {
          const url = activeTab.page.url();
          ws.send(JSON.stringify({ type: 'cobrowse-url-changed', url }));
        }
        broadcastTabs(workspaceId, session);
        // Trigger screencast start/restart for safety
        await startTabScreencast(workspaceId, session, session.activeTabId);
      } catch (e) {}
      return;
    }

    console.log(`Starting new co-browse session for workspace: ${workspaceId}`);
    try {
      ws.send(JSON.stringify({ type: 'cobrowse-status', text: 'Launching virtual browser...' }));
      
      const browser = await puppeteer.launch({
        headless: 'new',
        defaultViewport: { width: 1920, height: 1080 },
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-blink-features=AutomationControlled'
        ]
      });

      const pages = await browser.pages();
      const page = pages[0] || await browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });

      // Anti-bot detection / stealth overrides
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      await page.setExtraHTTPHeaders({
        'Accept-Language': 'en-US,en;q=0.9'
      });
      await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'webdriver', {
          get: () => undefined,
        });
      });
      
      // Fetch saved workspace browser state if exists
      let targetUrl = 'https://www.google.com';
      try {
        const { data } = await supabaseClient
          .from('workspace_browser_state')
          .select('current_url')
          .eq('workspace_id', workspaceId)
          .maybeSingle();
        if (data && data.current_url) {
          targetUrl = data.current_url;
        }
      } catch (dbErr) {
        console.warn('Failed to load saved workspace browser url:', dbErr.message);
      }

      console.log(`Navigating co-browse virtual browser to: ${targetUrl}`);
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

      const initialTabId = Date.now().toString() + Math.random().toString(36).substr(2, 5);
      const session = {
        browser,
        activeTabId: initialTabId,
        tabs: [
          { id: initialTabId, page, title: 'New Tab', url: targetUrl }
        ],
        sockets: new Set([ws]),
        screencastClient: null
      };

      activeSessions.set(workspaceId, session);
      setupPageListeners(workspaceId, session, initialTabId, page);

      // Start the native Chromium screencast
      await startTabScreencast(workspaceId, session, initialTabId);

      ws.send(JSON.stringify({ type: 'cobrowse-status', text: 'Virtual browser connected!' }));
      broadcastTabs(workspaceId, session);

    } catch (err) {
      console.error('Failed to start co-browse session:', err);
      ws.send(JSON.stringify({ type: 'cobrowse-error', message: err.message }));
    }
  }

  else if (action === 'input') {
    const session = activeSessions.get(workspaceId);
    if (!session) return;

    const { inputType, data } = payload;
    try {
      if (inputType === 'tab-new') {
        const newPage = await session.browser.newPage();
        await newPage.setViewport({ width: 1920, height: 1080 });
        
        // Anti-bot detection / stealth overrides
        await newPage.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        await newPage.setExtraHTTPHeaders({
          'Accept-Language': 'en-US,en;q=0.9'
        });
        await newPage.evaluateOnNewDocument(() => {
          Object.defineProperty(navigator, 'webdriver', {
            get: () => undefined,
          });
        });

        await newPage.goto('https://www.google.com', { waitUntil: 'domcontentloaded' }).catch(() => {});
        
        const newTabId = Date.now().toString() + Math.random().toString(36).substr(2, 5);
        session.tabs.push({
          id: newTabId,
          page: newPage,
          title: 'New Tab',
          url: 'https://www.google.com'
        });
        
        session.activeTabId = newTabId;
        setupPageListeners(workspaceId, session, newTabId, newPage);
        broadcastTabs(workspaceId, session);
        await startTabScreencast(workspaceId, session, newTabId);
        return;
      }
      else if (inputType === 'tab-switch') {
        const { tabId } = data;
        const exists = session.tabs.some(t => t.id === tabId);
        if (exists) {
          session.activeTabId = tabId;
          broadcastTabs(workspaceId, session);
          const activeTab = session.tabs.find(t => t.id === tabId);
          if (activeTab) {
            broadcastToSession(workspaceId, { type: 'cobrowse-url-changed', url: activeTab.page.url() });
          }
          await startTabScreencast(workspaceId, session, tabId);
        }
        return;
      }
      else if (inputType === 'tab-close') {
        const { tabId } = data;
        const tabIdx = session.tabs.findIndex(t => t.id === tabId);
        if (tabIdx !== -1) {
          const tab = session.tabs[tabIdx];
          
          if (session.activeTabId === tabId) {
            const nextActiveTab = session.tabs.find(t => t.id !== tabId);
            if (nextActiveTab) {
              session.activeTabId = nextActiveTab.id;
            } else {
              session.activeTabId = null;
            }
          }
          
          try {
            await tab.page.close();
          } catch (e) {}
          
          session.tabs.splice(tabIdx, 1);
          
          if (session.tabs.length === 0) {
            const newPage = await session.browser.newPage();
            await newPage.setViewport({ width: 1920, height: 1080 });
            await newPage.goto('https://www.google.com', { waitUntil: 'domcontentloaded' }).catch(() => {});
            
            const newTabId = Date.now().toString() + Math.random().toString(36).substr(2, 5);
            session.tabs.push({
              id: newTabId,
              page: newPage,
              title: 'New Tab',
              url: 'https://www.google.com'
            });
            session.activeTabId = newTabId;
            setupPageListeners(workspaceId, session, newTabId, newPage);
          }
          
          broadcastTabs(workspaceId, session);
          const activeTab = session.tabs.find(t => t.id === session.activeTabId);
          if (activeTab) {
            broadcastToSession(workspaceId, { type: 'cobrowse-url-changed', url: activeTab.page.url() });
          }
          await startTabScreencast(workspaceId, session, session.activeTabId);
        }
        return;
      }

      // Find the active tab's page to route interactions to
      const activeTab = session.tabs.find(t => t.id === session.activeTabId);
      if (!activeTab || !activeTab.page || activeTab.page.isClosed()) return;
      const page = activeTab.page;

      if (inputType === 'click') {
        const { x, y } = data; // Normalized 0-1 coords
        const px = Math.round(x * 1920);
        const py = Math.round(y * 1080);
        await page.mouse.click(px, py);
      }
      else if (inputType === 'mousemove') {
        const { x, y } = data;
        const px = Math.round(x * 1920);
        const py = Math.round(y * 1080);
        await page.mouse.move(px, py);
      }
      else if (inputType === 'mousedown') {
        const { x, y } = data;
        const px = Math.round(x * 1920);
        const py = Math.round(y * 1080);
        await page.mouse.move(px, py);
        try {
          await page.mouse.down();
        } catch (e) {}
      }
      else if (inputType === 'mouseup') {
        const { x, y } = data;
        const px = Math.round(x * 1920);
        const py = Math.round(y * 1080);
        await page.mouse.move(px, py);
        try {
          await page.mouse.up();
        } catch (e) {}
      }
      else if (inputType === 'scroll') {
        const { deltaY, x, y } = data;
        const px = x !== undefined ? Math.round(x * 1920) : 960;
        const py = y !== undefined ? Math.round(y * 1080) : 540;
        if (typeof page.mouse.wheel === 'function') {
          await page.mouse.wheel({ x: px, y: py, deltaY });
        } else {
          await page.evaluate((dy) => {
            window.scrollBy(0, dy);
          }, deltaY);
        }
      }
      else if (inputType === 'type') {
        const { text } = data;
        await page.keyboard.type(text);
      }
      else if (inputType === 'key') {
        const { key } = data;
        await page.keyboard.press(key);
      }
      else if (inputType === 'navigate') {
        let { url } = data;
        if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
          url = 'https://' + url;
        }
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
        const currentUrl = page.url();
        broadcastToSession(workspaceId, { type: 'cobrowse-url-changed', url: currentUrl });
      }
      else if (inputType === 'back') {
        await page.goBack().catch(() => {});
        const currentUrl = page.url();
        broadcastToSession(workspaceId, { type: 'cobrowse-url-changed', url: currentUrl });
      }
      else if (inputType === 'forward') {
        await page.goForward().catch(() => {});
        const currentUrl = page.url();
        broadcastToSession(workspaceId, { type: 'cobrowse-url-changed', url: currentUrl });
      }
      else if (inputType === 'reload') {
        await page.reload().catch(() => {});
      }
    } catch (err) {
      console.warn('Error executing co-browse input:', err.message);
    }
  }

  else if (action === 'stop') {
    cleanupSession(workspaceId, ws);
  }
}

/**
 * Broadcast a message to all sockets connected to a workspace session
 */
function broadcastToSession(workspaceId, messageObj) {
  const session = activeSessions.get(workspaceId);
  if (!session) return;

  const payloadStr = JSON.stringify(messageObj);
  for (const socket of session.sockets) {
    if (socket.readyState === 1) { // OPEN
      socket.send(payloadStr);
    }
  }
}

/**
 * Cleanup a co-browsing session
 */
async function cleanupSession(workspaceId, ws) {
  const session = activeSessions.get(workspaceId);
  if (!session) return;

  if (ws) {
    session.sockets.delete(ws);
  }

  // If no sockets left, close browser
  if (session.sockets.size === 0) {
    console.log(`Closing co-browse session for workspace: ${workspaceId} (no users left)`);
    if (session.screencastClient) {
      try {
        await session.screencastClient.send('Page.stopScreencast');
        await session.screencastClient.detach();
      } catch (e) {}
    }

    // Save final URL before closing page/browser
    try {
      const activeTab = session.tabs.find(t => t.id === session.activeTabId);
      if (activeTab && activeTab.page && !activeTab.page.isClosed()) {
        const url = activeTab.page.url();
        await supabaseClient
          .from('workspace_browser_state')
          .upsert({
            workspace_id: workspaceId,
            current_url: url,
            updated_at: new Date().toISOString()
          });
        console.log(`Saved final URL for workspace ${workspaceId} on cleanup: ${url}`);
      }
    } catch (dbErr) {
      console.warn('Failed to save final URL on cleanup:', dbErr.message);
    }

    try {
      if (session.browser) {
        await session.browser.close();
      }
    } catch (e) {}
    activeSessions.delete(workspaceId);
  }
}

/**
 * Handle direct socket disconnection. Remove from all sessions.
 */
function handleSocketDisconnect(ws) {
  for (const [workspaceId, session] of activeSessions.entries()) {
    if (session.sockets.has(ws)) {
      cleanupSession(workspaceId, ws);
    }
  }
}

module.exports = {
  handleCoBrowseMessage,
  handleSocketDisconnect
};
