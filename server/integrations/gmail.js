/**
 * Gmail Integration Connector
 * Uses Google OAuth 2.0 and Gmail API
 */

const GMAIL_CLIENT_ID = process.env.GMAIL_CLIENT_ID || '';
const GMAIL_CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET || '';

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile'
];

const gmailConnector = {
  id: 'gmail',
  name: 'Gmail',
  icon: '📧',
  description: 'Send and read emails via Google Gmail',
  category: 'communication',

  getAuthUrl(state, redirectUri) {
    const params = new URLSearchParams({
      client_id: GMAIL_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES.join(' '),
      state,
      access_type: 'offline',
      prompt: 'consent'
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  },

  async exchangeToken(code, redirectUri) {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GMAIL_CLIENT_ID,
        client_secret: GMAIL_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gmail token exchange failed: ${err}`);
    }

    const tokens = await response.json();

    // Fetch user info
    let accountInfo = {};
    try {
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { 'Authorization': `Bearer ${tokens.access_token}` }
      });
      if (userRes.ok) {
        const user = await userRes.json();
        accountInfo = { email: user.email, name: user.name, picture: user.picture };
      }
    } catch (e) {
      console.warn('Failed to fetch Gmail user info:', e.message);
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
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: GMAIL_CLIENT_ID,
        client_secret: GMAIL_CLIENT_SECRET,
        grant_type: 'refresh_token'
      })
    });

    if (!response.ok) throw new Error('Failed to refresh Gmail token');
    const data = await response.json();
    return { access_token: data.access_token, expires_in: data.expires_in };
  },

  actions: {
    send_email: {
      name: 'Send Email',
      description: 'Send an email via Gmail',
      params: [
        { name: 'to', type: 'string', required: true, description: 'Recipient email address' },
        { name: 'subject', type: 'string', required: true, description: 'Email subject' },
        { name: 'body', type: 'string', required: true, description: 'Email body (HTML supported)' }
      ],
      async execute(params, accessToken) {
        const { to, subject, body } = params;
        
        // Create RFC 2822 formatted email
        const emailLines = [
          `To: ${to}`,
          `Subject: ${subject}`,
          'Content-Type: text/html; charset=utf-8',
          'MIME-Version: 1.0',
          '',
          body
        ];
        const email = emailLines.join('\r\n');
        const encodedEmail = Buffer.from(email).toString('base64url');

        const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ raw: encodedEmail })
        });

        if (!response.ok) {
          const err = await response.text();
          throw new Error(`Failed to send email: ${err}`);
        }

        const result = await response.json();
        return { success: true, messageId: result.id, threadId: result.threadId };
      }
    },

    read_inbox: {
      name: 'Read Inbox',
      description: 'Read recent emails from inbox',
      params: [
        { name: 'count', type: 'number', required: false, description: 'Number of emails to fetch (default 10)' },
        { name: 'query', type: 'string', required: false, description: 'Search query filter' }
      ],
      async execute(params, accessToken) {
        const count = params.count || 10;
        const query = params.query || '';
        
        const searchParams = new URLSearchParams({
          maxResults: count.toString(),
          labelIds: 'INBOX'
        });
        if (query) searchParams.set('q', query);

        const listRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${searchParams}`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });

        if (!listRes.ok) throw new Error('Failed to fetch inbox');
        const listData = await listRes.json();
        
        if (!listData.messages || listData.messages.length === 0) {
          return { emails: [], total: 0 };
        }

        // Fetch details for each message (limited to avoid rate limits)
        const emails = [];
        for (const msg of listData.messages.slice(0, count)) {
          try {
            const msgRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, {
              headers: { 'Authorization': `Bearer ${accessToken}` }
            });
            if (msgRes.ok) {
              const msgData = await msgRes.json();
              const headers = msgData.payload?.headers || [];
              emails.push({
                id: msgData.id,
                from: headers.find(h => h.name === 'From')?.value || '',
                subject: headers.find(h => h.name === 'Subject')?.value || '',
                date: headers.find(h => h.name === 'Date')?.value || '',
                snippet: msgData.snippet || ''
              });
            }
          } catch (e) {
            // Skip failed messages
          }
        }

        return { emails, total: listData.resultSizeEstimate || emails.length };
      }
    },

    search_emails: {
      name: 'Search Emails',
      description: 'Search emails with a query',
      params: [
        { name: 'query', type: 'string', required: true, description: 'Gmail search query' },
        { name: 'count', type: 'number', required: false, description: 'Max results (default 10)' }
      ],
      async execute(params, accessToken) {
        return await gmailConnector.actions.read_inbox.execute(
          { count: params.count || 10, query: params.query },
          accessToken
        );
      }
    }
  }
};

module.exports = gmailConnector;
