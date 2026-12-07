const puppeteer = require('puppeteer');

/**
 * Runs the single-turn research query.
 * Connects to the active browser tab, extracts visible text content,
 * and asks Groq to answer user's query in the context of the page text.
 * Falls back to general answering if no browser page is active or readable.
 * 
 * @param {string} task User's research request
 * @param {Object} ws WebSocket client connection
 * @param {string} apiKey Groq API Key
 */
async function runResearch(task, ws, apiKey, chatId, conversationHistory) {
  let browser = null;
  const sendLog = (message, status = 'running') => {
    ws.send(JSON.stringify({ type: 'status', text: message, status }));
  };

  try {
    sendLog('Connecting to active browser window...', 'starting');
    
    let pageText = '';
    let pageUrl = '';
    
    try {
      browser = await puppeteer.connect({
        browserURL: 'http://localhost:9222',
        defaultViewport: null
      });

      const targets = await browser.targets();
      let webviewTarget = null;
      const webviewTargets = targets.filter(t => t.type() === 'webview');
      
      // Find the webview corresponding to the active chat in parallel with a timeout
      const checkTarget = async (t) => {
        try {
          const p = await t.page();
          if (!p) return null;
          
          const ua = await Promise.race([
            p.evaluate(() => navigator.userAgent),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500))
          ]);
          
          if (ua) {
            const match = ua.match(/AimyChatId\/(\d+)/);
            if (match && parseInt(match[1], 10) == chatId) {
              return t;
            }
          }
        } catch (e) {}
        return null;
      };

      const results = await Promise.all(webviewTargets.map(checkTarget));
      webviewTarget = results.find(t => t !== null);

      // Fallbacks
      if (!webviewTarget && webviewTargets.length > 0) {
        webviewTarget = webviewTargets[0];
      }
      if (!webviewTarget) {
        webviewTarget = targets.find(t => t.type() === 'page' && t.url() && !t.url().includes('localhost:5173'));
      }
      
      if (webviewTarget) {
        const page = await webviewTarget.page();
        pageUrl = page.url();
        sendLog(`Connected to page: ${pageUrl}. Extracting text content...`);
        
        // Retrieve innerText of the main document
        pageText = await page.evaluate(() => {
          return document.body ? document.body.innerText : '';
        });
      } else {
        sendLog('No active browser page detected. Proceeding with general query...');
      }
    } catch (browserErr) {
      console.warn('Could not connect to browser, falling back to general query:', browserErr.message);
      sendLog('No active browser page found. Proceeding with general query...');
    } finally {
      if (browser) {
        browser.disconnect();
      }
    }

    sendLog('Analyzing query and generating response with Groq...');

    const systemPrompt = `You are an expert research assistant inside Enuros.
Your goal is to provide a comprehensive, detailed, and clear research response to the user's query.
You are provided with the visible text content of the user's active browser webpage (if any).
Use the page content context to give highly tailored, context-aware answers.
If no context is provided, or if the user's query is unrelated to the context, answer the query generally using your own knowledge.
Format your output cleanly in markdown. Do not include JSON structures or wraps.`;

    const conversationHistoryText = (conversationHistory || [])
      .filter(msg => msg.role === 'user' || (msg.role === 'ai' && msg.type === 'completed'))
      .map(msg => `${msg.role === 'ai' ? 'Assistant' : 'User'}: ${msg.text}`)
      .join('\n');

    const userMessages = [];
    let promptContent = '';
    if (conversationHistoryText) {
      promptContent += `Prior Conversation History:\n${conversationHistoryText}\n\n`;
    }

    if (pageText && pageText.trim()) {
      // Truncate to first 30,000 characters to prevent token limit exhaustion
      const truncatedText = pageText.length > 30000 ? pageText.substring(0, 30000) + '\n[...Content truncated for length...]' : pageText;
      promptContent += `Active Webpage URL: ${pageUrl}\n\nWebpage Visible Content:\n"""\n${truncatedText}\n"""\n\nUser's Query/Instruction: "${task}"`;
    } else {
      promptContent += `User's Query/Instruction: "${task}"`;
    }

    userMessages.push({
      role: "user",
      content: promptContent
    });

    const groqPayload = {
      model: "openai/gpt-oss-20b",
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        ...userMessages
      ],
      temperature: 0.3,
      max_tokens: 2000
    };

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(groqPayload)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Groq API returned status ${response.status}: ${errorText}`);
    }

    const resData = await response.json();
    const answer = resData.choices[0].message.content.trim();

    sendLog('Research analysis completed.', 'completed');
    ws.send(JSON.stringify({ type: 'completed', answer }));

  } catch (error) {
    console.error("Research Error:", error);
    sendLog(`Error: ${error.message}`, 'failed');
    ws.send(JSON.stringify({ type: 'error', message: error.message }));
  }
}

module.exports = { runResearch };
