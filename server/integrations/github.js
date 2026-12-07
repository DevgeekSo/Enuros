/**
 * GitHub Integration Connector
 * Uses GitHub OAuth 2.0 and REST API v3
 */

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';

const SCOPES = ['repo', 'read:user', 'user:email'];

const githubConnector = {
  id: 'github',
  name: 'GitHub',
  icon: '🐙',
  description: 'Manage repositories, issues, and pull requests',
  category: 'development',

  getAuthUrl(state, redirectUri) {
    const params = new URLSearchParams({
      client_id: GITHUB_CLIENT_ID,
      redirect_uri: redirectUri,
      scope: SCOPES.join(' '),
      state
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  },

  async exchangeToken(code, redirectUri) {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri
      })
    });

    const data = await response.json();
    if (data.error) throw new Error(`GitHub token exchange failed: ${data.error_description || data.error}`);

    // Fetch user info
    let accountInfo = {};
    try {
      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          'Authorization': `Bearer ${data.access_token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AimyBrowser'
        }
      });
      if (userRes.ok) {
        const user = await userRes.json();
        accountInfo = {
          username: user.login,
          name: user.name,
          avatar: user.avatar_url,
          email: user.email,
          profile_url: user.html_url
        };
      }
    } catch (e) {
      console.warn('Failed to fetch GitHub user info:', e.message);
    }

    return {
      access_token: data.access_token,
      refresh_token: null, // GitHub tokens don't expire by default
      expires_in: null,
      account_info: accountInfo,
      scopes: (data.scope || '').split(',')
    };
  },

  async refreshToken(refreshToken) {
    throw new Error('GitHub tokens do not typically require refresh');
  },

  actions: {
    list_repos: {
      name: 'List Repositories',
      description: 'List user repositories',
      params: [
        { name: 'sort', type: 'string', required: false, description: 'Sort by: created, updated, pushed, full_name' },
        { name: 'count', type: 'number', required: false, description: 'Max repos (default 30)' }
      ],
      async execute(params, accessToken) {
        const sort = params.sort || 'updated';
        const count = params.count || 30;

        const response = await fetch(`https://api.github.com/user/repos?sort=${sort}&per_page=${count}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'AimyBrowser'
          }
        });

        if (!response.ok) throw new Error('Failed to list GitHub repos');
        const repos = await response.json();

        return {
          repos: repos.map(r => ({
            name: r.full_name,
            description: r.description,
            url: r.html_url,
            stars: r.stargazers_count,
            language: r.language,
            updated_at: r.updated_at,
            private: r.private
          }))
        };
      }
    },

    create_issue: {
      name: 'Create Issue',
      description: 'Create a new GitHub issue',
      params: [
        { name: 'repo', type: 'string', required: true, description: 'Repository (owner/repo)' },
        { name: 'title', type: 'string', required: true, description: 'Issue title' },
        { name: 'body', type: 'string', required: false, description: 'Issue body (markdown)' },
        { name: 'labels', type: 'string', required: false, description: 'Comma-separated labels' }
      ],
      async execute(params, accessToken) {
        const labels = params.labels ? params.labels.split(',').map(l => l.trim()) : [];

        const response = await fetch(`https://api.github.com/repos/${params.repo}/issues`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
            'User-Agent': 'AimyBrowser'
          },
          body: JSON.stringify({
            title: params.title,
            body: params.body || '',
            labels
          })
        });

        if (!response.ok) {
          const err = await response.text();
          throw new Error(`Failed to create issue: ${err}`);
        }

        const issue = await response.json();
        return { success: true, number: issue.number, url: issue.html_url };
      }
    },

    list_issues: {
      name: 'List Issues',
      description: 'List issues in a repository',
      params: [
        { name: 'repo', type: 'string', required: true, description: 'Repository (owner/repo)' },
        { name: 'state', type: 'string', required: false, description: 'State: open, closed, all (default: open)' },
        { name: 'count', type: 'number', required: false, description: 'Max issues (default 10)' }
      ],
      async execute(params, accessToken) {
        const state = params.state || 'open';
        const count = params.count || 10;

        const response = await fetch(`https://api.github.com/repos/${params.repo}/issues?state=${state}&per_page=${count}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'AimyBrowser'
          }
        });

        if (!response.ok) throw new Error('Failed to list issues');
        const issues = await response.json();

        return {
          issues: issues.map(i => ({
            number: i.number,
            title: i.title,
            state: i.state,
            author: i.user?.login,
            url: i.html_url,
            created_at: i.created_at,
            labels: i.labels?.map(l => l.name) || []
          }))
        };
      }
    },

    search_code: {
      name: 'Search Code',
      description: 'Search code on GitHub',
      params: [
        { name: 'query', type: 'string', required: true, description: 'Search query' },
        { name: 'count', type: 'number', required: false, description: 'Max results (default 10)' }
      ],
      async execute(params, accessToken) {
        const response = await fetch(`https://api.github.com/search/code?q=${encodeURIComponent(params.query)}&per_page=${params.count || 10}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'AimyBrowser'
          }
        });

        if (!response.ok) throw new Error('Failed to search GitHub code');
        const data = await response.json();

        return {
          results: (data.items || []).map(item => ({
            name: item.name,
            path: item.path,
            repo: item.repository?.full_name,
            url: item.html_url
          })),
          total: data.total_count
        };
      }
    }
  }
};

module.exports = githubConnector;
