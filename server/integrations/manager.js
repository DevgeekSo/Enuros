/**
 * Integration Manager — Central registry for all app integrations.
 * Handles connector registration, OAuth flow management, and action execution.
 */

const crypto = require('crypto');
const CryptoJS = require('crypto-js');

// Encryption key for tokens (must be set in server/.env for persistent token decryption across restarts)
let ENCRYPTION_KEY = process.env.INTEGRATION_ENCRYPTION_KEY;
if (!ENCRYPTION_KEY) {
  ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  console.warn('[Integrations] INTEGRATION_ENCRYPTION_KEY is not set; using an ephemeral key for this session.');
}

/**
 * Encrypt a string value
 */
function encrypt(text) {
  if (!text) return null;
  return CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
}

/**
 * Decrypt an encrypted string
 */
function decrypt(cipherText) {
  if (!cipherText) return null;
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, ENCRYPTION_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (e) {
    console.error('Failed to decrypt token:', e.message);
    return null;
  }
}

/**
 * Integration connector registry.
 * Each connector must implement:
 * - id: string
 * - name: string
 * - icon: string (emoji)
 * - getAuthUrl(state, redirectUri): string — OAuth authorize URL
 * - exchangeToken(code, redirectUri): { access_token, refresh_token, expires_in, account_info }
 * - refreshToken(refreshToken): { access_token, expires_in }
 * - actions: { [actionId]: { name, description, params, execute(params, accessToken) } }
 */
const connectors = {};

/**
 * Register a connector
 */
function registerConnector(connector) {
  connectors[connector.id] = connector;
  console.log(`[Integrations] Registered connector: ${connector.name}`);
}

/**
 * Get all registered connectors
 */
function getConnectors() {
  return Object.values(connectors).map(c => ({
    id: c.id,
    name: c.name,
    icon: c.icon,
    description: c.description,
    category: c.category,
    actions: Object.keys(c.actions || {}).map(actionId => ({
      id: actionId,
      name: c.actions[actionId].name,
      description: c.actions[actionId].description,
      params: c.actions[actionId].params || []
    }))
  }));
}

/**
 * Get a specific connector
 */
function getConnector(integrationId) {
  return connectors[integrationId] || null;
}

/**
 * Generate OAuth authorization URL for a provider
 */
function getAuthUrl(integrationId, state, redirectUri) {
  const connector = connectors[integrationId];
  if (!connector) throw new Error(`Unknown integration: ${integrationId}`);
  if (!connector.getAuthUrl) throw new Error(`Integration ${integrationId} does not support OAuth`);
  return connector.getAuthUrl(state, redirectUri);
}

/**
 * Exchange OAuth code for tokens
 */
async function exchangeToken(integrationId, code, redirectUri) {
  const connector = connectors[integrationId];
  if (!connector) throw new Error(`Unknown integration: ${integrationId}`);
  if (!connector.exchangeToken) throw new Error(`Integration ${integrationId} does not support OAuth`);
  
  const result = await connector.exchangeToken(code, redirectUri);
  
  // Encrypt tokens before returning
  return {
    access_token: encrypt(result.access_token),
    refresh_token: encrypt(result.refresh_token),
    expires_in: result.expires_in,
    account_info: result.account_info || {},
    scopes: result.scopes || []
  };
}

/**
 * Refresh an expired OAuth token
 */
async function refreshAccessToken(integrationId, encryptedRefreshToken) {
  const connector = connectors[integrationId];
  if (!connector) throw new Error(`Unknown integration: ${integrationId}`);
  if (!connector.refreshToken) throw new Error(`Integration ${integrationId} does not support token refresh`);
  
  const refreshToken = decrypt(encryptedRefreshToken);
  const result = await connector.refreshToken(refreshToken);
  
  return {
    access_token: encrypt(result.access_token),
    expires_in: result.expires_in
  };
}

/**
 * Execute an integration action
 */
async function executeAction(integrationId, actionId, params, encryptedAccessToken) {
  const connector = connectors[integrationId];
  if (!connector) throw new Error(`Unknown integration: ${integrationId}`);
  
  const action = connector.actions?.[actionId];
  if (!action) throw new Error(`Unknown action ${actionId} for integration ${integrationId}`);
  
  const accessToken = decrypt(encryptedAccessToken);
  if (!accessToken) throw new Error(`Invalid or missing access token for ${integrationId}`);
  
  return await action.execute(params, accessToken);
}

/**
 * Get available actions for an integration
 */
function getActions(integrationId) {
  const connector = connectors[integrationId];
  if (!connector) return [];
  
  return Object.entries(connector.actions || {}).map(([id, action]) => ({
    id,
    name: action.name,
    description: action.description,
    params: action.params || []
  }));
}

module.exports = {
  registerConnector,
  getConnectors,
  getConnector,
  getAuthUrl,
  exchangeToken,
  refreshAccessToken,
  executeAction,
  getActions,
  encrypt,
  decrypt
};
