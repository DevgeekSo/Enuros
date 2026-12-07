/**
 * OAuth 2.0 Express routes handler.
 * Manages OAuth flows for all integrations via Composio and local connectors.
 */

const { getConnector, exchangeToken } = require('./manager');
const composioManager = require('./composioManager');
const { supabaseAdmin } = require('../supabaseClient');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Register OAuth routes on an Express app.
 * @param {Express} app - Express application
 */
function registerOAuthRoutes(app) {
  
  /**
   * GET /auth/:provider/connect
   * Initiates OAuth flow — returns the auth URL for the frontend to open
   */
  app.get('/auth/:provider/connect', async (req, res) => {
    try {
      const { provider } = req.params;
      const { user_id, redirect_uri } = req.query;
      const effectiveUserId = user_id || 'default_user';

      // 1. Try Composio first (provides 250+ tools with managed OAuth)
      const isComposio = await composioManager.isComposioConfigured();
      if (isComposio) {
        try {
          const callbackUri = redirect_uri || `${req.protocol}://${req.get('host')}/auth/composio/callback`;
          const conn = await composioManager.initiateAppConnection(effectiveUserId, provider, callbackUri);
          if (conn && conn.redirect_url) {
            return res.json({ 
              auth_url: conn.redirect_url, 
              connection_id: conn.connection_id, 
              provider,
              source: 'composio'
            });
          }
        } catch (composioErr) {
          console.warn(`[OAuth] Composio connect failed for ${provider}, falling back:`, composioErr.message);
        }
      }

      // 2. Fall back to local connector if available
      const connector = getConnector(provider);
      if (!connector) {
        return res.status(404).json({ error: `Unknown integration or failed to initiate connection for: ${provider}` });
      }

      // State includes user_id for callback matching
      const state = Buffer.from(JSON.stringify({ 
        user_id: effectiveUserId, 
        provider,
        timestamp: Date.now() 
      })).toString('base64');

      const callbackUri = redirect_uri || `${req.protocol}://${req.get('host')}/auth/${provider}/callback`;
      const authUrl = connector.getAuthUrl(state, callbackUri);
      
      res.json({ auth_url: authUrl, state, source: 'connector' });
    } catch (error) {
      console.error(`OAuth connect error for ${req.params.provider}:`, error);
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * GET /auth/composio/callback
   * Composio OAuth completion callback — notifies opener window and closes
   */
  app.get('/auth/composio/callback', (req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Connection Successful</title>
          <style>
            body {
              background: #090a10;
              color: #f1f5f9;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
            }
            .card {
              background: rgba(30, 41, 59, 0.75);
              border: 1px solid rgba(255, 255, 255, 0.12);
              backdrop-filter: blur(16px);
              padding: 40px 48px;
              border-radius: 18px;
              text-align: center;
              box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.6);
              max-width: 380px;
            }
            .icon { font-size: 50px; margin-bottom: 12px; }
            h2 { margin: 0 0 8px 0; font-size: 22px; font-weight: 600; color: #38bdf8; }
            p { margin: 0 0 20px 0; color: #94a3b8; font-size: 14px; line-height: 1.5; }
            .badge {
              display: inline-block;
              background: rgba(34, 197, 94, 0.15);
              color: #4ade80;
              padding: 6px 16px;
              border-radius: 999px;
              font-size: 13px;
              font-weight: 500;
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">✨</div>
            <h2>Tool Connected!</h2>
            <p>Your AI Agent now has access to this integration via Composio.</p>
            <span class="badge">Closing window...</span>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'oauth-success', provider: 'composio' }, '*');
              }
              setTimeout(() => window.close(), 1800);
            </script>
          </div>
        </body>
      </html>
    `);
  });

  /**
   * GET /auth/:provider/callback
   * OAuth callback for custom connector — exchanges code for tokens and stores them
   */
  app.get('/auth/:provider/callback', async (req, res) => {
    try {
      const { provider } = req.params;
      const { code, state, error: oauthError } = req.query;

      if (oauthError) {
        return res.redirect(`/?auth_error=${encodeURIComponent(oauthError)}&provider=${encodeURIComponent(provider)}`);
      }

      if (!code || !state) {
        return res.status(400).json({ error: 'Missing code or state parameter' });
      }

      // Decode state
      let stateData;
      try {
        stateData = JSON.parse(Buffer.from(state, 'base64').toString());
      } catch (e) {
        return res.status(400).json({ error: 'Invalid state parameter' });
      }

      const { user_id } = stateData;
      if (!user_id) {
        return res.status(400).json({ error: 'Invalid state: missing user_id' });
      }

      const redirectUri = `${req.protocol}://${req.get('host')}/auth/${provider}/callback`;

      // Exchange code for tokens
      const tokenData = await exchangeToken(provider, code, redirectUri);
      
      const expiresAt = tokenData.expires_in 
        ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
        : null;

      // Store in Supabase
      if (supabaseAdmin) {
        const { error: dbError } = await supabaseAdmin
          .from('user_integrations')
          .upsert({
            user_id,
            integration_id: provider,
            access_token: tokenData.access_token,
            refresh_token: tokenData.refresh_token,
            token_expires_at: expiresAt,
            account_info: tokenData.account_info,
            scopes: tokenData.scopes,
            status: 'connected',
            connected_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, {
            onConflict: 'user_id,integration_id'
          });

        if (dbError) {
          console.error('Error storing integration tokens:', dbError);
          return res.redirect(`/?auth_error=${encodeURIComponent('Failed to store credentials')}&provider=${encodeURIComponent(provider)}`);
        }
      }

      const safeLabel = escapeHtml(provider.charAt(0).toUpperCase() + provider.slice(1));
      const serializedProvider = JSON.stringify(String(provider)).replace(/</g, '\\u003c');

      res.send(`
        <html>
          <head><title>Connection Successful</title></head>
          <body style="background:#0a0a0f;color:#fff;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
            <div style="text-align:center;">
              <div style="font-size:48px;margin-bottom:16px;">✅</div>
              <h2 style="margin:0 0 8px 0;">${safeLabel} Connected!</h2>
              <p style="color:#888;">You can close this window and return to Enuros.</p>
              <script>
                if (window.opener) {
                  window.opener.postMessage({ type: 'oauth-success', provider: ${serializedProvider} }, '*');
                  setTimeout(() => window.close(), 1800);
                }
              </script>
            </div>
          </body>
        </html>
      `);
    } catch (error) {
      console.error(`OAuth callback error for ${req.params.provider}:`, error);
      res.redirect(`/?auth_error=${encodeURIComponent(error.message)}&provider=${encodeURIComponent(req.params.provider)}`);
    }
  });

  /**
   * POST /auth/:provider/disconnect
   * Disconnects an integration for a user
   */
  app.post('/auth/:provider/disconnect', async (req, res) => {
    try {
      const { provider } = req.params;
      const { user_id } = req.body;
      const effectiveUserId = user_id || 'default_user';

      // 1. Disconnect on Composio
      await composioManager.disconnectApp(effectiveUserId, provider);

      // 2. Also update database record
      if (supabaseAdmin) {
        const { error } = await supabaseAdmin
          .from('user_integrations')
          .update({ 
            status: 'disconnected', 
            access_token: null, 
            refresh_token: null,
            updated_at: new Date().toISOString() 
          })
          .eq('user_id', effectiveUserId)
          .eq('integration_id', provider);

        if (error) console.warn('[OAuth] Supabase disconnect update warning:', error.message);
      }

      res.json({ success: true });
    } catch (error) {
      console.error(`Disconnect error for ${req.params.provider}:`, error);
      res.status(500).json({ error: error.message });
    }
  });

  /**
   * GET /api/integrations
   * Get all available integrations and user's connection status
   */
  app.get('/api/integrations', async (req, res) => {
    try {
      const { user_id } = req.query;
      const effectiveUserId = user_id || 'default_user';

      // 1. If Composio is configured, return the rich catalog with live statuses
      const isComposio = await composioManager.isComposioConfigured();
      if (isComposio) {
        const integrations = await composioManager.getIntegrationsForUser(effectiveUserId);
        return res.json(integrations);
      }

      // 2. Fallback to Supabase / local registry if Composio is not yet configured
      let integrations = [];
      if (supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('integrations')
            .select('*')
            .eq('is_enabled', true);
          if (!error && data && data.length > 0) integrations = data;
        } catch (dbErr) {}
      }

      if (integrations.length === 0) {
        const { getConnectors } = require('./manager');
        integrations = getConnectors().map(c => ({
          id: c.id,
          name: c.name,
          description: c.description || `${c.name} connector`,
          icon: c.icon,
          category: c.category || 'communication',
          auth_type: 'oauth2',
          is_enabled: true
        }));
      }

      let userConnections = [];
      if (effectiveUserId && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('user_integrations')
            .select('integration_id, status, account_info, connected_at')
            .eq('user_id', effectiveUserId)
            .eq('status', 'connected');
          if (!error && data) userConnections = data;
        } catch (e) {}
      }

      const localStore = require('../localAgentStore');
      const localIntegrations = localStore.getIntegrations(effectiveUserId);

      const result = integrations.map(integration => {
        const connection = userConnections.find(c => c.integration_id === integration.id);
        const localMatch = localIntegrations.find(l => l.id === integration.id);
        return {
          ...integration,
          is_connected: !!connection || !!localMatch?.is_connected,
          account_info: connection?.account_info || localMatch?.account_info || null,
          connected_at: connection?.connected_at || localMatch?.connected_at || null
        };
      });

      res.json(result);
    } catch (error) {
      console.error('Error fetching integrations:', error);
      const localStore = require('../localAgentStore');
      res.json(localStore.getIntegrations(req.query?.user_id));
    }
  });

  console.log('[OAuth] Routes registered with Composio AI support: /auth/:provider/connect, /auth/composio/callback, /auth/:provider/callback, /auth/:provider/disconnect, /api/integrations');
}

module.exports = { registerOAuthRoutes };
