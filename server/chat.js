const composioManager = require('./integrations/composioManager');

const runChat = async (task, ws, apiKey, chatId, history, userId = 'default_user') => {
  try {
    ws.send(JSON.stringify({ type: 'status', text: 'Thinking...', status: 'running' }));

    const formattedHistory = (history || [])
      .filter(msg => msg.role === 'user' || (msg.role === 'ai' && msg.type === 'completed'))
      .map(msg => ({
        role: msg.role === 'ai' ? 'assistant' : 'user',
        content: msg.text
      }));

    const isComposio = await composioManager.isComposioConfigured();
    let toolsPrompt = '';
    if (isComposio) {
      let activeTools = [];
      try {
        const userIntegrations = await composioManager.getIntegrationsForUser(userId);
        activeTools = userIntegrations.filter(i => i.is_connected);
      } catch (e) {}

      const activeList = activeTools.map(t => `- ${t.name} (${t.id}): ${t.description}`).join('\n');
      toolsPrompt = `
You have access to Composio tools.
Connected tools for this user:
${activeList || 'None connected yet. Built-in tools: Hacker News (hackernews), Weather (weather).'}

To execute a tool action, respond with:
[ACTION: TOOL_SLUG({"arg": "val"})]
Examples:
- [ACTION: HACKERNEWS_GET_TOP_STORIES({})]
- [ACTION: WEATHER_GET_CURRENT_WEATHER({"city": "San Francisco"})]
- [ACTION: GMAIL_FETCH_EMAILS({"max_results": 5})]
- [ACTION: GMAIL_SEND_EMAIL({"recipient_email": "...", "subject": "...", "body": "..."})]
- [ACTION: SLACK_CHAT_POST_MESSAGE({"channel": "general", "text": "..."})]
- [ACTION: GITHUB_CREATE_AN_ISSUE({"owner": "...", "repo": "...", "title": "..."})]

If a requested external service is not connected, politely advise the user to connect it in the Integrations panel.`;
    }

    const messages = [
      {
        role: 'system',
        content: `You are a helpful, versatile AI browser assistant equipped with real-time web capabilities and Composio tools. Answer questions clearly, accurately, and concisely.${toolsPrompt}`
      },
      ...formattedHistory,
      {
        role: 'user',
        content: task
      }
    ];

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: messages,
        temperature: 0.7,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Groq API returned status ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    let answer = data.choices[0].message.content.trim();

    // Check if the LLM invoked a Composio tool
    const actionPattern = /\[ACTION:\s*([A-Za-z0-9_-]+)(?:\.([A-Za-z0-9_-]+))?\s*\(([\s\S]*?)\)\]/g;
    let match;
    const actionMatches = [];
    while ((match = actionPattern.exec(answer)) !== null) {
      actionMatches.push({
        fullMatch: match[0],
        firstPart: match[1],
        secondPart: match[2],
        paramsStr: match[3]
      });
    }

    if (actionMatches.length > 0 && isComposio) {
      for (const item of actionMatches) {
        let toolSlug = item.firstPart;
        if (item.secondPart) {
          toolSlug = `${item.firstPart}_${item.secondPart}`.toUpperCase();
        }

        let params = {};
        try {
          params = JSON.parse(item.paramsStr || '{}');
        } catch (e) {
          params = {};
        }

        ws.send(JSON.stringify({ type: 'status', text: `Executing Composio tool: ${toolSlug}...`, status: 'running' }));
        const toolResult = await composioManager.executeTool(toolSlug, params, userId);

        if (toolResult.success && toolResult.data) {
          // Synthesize response with the live tool data
          const synthResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'openai/gpt-oss-20b',
              messages: [
                {
                  role: 'system',
                  content: `You are the AI browser assistant. The tool action ${toolSlug} returned the following data from Composio:\n${JSON.stringify(toolResult.data).slice(0, 3500)}\n\nProvide a clear, engaging, and well-structured answer to the user's request based on this data.`
                },
                { role: 'user', content: task }
              ],
              temperature: 0.5,
              max_tokens: 2000
            })
          });

          if (synthResponse.ok) {
            const synthData = await synthResponse.json();
            answer = synthData.choices[0].message.content.trim();
          } else {
            answer = answer.replace(item.fullMatch, `✅ Tool executed: ${JSON.stringify(toolResult.data).slice(0, 300)}`);
          }
        } else {
          answer = answer.replace(item.fullMatch, `⚠️ ${toolSlug}: ${toolResult.error || 'Could not complete action'}`);
        }
      }
    }

    ws.send(JSON.stringify({ type: 'completed', answer: answer }));

  } catch (error) {
    console.error("Chat Error:", error);
    ws.send(JSON.stringify({ type: 'error', message: error.message }));
  }
};

module.exports = { runChat };
