/**
 * Slack Integration Connector
 * Uses Slack OAuth 2.0 and Web API
 */

const SLACK_CLIENT_ID = process.env.SLACK_CLIENT_ID || '';
const SLACK_CLIENT_SECRET = process.env.SLACK_CLIENT_SECRET || '';

const SCOPES = [
  'chat:write',
  'channels:read',
  'channels:history',
  'users:read'
];

const slackConnector = {
  id: 'slack',
  name: 'Slack',
  icon: '💬',
  description: 'Post messages and read channels on Slack',
  category: 'communication',

  getAuthUrl(state, redirectUri) {
    const params = new URLSearchParams({
      client_id: SLACK_CLIENT_ID,
      scope: SCOPES.join(','),
      redirect_uri: redirectUri,
      state
    });
    return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
  },

  async exchangeToken(code, redirectUri) {
    const response = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: SLACK_CLIENT_ID,
        client_secret: SLACK_CLIENT_SECRET,
        redirect_uri: redirectUri
      })
    });

    const data = await response.json();
    if (!data.ok) throw new Error(`Slack token exchange failed: ${data.error}`);

    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || null,
      expires_in: null, // Slack tokens don't typically expire
      account_info: {
        team: data.team?.name,
        team_id: data.team?.id,
        user: data.authed_user?.id,
        bot_user_id: data.bot_user_id
      },
      scopes: (data.scope || '').split(',')
    };
  },

  async refreshToken(refreshToken) {
    // Slack bot tokens typically don't expire, but support refresh if available
    throw new Error('Slack tokens do not require refresh');
  },

  actions: {
    send_message: {
      name: 'Send Message',
      description: 'Send a message to a Slack channel',
      params: [
        { name: 'channel', type: 'string', required: true, description: 'Channel name or ID (e.g. #general or C1234567890)' },
        { name: 'text', type: 'string', required: true, description: 'Message text (supports Slack markdown)' }
      ],
      async execute(params, accessToken) {
        const response = await fetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            channel: params.channel,
            text: params.text,
            mrkdwn: true
          })
        });

        const data = await response.json();
        if (!data.ok) throw new Error(`Slack send failed: ${data.error}`);
        
        return { success: true, ts: data.ts, channel: data.channel };
      }
    },

    list_channels: {
      name: 'List Channels',
      description: 'List available Slack channels',
      params: [
        { name: 'limit', type: 'number', required: false, description: 'Max channels to return (default 50)' }
      ],
      async execute(params, accessToken) {
        const response = await fetch(`https://slack.com/api/conversations.list?limit=${params.limit || 50}&types=public_channel,private_channel`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });

        const data = await response.json();
        if (!data.ok) throw new Error(`Slack list channels failed: ${data.error}`);

        return {
          channels: (data.channels || []).map(ch => ({
            id: ch.id,
            name: ch.name,
            topic: ch.topic?.value,
            member_count: ch.num_members
          }))
        };
      }
    },

    read_messages: {
      name: 'Read Messages',
      description: 'Read recent messages from a channel',
      params: [
        { name: 'channel', type: 'string', required: true, description: 'Channel ID' },
        { name: 'count', type: 'number', required: false, description: 'Number of messages (default 10)' }
      ],
      async execute(params, accessToken) {
        const response = await fetch(`https://slack.com/api/conversations.history?channel=${params.channel}&limit=${params.count || 10}`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });

        const data = await response.json();
        if (!data.ok) throw new Error(`Slack read messages failed: ${data.error}`);

        return {
          messages: (data.messages || []).map(msg => ({
            user: msg.user,
            text: msg.text,
            ts: msg.ts,
            type: msg.type
          }))
        };
      }
    }
  }
};

module.exports = slackConnector;
