/**
 * Integration Connectors — Auto-registration
 * Registers all available connectors with the integration manager.
 */

const { registerConnector } = require('./manager');

// Import all connectors
const gmailConnector = require('./gmail');
const slackConnector = require('./slack');
const discordConnector = require('./discord');
const githubConnector = require('./github');
const twitterConnector = require('./twitter');

// Register all connectors
function initializeConnectors() {
  registerConnector(gmailConnector);
  registerConnector(slackConnector);
  registerConnector(discordConnector);
  registerConnector(githubConnector);
  registerConnector(twitterConnector);
  console.log('[Integrations] All connectors initialized');
}

module.exports = { initializeConnectors };
