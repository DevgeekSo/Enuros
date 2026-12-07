/**
 * X/Twitter Integration Connector
 * Uses Twitter OAuth 2.0 and API v2
 */

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID || '';
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET || '';

const SCOPES = ['tweet.read', 'tweet.write', 'users.read', 'offline.access'];

const twitterConnector = {
  id: 'twitter',
  name: 'X / Twitter',
  icon: '🐦',
  description: 'Post tweets, read timeline, and search',
  category: 'social',

  getAuthUrl(state, redirectUri) {
    // Twitter OAuth 2.0 with PKCE
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: TWITTER_CLIENT_ID,
      redirect_uri: redirectUri,
      scope: SCOPES.join(' '),
      state,
      code_challenge: 'challenge', // Simplified; in production use proper PKCE
      code_challenge_method: 'plain'
    });
    return `https://twitter.com/i/oauth2/authorize?${params.toString()}`;
  },

  async exchangeToken(code, redirectUri) {
    const basicAuth = Buffer.from(`${TWITTER_CLIENT_ID}:${TWITTER_CLIENT_SECRET}`).toString('base64');
    
    const response = await fetch('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${basicAuth}`
      },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
        code_verifier: 'challenge' // Must match code_challenge
      })
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Twitter token exchange failed: ${err}`);
    }

    const tokens = await response.json();

    // Fetch user info
    let accountInfo = {};
    try {
      const userRes = await fetch('https://api.twitter.com/2/users/me?user.fields=profile_image_url,name,username', {
        headers: { 'Authorization': `Bearer ${tokens.access_token}` }
      });
      if (userRes.ok) {
        const userData = await userRes.json();
        accountInfo = {
          username: userData.data?.username,
          name: userData.data?.name,
          user_id: userData.data?.id,
          avatar: userData.data?.profile_image_url
        };
      }
    } catch (e) {
      console.warn('Failed to fetch Twitter user info:', e.message);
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
    const basicAuth = Buffer.from(`${TWITTER_CLIENT_ID}:${TWITTER_CLIENT_SECRET}`).toString('base64');

    const response = await fetch('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${basicAuth}`
      },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      })
    });

    if (!response.ok) throw new Error('Failed to refresh Twitter token');
    const data = await response.json();
    return { access_token: data.access_token, expires_in: data.expires_in };
  },

  actions: {
    post_tweet: {
      name: 'Post Tweet',
      description: 'Post a new tweet',
      params: [
        { name: 'text', type: 'string', required: true, description: 'Tweet text (max 280 chars)' }
      ],
      async execute(params, accessToken) {
        const response = await fetch('https://api.twitter.com/2/tweets', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ text: params.text.substring(0, 280) })
        });

        if (!response.ok) {
          const err = await response.text();
          throw new Error(`Failed to post tweet: ${err}`);
        }

        const data = await response.json();
        return { success: true, tweet_id: data.data?.id, text: data.data?.text };
      }
    },

    search_tweets: {
      name: 'Search Tweets',
      description: 'Search for recent tweets',
      params: [
        { name: 'query', type: 'string', required: true, description: 'Search query' },
        { name: 'count', type: 'number', required: false, description: 'Max results (default 10, max 100)' }
      ],
      async execute(params, accessToken) {
        const count = Math.min(params.count || 10, 100);
        const query = encodeURIComponent(params.query);
        
        const response = await fetch(
          `https://api.twitter.com/2/tweets/search/recent?query=${query}&max_results=${count}&tweet.fields=created_at,author_id,public_metrics&expansions=author_id&user.fields=username,name`,
          { headers: { 'Authorization': `Bearer ${accessToken}` } }
        );

        if (!response.ok) {
          const err = await response.text();
          throw new Error(`Twitter search failed: ${err}`);
        }

        const data = await response.json();
        const users = {};
        (data.includes?.users || []).forEach(u => { users[u.id] = u; });

        return {
          tweets: (data.data || []).map(tweet => ({
            id: tweet.id,
            text: tweet.text,
            author: users[tweet.author_id]?.username || tweet.author_id,
            author_name: users[tweet.author_id]?.name || '',
            created_at: tweet.created_at,
            likes: tweet.public_metrics?.like_count,
            retweets: tweet.public_metrics?.retweet_count,
            replies: tweet.public_metrics?.reply_count
          })),
          total: data.meta?.result_count || 0
        };
      }
    },

    get_timeline: {
      name: 'Get Timeline',
      description: 'Get your home timeline',
      params: [
        { name: 'count', type: 'number', required: false, description: 'Number of tweets (default 10)' }
      ],
      async execute(params, accessToken) {
        // First get user ID
        const meRes = await fetch('https://api.twitter.com/2/users/me', {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (!meRes.ok) throw new Error('Failed to get user info');
        const meData = await meRes.json();
        const userId = meData.data?.id;

        const count = Math.min(params.count || 10, 100);
        const response = await fetch(
          `https://api.twitter.com/2/users/${userId}/timelines/reverse_chronological?max_results=${count}&tweet.fields=created_at,public_metrics&expansions=author_id&user.fields=username,name`,
          { headers: { 'Authorization': `Bearer ${accessToken}` } }
        );

        if (!response.ok) {
          const err = await response.text();
          throw new Error(`Failed to get timeline: ${err}`);
        }

        const data = await response.json();
        const users = {};
        (data.includes?.users || []).forEach(u => { users[u.id] = u; });

        return {
          tweets: (data.data || []).map(tweet => ({
            id: tweet.id,
            text: tweet.text,
            author: users[tweet.author_id]?.username || tweet.author_id,
            created_at: tweet.created_at,
            likes: tweet.public_metrics?.like_count,
            retweets: tweet.public_metrics?.retweet_count
          }))
        };
      }
    }
  }
};

module.exports = twitterConnector;
