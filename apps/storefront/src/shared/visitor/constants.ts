export const USER_AGENT_HEADER = 'user-agent';
export const CLIENT_IP_SOURCE_HEADER = 'cf-connecting-ip';
export const CLIENT_IP_MAX_LENGTH = 45;
export const USER_AGENT_MAX_LENGTH = 512;

export const BROWSER_USER_AGENT_PREFIXES: readonly string[] = ['mozilla/', 'opera/'];

export const AI_SEARCH_USER_AGENT_MARKERS: readonly string[] = [
  'oai-searchbot',
  'chatgpt-user',
  'perplexitybot',
  'perplexity-user',
  'claude-searchbot',
  'claude-user',
  'duckassistbot',
  'mistralai-user',
];

export const AI_TRAINING_USER_AGENT_MARKERS: readonly string[] = [
  'gptbot',
  'claudebot',
  'claude-web',
  'anthropic-ai',
  'google-extended',
  'ccbot',
  'bytespider',
  'applebot-extended',
  'amazonbot',
  'meta-externalagent',
  'meta-externalfetcher',
  'cohere-ai',
  'diffbot',
  'youbot',
  'elevenlabscrawler',
];

export const SEARCH_ENGINE_USER_AGENT_MARKERS: readonly string[] = [
  'googlebot',
  'google-inspectiontool',
  'adsbot-google',
  'storebot-google',
  'mediapartners-google',
  'bingbot',
  'amzn-searchbot',
  'bingpreview',
  'msnbot',
  'yandex.com/bots',
  'duckduckbot',
  'baiduspider',
  'applebot',
  'petalbot',
  'seznambot',
  'yeti/',
  'slurp',
];

export const LINK_PREVIEW_USER_AGENT_MARKERS: readonly string[] = [
  'facebookexternalhit',
  'twitterbot',
  'telegrambot',
  'slackbot',
  'whatsapp',
  'discordbot',
  'linkedinbot',
  'pinterest/0.',
  'redditbot',
  'mastodon',
  'iframely',
  'vkshare',
  'skypeuripreview',
];

export const OTHER_BOT_USER_AGENT_MARKERS: readonly string[] = [
  'ahrefsbot',
  'semrushbot',
  'mj12bot',
  'dotbot',
  'googleother',
  'chrome-lighthouse',
  'headlesschrome',
];

export const GENERIC_BOT_USER_AGENT_PATTERN = /bot|crawler|spider/;

export const PHONE_BRANDS_ENDING_IN_BOT: readonly string[] = ['cubot'];

export const CACHE_CONTROL_HEADER = 'cache-control';
export const EDGE_CACHED_PAGE_CACHE_CONTROL =
  'public, max-age=0, s-maxage=300, stale-while-revalidate=60';
export const UNCACHED_PAGE_CACHE_CONTROL = 'private, no-store';
