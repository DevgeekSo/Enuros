const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

// Read the tagger script content to inject into Puppeteer
const taggerCode = fs.readFileSync(path.join(__dirname, 'tagger.js'), 'utf8');

// Helper sleep function
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs the AI Browser Agent loop.
 * 
 * @param {string} task The user's instructions
 * @param {Object} ws WebSocket client connection to send updates
 * @param {string} apiKey Groq API Key
 */
async function runAgent(task, ws, apiKey, chatId, conversationHistory) {
  let browser = null;
  let page = null;
  const history = [];
  const maxSteps = 25;
  
  let isPaused = false;
  let resumeCallback = null;
  let clipboardText = '';

  const onMessage = (msg) => {
    try {
      const data = JSON.parse(msg);
      if (data.type === 'resume' && isPaused && resumeCallback) {
        isPaused = false;
        resumeCallback();
        resumeCallback = null;
      } else if (data.type === 'interaction' && page) {
        if (data.action === 'click') {
          page.mouse.click(data.x, data.y).catch(() => {});
        } else if (data.action === 'scroll') {
          page.mouse.wheel({ deltaY: data.deltaY }).catch(() => {});
        } else if (data.action === 'keydown') {
          page.keyboard.press(data.key).catch(() => {});
        }
      }
    } catch (e) {}
  };
  ws.on('message', onMessage);

  // Create helper to send logs
  const sendLog = (message, status = 'running') => {
    ws.send(JSON.stringify({ type: 'status', text: message, status }));
  };

  try {
    // Connect to the native Electron instance
    sendLog('Connecting to embedded AI browser...', 'starting');
    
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
    
    if (!webviewTarget) {
      throw new Error("Could not find the embedded webview target. Make sure the app is open.");
    }
    
    page = await webviewTarget.page();

    const conversationHistoryText = (conversationHistory || [])
      .filter(msg => msg.role === 'user' || (msg.role === 'ai' && msg.type === 'completed'))
      .map(msg => `${msg.role === 'ai' ? 'Assistant' : 'User'}: ${msg.text}`)
      .join('\n');

    // Initial navigation
    const initialUrl = page.url();
    if (!initialUrl || initialUrl === 'about:blank' || initialUrl.startsWith('Starting browser')) {
      sendLog('Navigating to Google...');
      await page.goto('https://www.google.com', { waitUntil: 'load', timeout: 30000 });
    } else {
      sendLog(`Continuing on active page: ${initialUrl}`);
    }

    for (let step = 1; step <= maxSteps; step++) {
      sendLog(`Step ${step}/${maxSteps}: Analyzing page...`);

      // Inject the tagger functions
      await page.evaluate(taggerCode + '\nwindow.tagPage = tagPage;\nwindow.removeTags = removeTags;');

      // Execute tagPage in page context
      const elements = await page.evaluate(() => window.tagPage());

      // Prepare payload for Groq
      sendLog('Calling Groq API...');
      
      const elementListText = elements.length > 0
        ? elements.map(e => {
            let desc = `ID [${e.id}]: <${e.tagName}`;
            if (e.type) desc += ` type="${e.type}"`;
            if (e.placeholder) desc += ` placeholder="${e.placeholder}"`;
            if (e.ariaLabel) desc += ` aria-label="${e.ariaLabel}"`;
            if (e.href) desc += ` href="${e.href}"`;
            desc += `> ${e.text}`;
            return desc;
          }).join('\n')
        : 'None (no interactive elements found)';

      const currentUrl = page.url();

      const userMessageContent = [
        {
          type: "text",
          text: `Main Task: "${task}"

${conversationHistoryText ? `Prior Conversation History:\n${conversationHistoryText}\n` : ''}
Action History:
${history.map((h, idx) => `${idx + 1}. ${h}`).join('\n') || 'None'}

Current URL: ${currentUrl}

Visible Interactive Elements with [ID]:
${elementListText}

Based on the visible interactive elements listed above, select the next action to accomplish the main task. Select only valid IDs from the list above. If you need to reveal a dropdown or menu, use the 'hover' action.`
        }
      ];

      const groqPayload = {
        model: "openai/gpt-oss-20b",
        messages: [
          {
            role: "system",
            content: `You are an autonomous web-browsing agent. You interact with a web browser to accomplish user instructions.
You are given a list of interactive elements available on the page along with their IDs.
Your response MUST be a single, valid JSON object. Do not wrap it in markdown block. Do not include any text before or after the JSON.

JSON Schema:
{
  "plan": ["string"],
  "thought": "Brief explanation of your plan and why you choose this action.",
  "action": "click" | "type" | "hover" | "scroll" | "navigate" | "wait" | "pressEnter" | "answer" | "ask_human" | "evaluate" | "copy_to_clipboard" | "paste_from_clipboard",
  "elementId": number (required for 'click', 'type', 'hover', and 'paste_from_clipboard'),
  "text": "string" (required for 'type'),
  "url": "string" (required for 'navigate'),
  "direction": "up" | "down" (required for 'scroll'),
  "seconds": number (required for 'wait'),
  "script": "string" (required for 'evaluate' and 'copy_to_clipboard', e.g. "document.querySelector('.ytp-time-duration').innerText"),
  "answerText": "string" (required for 'answer')
}

Rules:
1. First, outline your high-level strategy in the 'plan' array. Then, specify the next 'action'.
2. If the task is completed or you found the answer, choose action 'answer' and write a summary in 'answerText'.
3. If you need to click, type, hover, scroll, or evaluate, specify the correct parameters.
4. Use 'pressEnter' after typing text in a search box or form field to submit it.
5. Use 'evaluate' to run JavaScript and extract DOM information (like video durations or specific text) if you need data that is not in the element list. The script result will be given to you in the next step.
6. Try to perform one atomic action at a time.
7. If Google or any page shows a cookie consent banner, click 'Accept' (by finding its tag) to clear the view.
8. If you encounter a CAPTCHA, a complex login, or a situation you cannot handle, use action 'ask_human' and explain what the human should do in the 'thought' field.
9. Only select element IDs that appear in the provided list. Do not guess IDs.
10. Keep 'thought' and 'plan' brief to save tokens.
11. Use 'copy_to_clipboard' with a JS 'script' to extract large text and save it to your clipboard. E.g. "document.querySelector('.markdown').innerText"
12. Use 'paste_from_clipboard' with an 'elementId' to paste the clipboard content into an input or textarea.`
          },
          {
            role: "user",
            content: userMessageContent
          }
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 4096
      };

      let response;
      let resData;
      let retryCount = 0;
      while (retryCount < 10) {
        response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(groqPayload)
        });

        if (response.status === 429) {
          const errorText = await response.text();
          if (errorText.includes("tokens per day") || errorText.includes("TPD") || errorText.includes("requests per day") || errorText.includes("RPD")) {
            throw new Error(`Groq Free Tier Daily Limit Reached! You have exhausted your daily quota. Please try again tomorrow or upgrade your API key. Details: ${errorText}`);
          }
          const match = errorText.match(/Please try again in ([0-9.]+)s/);
          const waitSeconds = match ? parseFloat(match[1]) : 15;
          sendLog(`API rate limit hit. Waiting ${Math.ceil(waitSeconds)} seconds before retrying...`, 'running');
          await sleep((waitSeconds + 0.5) * 1000);
          retryCount++;
          continue;
        }

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Groq API returned status ${response.status}: ${errorText}`);
        }

        resData = await response.json();
        break;
      }

      if (!resData) {
        throw new Error("Groq API failed after multiple retries due to rate limits.");
      }
      let responseText = resData.choices[0].message.content.trim();

      // Strip any <think>...</think> reasoning tokens from the response
      responseText = responseText.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

      // Clear any markdown backticks
      if (responseText.startsWith('```')) {
        responseText = responseText.replace(/^```json\s*/i, '').replace(/```$/, '');
      }

      let aiAction;
      try {
        aiAction = JSON.parse(responseText);
      } catch (e) {
        throw new Error(`Failed to parse AI response as JSON: ${responseText}`);
      }

      // Send the thought and action log to the client
      ws.send(JSON.stringify({
        type: 'agent_thought',
        thought: aiAction.thought,
        action: aiAction.action,
        details: aiAction
      }));

      // Record to history
      const stepDescription = `${aiAction.action.toUpperCase()}${aiAction.elementId ? ` element [${aiAction.elementId}]` : ''} - ${aiAction.thought}`;
      history.push(stepDescription);

      // Clean tags before performing action
      await page.evaluate(() => window.removeTags());

      if (aiAction.action === 'answer') {
        sendLog(`Task Complete: ${aiAction.answerText}`, 'completed');
        ws.send(JSON.stringify({ type: 'completed', answer: aiAction.answerText }));
        break;
      }

      if (aiAction.action === 'ask_human') {
        sendLog(`Paused for Human Interaction: ${aiAction.thought}`, 'paused');
        ws.send(JSON.stringify({ type: 'paused', message: aiAction.thought }));
        
        isPaused = true;
        await new Promise(resolve => {
          resumeCallback = resolve;
        });
        
        sendLog('Resuming automation...', 'running');
        continue;
      }

      // Execute Action — all using Puppeteer CDP (no robotjs)
      if (aiAction.action === 'navigate') {
        sendLog(`Navigating to ${aiAction.url}...`);
        await page.goto(aiAction.url, { waitUntil: 'load', timeout: 30000 });
      } 
      else if (aiAction.action === 'hover') {
        const targetEl = elements.find(e => e.id === aiAction.elementId);
        if (!targetEl) {
          sendLog(`Error: Element [${aiAction.elementId}] not found. Retrying...`);
          await sleep(1000);
          continue;
        }
        sendLog(`Hovering element [${aiAction.elementId}] (${targetEl.tagName})...`);
        await page.mouse.move(targetEl.x, targetEl.y);
      }
      else if (aiAction.action === 'click') {
        const targetEl = elements.find(e => e.id === aiAction.elementId);
        if (!targetEl) {
          sendLog(`Error: Element [${aiAction.elementId}] not found. Retrying...`);
          await sleep(1000);
          continue;
        }
        sendLog(`Clicking element [${aiAction.elementId}] (${targetEl.tagName})...`);
        await page.mouse.click(targetEl.x, targetEl.y);
      } 
      else if (aiAction.action === 'type') {
        const targetEl = elements.find(e => e.id === aiAction.elementId);
        if (!targetEl) {
          sendLog(`Error: Element [${aiAction.elementId}] not found. Retrying...`);
          await sleep(1000);
          continue;
        }
        sendLog(`Typing "${aiAction.text}" into element [${aiAction.elementId}]...`);
        // Click to focus the element first
        await page.mouse.click(targetEl.x, targetEl.y);
        await sleep(200);
        
        // Select all existing text and delete it
        await page.keyboard.down('Control');
        await page.keyboard.press('A');
        await page.keyboard.up('Control');
        await page.keyboard.press('Backspace');
        
        // Type the new text
        await page.keyboard.type(aiAction.text, { delay: 30 });
      } 
      else if (aiAction.action === 'pressEnter') {
        sendLog('Pressing Enter...');
        await page.keyboard.press('Enter');
      }
      else if (aiAction.action === 'scroll') {
        sendLog(`Scrolling ${aiAction.direction}...`);
        await page.evaluate((dir) => {
          window.scrollBy(0, dir === 'down' ? 500 : -500);
        }, aiAction.direction);
      } 
      else if (aiAction.action === 'wait') {
        const waitSec = aiAction.seconds || 3;
        sendLog(`Waiting for ${waitSec} seconds...`);
        await sleep(waitSec * 1000);
      }
      else if (aiAction.action === 'evaluate') {
        sendLog(`Evaluating JavaScript...`);
        try {
          const result = await page.evaluate(async (script) => {
            try {
              return await eval(script);
            } catch (err) {
              return err.toString();
            }
          }, aiAction.script);
          
          sendLog(`Evaluation complete.`);
          history[history.length - 1] += ` -> Script Result: ${JSON.stringify(result)}`;
        } catch (err) {
          sendLog(`Evaluation error: ${err.message}`);
          history[history.length - 1] += ` -> Script Error: ${err.message}`;
        }
      }
      else if (aiAction.action === 'copy_to_clipboard') {
        sendLog(`Copying to clipboard via script...`);
        try {
          const result = await page.evaluate(async (script) => {
            try {
              return await eval(script);
            } catch (err) {
              return err.toString();
            }
          }, aiAction.script);
          
          clipboardText = result ? result.toString() : '';
          sendLog(`Copied ${clipboardText.length} characters to clipboard.`);
          history[history.length - 1] += ` -> Copied ${clipboardText.length} chars to clipboard`;
        } catch (err) {
          sendLog(`Copy error: ${err.message}`);
          history[history.length - 1] += ` -> Copy Error: ${err.message}`;
        }
      }
      else if (aiAction.action === 'paste_from_clipboard') {
        const targetEl = elements.find(e => e.id === aiAction.elementId);
        if (!targetEl) {
          sendLog(`Error: Element [${aiAction.elementId}] not found. Retrying...`);
          await sleep(1000);
          continue;
        }
        sendLog(`Pasting ${clipboardText.length} characters into element [${aiAction.elementId}]...`);
        await page.mouse.click(targetEl.x, targetEl.y);
        await sleep(200);

        // Clear existing text
        await page.keyboard.down('Control');
        await page.keyboard.press('A');
        await page.keyboard.up('Control');
        await page.keyboard.press('Backspace');

        // Paste the text using native value setter or insertText
        await page.evaluate((x, y, text) => {
          const el = document.elementFromPoint(x, y);
          if (el) {
            el.focus();
            if (el.isContentEditable) {
              document.execCommand('insertText', false, text);
            } else {
              const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
              const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
              if (nativeInputValueSetter && el instanceof HTMLInputElement) {
                nativeInputValueSetter.call(el, text);
              } else if (nativeTextAreaValueSetter && el instanceof HTMLTextAreaElement) {
                nativeTextAreaValueSetter.call(el, text);
              } else {
                el.value = text;
              }
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }, targetEl.x, targetEl.y, clipboardText);
      }

      // Settle time for dynamic loaders / transitions
      await sleep(1500);
    }

  } catch (error) {
    console.error("Agent Error:", error);
    sendLog(`Error: ${error.message}`, 'failed');
    ws.send(JSON.stringify({ type: 'error', message: error.message }));
  } finally {
    if (browser) {
      ws.off('message', onMessage);
      sendLog('Disconnecting from browser session...');
      browser.disconnect();
    }
  }
}

module.exports = { runAgent };
