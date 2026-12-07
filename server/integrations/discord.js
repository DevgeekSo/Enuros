/**
 * Discord Integration Connector
 * Uses Discord OAuth 2.0 and REST API
 */

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || '';

const SCOPES = ['identify', 'guilds', 'bot'];

const discordConnector = {
  id: 'discord',
  name: 'Discord',
  icon: '🎮',
  description: 'Send messages and manage Discord servers',
  category: 'communication',

  getAuthUrl(state, redirectUri) {
    const params = new URLSearchParams({
      client_id: DISCORD_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES.join(' '),
      state,
      permissions: '2048' // Send Messages permission
    });
    return `https://discord.com/api/oauth2/authorize?${params.toString()}`;
  },

  async exchangeToken(code, redirectUri) {
    const response = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri
      })
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Discord token exchange failed: ${err}`);
    }

    const tokens = await response.json();

    // Fetch user info
    let accountInfo = {};
    try {
      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { 'Authorization': `Bearer ${tokens.access_token}` }
      });
      if (userRes.ok) {
        const user = await userRes.json();
        accountInfo = { 
          username: `${user.username}#${user.discriminator}`,
          user_id: user.id,
          avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : null
        };
      }
    } catch (e) {
      console.warn('Failed to fetch Discord user info:', e.message);
    }

    return {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
      account_info: accountInfo,
      scopes: SCOPES
    };
  },

  async refreshToken(refreshToken) {
    const response = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken
      })
    });

    if (!response.ok) throw new Error('Failed to refresh Discord token');
    const data = await response.json();
    return { access_token: data.access_token, expires_in: data.expires_in };
  },

  actions: {
    send_message: {
      name: 'Send Message',
      description: 'Send a message to a Discord channel',
      params: [
        { name: 'channel_id', type: 'string', required: true, description: 'Discord channel ID' },
        { name: 'content', type: 'string', required: true, description: 'Message content' }
      ],
      async execute(params, accessToken) {
        // Use bot token for sending messages (OAuth user tokens have limited channel access)
        const token = DISCORD_BOT_TOKEN || accessToken;
        const tokenType = DISCORD_BOT_TOKEN ? 'Bot' : 'Bearer';

        const response = await fetch(`https://discord.com/api/channels/${params.channel_id}/messages`, {
          method: 'POST',
          headers: {
            'Authorization': `${tokenType} ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ content: params.content })
        });

        if (!response.ok) {
          const err = await response.text();
          throw new Error(`Discord send failed: ${err}`);
        }

        const data = await response.json();
        return { success: true, message_id: data.id, channel_id: data.channel_id };
      }
    },

    list_guilds: {
      name: 'List Servers',
      description: 'List Discord servers the bot/user is in',
      params: [],
      async execute(params, accessToken) {
        const response = await fetch('https://discord.com/api/users/@me/guilds', {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });

        if (!response.ok) throw new Error('Failed to list Discord guilds');
        const guilds = await response.json();

        return {
          guilds: guilds.map(g => ({
            id: g.id,
            name: g.name,
            icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : null
          }))
        };
      }
    },

    list_channels: {
      name: 'List Channels',
      description: 'List channels in a Discord server',
      params: [
        { name: 'guild_id', type: 'string', required: true, description: 'Server/Guild ID' }
      ],
      async execute(params, accessToken) {
        const token = DISCORD_BOT_TOKEN || accessToken;
        const tokenType = DISCORD_BOT_TOKEN ? 'Bot' : 'Bearer';

        const response = await fetch(`https://discord.com/api/guilds/${params.guild_id}/channels`, {
          headers: { 'Authorization': `${tokenType} ${token}` }
        });

        if (!response.ok) throw new Error('Failed to list Discord channels');
        const channels = await response.json();

        return {
          channels: channels
            .filter(ch => ch.type === 0) // Text channels only
            .map(ch => ({
              id: ch.id,
              name: ch.name,
              topic: ch.topic
            }))
        };
      }
    }
  }
};

module.exports = discordConnector;
