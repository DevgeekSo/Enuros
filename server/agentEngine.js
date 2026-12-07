/**
 * Agent Engine — Core agent execution engine.
 * Handles agent workflow execution, integration actions, AI processing,
 * and web scraping for scheduled/manual agent runs.
 */

const puppeteer = require('puppeteer');
const { executeAction, decrypt, getConnector } = require('./integrations/manager');
const composioManager = require('./integrations/composioManager');
const { supabaseAdmin } = require('./supabaseClient');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Get the Groq API key from env or Supabase
 */
async function getApiKey() {
  let key = process.env.GROQ_API_KEY;
  if (supabaseAdmin) {
    try {
      const { data } = await supabaseAdmin
        .from('app_secrets')
        .select('value')
        .eq('name', 'groq_api_key')
        .single();
      if (data?.value) key = data.value;
    } catch (e) {}
  }
  return key;
}

/**
 * Call Groq LLM for AI processing
 */
async function callLLM(messages, apiKey, options = {}) {
  const { 
    model = 'openai/gpt-oss-20b', 
    temperature = 0.3, 
    maxTokens = 4096, 
    jsonMode = false,
    tools = null,
    toolChoice = null,
    returnObject = false
  } = options;

  let retries = 0;
  while (retries < 5) {
    const payload = {
      model,
      messages,
      temperature,
      max_tokens: maxTokens
    };
    if (jsonMode) payload.response_format = { type: 'json_object' };
    if (tools && tools.length > 0) {
      payload.tools = tools;
      payload.tool_choice = toolChoice || 'auto';
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (response.status === 429) {
      const text = await response.text();
      if (text.includes('tokens per day') || text.includes('TPD') || text.includes('requests per day')) {
        throw new Error('Groq daily rate limit reached. Try again tomorrow.');
      }
      const match = text.match(/Please try again in ([0-9.]+)s/);
      const wait = match ? parseFloat(match[1]) : 10;
      await sleep((wait + 0.5) * 1000);
      retries++;
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      // Handle Groq tool_use_failed gracefully when model outputs a tool call
      if (response.status === 400) {
        try {
          const errData = JSON.parse(text);
          if (errData?.error?.code === 'tool_use_failed' && errData?.error?.failed_generation) {
            let failedGen = errData.error.failed_generation;
            if (typeof failedGen === 'string') {
              try { failedGen = JSON.parse(failedGen); } catch (e) {}
            }
            if (failedGen?.name) {
              const toolCalls = [{
                id: 'call_' + Date.now(),
                type: 'function',
                function: {
                  name: failedGen.name,
                  arguments: typeof failedGen.arguments === 'string' ? failedGen.arguments : JSON.stringify(failedGen.arguments || {})
                }
              }];
              if (tools || returnObject) {
                return { content: '', tool_calls: toolCalls };
              }
              return `[ACTION: ${failedGen.name}(${JSON.stringify(failedGen.arguments || {})})]`;
            }
          }
        } catch (e) {}
      }
      throw new Error(`Groq API error ${response.status}: ${text}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];
    const message = choice?.message || {};
    let content = (message.content || '').trim();
    content = content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

    if (tools || returnObject) {
      return {
        content,
        tool_calls: message.tool_calls || []
      };
    }

    return content;
  }
  throw new Error('LLM call failed after retries');
}

/**
 * Scrape a URL and return its text content
 */
async function scrapeUrl(url) {
  let browser;
  try {
    // Try connecting to existing browser first
    try {
      browser = await puppeteer.connect({ browserURL: 'http://localhost:9222', defaultViewport: null });
    } catch (e) {
      // Launch headless if no existing browser
      browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    }

    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    
    const content = await page.evaluate(() => {
      // Remove script and style elements
      const scripts = document.querySelectorAll('script, style, noscript');
      scripts.forEach(s => s.remove());
      return document.body?.innerText || '';
    });

    const title = await page.title();
    await page.close();
    
    return { title, content: content.substring(0, 50000), url };
  } catch (error) {
    return { title: '', content: `Error scraping ${url}: ${error.message}`, url };
  } finally {
    if (browser) {
      try { browser.disconnect(); } catch (e) { try { await browser.close(); } catch (e2) {} }
    }
  }
}

/**
 * Execute a single workflow step
 */
async function executeStep(step, context, apiKey) {
  const { action_type, integration_id, config } = step;
  let result = {};

  // Replace template variables in config using context
  const resolvedConfig = resolveTemplates(config, context);

  switch (action_type) {
    case 'browse':
    case 'scrape': {
      const url = resolvedConfig.url;
      if (!url) throw new Error('URL is required for browse/scrape step');
      result = await scrapeUrl(url);
      break;
    }

    case 'ai_process': {
      const input = resolvedConfig.input || context.lastOutput || '';
      const instruction = resolvedConfig.instruction || 'Summarize the following content';
      
      const response = await callLLM([
        { role: 'system', content: 'You are a helpful AI assistant. Process the content according to the instruction. Output clean, formatted text.' },
        { role: 'user', content: `Instruction: ${instruction}\n\nContent:\n${typeof input === 'string' ? input : JSON.stringify(input)}` }
      ], apiKey);
      
      result = { processed: response };
      break;
    }

    case 'composio':
    case 'tool': {
      const toolSlug = step.tool_slug || resolvedConfig.tool_slug || resolvedConfig.action;
      if (!toolSlug) throw new Error('tool_slug is required for Composio step');
      const args = resolvedConfig.arguments || resolvedConfig.params || resolvedConfig;
      const cRes = await composioManager.executeTool(toolSlug, args, context.userId || 'default_user');
      if (!cRes.success) throw new Error(cRes.error || `Composio tool ${toolSlug} failed`);
      result = cRes.data;
      break;
    }

    case 'send_email': {
      if (await composioManager.isComposioConfigured()) {
        const cRes = await composioManager.executeTool('GMAIL_SEND_EMAIL', {
          recipient_email: resolvedConfig.to,
          subject: resolvedConfig.subject,
          body: resolvedConfig.body || context.lastOutput || ''
        }, context.userId || 'default_user');
        if (cRes.success) {
          result = cRes.data;
          break;
        }
      }

      if (!integration_id || integration_id !== 'gmail') throw new Error('Gmail integration required for send_email');
      const token = context.tokens?.[integration_id];
      if (!token) throw new Error('Gmail not connected. Please connect Gmail first.');
      
      result = await executeAction('gmail', 'send_email', {
        to: resolvedConfig.to,
        subject: resolvedConfig.subject,
        body: resolvedConfig.body || context.lastOutput || ''
      }, token);
      break;
    }

    case 'post_slack': {
      if (await composioManager.isComposioConfigured()) {
        const cRes = await composioManager.executeTool('SLACK_CHAT_POST_MESSAGE', {
          channel: resolvedConfig.channel,
          text: resolvedConfig.text || context.lastOutput || ''
        }, context.userId || 'default_user');
        if (cRes.success) {
          result = cRes.data;
          break;
        }
      }

      if (!integration_id || integration_id !== 'slack') throw new Error('Slack integration required');
      const token = context.tokens?.[integration_id];
      if (!token) throw new Error('Slack not connected. Please connect Slack first.');
      
      result = await executeAction('slack', 'send_message', {
        channel: resolvedConfig.channel,
        text: resolvedConfig.text || context.lastOutput || ''
      }, token);
      break;
    }

    case 'post_discord': {
      if (!integration_id || integration_id !== 'discord') throw new Error('Discord integration required');
      const token = context.tokens?.[integration_id];
      if (!token) throw new Error('Discord not connected.');
      
      result = await executeAction('discord', 'send_message', {
        channel_id: resolvedConfig.channel_id,
        content: resolvedConfig.content || context.lastOutput || ''
      }, token);
      break;
    }

    case 'github_action': {
      const ghAction = resolvedConfig.action || 'list_repos';
      if (await composioManager.isComposioConfigured()) {
        const cRes = await composioManager.executeTool(ghAction, resolvedConfig, context.userId || 'default_user');
        if (cRes.success) {
          result = cRes.data;
          break;
        }
      }

      if (!integration_id || integration_id !== 'github') throw new Error('GitHub integration required');
      const token = context.tokens?.[integration_id];
      if (!token) throw new Error('GitHub not connected.');
      
      result = await executeAction('github', ghAction, resolvedConfig, token);
      break;
    }

    case 'post_tweet': {
      if (!integration_id || integration_id !== 'twitter') throw new Error('Twitter integration required');
      const token = context.tokens?.[integration_id];
      if (!token) throw new Error('Twitter not connected.');
      
      result = await executeAction('twitter', 'post_tweet', {
        text: resolvedConfig.text || context.lastOutput || ''
      }, token);
      break;
    }

    case 'search_twitter': {
      if (!integration_id || integration_id !== 'twitter') throw new Error('Twitter integration required');
      const token = context.tokens?.[integration_id];
      if (!token) throw new Error('Twitter not connected.');
      
      result = await executeAction('twitter', 'search_tweets', {
        query: resolvedConfig.query,
        count: resolvedConfig.count || 10
      }, token);
      break;
    }

    case 'wait': {
      const seconds = resolvedConfig.seconds || 3;
      await sleep(seconds * 1000);
      result = { waited: seconds };
      break;
    }

    case 'condition': {
      const conditionInput = context.lastOutput || '';
      const conditionCheck = resolvedConfig.condition || '';
      
      const evaluation = await callLLM([
        { role: 'system', content: 'Evaluate the condition. Respond with JSON: { "result": true/false, "reason": "..." }' },
        { role: 'user', content: `Condition: "${conditionCheck}"\n\nData: ${typeof conditionInput === 'string' ? conditionInput : JSON.stringify(conditionInput)}` }
      ], apiKey, { jsonMode: true });
      
      try {
        result = JSON.parse(evaluation);
      } catch (e) {
        result = { result: true, reason: 'Could not evaluate condition, proceeding' };
      }
      
      // If condition is false, skip remaining steps
      if (!result.result) {
        context.skipRemaining = true;
      }
      break;
    }

    default:
      throw new Error(`Unknown action type: ${action_type}`);
  }

  return result;
}

/**
 * Replace {{variable}} templates in config with context values
 */
function resolveTemplates(config, context) {
  const resolved = {};
  for (const [key, value] of Object.entries(config || {})) {
    if (typeof value === 'string') {
      resolved[key] = value.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
        if (varName === 'lastOutput') {
          return typeof context.lastOutput === 'string' ? context.lastOutput : JSON.stringify(context.lastOutput || '');
        }
        if (varName === 'previousStep') {
          return typeof context.previousStepResult === 'string' ? context.previousStepResult : JSON.stringify(context.previousStepResult || '');
        }
        return context[varName] || match;
      });
    } else {
      resolved[key] = value;
    }
  }
  return resolved;
}

/**
 * Run an agent's complete workflow
 * @param {Object} agent - Agent config from database
 * @param {string} userId - User ID
 * @param {string} trigger - 'manual', 'scheduled', 'chat'
 * @param {function} onProgress - Progress callback (step, status, result)
 * @returns {Object} Execution result
 */
async function runAgentWorkflow(agent, userId, trigger = 'manual', onProgress = null) {
  const apiKey = await getApiKey();
  if (!apiKey) throw new Error('API key not configured');

  // Fetch workflow steps
  let steps = [];
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('agent_workflows')
      .select('*')
      .eq('agent_id', agent.id)
      .order('step_order', { ascending: true });
    
    if (error) throw error;
    steps = data || [];
  }

  // Fetch user's integration tokens
  let tokens = {};
  if (supabaseAdmin && agent.integration_ids?.length > 0) {
    const { data } = await supabaseAdmin
      .from('user_integrations')
      .select('integration_id, access_token')
      .eq('user_id', userId)
      .eq('status', 'connected')
      .in('integration_id', agent.integration_ids);
    
    if (data) {
      data.forEach(d => { tokens[d.integration_id] = d.access_token; });
    }
  }

  // Create execution log
  let logId = null;
  if (supabaseAdmin) {
    const { data: logData } = await supabaseAdmin
      .from('agent_execution_logs')
      .insert({
        agent_id: agent.id,
        user_id: userId,
        trigger,
        status: 'running',
        total_steps: steps.length,
        started_at: new Date().toISOString()
      })
      .select('id')
      .single();
    logId = logData?.id;
  }

  const context = {
    agentName: agent.name,
    agentPrompt: agent.system_prompt,
    userId: userId || 'default_user',
    tokens,
    lastOutput: '',
    previousStepResult: null,
    stepResults: [],
    skipRemaining: false
  };

  const startTime = Date.now();
  let stepsCompleted = 0;
  let finalOutput = {};
  let errorMsg = null;

  try {
    // If no workflow steps, run as a pure chat/AI agent
    if (steps.length === 0) {
      const response = await callLLM([
        { role: 'system', content: agent.system_prompt },
        { role: 'user', content: `Execute your task now. Current time: ${new Date().toISOString()}` }
      ], apiKey);

      finalOutput = { response };
      context.lastOutput = response;
      stepsCompleted = 1;
    } else {
      // Execute each workflow step
      for (const step of steps) {
        if (context.skipRemaining) {
          if (onProgress) onProgress(step.step_order, 'skipped', { reason: 'Condition not met' });
          continue;
        }

        if (onProgress) onProgress(step.step_order, 'running', { description: step.description || step.action_type });

        try {
          const result = await executeStep(step, context, apiKey);
          
          context.previousStepResult = result;
          // Update lastOutput with the most useful output from this step
          if (result.processed) context.lastOutput = result.processed;
          else if (result.content) context.lastOutput = result.content;
          else if (result.tweets) context.lastOutput = JSON.stringify(result.tweets);
          else if (result.emails) context.lastOutput = JSON.stringify(result.emails);
          else context.lastOutput = JSON.stringify(result);
          
          context.stepResults.push({ step: step.step_order, action: step.action_type, result });
          stepsCompleted++;

          if (onProgress) onProgress(step.step_order, 'completed', result);
        } catch (stepError) {
          if (onProgress) onProgress(step.step_order, 'error', { error: stepError.message });
          context.stepResults.push({ step: step.step_order, action: step.action_type, error: stepError.message });
          // Continue to next step on error (don't abort entire workflow)
        }
      }

      finalOutput = {
        steps: context.stepResults,
        finalOutput: context.lastOutput
      };
    }

    // Update execution log as completed
    if (supabaseAdmin && logId) {
      await supabaseAdmin
        .from('agent_execution_logs')
        .update({
          status: 'completed',
          steps_completed: stepsCompleted,
          output: finalOutput,
          completed_at: new Date().toISOString(),
          duration_ms: Date.now() - startTime
        })
        .eq('id', logId);
    }

    // Update agent's last_run_at and run_count
    if (supabaseAdmin) {
      await supabaseAdmin
        .from('agents')
        .update({
          last_run_at: new Date().toISOString(),
          run_count: (agent.run_count || 0) + 1,
          updated_at: new Date().toISOString()
        })
        .eq('id', agent.id);
    }

    return { success: true, logId, output: finalOutput };
  } catch (error) {
    errorMsg = error.message;
    
    if (supabaseAdmin && logId) {
      await supabaseAdmin
        .from('agent_execution_logs')
        .update({
          status: 'failed',
          steps_completed: stepsCompleted,
          error_message: errorMsg,
          completed_at: new Date().toISOString(),
          duration_ms: Date.now() - startTime
        })
        .eq('id', logId);
    }

    throw error;
  }
}

/**
 * Run an agent chat interaction
 * The agent uses its system prompt and can invoke integrations during conversation.
 */
/**
 * Run an agent chat interaction
 * The agent uses its system prompt and can invoke Composio tools and integrations.
 */
async function chatWithAgent(agent, userId = 'default_user', userMessage, chatHistory = []) {
  const apiKey = await getApiKey();
  if (!apiKey) throw new Error('API key not configured');

  // Fetch all user integrations with connection statuses from Composio
  let allIntegrations = [];
  try {
    allIntegrations = await composioManager.getIntegrationsForUser(userId);
  } catch (e) {
    allIntegrations = composioManager.getAppCatalog().map(a => ({ ...a, is_connected: false }));
  }

  // Active connected apps for this user
  const connectedApps = allIntegrations.filter(i => i.is_connected);
  const connectedAppIds = connectedApps.map(i => i.id.toLowerCase());

  // Check agent's allowed integrations (if specified, otherwise all connected)
  const agentAllowedIds = (agent.integration_ids && agent.integration_ids.length > 0)
    ? agent.integration_ids.map(id => id.toLowerCase())
    : connectedAppIds;

  // Integrations available to this agent that are connected
  const activeAgentIntegrations = connectedApps.filter(app => agentAllowedIds.includes(app.id.toLowerCase()));

  // Detect which toolkits user's message might need
  const detectedNeededApps = composioManager.detectNeeds(userMessage);
  const missingConnectedApps = detectedNeededApps.filter(appId => !connectedAppIds.includes(appId));

  // Build description of connected and usable tools
  let toolsDescription = '';
  if (activeAgentIntegrations.length > 0) {
    toolsDescription = activeAgentIntegrations.map(app => {
      const actionsList = (app.popularActions || []).map(a => `    * ${a}`).join('\n');
      return `- **${app.name}** (${app.id}): Connected as ${app.account_info?.name || app.account_info?.email || 'Active'}\n  Popular Actions:\n${actionsList}`;
    }).join('\n\n');
  } else {
    toolsDescription = 'No external personal accounts currently connected by this user.';
  }

  // Add information about public/built-in tools
  const publicToolsInfo = `
- **Hacker News** (hackernews): Fetch top tech stories and discussions.
  Popular Actions: HACKERNEWS_GET_TOP_STORIES
- **Weather** (weather): Get current weather forecasts and conditions.
  Popular Actions: WEATHER_GET_CURRENT_WEATHER
`;

  // Missing apps guidance for the agent context
  let missingWarning = '';
  if (missingConnectedApps.length > 0) {
    const missingNames = missingConnectedApps.map(id => {
      const found = allIntegrations.find(i => i.id.toLowerCase() === id);
      return found ? found.name : id;
    }).join(', ');
    missingWarning = `\nNOTE: The user's request appears to relate to [${missingNames}], but this service is NOT yet connected. If the user wants you to perform an action on ${missingNames}, inform them politely that they can connect it directly in the Integrations tab.`;
  }

  // Build native tools schema for Groq function calling based on connected apps
  const agentTools = [];

  if (agentAllowedIds.includes('youtube') || connectedAppIds.includes('youtube')) {
    agentTools.push({
      type: 'function',
      function: {
        name: 'YOUTUBE_SEARCH_YOU_TUBE',
        description: 'Search YouTube for videos, playlists, or channels. Call this when the user asks for videos, channels, educational tutorials, or topic searches on YouTube.',
        parameters: {
          type: 'object',
          properties: {
            q: { type: 'string', description: 'Search keywords, topic, or channel name (e.g. "adda247", "math revision")' },
            type: { type: 'string', description: 'Resource type to search for: video, channel, playlist. Defaults to "video"', enum: ['video', 'channel', 'playlist'] },
            maxResults: { type: 'number', description: 'Number of video results to return (1 to 20)' }
          },
          required: ['q']
        }
      }
    });
  }

  if (agentAllowedIds.includes('gmail') || connectedAppIds.includes('gmail')) {
    agentTools.push(
      {
        type: 'function',
        function: {
          name: 'GMAIL_FETCH_EMAILS',
          description: 'Fetch and read recent emails from user inbox',
          parameters: {
            type: 'object',
            properties: {
              max_results: { type: 'number', description: 'Number of emails to fetch' },
              query: { type: 'string', description: 'Search query for filtering emails' }
            }
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'GMAIL_SEND_EMAIL',
          description: 'Send an email via Gmail',
          parameters: {
            type: 'object',
            properties: {
              recipient_email: { type: 'string', description: 'Recipient email address' },
              subject: { type: 'string', description: 'Subject line' },
              body: { type: 'string', description: 'Email body text' }
            },
            required: ['recipient_email', 'subject', 'body']
          }
        }
      }
    );
  }

  if (agentAllowedIds.includes('slack') || connectedAppIds.includes('slack')) {
    agentTools.push({
      type: 'function',
      function: {
        name: 'SLACK_CHAT_POST_MESSAGE',
        description: 'Post a message to a Slack channel',
        parameters: {
          type: 'object',
          properties: {
            channel: { type: 'string', description: 'Channel name or ID' },
            text: { type: 'string', description: 'Message to post' }
          },
          required: ['channel', 'text']
        }
      }
    });
  }

  if (agentAllowedIds.includes('github') || connectedAppIds.includes('github')) {
    agentTools.push({
      type: 'function',
      function: {
        name: 'GITHUB_CREATE_AN_ISSUE',
        description: 'Create an issue in a GitHub repository',
        parameters: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            title: { type: 'string', description: 'Issue title' },
            body: { type: 'string', description: 'Issue description' }
          },
          required: ['owner', 'repo', 'title']
        }
      }
    });
  }

  // Public tools
  agentTools.push(
    {
      type: 'function',
      function: {
        name: 'HACKERNEWS_GET_TOP_STORIES',
        description: 'Fetch top tech news stories from Hacker News',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'WEATHER_GET_CURRENT_WEATHER',
        description: 'Get current weather conditions for a city',
        parameters: {
          type: 'object',
          properties: {
            city: { type: 'string', description: 'City name' }
          },
          required: ['city']
        }
      }
    }
  );

  const systemPrompt = `${agent.system_prompt}

You are "${agent.name}", an intelligent AI assistant equipped with live tool integration.
Current time: ${new Date().toISOString()}.

Connected Tools for this User:
${toolsDescription}

Public / Built-in Tools:
${publicToolsInfo}
${missingWarning}

TOOL USAGE INSTRUCTIONS:
You have native function tools available. When the user asks you to perform an action (e.g. search YouTube, fetch emails, check weather), invoke the appropriate tool.
If calling via text action tags, you may use: [ACTION: TOOL_SLUG({"param1": "value1"})]
Example: [ACTION: YOUTUBE_SEARCH_YOU_TUBE({"q": "topic name"})]
If no tool is required, converse naturally, concisely, and helpfully.`;

  // Filter out any system error messages from previous turns to avoid Groq validation errors
  const cleanHistory = chatHistory
    .filter(msg => msg && msg.role !== 'system')
    .map(msg => ({
      role: msg.role === 'agent' ? 'assistant' : msg.role,
      content: String(msg.content || '')
    }));

  const messages = [
    { role: 'system', content: systemPrompt },
    ...cleanHistory,
    { role: 'user', content: userMessage }
  ];

  let llmResult;
  try {
    llmResult = await callLLM(messages, apiKey, { 
      temperature: 0.7,
      tools: agentTools.length > 0 ? agentTools : null,
      toolChoice: 'auto',
      returnObject: true
    });
  } catch (llmErr) {
    console.warn('[AgentEngine] First LLM pass error:', llmErr.message);
    // Fallback without tools if tools caused unexpected issue
    llmResult = await callLLM(messages, apiKey, { temperature: 0.7, returnObject: true });
  }

  let response = typeof llmResult === 'string' ? llmResult : (llmResult?.content || '');
  const toolCalls = Array.isArray(llmResult?.tool_calls) ? llmResult.tool_calls : [];
  const actionResults = [];

  // 1. Execute native tool calls
  for (const tc of toolCalls) {
    const rawToolName = tc.function?.name || tc.name;
    let params = {};
    try {
      params = typeof tc.function?.arguments === 'string' 
        ? JSON.parse(tc.function.arguments) 
        : (tc.function?.arguments || {});
    } catch (e) {
      params = {};
    }

    try {
      console.log(`[AgentEngine] Executing native tool call ${rawToolName} with params:`, params);
      const execResult = await composioManager.executeTool(rawToolName, params, userId);

      actionResults.push({
        tool: rawToolName,
        integration: rawToolName.split('_')[0].toLowerCase(),
        action: rawToolName,
        params,
        result: execResult.data,
        error: execResult.error,
        success: execResult.success
      });
    } catch (toolErr) {
      actionResults.push({
        tool: rawToolName,
        integration: rawToolName.split('_')[0].toLowerCase(),
        action: rawToolName,
        params,
        error: toolErr.message,
        success: false
      });
    }
  }

  // 2. Also check if text response contains regex action requests
  const actionPattern = /\[ACTION:\s*([A-Za-z0-9_-]+)(?:\.([A-Za-z0-9_-]+))?\s*\(([\s\S]*?)\)\]/g;
  let match;
  const actionMatches = [];

  while ((match = actionPattern.exec(response)) !== null) {
    actionMatches.push({
      fullMatch: match[0],
      firstPart: match[1],
      secondPart: match[2],
      paramsStr: match[3]
    });
  }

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

    try {
      console.log(`[AgentEngine] Executing text tag tool ${toolSlug}...`);
      const execResult = await composioManager.executeTool(toolSlug, params, userId);
      
      if (execResult.success) {
        actionResults.push({
          tool: toolSlug,
          integration: toolSlug.split('_')[0].toLowerCase(),
          action: toolSlug,
          params,
          result: execResult.data,
          success: true
        });
        response = response.replace(item.fullMatch, `✅ Executed ${toolSlug}`);
      } else {
        actionResults.push({
          tool: toolSlug,
          integration: toolSlug.split('_')[0].toLowerCase(),
          action: toolSlug,
          params,
          error: execResult.error || 'Execution failed',
          success: false
        });
        response = response.replace(item.fullMatch, `⚠️ ${toolSlug}: ${execResult.error || 'Action failed'}`);
      }
    } catch (actionError) {
      actionResults.push({
        tool: toolSlug,
        integration: toolSlug.split('_')[0].toLowerCase(),
        action: toolSlug,
        params,
        error: actionError.message,
        success: false
      });
      response = response.replace(item.fullMatch, `❌ ${toolSlug} failed: ${actionError.message}`);
    }
  }

  // 3. If actions succeeded with real data, synthesize a comprehensive, beautifully formatted answer
  if (actionResults.some(a => a.success && a.result)) {
    try {
      const successfulData = actionResults
        .filter(a => a.success && a.result)
        .map(a => {
          // Format YouTube data specifically for optimal presentation
          if (a.tool.toUpperCase().includes('YOUTUBE') && a.result?.items) {
            const vids = a.result.items.map((item, idx) => ({
              rank: idx + 1,
              title: item.snippet?.title || 'Video',
              channel: item.snippet?.channelTitle || 'YouTube Channel',
              publishedAt: item.snippet?.publishedAt || '',
              description: item.snippet?.description || '',
              videoId: item.id?.videoId || item.id,
              url: (item.id?.videoId || item.id) ? `https://www.youtube.com/watch?v=${item.id?.videoId || item.id}` : null
            }));
            return `YouTube Search Results for query "${a.params?.q || userMessage}":\n${JSON.stringify(vids, null, 2)}`;
          }
          return `Tool ${a.tool} output:\n${JSON.stringify(a.result).slice(0, 3500)}`;
        })
        .join('\n\n');

      const synthesisPrompt = [
        {
          role: 'system',
          content: `You are "${agent.name}", the user's dedicated personal AI agent.
System role / persona: "${agent.system_prompt}".

The tool actions you called have succeeded and returned live data from Composio:
${successfulData}

INSTRUCTIONS FOR PRESENTATION:
1. Deliver a clear, helpful, and beautifully structured answer directly answering the user's request.
2. For YouTube videos: list the video titles clearly, the channel name, upload date, a 1-sentence recap, and direct clickable links in markdown format: [Watch on YouTube](https://www.youtube.com/watch?v=VIDEO_ID).
3. If acting as a teacher or curator, give actionable takeaways and recommendations on which video to start with.
4. Keep the tone warm, professional, and engaging.`
        },
        ...cleanHistory.slice(-4),
        { role: 'user', content: userMessage }
      ];

      const synthesized = await callLLM(synthesisPrompt, apiKey, { temperature: 0.5, returnObject: false });
      if (synthesized && synthesized.trim().length > 0) {
        response = synthesized;
      }
    } catch (synthErr) {
      console.warn('[AgentEngine] Synthesis pass fallback:', synthErr.message);
    }
  } else if (!response || response.trim().length === 0) {
    if (actionResults.length > 0) {
      const errMsgs = actionResults.map(a => `${a.tool}: ${a.error || 'Failed'}`).join(', ');
      response = `I encountered an issue executing the tool action (${errMsgs}). Please ensure your account is connected in the Integrations tab.`;
    } else {
      response = `I'm ready to help! You can ask me to search YouTube, check recent videos, or perform tasks with your connected tools.`;
    }
  }

  // Save messages to database / local store
  if (supabaseAdmin) {
    try {
      await supabaseAdmin.from('agent_messages').insert([
        { agent_id: agent.id, user_id: userId, role: 'user', content: userMessage },
        { agent_id: agent.id, user_id: userId, role: 'agent', content: response, metadata: { actions: actionResults } }
      ]);
    } catch (dbErr) {
      console.warn('[AgentEngine] Failed to save message to Supabase:', dbErr.message);
    }
  }

  return {
    response,
    actions: actionResults,
    metadata: { model: agent.model, timestamp: new Date().toISOString() }
  };
}

/**
 * Detect which integrations a user prompt might need
 */
async function detectIntegrationNeeds(prompt) {
  return composioManager.detectNeeds(prompt);
}

module.exports = { runAgentWorkflow, chatWithAgent, detectIntegrationNeeds, callLLM, scrapeUrl };

