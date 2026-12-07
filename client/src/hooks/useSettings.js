import { useState, useEffect, useCallback, useRef } from 'react';

const STORAGE_KEY = 'aimy_browser_settings';

const DEFAULT_SETTINGS = {
  profile: {
    name: 'User',
    avatar: null,
    email: null
  },
  searchEngine: 'google',
  customSearchUrl: '',
  onStartup: 'newTab',
  startupPages: [],
  appearance: {
    theme: 'dark',
    fontSize: 'medium',
    defaultZoom: 100,
    showBookmarksBar: true,
    showHomeButton: false,
    accentColor: '#4f46e5',
    glassmorphism: true,
    customNewTabBackground: '',
    gamingMode: false
  },
  privacy: {
    doNotTrack: false,
    httpsOnly: false,
    blockThirdPartyCookies: false,
    safeBrowsing: true,
    blockingLevel: 'standard',
    fingerprintProtection: true,
    webrtcProtection: true,
    socialMediaBlocking: false
  },
  passwords: {
    savePasswords: true,
    autofillAddresses: true,
    autofillPayments: false
  },
  downloads: {
    askBeforeDownload: false,
    downloadPath: ''
  },
  languages: {
    language: 'en-US',
    spellCheck: true
  },
  accessibility: {
    fontScaling: 1.0,
    highContrast: false,
    caretBrowsing: false
  },
  performance: {
    hardwareAcceleration: true,
    memorySaver: false,
    preloadPages: true
  },
  notifications: {
    enabled: true
  },
  ai: {
    defaultModel: 'llama-3.2-90b-vision-preview',
    autoSummarize: false,
    aiFormAutofill: false,
    localLlmEnabled: false,
    localLlmUrl: 'http://localhost:11434',
    agentPersona: 'helpful'
  },
  workspaces: {
    tabLayout: 'top',
    tabSleeping: 0,
    autoArchive: 0,
    splitViewDefault: false
  },
  shortcuts: {
    mouseGestures: false,
    customShortcuts: {}
  },
  network: {
    dohProvider: 'off',
    customUserAgent: '',
    proxyMode: 'system'
  },
  media: {
    autoplayPolicy: 'allow',
    autoPiP: false,
    forceDarkMode: false
  },
  sync: {
    syncKey: ''
  },
  extensions: []
};

function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (
      source[key] &&
      typeof source[key] === 'object' &&
      !Array.isArray(source[key]) &&
      target[key] &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    ) {
      result[key] = deepMerge(target[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

function setNestedValue(obj, path, value) {
  const keys = path.split('.');
  const result = { ...obj };
  let current = result;

  for (let i = 0; i < keys.length - 1; i++) {
    current[keys[i]] = { ...current[keys[i]] };
    current = current[keys[i]];
  }
  current[keys[keys.length - 1]] = value;
  return result;
}

function getNestedValue(obj, path) {
  const keys = path.split('.');
  let current = obj;
  for (const key of keys) {
    if (current == null) return undefined;
    current = current[key];
  }
  return current;
}

// Search engine URL templates
const SEARCH_ENGINES = {
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  yahoo: 'https://search.yahoo.com/search?p=',
  brave: 'https://search.brave.com/search?q=',
  ecosia: 'https://www.ecosia.org/search?q=',
  startpage: 'https://www.startpage.com/do/dsearch?query='
};

export function getSearchUrl(settings, query) {
  if (settings.searchEngine === 'custom' && settings.customSearchUrl) {
    return settings.customSearchUrl.replace('%s', encodeURIComponent(query));
  }
  const base = SEARCH_ENGINES[settings.searchEngine] || SEARCH_ENGINES.google;
  return base + encodeURIComponent(query);
}

export { SEARCH_ENGINES };

export default function useSettings() {
  const [settings, setSettings] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Deep merge with defaults to handle new setting keys
        return deepMerge(DEFAULT_SETTINGS, parsed);
      }
    } catch (e) {
      console.warn('Failed to load settings:', e);
    }
    return { ...DEFAULT_SETTINGS };
  });

  const isInitialMount = useRef(true);

  // Persist to localStorage on change
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      // Still apply reactive effects on initial mount
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  }, [settings]);

  // Apply reactive CSS effects
  useEffect(() => {
    const root = document.documentElement;

    // Accent color
    root.style.setProperty('--accent-color', settings.appearance.accentColor);

    // Compute hover color (slightly darker)
    try {
      const hex = settings.appearance.accentColor;
      const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - 20);
      const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - 20);
      const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - 20);
      root.style.setProperty('--accent-hover', `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`);
    } catch (e) {}

    // Font size
    const fontSizes = { small: '13px', medium: '14px', large: '16px' };
    root.style.setProperty('--base-font-size', fontSizes[settings.appearance.fontSize] || '14px');

    // Theme
    if (settings.appearance.theme === 'light') {
      root.setAttribute('data-theme', 'light');
    } else {
      root.removeAttribute('data-theme');
    }

    // Font scaling (accessibility)
    root.style.setProperty('--font-scale', settings.accessibility.fontScaling.toString());

    // High contrast
    if (settings.accessibility.highContrast) {
      root.setAttribute('data-high-contrast', 'true');
    } else {
      root.removeAttribute('data-high-contrast');
    }
  }, [
    settings.appearance.accentColor,
    settings.appearance.fontSize,
    settings.appearance.theme,
    settings.accessibility.fontScaling,
    settings.accessibility.highContrast
  ]);

  const updateSetting = useCallback((path, value) => {
    setSettings(prev => setNestedValue(prev, path, value));
  }, []);

  const getSetting = useCallback((path) => {
    return getNestedValue(settings, path);
  }, [settings]);

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS });
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const exportSettings = useCallback(() => {
    return JSON.stringify(settings, null, 2);
  }, [settings]);

  const importSettings = useCallback((jsonString) => {
    try {
      const parsed = JSON.parse(jsonString);
      setSettings(deepMerge(DEFAULT_SETTINGS, parsed));
      return true;
    } catch (e) {
      console.error('Failed to import settings:', e);
      return false;
    }
  }, []);

  return {
    settings,
    updateSetting,
    getSetting,
    resetSettings,
    exportSettings,
    importSettings,
    DEFAULT_SETTINGS
  };
}
