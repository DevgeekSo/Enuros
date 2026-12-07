/**
 * Composio Manager — Central integration and tool execution engine.
 * Powered by @composio/core (Composio v3.1).
 * 
 * Provides unified OAuth authentication, 250+ connected apps,
 * Tool Router sessions, tool discovery, and tool execution for AI agents.
 */

const fs = require('fs');
const path = require('path');
const { Composio } = require('@composio/core');
const { supabaseAdmin } = require('../supabaseClient');

const COMPOSIO_BASE_URL = process.env.COMPOSIO_BASE_URL || 'https://backend.composio.dev';
const TOOLKITS_CACHE_FILE = path.join(__dirname, '..', 'data', 'composio_toolkits_cache.json');

// In-memory cache for API key and Composio client instance
let inMemoryApiKey = process.env.COMPOSIO_API_KEY || null;
let cachedComposioClient = null;
let cachedClientApiKey = null;

// User ToolRouter session cache: userId -> { session, sessionId, toolkits, createdAt }
const userSessions = new Map();

// Curated catalog of top Composio-supported apps with categories and icons
const COMPOSIO_APP_CATALOG = [
  // Productivity & Workspace
  {
    id: 'gmail',
    name: 'Gmail',
    icon: '✉️',
    category: 'productivity',
    description: 'Send, read, and search emails, manage drafts and threads',
    featured: true,
    popularActions: ['GMAIL_SEND_EMAIL', 'GMAIL_FETCH_EMAILS', 'GMAIL_CREATE_EMAIL_DRAFT', 'GMAIL_LIST_THREADS']
  },
  {
    id: 'googlecalendar',
    name: 'Google Calendar',
    icon: '📅',
    category: 'productivity',
    description: 'Schedule meetings, manage agendas, check availability and events',
    featured: true,
    popularActions: ['GOOGLECALENDAR_CREATE_EVENT', 'GOOGLECALENDAR_FIND_EVENT', 'GOOGLECALENDAR_LIST_EVENTS']
  },
  {
    id: 'googlesheets',
    name: 'Google Sheets',
    icon: '📊',
    category: 'productivity',
    description: 'Read and append rows, update cells, and create spreadsheets',
    featured: true,
    popularActions: ['GOOGLESHEETS_CREATE_SPREADSHEET', 'GOOGLESHEETS_BATCH_UPDATE', 'GOOGLESHEETS_GET_SPREADSHEET_VALUES']
  },
  {
    id: 'googledrive',
    name: 'Google Drive',
    icon: '📁',
    category: 'productivity',
    description: 'Upload, search, organize and share files and documents',
    featured: false,
    popularActions: ['GOOGLEDRIVE_SEARCH_FILES', 'GOOGLEDRIVE_CREATE_FILE']
  },
  {
    id: 'googledocs',
    name: 'Google Docs',
    icon: '📄',
    category: 'productivity',
    description: 'Create, read, and edit cloud documents and collaborative notes',
    featured: false,
    popularActions: ['GOOGLEDOCS_CREATE_DOCUMENT', 'GOOGLEDOCS_GET_DOCUMENT']
  },
  {
    id: 'notion',
    name: 'Notion',
    icon: '📝',
    category: 'productivity',
    description: 'Search workspace, create pages, update databases and notes',
    featured: true,
    popularActions: ['NOTION_CREATE_PAGE', 'NOTION_SEARCH_NOTION_PAGE', 'NOTION_QUERY_DATABASE']
  },
  {
    id: 'airtable',
    name: 'Airtable',
    icon: '🗃️',
    category: 'productivity',
    description: 'Query, insert, and update structured records in relational bases',
    featured: false,
    popularActions: ['AIRTABLE_LIST_RECORDS', 'AIRTABLE_CREATE_RECORD']
  },
  {
    id: 'coda',
    name: 'Coda',
    icon: '📑',
    category: 'productivity',
    description: 'Create and query interactive documents, tables, and automations',
    featured: false,
    popularActions: ['CODA_LIST_DOCS', 'CODA_INSERT_ROW']
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    icon: '📦',
    category: 'productivity',
    description: 'Upload, download, search, and manage cloud file storage',
    featured: false,
    popularActions: ['DROPBOX_SEARCH_FILES', 'DROPBOX_UPLOAD_FILE']
  },
  {
    id: 'onedrive',
    name: 'Microsoft OneDrive',
    icon: '☁️',
    category: 'productivity',
    description: 'Manage files, folders, and documents across Microsoft 365 cloud',
    featured: false,
    popularActions: ['ONEDRIVE_SEARCH_FILES', 'ONEDRIVE_GET_ITEM']
  },
  {
    id: 'outlook',
    name: 'Microsoft Outlook',
    icon: '📧',
    category: 'productivity',
    description: 'Send and read Outlook emails, manage calendar events and contacts',
    featured: false,
    popularActions: ['OUTLOOK_SEND_MAIL', 'OUTLOOK_LIST_MESSAGES']
  },
  {
    id: 'onenote',
    name: 'Microsoft OneNote',
    icon: '📓',
    category: 'productivity',
    description: 'Create and organize digital notebooks, sections, and rich pages',
    featured: false,
    popularActions: ['ONENOTE_CREATE_PAGE', 'ONENOTE_LIST_PAGES']
  },
  {
    id: 'evernote',
    name: 'Evernote',
    icon: '🐘',
    category: 'productivity',
    description: 'Search, create, and organize personal and team notes and tags',
    featured: false,
    popularActions: ['EVERNOTE_CREATE_NOTE', 'EVERNOTE_FIND_NOTES']
  },

  // Developer & Engineering
  {
    id: 'github',
    name: 'GitHub',
    icon: '🐙',
    category: 'development',
    description: 'Create issues, review pull requests, star repositories and manage code',
    featured: true,
    popularActions: ['GITHUB_CREATE_AN_ISSUE', 'GITHUB_STAR_A_REPOSITORY_FOR_THE_AUTHENTICATED_USER', 'GITHUB_LIST_REPOSITORIES_FOR_THE_AUTHENTICATED_USER']
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    icon: '🦊',
    category: 'development',
    description: 'Manage repositories, merge requests, issues and CI/CD pipelines',
    featured: false,
    popularActions: ['GITLAB_CREATE_ISSUE', 'GITLAB_LIST_PROJECTS']
  },
  {
    id: 'linear',
    name: 'Linear',
    icon: '📐',
    category: 'development',
    description: 'Create and track software issues, sprints, and project cycles',
    featured: true,
    popularActions: ['LINEAR_CREATE_ISSUE', 'LINEAR_SEARCH_ISSUES', 'LINEAR_UPDATE_ISSUE']
  },
  {
    id: 'jira',
    name: 'Jira',
    icon: '🔷',
    category: 'development',
    description: 'Manage Agile issues, track sprint tickets, and project boards',
    featured: false,
    popularActions: ['JIRA_CREATE_ISSUE', 'JIRA_SEARCH_ISSUES']
  },
  {
    id: 'bitbucket',
    name: 'Bitbucket',
    icon: '🪣',
    category: 'development',
    description: 'Manage Git repositories, branches, pull requests, and commits',
    featured: false,
    popularActions: ['BITBUCKET_LIST_REPOSITORIES', 'BITBUCKET_CREATE_PULL_REQUEST']
  },
  {
    id: 'sentry',
    name: 'Sentry',
    icon: '🚨',
    category: 'development',
    description: 'Track application errors, crash diagnostics, and release health',
    featured: false,
    popularActions: ['SENTRY_LIST_ISSUES', 'SENTRY_GET_ISSUE']
  },
  {
    id: 'vercel',
    name: 'Vercel',
    icon: '▲',
    category: 'development',
    description: 'Inspect live deployments, domains, build logs, and project status',
    featured: false,
    popularActions: ['VERCEL_LIST_DEPLOYMENTS', 'VERCEL_GET_PROJECT']
  },
  {
    id: 'supabase',
    name: 'Supabase',
    icon: '⚡',
    category: 'development',
    description: 'Manage PostgreSQL databases, auth policies, tables, and edge functions',
    featured: false,
    popularActions: ['SUPABASE_QUERY_DATABASE', 'SUPABASE_LIST_PROJECTS']
  },
  {
    id: 'postman',
    name: 'Postman',
    icon: '🚀',
    category: 'development',
    description: 'Execute API collections, manage API environments and workspaces',
    featured: false,
    popularActions: ['POSTMAN_LIST_COLLECTIONS', 'POSTMAN_RUN_COLLECTION']
  },
  {
    id: 'datadog',
    name: 'Datadog',
    icon: '🐕',
    category: 'development',
    description: 'Query infrastructure monitors, log events, metrics, and incident alerts',
    featured: false,
    popularActions: ['DATADOG_LIST_MONITORS', 'DATADOG_QUERY_METRICS']
  },

  // Communication & Collaboration
  {
    id: 'slack',
    name: 'Slack',
    icon: '💬',
    category: 'communication',
    description: 'Post messages to channels, send direct messages, search chats',
    featured: true,
    popularActions: ['SLACK_CHAT_POST_MESSAGE', 'SLACK_CONVERSATIONS_LIST', 'SLACK_CHANNELS_LIST']
  },
  {
    id: 'discord',
    name: 'Discord',
    icon: '🎮',
    category: 'communication',
    description: 'Send channel messages, webhook announcements, and notifications',
    featured: true,
    popularActions: ['DISCORD_SEND_MESSAGE', 'DISCORD_CREATE_CHANNEL']
  },
  {
    id: 'twitter',
    name: 'Twitter / X',
    icon: '🐦',
    category: 'communication',
    description: 'Post tweets/updates, search posts, read timelines and mentions',
    featured: true,
    popularActions: ['TWITTER_CREATION_OF_A_POST', 'TWITTER_SEARCH_RECENT_TWEETS']
  },
  {
    id: 'telegram',
    name: 'Telegram',
    icon: '✈️',
    category: 'communication',
    description: 'Send Telegram bot notifications, alerts, and channel messages',
    featured: false,
    popularActions: ['TELEGRAM_SEND_MESSAGE']
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    icon: '🟢',
    category: 'communication',
    description: 'Send WhatsApp Business messages, notifications, and alerts',
    featured: false,
    popularActions: ['WHATSAPP_SEND_MESSAGE']
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    icon: '💼',
    category: 'communication',
    description: 'Publish LinkedIn articles, company updates, and search profiles',
    featured: false,
    popularActions: ['LINKEDIN_CREATE_POST', 'LINKEDIN_GET_PROFILE']
  },
  {
    id: 'zoom',
    name: 'Zoom',
    icon: '📹',
    category: 'communication',
    description: 'Schedule video meetings, manage webinars, and retrieve recordings',
    featured: false,
    popularActions: ['ZOOM_CREATE_MEETING', 'ZOOM_LIST_MEETINGS']
  },
  {
    id: 'microsoftteams',
    name: 'Microsoft Teams',
    icon: '👥',
    category: 'communication',
    description: 'Send team channel messages, start chats, and organize meetings',
    featured: false,
    popularActions: ['MSTEAMS_SEND_MESSAGE', 'MSTEAMS_LIST_CHANNELS']
  },

  // Task & Project Management
  {
    id: 'trello',
    name: 'Trello',
    icon: '📋',
    category: 'management',
    description: 'Create cards, update boards, and organize tasks into lists',
    featured: false,
    popularActions: ['TRELLO_CREATE_CARD', 'TRELLO_GET_BOARDS']
  },
  {
    id: 'clickup',
    name: 'ClickUp',
    icon: '🎯',
    category: 'management',
    description: 'Create tasks, organize spaces, track statuses and deadlines',
    featured: false,
    popularActions: ['CLICKUP_CREATE_TASK', 'CLICKUP_GET_TASKS']
  },
  {
    id: 'asana',
    name: 'Asana',
    icon: '🌸',
    category: 'management',
    description: 'Create and assign tasks, manage projects and workflows',
    featured: false,
    popularActions: ['ASANA_CREATE_TASK', 'ASANA_GET_PROJECTS']
  },
  {
    id: 'monday',
    name: 'Monday.com',
    icon: '📅',
    category: 'management',
    description: 'Update project boards, assign item owners, and automate timelines',
    featured: false,
    popularActions: ['MONDAY_CREATE_ITEM', 'MONDAY_GET_BOARDS']
  },
  {
    id: 'basecamp',
    name: 'Basecamp',
    icon: '🏕️',
    category: 'management',
    description: 'Manage project message boards, to-dos, and campfire chats',
    featured: false,
    popularActions: ['BASECAMP_CREATE_TODO', 'BASECAMP_LIST_PROJECTS']
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    icon: '🟠',
    category: 'management',
    description: 'Manage CRM contacts, companies, deals, and sales pipelines',
    featured: false,
    popularActions: ['HUBSPOT_CREATE_CONTACT', 'HUBSPOT_SEARCH_CONTACTS']
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    icon: '☁️',
    category: 'management',
    description: 'Create leads, manage opportunities, accounts, and CRM reports',
    featured: false,
    popularActions: ['SALESFORCE_CREATE_LEAD', 'SALESFORCE_SEARCH_ACCOUNTS']
  },
  {
    id: 'zendesk',
    name: 'Zendesk',
    icon: '🎧',
    category: 'management',
    description: 'Create customer support tickets, search knowledge base, update users',
    featured: false,
    popularActions: ['ZENDESK_CREATE_TICKET', 'ZENDESK_SEARCH_TICKETS']
  },
  {
    id: 'intercom',
    name: 'Intercom',
    icon: '💬',
    category: 'management',
    description: 'Send user conversation messages, manage leads and support tickets',
    featured: false,
    popularActions: ['INTERCOM_SEND_MESSAGE', 'INTERCOM_LIST_CONVERSATIONS']
  },

  // Search, AI & Web Intelligence
  {
    id: 'tavily',
    name: 'Tavily Search',
    icon: '🔍',
    category: 'search',
    description: 'Deep AI-optimized search engine built specifically for autonomous agents',
    featured: true,
    popularActions: ['TAVILY_SEARCH', 'TAVILY_EXTRACT']
  },
  {
    id: 'serpapi',
    name: 'Google Search (SerpApi)',
    icon: '🌐',
    category: 'search',
    description: 'Scrape and parse real-time Google search results, news, and maps',
    featured: false,
    popularActions: ['SERPAPI_SEARCH']
  },
  {
    id: 'firecrawl',
    name: 'Firecrawl',
    icon: '🔥',
    category: 'search',
    description: 'Turn entire websites into clean LLM-ready Markdown and structured data',
    featured: true,
    popularActions: ['FIRECRAWL_SCRAPE', 'FIRECRAWL_CRAWL']
  },
  {
    id: 'exa',
    name: 'Exa AI',
    icon: '✨',
    category: 'search',
    description: 'Neural semantic web search that searches the web using embeddings',
    featured: false,
    popularActions: ['EXA_SEARCH', 'EXA_FIND_SIMILAR']
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    icon: '🤗',
    category: 'search',
    description: 'Run ML models, query datasets, inspect spaces and inference endpoints',
    featured: false,
    popularActions: ['HUGGINGFACE_RUN_INFERENCE', 'HUGGINGFACE_SEARCH_MODELS']
  },

  // Media, Search & Info
  {
    id: 'youtube',
    name: 'YouTube',
    icon: '📺',
    category: 'media',
    description: 'Search video library, inspect video details and playlists',
    featured: true,
    popularActions: ['YOUTUBE_SEARCH_YOU_TUBE', 'YOUTUBE_LIST_CHANNEL_VIDEOS', 'YOUTUBE_GET_VIDEO_DETAILS_BATCH']
  },
  {
    id: 'spotify',
    name: 'Spotify',
    icon: '🎵',
    category: 'media',
    description: 'Search tracks, control playback, manage playlists and user library',
    featured: false,
    popularActions: ['SPOTIFY_SEARCH_ITEM', 'SPOTIFY_START_A_USERS_PLAYBACK']
  },
  {
    id: 'reddit',
    name: 'Reddit',
    icon: '🤖',
    category: 'media',
    description: 'Search subreddits, read hot discussions, and post submissions',
    featured: false,
    popularActions: ['REDDIT_SUBMIT_POST', 'REDDIT_SEARCH_POSTS']
  },
  {
    id: 'hackernews',
    name: 'Hacker News',
    icon: '📰',
    category: 'media',
    description: 'Fetch top stories, search discussions, read comments and rankings',
    featured: false,
    popularActions: ['HACKERNEWS_GET_TOP_STORIES']
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    icon: '📚',
    category: 'media',
    description: 'Search encyclopedia articles, read summaries, and look up facts',
    featured: false,
    popularActions: ['WIKIPEDIA_SEARCH', 'WIKIPEDIA_GET_SUMMARY']
  },
  {
    id: 'medium',
    name: 'Medium',
    icon: '✍️',
    category: 'media',
    description: 'Publish articles, search publications, and manage writer profiles',
    featured: false,
    popularActions: ['MEDIUM_CREATE_POST', 'MEDIUM_GET_USER']
  },
  {
    id: 'weather',
    name: 'Weather',
    icon: '☀️',
    category: 'media',
    description: 'Get real-time weather forecasts, conditions, and temperature data',
    featured: false,
    popularActions: ['WEATHER_GET_CURRENT_WEATHER']
  },

  // Finance & E-Commerce
  {
    id: 'stripe',
    name: 'Stripe',
    icon: '💳',
    category: 'finance',
    description: 'Create payment links, invoices, inspect customer charges and payouts',
    featured: true,
    popularActions: ['STRIPE_CREATE_PAYMENT_LINK', 'STRIPE_LIST_CHARGES']
  },
  {
    id: 'shopify',
    name: 'Shopify',
    icon: '🛍️',
    category: 'finance',
    description: 'Manage store products, fulfill customer orders, and inspect inventory',
    featured: false,
    popularActions: ['SHOPIFY_LIST_ORDERS', 'SHOPIFY_GET_PRODUCT']
  },
  {
    id: 'paypal',
    name: 'PayPal',
    icon: '💰',
    category: 'finance',
    description: 'Send invoices, create payment orders, and track dispute resolution',
    featured: false,
    popularActions: ['PAYPAL_CREATE_INVOICE', 'PAYPAL_LIST_TRANSACTIONS']
  },
  {
    id: 'quickbooks',
    name: 'QuickBooks',
    icon: '🧾',
    category: 'finance',
    description: 'Track accounting expenses, create estimates, and manage bookkeeping',
    featured: false,
    popularActions: ['QUICKBOOKS_CREATE_INVOICE', 'QUICKBOOKS_LIST_CUSTOMERS']
  }
];

/**
 * Get the Composio API key from environment, memory, or Supabase
 */
async function getComposioApiKey() {
  if (inMemoryApiKey) return inMemoryApiKey;
  if (process.env.COMPOSIO_API_KEY) {
    inMemoryApiKey = process.env.COMPOSIO_API_KEY;
    return inMemoryApiKey;
  }

  if (supabaseAdmin) {
    try {
      const { data } = await supabaseAdmin
        .from('app_secrets')
        .select('value')
        .eq('name', 'composio_api_key')
        .single();
      if (data?.value) {
        inMemoryApiKey = data.value;
        return inMemoryApiKey;
      }
    } catch (e) {
      // Ignore database read errors
    }
  }

  return null;
}

/**
 * Synchronous getter for current cached/env API key
 */
function getComposioApiKeySync() {
  return inMemoryApiKey || process.env.COMPOSIO_API_KEY || null;
}

/**
 * Save or update the Composio API key
 */
async function setComposioApiKey(apiKey) {
  inMemoryApiKey = apiKey;
  cachedComposioClient = null;
  cachedClientApiKey = null;
  userSessions.clear();

  if (supabaseAdmin && apiKey) {
    try {
      await supabaseAdmin
        .from('app_secrets')
        .upsert({
          name: 'composio_api_key',
          value: apiKey,
          updated_at: new Date().toISOString()
        }, { onConflict: 'name' });
    } catch (e) {
      console.warn('[Composio] Could not persist API key to Supabase:', e.message);
    }
  }

  return true;
}

/**
 * Check if Composio is configured
 */
async function isComposioConfigured() {
  const key = await getComposioApiKey();
  return Boolean(key && key.trim().length > 0);
}

/**
 * Get or initialize Composio SDK instance
 */
async function getComposioClient() {
  const apiKey = await getComposioApiKey();
  if (!apiKey) return null;

  if (!cachedComposioClient || cachedClientApiKey !== apiKey) {
    try {
      cachedComposioClient = new Composio({ apiKey });
      cachedClientApiKey = apiKey;
    } catch (e) {
      console.error('[Composio] Failed to initialize Composio client:', e.message);
      return null;
    }
  }
  return cachedComposioClient;
}

/**
 * Direct HTTP fetch helper to Composio REST API v3.1
 */
async function composioFetch(path, options = {}) {
  const apiKey = await getComposioApiKey();
  if (!apiKey) {
    throw new Error('Composio API key is not configured');
  }

  const url = `${COMPOSIO_BASE_URL}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    // Non-JSON response
  }

  if (!response.ok) {
    const errorMsg = json?.error?.message || json?.message || `Composio HTTP ${response.status}: ${text.slice(0, 300)}`;
    throw new Error(errorMsg);
  }

  return json;
}

/**
 * Get or create a Tool Router session for a user
 */
async function getUserToolRouterSession(userId = 'default_user', toolkits = []) {
  const composio = await getComposioClient();
  if (!composio) {
    throw new Error('Composio client not initialized');
  }

  const cacheKey = `${userId}:${(toolkits || []).sort().join(',')}`;
  const existing = userSessions.get(cacheKey);
  if (existing && Date.now() - existing.createdAt < 30 * 60 * 1000) {
    return existing.session;
  }

  const activeToolkits = toolkits && toolkits.length > 0
    ? toolkits.map(t => t.toLowerCase())
    : ['gmail', 'googlecalendar', 'slack', 'github', 'notion', 'googlesheets'];

  const session = await composio.create(userId, {
    toolkits: { enable: activeToolkits },
    manageConnections: true
  });

  userSessions.set(cacheKey, {
    session,
    sessionId: session.sessionId,
    toolkits: activeToolkits,
    createdAt: Date.now()
  });

  return session;
}

function normalizeCategory(rawCat = '') {
  const c = String(rawCat).toLowerCase();
  if (c.includes('develop') || c.includes('code') || c.includes('git') || c.includes('cloud') || c.includes('database')) return 'development';
  if (c.includes('ai') || c.includes('artificial') || c.includes('scrap') || c.includes('model') || c.includes('search')) return 'search';
  if (c.includes('email') || c.includes('chat') || c.includes('social') || c.includes('messaging') || c.includes('call')) return 'communication';
  if (c.includes('doc') || c.includes('spreadsheet') || c.includes('note') || c.includes('schedul') || c.includes('file')) return 'productivity';
  if (c.includes('project') || c.includes('task') || c.includes('board') || c.includes('agile')) return 'management';
  if (c.includes('crm') || c.includes('sales') || c.includes('support') || c.includes('market')) return 'crm';
  if (c.includes('pay') || c.includes('commerce') || c.includes('finance') || c.includes('bill')) return 'finance';
  if (c.includes('media') || c.includes('music') || c.includes('video') || c.includes('news')) return 'media';
  return 'other';
}

/**
 * Get the full app catalog with metadata (includes 1,000+ Composio tools)
 */
function getAppCatalog() {
  const catalogMap = new Map();

  // 1. First add curated list with top ranks and descriptions
  COMPOSIO_APP_CATALOG.forEach(app => {
    catalogMap.set(app.id.toLowerCase(), {
      ...app,
      auth_type: 'composio_oauth',
      provider: 'composio',
      logo: app.logo || `https://logos.composio.dev/api/${app.id}`
    });
  });

  // 2. Load cached/live toolkits from Composio API
  try {
    if (fs.existsSync(TOOLKITS_CACHE_FILE)) {
      const toolkits = JSON.parse(fs.readFileSync(TOOLKITS_CACHE_FILE, 'utf-8'));
      if (Array.isArray(toolkits)) {
        toolkits.forEach(t => {
          const id = (t.id || t.slug || '').toLowerCase();
          if (!id) return;
          if (catalogMap.has(id)) {
            const item = catalogMap.get(id);
            if (!item.toolsCount && t.toolsCount) item.toolsCount = t.toolsCount;
            if (!item.logo && t.logo) item.logo = t.logo;
          } else {
            catalogMap.set(id, {
              id,
              name: t.name || id,
              description: t.description || `Integrate ${t.name || id} with autonomous AI agents`,
              category: normalizeCategory(t.category || ''),
              logo: t.logo || `https://logos.composio.dev/api/${id}`,
              toolsCount: t.toolsCount || 0,
              featured: false,
              auth_type: 'composio_oauth',
              provider: 'composio'
            });
          }
        });
      }
    }
  } catch (e) {
    console.warn('[Composio] Could not load toolkits cache file:', e.message);
  }

  return Array.from(catalogMap.values());
}

/**
 * Helper to extract email or display name from connected account
 */
function getAccountEmail(account) {
  return (
    account.userEmail ||
    account.email ||
    account.params?.email ||
    account.params?.displayName ||
    account.params?.user?.email ||
    account.data?.email ||
    account.data?.displayName ||
    account.extra?.email ||
    null
  );
}

function getAccountLabel(account) {
  const email = getAccountEmail(account);
  return (
    account.label ||
    account.wordId ||
    account.alias ||
    account.params?.user?.name ||
    account.params?.username ||
    account.params?.displayName ||
    email ||
    account.id ||
    null
  );
}

/**
 * Get all available integrations with user's connection status
 */
async function getIntegrationsForUser(userId = 'default_user') {
  const catalog = getAppCatalog();
  const configured = await isComposioConfigured();

  if (!configured) {
    return catalog.map(app => ({
      ...app,
      is_connected: false,
      account_info: null,
      connected_at: null,
      composio_configured: false
    }));
  }

  // Fetch live connected accounts from Composio
  let activeAccounts = [];
  try {
    const composio = await getComposioClient();
    if (composio) {
      const res = await composio.connectedAccounts.list({
        userIds: [userId]
      });
      activeAccounts = res?.items || [];
    }
  } catch (e) {
    console.warn('[Composio] Could not fetch connected accounts from Composio:', e.message);
  }

  // Also check local/Supabase database connections as backup
  let dbConnections = [];
  if (supabaseAdmin) {
    try {
      const { data } = await supabaseAdmin
        .from('user_integrations')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'connected');
      if (data) dbConnections = data;
    } catch (e) {}
  }

  return catalog.map(app => {
    const appId = app.id.toLowerCase();
    
    // Check if Composio has an active connected account matching this toolkit
    const matchingAccount = activeAccounts.find(acc => {
      const toolkitSlug = (acc.toolkit?.slug || acc.appName || '').toLowerCase();
      const status = (acc.status || '').toUpperCase();
      const isActive = status === 'ACTIVE' || status === 'CONNECTED';
      return isActive && (toolkitSlug === appId || toolkitSlug.includes(appId) || appId.includes(toolkitSlug));
    });

    // Check DB connection
    const dbConn = dbConnections.find(c => c.integration_id?.toLowerCase() === appId);

    const isConnected = Boolean(matchingAccount || (dbConn && dbConn.status === 'connected'));

    const accountInfo = matchingAccount
      ? {
          email: getAccountEmail(matchingAccount),
          name: getAccountLabel(matchingAccount),
          account_id: matchingAccount.id,
          status: matchingAccount.status
        }
      : dbConn?.account_info || null;

    return {
      ...app,
      is_connected: isConnected,
      account_info: accountInfo,
      connected_at: matchingAccount?.createdAt || dbConn?.connected_at || null,
      connection_id: matchingAccount?.id || dbConn?.id || null,
      composio_configured: true
    };
  });
}

/**
 * Initiate an OAuth connection for a user with Composio
 * @param {string} userId - User identifier
 * @param {string} appName - e.g. 'github', 'slack', 'gmail'
 * @param {string} redirectUri - Optional callback URI
 */
async function initiateAppConnection(userId = 'default_user', appName, redirectUri) {
  const configured = await isComposioConfigured();
  if (!configured) {
    throw new Error('Composio API key is not configured. Please add your COMPOSIO_API_KEY in settings.');
  }

  const composio = await getComposioClient();
  if (!composio) {
    throw new Error('Could not initialize Composio client. Check your API key.');
  }

  const normalizedApp = appName.toLowerCase();
  const callbackUrl = redirectUri || 'http://localhost:5000/auth/composio/callback';

  console.log(`[Composio] Initiating connection for app "${normalizedApp}" user "${userId}"...`);

  // Create a session for this user and toolkit
  const session = await composio.create(userId, {
    toolkits: { enable: [normalizedApp] },
    manageConnections: true
  });

  // Call session.authorize to get the Composio managed connect URL
  const authResponse = await session.authorize(normalizedApp, { callbackUrl });

  const redirectUrl = authResponse.redirectUrl || authResponse.url || '';
  const connectionId = authResponse.id || authResponse.connectedAccountId || null;

  // Persist pending connection in Supabase if available
  if (supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('user_integrations')
        .upsert({
          user_id: userId,
          integration_id: normalizedApp,
          status: 'pending',
          account_info: { connection_id: connectionId },
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,integration_id' });
    } catch (e) {}
  }

  return {
    redirect_url: redirectUrl,
    connection_id: connectionId,
    appName: normalizedApp,
    userId
  };
}

/**
 * Disconnect an app for a user
 */
async function disconnectApp(userId = 'default_user', appName) {
  const composio = await getComposioClient();
  const normalizedApp = appName.toLowerCase();

  if (composio) {
    try {
      const res = await composio.connectedAccounts.list({ userIds: [userId] });
      const accounts = res?.items || [];
      const match = accounts.find(acc => {
        const toolkitSlug = (acc.toolkit?.slug || acc.appName || '').toLowerCase();
        return toolkitSlug === normalizedApp || toolkitSlug.includes(normalizedApp);
      });

      if (match?.id) {
        await composio.connectedAccounts.delete(match.id);
        console.log(`[Composio] Deleted connected account ${match.id} for ${normalizedApp}`);
      }
    } catch (e) {
      console.warn('[Composio] Error deleting connection via SDK:', e.message);
    }
  }

  // Update Supabase if available
  if (supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('user_integrations')
        .update({
          status: 'disconnected',
          access_token: null,
          refresh_token: null,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId)
        .eq('integration_id', normalizedApp);
    } catch (e) {}
  }

  // Clear cached sessions
  userSessions.clear();

  return { success: true };
}

/**
 * Execute any tool directly using Composio v3.1 REST API
 * @param {string} toolSlug - Composio tool slug (e.g. 'GMAIL_SEND_EMAIL', 'HACKERNEWS_GET_TOP_STORIES')
 * @param {Object} args - Arguments payload
 * @param {string} userId - User identifier
 */
async function executeTool(toolSlug, args = {}, userId = 'default_user') {
  const configured = await isComposioConfigured();
  if (!configured) {
    throw new Error('Composio API key is not configured');
  }

  let normalizedToolSlug = toolSlug.trim().toUpperCase();
  // Map common aliases to accurate Composio slugs
  if (normalizedToolSlug === 'YOUTUBE_SEARCH_VIDEOS' || 
      normalizedToolSlug === 'YOUTUBE_SEARCH' ||
      normalizedToolSlug === 'YOUTUBE_SEARCH_VIDEO' ||
      normalizedToolSlug === 'YOUTUBE.YOUTUBE_SEARCH_VIDEOS' ||
      normalizedToolSlug === 'YOUTUBE.YOUTUBE_SEARCH_YOU_TUBE') {
    normalizedToolSlug = 'YOUTUBE_SEARCH_YOU_TUBE';
  }

  // Normalize parameters for YouTube tools
  if (normalizedToolSlug === 'YOUTUBE_SEARCH_YOU_TUBE') {
    if (!args.q && (args.query || args.search || args.channel || args.channel_name || args.keyword)) {
      args.q = args.query || args.search || args.channel || args.channel_name || args.keyword;
    }
    if (!args.type) {
      args.type = 'video';
    }
  }

  console.log(`[Composio] Executing tool ${normalizedToolSlug} for user ${userId}...`);

  // Find matching connected account if tool belongs to a user-connected toolkit
  const composio = await getComposioClient();
  let matchingAccountId = null;
  if (composio) {
    try {
      const res = await composio.connectedAccounts.list({
        userIds: [userId],
        statuses: ['ACTIVE']
      });
      const accounts = res?.items || [];
      const toolkitPrefix = normalizedToolSlug.split('_')[0].toLowerCase();
      const match = accounts.find(acc => {
        const slug = (acc.toolkit?.slug || acc.appName || '').toLowerCase();
        return slug === toolkitPrefix || toolkitPrefix.includes(slug);
      });
      if (match?.id) {
        matchingAccountId = match.id;
      }
    } catch (e) {
      // Continue even if listing accounts fails
    }
  }

  const payload = {
    user_id: userId,
    ...(matchingAccountId ? { connected_account_id: matchingAccountId } : {}),
    arguments: args || {}
  };

  try {
    const result = await composioFetch(`/api/v3.1/tools/execute/${encodeURIComponent(normalizedToolSlug)}`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    const resultData = result?.data || result?.response_data || result || {};

    // Smart fallback: if YOUTUBE_LIST_CHANNEL_VIDEOS returned 0 items (e.g. channel name instead of UC ID),
    // automatically search YouTube by keyword so the user receives actual relevant videos
    if (normalizedToolSlug === 'YOUTUBE_LIST_CHANNEL_VIDEOS' && (!resultData?.items || resultData.items.length === 0)) {
      const fallbackQuery = args.channel_id || args.channel || args.q || 'videos';
      console.log(`[Composio] YOUTUBE_LIST_CHANNEL_VIDEOS returned 0 items. Falling back to YOUTUBE_SEARCH_YOU_TUBE for "${fallbackQuery}"...`);
      try {
        const searchPayload = {
          user_id: userId,
          ...(matchingAccountId ? { connected_account_id: matchingAccountId } : {}),
          arguments: { q: fallbackQuery, type: 'video', maxResults: args.maxResults || 5 }
        };
        const searchRes = await composioFetch(`/api/v3.1/tools/execute/YOUTUBE_SEARCH_YOU_TUBE`, {
          method: 'POST',
          body: JSON.stringify(searchPayload)
        });
        const searchData = searchRes?.data || searchRes?.response_data || searchRes || {};
        if (searchData?.items?.length > 0) {
          return { success: true, data: searchData };
        }
      } catch (fallbackErr) {
        console.warn('[Composio] Search fallback failed:', fallbackErr.message);
      }
    }

    return {
      success: true,
      data: resultData
    };
  } catch (error) {
    console.error(`[Composio] Tool execution failed for ${normalizedToolSlug}:`, error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Search tools for a use case via Tool Router Session
 */
async function searchToolsForUseCase(useCase, toolkits = [], userId = 'default_user') {
  try {
    const session = await getUserToolRouterSession(userId, toolkits);
    const searchRes = await composioFetch(`/api/v3.1/tool_router/session/${encodeURIComponent(session.sessionId)}/search`, {
      method: 'POST',
      body: JSON.stringify({
        queries: [{ use_case: useCase.slice(0, 1024) }]
      })
    });

    const results = searchRes?.results || [];
    return results;
  } catch (error) {
    console.warn('[Composio] Tool router search warning:', error.message);
    return [];
  }
}

/**
 * Get OpenAI/Groq compatible tools schema for an agent based on selected apps
 * @param {Array<string>} appNames - e.g. ['gmail', 'github', 'slack']
 * @param {string} userId - User identifier
 */
async function getToolsForAgent(appNames = [], userId = 'default_user') {
  if (!appNames || appNames.length === 0) return [];

  const configured = await isComposioConfigured();
  if (!configured) return [];

  try {
    const session = await getUserToolRouterSession(userId, appNames);
    const tools = await session.tools();
    return Array.isArray(tools) ? tools : [];
  } catch (error) {
    console.warn(`[Composio] Could not fetch tools for apps ${appNames.join(', ')}:`, error.message);
    return [];
  }
}

/**
 * Execute a tool call triggered by an LLM function calling
 * @param {Object} toolCall - e.g. { id, function: { name, arguments } }
 * @param {string} userId - User identifier
 */
async function executeToolCall(toolCall, userId = 'default_user') {
  const toolName = toolCall.function?.name || toolCall.name;
  let args = {};
  try {
    args = typeof toolCall.function?.arguments === 'string'
      ? JSON.parse(toolCall.function.arguments)
      : (toolCall.function?.arguments || toolCall.arguments || {});
  } catch (e) {
    args = {};
  }

  const result = await executeTool(toolName, args, userId);

  return {
    toolCallId: toolCall.id,
    toolName,
    success: result.success,
    data: result.data,
    error: result.error
  };
}

/**
 * Execute a direct action slug (compatibility with legacy integrations)
 */
async function executeDirectAction(actionName, params = {}, userId = 'default_user') {
  return await executeTool(actionName, params, userId);
}

/**
 * Detect which apps are needed based on a prompt
 */
function detectNeeds(prompt = '') {
  const lowerPrompt = prompt.toLowerCase();
  const keywordMap = {
    gmail: ['email', 'mail', 'gmail', 'send email', 'inbox', 'draft', 'inbox messages'],
    googlecalendar: ['calendar', 'meeting', 'schedule', 'event', 'agenda', 'call with', 'schedule meeting'],
    googlesheets: ['sheet', 'spreadsheet', 'excel', 'rows', 'columns', 'csv', 'table data'],
    notion: ['notion', 'notes', 'workspace', 'document', 'wiki', 'notion page'],
    github: ['github', 'repository', 'repo', 'pull request', 'pr', 'issue', 'git commit', 'star repo'],
    slack: ['slack', 'channel', 'post to slack', 'slack message', 'workspace chat'],
    discord: ['discord', 'discord channel', 'discord server', 'discord message'],
    twitter: ['twitter', 'tweet', 'x.com', 'post tweet', 'timeline'],
    linear: ['linear', 'linear ticket', 'linear issue', 'cycle', 'backlog'],
    jira: ['jira', 'jira ticket', 'sprint'],
    trello: ['trello', 'trello board', 'trello card'],
    spotify: ['spotify', 'play song', 'music', 'track', 'playlist'],
    reddit: ['reddit', 'subreddit', 'reddit post'],
    youtube: ['youtube', 'video', 'watch video', 'youtube search'],
    hackernews: ['hackernews', 'hacker news', 'tech news', 'top stories'],
    weather: ['weather', 'forecast', 'temperature', 'rain']
  };

  const detected = [];
  for (const [appId, words] of Object.entries(keywordMap)) {
    if (words.some(w => lowerPrompt.includes(w))) {
      detected.push(appId);
    }
  }

  return detected;
}

module.exports = {
  COMPOSIO_APP_CATALOG,
  getComposioApiKey,
  setComposioApiKey,
  isComposioConfigured,
  getComposioClient,
  getUserToolRouterSession,
  getAppCatalog,
  getIntegrationsForUser,
  initiateAppConnection,
  disconnectApp,
  executeTool,
  executeToolCall,
  executeDirectAction,
  searchToolsForUseCase,
  getToolsForAgent,
  detectNeeds,
  composioFetch
};
