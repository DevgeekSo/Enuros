import { supabase } from './supabaseClient';

/**
 * Helper to get user-scoped localStorage key
 */
function getStorageKey(userId, key) {
  const safeId = userId || 'guest';
  return `enuros_${safeId}_${key}`;
}

function getCachedData(userId, key, legacyKey) {
  const uid = userId || 'guest';
  try {
    const primary = localStorage.getItem(getStorageKey(uid, key));
    if (primary) {
      const parsed = JSON.parse(primary);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    // Check guest key if uid is a user
    if (uid !== 'guest') {
      const guestVal = localStorage.getItem(getStorageKey('guest', key));
      if (guestVal) {
        const parsed = JSON.parse(guestVal);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localStorage.setItem(getStorageKey(uid, key), guestVal);
          return parsed;
        }
      }
    }
    // Check legacy key
    if (legacyKey) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localStorage.setItem(getStorageKey(uid, key), legacy);
          return parsed;
        }
      }
    }
    if (primary) return JSON.parse(primary);
  } catch {}
  return [];
}

// ============================================================================
// 1. BOOKMARKS
// ============================================================================

export async function fetchBookmarks(userId) {
  const uid = userId || 'guest';
  if (uid === 'guest') {
    return getCachedData('guest', 'bookmarks', 'aimy_bookmarks');
  }

  try {
    const { data, error } = await supabase
      .from('bookmarks')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: true });

    if (error) {
      return getCachedData(uid, 'bookmarks', 'aimy_bookmarks');
    }

    if (data && data.length > 0) {
      const normalized = data.map(b => ({
        id: b.id,
        title: b.title,
        url: b.url,
        favicon: b.favicon || null,
        folder: b.folder || 'Default'
      }));
      localStorage.setItem(getStorageKey(uid, 'bookmarks'), JSON.stringify(normalized));
      return normalized;
    }

    return getCachedData(uid, 'bookmarks', 'aimy_bookmarks');
  } catch (e) {
    return getCachedData(uid, 'bookmarks', 'aimy_bookmarks');
  }
}

export async function syncBookmarks(userId, bookmarksList) {
  if (!userId) {
    localStorage.setItem(getStorageKey('guest', 'bookmarks'), JSON.stringify(bookmarksList));
    return true;
  }

  // Always cache locally per-user immediately
  localStorage.setItem(getStorageKey(userId, 'bookmarks'), JSON.stringify(bookmarksList));

  try {
    // 1. Delete existing for this user
    const { error: deleteError } = await supabase
      .from('bookmarks')
      .delete()
      .eq('user_id', userId);

    if (deleteError) {
      console.warn('[Sync] Bookmarks delete warning:', deleteError.message);
    }

    if (!bookmarksList || bookmarksList.length === 0) return true;

    // 2. Insert rows with user_id
    const rows = bookmarksList.map(b => ({
      user_id: userId,
      url: b.url,
      title: b.title,
      favicon: b.favicon || null,
      folder: b.folder || 'Default'
    }));

    const { error: insertError } = await supabase
      .from('bookmarks')
      .insert(rows);

    if (insertError) {
      console.warn('[Sync] Bookmarks insert warning:', insertError.message);
    }
    return true;
  } catch (e) {
    console.warn('[Sync] Bookmarks sync exception:', e);
    return false;
  }
}

// ============================================================================
// 2. BROWSING HISTORY
// ============================================================================

export async function fetchBrowsingHistory(userId) {
  const uid = userId || 'guest';
  if (uid === 'guest') {
    return getCachedData('guest', 'history', 'aimy_browsing_history');
  }

  try {
    const { data, error } = await supabase
      .from('browsing_history')
      .select('*')
      .eq('user_id', uid)
      .order('visited_at', { ascending: false })
      .limit(300);

    if (error) {
      return getCachedData(uid, 'history', 'aimy_browsing_history');
    }

    if (data && data.length > 0) {
      const items = data.map(h => ({
        id: h.id,
        url: h.url,
        title: h.title,
        favicon: h.favicon,
        timestamp: new Date(h.visited_at).getTime()
      }));
      localStorage.setItem(getStorageKey(uid, 'history'), JSON.stringify(items));
      return items;
    }

    return getCachedData(uid, 'history', 'aimy_browsing_history');
  } catch (e) {
    return getCachedData(uid, 'history', 'aimy_browsing_history');
  }
}

export async function addHistoryEntry(userId, entry) {
  if (!entry || !entry.url) return;

  // Local cache update
  try {
    const key = getStorageKey(userId, 'history');
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter(h => h.url !== entry.url);
    const updated = [
      {
        id: entry.id || Date.now(),
        url: entry.url,
        title: entry.title || entry.url,
        favicon: entry.favicon || null,
        timestamp: entry.timestamp || Date.now()
      },
      ...filtered
    ].slice(0, 500);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {}

  if (!userId) return;

  // Supabase persist
  try {
    await supabase
      .from('browsing_history')
      .insert({
        user_id: userId,
        url: entry.url,
        title: entry.title || entry.url,
        favicon: entry.favicon || null,
        visited_at: new Date(entry.timestamp || Date.now()).toISOString()
      });
  } catch (e) {
    console.warn('[Sync] addHistoryEntry Supabase error:', e);
  }
}

export async function deleteHistoryEntry(userId, historyId) {
  try {
    const key = getStorageKey(userId, 'history');
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const updated = existing.filter(h => h.id !== historyId);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {}

  if (!userId) return;

  try {
    await supabase
      .from('browsing_history')
      .delete()
      .eq('id', historyId)
      .eq('user_id', userId);
  } catch (e) {}
}

export async function clearBrowsingHistory(userId) {
  try {
    localStorage.removeItem(getStorageKey(userId, 'history'));
  } catch (e) {}

  if (!userId) return;

  try {
    await supabase
      .from('browsing_history')
      .delete()
      .eq('user_id', userId);
  } catch (e) {}
}

// ============================================================================
// 3. SEARCHES / SEARCH HISTORY
// ============================================================================

export async function fetchSearches(userId) {
  const uid = userId || 'guest';
  if (uid === 'guest') {
    return getCachedData('guest', 'searches', 'aimy_searches');
  }

  try {
    const { data, error } = await supabase
      .from('searches')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      return getCachedData(uid, 'searches', 'aimy_searches');
    }

    if (data && data.length > 0) {
      const items = data.map(s => ({
        id: s.id,
        query: s.query,
        engine: s.engine || 'google',
        type: s.search_type || 'web',
        timestamp: new Date(s.created_at).getTime()
      }));
      localStorage.setItem(getStorageKey(uid, 'searches'), JSON.stringify(items));
      return items;
    }

    return getCachedData(uid, 'searches', 'aimy_searches');
  } catch (e) {
    return getCachedData(uid, 'searches', 'aimy_searches');
  }
}

export async function addSearchEntry(userId, query, engine = 'google', searchType = 'web') {
  if (!query || !query.trim()) return;

  try {
    const key = getStorageKey(userId, 'searches');
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter(s => s.query.toLowerCase() !== query.trim().toLowerCase());
    const updated = [
      {
        id: Date.now(),
        query: query.trim(),
        engine,
        type: searchType,
        timestamp: Date.now()
      },
      ...filtered
    ].slice(0, 100);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {}

  if (!userId) return;

  try {
    await supabase
      .from('searches')
      .insert({
        user_id: userId,
        query: query.trim(),
        engine,
        search_type: searchType
      });
  } catch (e) {}
}

export async function clearSearches(userId) {
  try {
    localStorage.removeItem(getStorageKey(userId, 'searches'));
  } catch (e) {}

  if (!userId) return;

  try {
    await supabase
      .from('searches')
      .delete()
      .eq('user_id', userId);
  } catch (e) {}
}

// ============================================================================
// 4. AUTOMATIONS
// ============================================================================

export async function fetchAutomations(userId) {
  const uid = userId || 'guest';
  if (uid === 'guest') {
    return getCachedData('guest', 'automations', 'aimy_automations');
  }

  try {
    const { data, error } = await supabase
      .from('automations')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });

    if (error) {
      return getCachedData(uid, 'automations', 'aimy_automations');
    }

    if (data && data.length > 0) {
      const items = data.map(a => ({
        id: a.id,
        task: a.task,
        title: a.title,
        scheduleType: a.schedule_type || 'none',
        scheduleValue: a.schedule_value || '',
        nextRun: a.next_run_at ? new Date(a.next_run_at).getTime() : null,
        isActive: a.is_active !== false
      }));
      localStorage.setItem(getStorageKey(uid, 'automations'), JSON.stringify(items));
      return items;
    }

    return getCachedData(uid, 'automations', 'aimy_automations');
  } catch (e) {
    return getCachedData(uid, 'automations', 'aimy_automations');
  }
}

export async function saveAutomation(userId, automation) {
  if (!automation || !automation.task) return;

  // Local cache
  try {
    const key = getStorageKey(userId, 'automations');
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const existingIdx = existing.findIndex(a => a.id === automation.id);
    let updated;
    if (existingIdx >= 0) {
      updated = [...existing];
      updated[existingIdx] = automation;
    } else {
      updated = [automation, ...existing];
    }
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {}

  if (!userId) return;

  try {
    await supabase
      .from('automations')
      .upsert({
        id: automation.id || undefined,
        user_id: userId,
        title: automation.title || automation.task.substring(0, 40),
        task: automation.task,
        schedule_type: automation.scheduleType || 'none',
        schedule_value: automation.scheduleValue || null,
        next_run_at: automation.nextRun ? new Date(automation.nextRun).toISOString() : null,
        is_active: automation.isActive !== false,
        updated_at: new Date().toISOString()
      });
  } catch (e) {
    console.warn('[Sync] saveAutomation error:', e);
  }
}

export async function deleteAutomation(userId, automationId) {
  try {
    const key = getStorageKey(userId, 'automations');
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const updated = existing.filter(a => a.id !== automationId);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {}

  if (!userId) return;

  try {
    await supabase
      .from('automations')
      .delete()
      .eq('id', automationId)
      .eq('user_id', userId);
  } catch (e) {}
}

// ============================================================================
// 5. TABS & SESSIONS
// ============================================================================

export async function fetchTabsAndMessages(userId, tabSyncKey) {
  if (!userId) return null;

  try {
    const { data: tabs, error: tabsError } = await supabase
      .from('tabs')
      .select('*')
      .eq('user_id', userId)
      .eq('client_id', tabSyncKey)
      .order('created_at', { ascending: true });

    if (tabsError || !tabs || tabs.length === 0) return null;

    const tabIds = tabs.map(t => String(t.id));
    const { data: messages, error: msgsError } = await supabase
      .from('messages')
      .select('*')
      .eq('user_id', userId)
      .in('tab_id', tabIds)
      .order('created_at', { ascending: true });

    const messagesByTab = {};
    tabIds.forEach(id => {
      messagesByTab[id] = [];
    });
    if (messages) {
      messages.forEach(m => {
        if (messagesByTab[m.tab_id]) {
          messagesByTab[m.tab_id].push({
            role: m.role,
            text: m.text,
            type: m.type || undefined
          });
        }
      });
    }

    return tabs.map(t => ({
      id: isNaN(t.id) ? t.id : parseInt(t.id, 10),
      title: t.title,
      url: t.url || '',
      favicon: t.favicon || undefined,
      isRunning: t.is_running || false,
      isPaused: t.is_paused || false,
      mode: 'browsing',
      messages: messagesByTab[t.id] || []
    }));
  } catch (e) {
    console.warn('[Sync] fetchTabsAndMessages error:', e);
    return null;
  }
}

export async function upsertTab(userId, tabSyncKey, tab) {
  if (!userId || !tab) return false;

  try {
    const { error } = await supabase
      .from('tabs')
      .upsert({
        id: String(tab.id),
        user_id: userId,
        client_id: tabSyncKey,
        title: tab.title || 'New Tab',
        url: tab.url || '',
        favicon: tab.favicon || null,
        is_running: tab.isRunning || false,
        is_paused: tab.isPaused || false,
        updated_at: new Date().toISOString()
      });
    if (error) throw error;
    return true;
  } catch (e) {
    return false;
  }
}

export async function dbDeleteTab(userId, tabId) {
  if (!userId || !tabId) return false;

  try {
    await supabase
      .from('messages')
      .delete()
      .eq('tab_id', String(tabId))
      .eq('user_id', userId);

    await supabase
      .from('tabs')
      .delete()
      .eq('id', String(tabId))
      .eq('user_id', userId);

    return true;
  } catch (e) {
    return false;
  }
}

export async function syncMessagesForTab(userId, tabId, messagesList) {
  if (!userId || !tabId) return false;

  try {
    await supabase
      .from('messages')
      .delete()
      .eq('tab_id', String(tabId))
      .eq('user_id', userId);

    if (!messagesList || messagesList.length === 0) return true;

    const rows = messagesList.map(m => ({
      tab_id: String(tabId),
      user_id: userId,
      role: m.role,
      text: m.text,
      type: m.type || null
    }));

    await supabase
      .from('messages')
      .insert(rows);

    return true;
  } catch (e) {
    return false;
  }
}

export async function fetchTabById(userId, tabId) {
  if (!userId || !tabId) return null;

  try {
    const { data: tab, error: tabError } = await supabase
      .from('tabs')
      .select('*')
      .eq('id', String(tabId))
      .eq('user_id', userId)
      .maybeSingle();

    if (tabError || !tab) return null;

    const { data: messages } = await supabase
      .from('messages')
      .select('*')
      .eq('tab_id', String(tabId))
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    return {
      id: isNaN(tab.id) ? tab.id : parseInt(tab.id, 10),
      title: tab.title,
      url: tab.url || '',
      favicon: tab.favicon || undefined,
      isRunning: tab.is_running || false,
      isPaused: tab.is_paused || false,
      mode: 'browsing',
      messages: messages ? messages.map(m => ({
        role: m.role,
        text: m.text,
        type: m.type || undefined
      })) : []
    };
  } catch (e) {
    return null;
  }
}
