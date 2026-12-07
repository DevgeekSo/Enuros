import { supabase } from './supabaseClient';

/**
 * Fetch all bookmarks for a client ID.
 * @param {string} clientId The sync/client key.
 */
export async function fetchBookmarks(clientId) {
  try {
    const { data, error } = await supabase
      .from('bookmarks')
      .select('*')
      .eq('client_id', clientId)
      .order('created_at', { ascending: true });
    
    if (error) {
      console.warn('Error fetching bookmarks:', error.message);
      return null;
    }
    return data;
  } catch (e) {
    console.warn('Supabase not fully configured or accessible:', e);
    return null;
  }
}

/**
 * Sync bookmarks list to Supabase.
 * Deletes all existing bookmarks for the client ID and inserts the current list.
 * @param {string} clientId The sync/client key.
 * @param {Array} bookmarksList The array of current bookmarks.
 */
export async function syncBookmarks(clientId, bookmarksList) {
  try {
    // 1. Delete existing
    const { error: deleteError } = await supabase
      .from('bookmarks')
      .delete()
      .eq('client_id', clientId);
      
    if (deleteError) throw deleteError;

    if (bookmarksList.length === 0) return true;

    // 2. Insert new ones
    const rows = bookmarksList.map(b => ({
      client_id: clientId,
      url: b.url,
      title: b.title,
      favicon: b.favicon || null
    }));

    const { error: insertError } = await supabase
      .from('bookmarks')
      .insert(rows);

    if (insertError) throw insertError;
    return true;
  } catch (e) {
    console.warn('Error syncing bookmarks:', e.message || e);
    return false;
  }
}

/**
 * Fetch all tabs and their messages for a client ID.
 * @param {string} clientId The sync/client key.
 */
export async function fetchTabsAndMessages(clientId) {
  try {
    // Fetch tabs
    const { data: tabs, error: tabsError } = await supabase
      .from('tabs')
      .select('*')
      .eq('client_id', clientId)
      .order('created_at', { ascending: true });

    if (tabsError) throw tabsError;
    if (!tabs || tabs.length === 0) return null;

    // Fetch messages for these tabs
    const tabIds = tabs.map(t => String(t.id));
    const { data: messages, error: msgsError } = await supabase
      .from('messages')
      .select('*')
      .in('tab_id', tabIds)
      .order('created_at', { ascending: true });

    if (msgsError) throw msgsError;

    // Group messages by tab_id
    const messagesByTab = {};
    tabIds.forEach(id => {
      messagesByTab[id] = [];
    });
    if (messages) {
      messages.forEach(m => {
        messagesByTab[m.tab_id].push({
          role: m.role,
          text: m.text,
          type: m.type || undefined
        });
      });
    }

    // Map back to chat history format
    return tabs.map(t => ({
      id: isNaN(t.id) ? t.id : parseInt(t.id, 10), // Convert numeric string IDs back to numbers
      title: t.title,
      url: t.url || '',
      favicon: t.favicon || undefined,
      isRunning: t.is_running || false,
      isPaused: t.is_paused || false,
      mode: 'browsing', // Default mode
      messages: messagesByTab[t.id] || []
    }));
  } catch (e) {
    console.warn('Error fetching tabs/messages:', e.message || e);
    return null;
  }
}

/**
 * Upsert a tab row.
 * @param {string} clientId The sync/client key.
 * @param {Object} tab The tab object.
 */
export async function upsertTab(clientId, tab) {
  try {
    const { error } = await supabase
      .from('tabs')
      .upsert({
        id: String(tab.id),
        client_id: clientId,
        title: tab.title || 'New Tab',
        url: tab.url || '',
        favicon: tab.favicon || null,
        is_running: tab.isRunning || false,
        is_paused: tab.isPaused || false
      });
    if (error) throw error;
    return true;
  } catch (e) {
    console.warn('Error upserting tab:', e.message || e);
    return false;
  }
}

/**
 * Delete a tab from the database.
 * @param {string|number} tabId The tab ID.
 */
export async function dbDeleteTab(tabId) {
  try {
    const { error } = await supabase
      .from('tabs')
      .delete()
      .eq('id', String(tabId));
    if (error) throw error;
    return true;
  } catch (e) {
    console.warn('Error deleting tab:', e.message || e);
    return false;
  }
}

/**
 * Sync messages list for a tab by overwriting the messages for that tab in Supabase.
 * @param {string|number} tabId The tab ID.
 * @param {Array} messagesList The messages array.
 */
export async function syncMessagesForTab(tabId, messagesList) {
  try {
    // 1. Delete existing messages for this tab
    const { error: deleteError } = await supabase
      .from('messages')
      .delete()
      .eq('tab_id', String(tabId));

    if (deleteError) throw deleteError;
    if (messagesList.length === 0) return true;

    // 2. Insert new ones
    const rows = messagesList.map(m => ({
      tab_id: String(tabId),
      role: m.role,
      text: m.text,
      type: m.type || null
    }));

    const { error: insertError } = await supabase
      .from('messages')
      .insert(rows);

    if (insertError) throw insertError;
    return true;
  } catch (e) {
    console.warn('Error syncing messages for tab:', e.message || e);
    return false;
  }
}

/**
 * Fetch a single tab and its messages by tab ID.
 * @param {string|number} tabId The tab ID.
 */
export async function fetchTabById(tabId) {
  try {
    const { data: tab, error: tabError } = await supabase
      .from('tabs')
      .select('*')
      .eq('id', String(tabId))
      .maybeSingle();

    if (tabError) throw tabError;
    if (!tab) return null;

    const { data: messages, error: msgsError } = await supabase
      .from('messages')
      .select('*')
      .eq('tab_id', String(tabId))
      .order('created_at', { ascending: true });

    if (msgsError) throw msgsError;

    return {
      id: isNaN(tab.id) ? tab.id : parseInt(tab.id, 10),
      title: tab.title,
      url: tab.url || '',
      favicon: tab.favicon || undefined,
      isRunning: tab.is_running || false,
      isPaused: tab.is_paused || false,
      mode: 'browsing', // Default mode
      messages: messages ? messages.map(m => ({
        role: m.role,
        text: m.text,
        type: m.type || undefined
      })) : []
    };
  } catch (e) {
    console.warn('Error fetching tab by ID:', e.message || e);
    return null;
  }
}

