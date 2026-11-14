(() => {
  'use strict';
  const headKey = 'syrinSyncHead';
  const prefix = 'syrinSyncData_';
  const enqueue = SyrinNext.serialize();
  const fields = { favorites: ['id', 1000], blockedAuthors: ['key', 500], blockedKeywords: [null, 100] };
  const collections = { blocked: 'blockedAuthors', keywords: 'blockedKeywords', favorites: 'favorites' };
  const utf8 = value => new TextEncoder().encode(value).length;

  async function migrate() {
    const local = await chrome.storage.local.get(null);
    if (local.syrinDataVersion === 1) return;
    const sync = await chrome.storage.sync.get({ blockedSync: [], blockedKw: [], favIds: [] });
    const backup = Object.fromEntries(['favorites', 'blockedAuthors', 'blockedKeywords', 'seenIds', 'favQueue', 'fbBlockedAccounts'].filter(key => key in local).map(key => [key, local[key]]));
    await chrome.storage.local.set({ syrinLegacyBackup: backup, syrinDataVersion: 1, ...(local.favQueue && !local.favQueue.sessionId ? { favQueue: null } : {}), syrinLegacySyncKeys: sync.blockedSync, syrinUnpublishedAuthors: (local.blockedAuthors || []).map(item => item.key).filter(key => !sync.blockedSync.includes(key)), syrinUnpublishedFavorites: (local.favorites || []).map(item => item.id).filter(id => !sync.favIds.includes(id)), syrinUnpublishedKeywords: (local.blockedKeywords || []).filter(word => !sync.blockedKw.includes(word)), favoriteIds: [...new Set([...(sync.favIds || []), ...(local.favorites || []).map(item => item.id)])] });
  }

  function chunks(text, revision) {
    const result = {};
    let value = '', index = 0, bytes = SyrinNext.bytes(`${prefix}${revision}_${index}`, '');
    for (const char of text) {
      const size = utf8(JSON.stringify(char)) - 2;
      if (bytes + size > 7500 && value) {
        result[`${prefix}${revision}_${index++}`] = value;
        value = ''; bytes = SyrinNext.bytes(`${prefix}${revision}_${index}`, '');
      }
      value += char; bytes += size;
    }
    result[`${prefix}${revision}_${index}`] = value;
    return result;
  }

  function members(local) {
    return { blocked: (local.blockedAuthors || []).map(item => item.key), keywords: local.blockedKeywords || [], favorites: local.favoriteIds || [] };
  }

  function membership(local) {
    return local.syrinMembership || Object.fromEntries(Object.entries(members(local)).map(([name, ids]) => [name, [...new Set(ids)].map(id => [id, 0, 'legacy', 0])]));
  }

  function merge(left, right) {
    return Object.fromEntries(Object.keys(collections).map(name => {
      const records = new Map(left[name].map(record => [record[0], record]));
      for (const record of right[name]) {
        const old = records.get(record[0]);
        if (!old || record[1] > old[1] || (record[1] === old[1] && (record[3] > old[3] || (record[3] === old[3] && record[2] > old[2])))) records.set(record[0], record);
      }
      return [name, [...records.values()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)];
    }));
  }

  function encode(state) {
    const devices = [...new Set(Object.values(state).flat().map(record => record[2]))].sort();
    return { devices, ...Object.fromEntries(Object.keys(collections).map(name => [name, state[name].map(([id, counter, device, removed]) => [id, counter, devices.indexOf(device), removed])])) };
  }

  function decode(data) {
    if (!data || !Array.isArray(data.devices) || data.devices.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id))) return null;
    const state = {};
    for (const name of Object.keys(collections)) {
      if (!Array.isArray(data[name])) return null;
      const seen = new Set(); state[name] = [];
      for (const record of data[name]) {
        if (!Array.isArray(record) || record.length !== 4) return null;
        const [id, counter, device, removed] = record;
        if (typeof id !== 'string' || !id || id.length > (name === 'keywords' ? 60 : 200) || (name !== 'keywords' && !/^(fb|tt|yt|ig|x):\S+$/.test(id)) || seen.has(id)) return null;
        if (!Number.isSafeInteger(counter) || counter < 0 || counter >= Number.MAX_SAFE_INTEGER || !Number.isInteger(device) || device < 0 || device >= data.devices.length || ![0, 1].includes(removed)) return null;
        seen.add(id); state[name].push([id, counter, data.devices[device], removed]);
      }
    }
    return merge({ blocked: [], keywords: [], favorites: [] }, state);
  }

  function materialize(state, local) {
    const active = Object.fromEntries(Object.keys(collections).map(name => [name, state[name].filter(record => !record[3]).map(record => record[0])]));
    const existing = new Map((local.blockedAuthors || []).map(item => [item.key, item]));
    const favoriteIds = new Set(active.favorites);
    return {
      blockedAuthors: active.blocked.map(key => existing.get(key) || { key, author: key.slice(key.indexOf(':') + 1), platform: platform(key), ts: Date.now() }),
      blockedKeywords: active.keywords, favoriteIds: active.favorites,
      favorites: (local.favorites || []).filter(item => favoriteIds.has(item.id))
    };
  }

  async function saveCollections(local, update) {
    const state = membership(local), desired = members({ ...local, ...update });
    const device = local.syrinDeviceId || crypto.randomUUID();
    const counter = Math.max(local.syrinSyncClock || 0, ...Object.values(state).flat().map(record => record[1])) + 1;
    const changes = { blocked: [], keywords: [], favorites: [] };
    for (const name of Object.keys(collections)) {
      const records = new Map(state[name].map(record => [record[0], record]));
      const active = new Set(desired[name]);
      for (const id of new Set([...records.keys(), ...active])) {
        const old = records.get(id), removed = active.has(id) ? 0 : 1;
        if ((!old && !removed) || (old && old[3] !== removed)) changes[name].push([id, counter, device, removed]);
      }
    }
    const changed = Object.values(changes).some(records => records.length);
    await chrome.storage.local.set({ ...update, syrinMembership: merge(state, changes), syrinDeviceId: device, syrinSyncClock: changed ? counter : counter - 1, ...(changed ? { syrinSyncStatus: { state: 'local-only', reason: 'pending-write', at: Date.now() } } : {}) });
    if (!changed && local.syrinMembership) return { ok: true, synced: local.syrinSyncStatus?.state === 'synced' };
    return publish();
  }

  async function publish() {
    const local = await chrome.storage.local.get(null);
    const state = membership(local);
    const text = JSON.stringify(encode(state));
    if (utf8(text) > 40000 || Object.entries(collections).some(([name, collection]) => state[name].filter(record => !record[3]).length > fields[collection][1])) {
      await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'capacity', at: Date.now() } });
      return { ok: true, synced: false };
    }
    const revision = `${Date.now().toString(36)}_${crypto.randomUUID()}`;
    const values = chunks(text, revision);
    const previous = await chrome.storage.sync.get(headKey);
    try {
      await chrome.storage.sync.set(values);
      const head = { version: 2, revision, parts: Object.keys(values).length, bytes: utf8(text) };
      await chrome.storage.sync.set({ [headKey]: head });
    } catch (error) {
      await chrome.storage.sync.remove(Object.keys(values)).catch(() => {});
      await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'write-failed', at: Date.now() } });
      return { ok: true, synced: false, error: String(error) };
    }
    await chrome.storage.local.set({ syrinMembership: state, syrinDeviceId: local.syrinDeviceId || crypto.randomUUID(), syrinAppliedRevision: revision, syrinUnpublishedAuthors: [], syrinUnpublishedFavorites: [], syrinUnpublishedKeywords: [], syrinSyncStatus: { state: 'synced', at: Date.now() } });
    if (previous[headKey]?.revision) await chrome.storage.sync.remove(Array.from({ length: previous[headKey].parts }, (_, index) => `${prefix}${previous[headKey].revision}_${index}`)).catch(() => {});
    return { ok: true, synced: true };
  }

  async function pull() {
    const sync = await chrome.storage.sync.get(null);
    const local = { blockedAuthors: [], blockedKeywords: [], favorites: [], favoriteIds: [], syrinLegacySyncKeys: [], syrinAppliedRevision: '', syrinSyncStatus: null, syrinUnpublishedAuthors: [], syrinUnpublishedFavorites: [], syrinUnpublishedKeywords: [], ...await chrome.storage.local.get(null) };
    const head = sync[headKey];
    if (local.syrinSyncStatus?.reason === 'pending-write' && (!head || head.revision === local.syrinAppliedRevision)) { await publish(); return; }
    if (!head) {
      if (local.syrinMembership) return;
      if (!Array.isArray(sync.blockedSync)) return;
      const incoming = new Set(sync.blockedSync.filter(key => typeof key === 'string'));
      const removed = new Set(local.syrinLegacySyncKeys.filter(key => !incoming.has(key)));
      const map = new Map(local.blockedAuthors.filter(item => !removed.has(item.key)).map(item => [item.key, item]));
      for (const key of incoming) if (!map.has(key)) map.set(key, { key, author: key.slice(key.indexOf(':') + 1), platform: platform(key), ts: Date.now() });
      await chrome.storage.local.set({ blockedAuthors: [...map.values()], syrinLegacySyncKeys: [...incoming], ...(map.size > fields.blockedAuthors[1] ? { syrinSyncStatus: { state: 'local-only', reason: 'merge-capacity', at: Date.now() } } : {}) });
      return;
    }
    if (![1, 2].includes(head.version) || !Number.isInteger(head.parts) || head.parts < 1 || head.parts > 20 || !Number.isInteger(head.bytes) || head.bytes < 0 || head.bytes > 40000 || head.revision === local.syrinAppliedRevision) return;
    const parts = Array.from({ length: head.parts }, (_, index) => sync[`${prefix}${head.revision}_${index}`]);
    if (parts.some(part => typeof part !== 'string')) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'pending', at: Date.now() } }); return; }
    const text = parts.join('');
    if (utf8(text) !== head.bytes) return;
    let data;
    try { data = JSON.parse(text); } catch { return; }
    if (head.version === 2) {
      const incoming = decode(data);
      if (!incoming) return;
      const state = merge(membership(local), incoming);
      const differs = JSON.stringify(state) !== JSON.stringify(incoming);
      await chrome.storage.local.set({ ...materialize(state, local), syrinMembership: state, syrinDeviceId: local.syrinDeviceId || crypto.randomUUID(), syrinSyncClock: Math.max(local.syrinSyncClock || 0, ...Object.values(state).flat().map(record => record[1])), syrinAppliedRevision: head.revision, syrinSyncStatus: { state: differs ? 'local-only' : 'synced', ...(differs ? { reason: 'pending-write' } : {}), at: Date.now() } });
      if (differs) await publish();
      return;
    }
    if (local.syrinMembership) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'older-protocol', at: Date.now() } }); return; }
    if (!Array.isArray(data.blocked) || !Array.isArray(data.keywords) || !Array.isArray(data.favorites) || data.blocked.length > 500 || data.keywords.length > 100 || data.favorites.length > 1000) return;
    const existing = new Map(local.blockedAuthors.map(item => [item.key, item]));
    const blockedAuthors = [...new Set([...local.syrinUnpublishedAuthors.filter(key => existing.has(key)), ...data.blocked].filter(key => typeof key === 'string' && /^(fb|tt|yt|ig|x):/.test(key)))].map(key => existing.get(key) || { key, author: key.slice(key.indexOf(':') + 1), platform: platform(key), ts: Date.now() });
    if (blockedAuthors.length > 500) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'merge-capacity', at: Date.now() } }); return; }
    const keywords = [...new Set([...local.syrinUnpublishedKeywords, ...data.keywords.filter(value => typeof value === 'string').map(value => value.slice(0, 60))])];
    const favorites = [...new Set([...local.syrinUnpublishedFavorites, ...data.favorites.filter(value => typeof value === 'string')])];
    if (keywords.length > 100 || favorites.length > 1000) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'merge-capacity', at: Date.now() } }); return; }
    await chrome.storage.local.set({ blockedAuthors, blockedKeywords: keywords, favoriteIds: favorites, syrinAppliedRevision: head.revision, syrinSyncStatus: { state: 'synced', at: Date.now() } });
  }

  function platform(key) { return ({ fb: 'facebook', tt: 'tiktok', yt: 'youtube', ig: 'instagram', x: 'x' })[key.split(':')[0]] || 'facebook'; }

  function validate(collection, item) {
    if (collection === 'blockedKeywords') return typeof item === 'string' ? item.normalize('NFC').trim().toLowerCase().slice(0, 60) : null;
    if (!item || typeof item !== 'object') return null;
    if (collection === 'favorites') {
      const page = SyrinNext.cleanPage(item.page);
      if (!page || typeof item.id !== 'string' || !/^(fb|tt|yt|ig|x):\S+$/.test(item.id) || item.id.length > 200) return null;
      return { id: item.id, page, title: String(item.title || '').slice(0, 120), platform: SyrinNext.siteOf(page), note: String(item.note || '').slice(0, 200), folder: String(item.folder || '').slice(0, 30), ts: Number(item.ts) || Date.now() };
    }
    if (typeof item.key !== 'string' || !/^(fb|tt|yt|ig|x):\S+$/.test(item.key) || item.key.length > 200) return null;
    return { key: item.key, author: String(item.author || item.key.slice(item.key.indexOf(':') + 1)).slice(0, 150), platform: platform(item.key), ts: Number(item.ts) || Date.now() };
  }

  async function edit(message) {
    const spec = fields[message.collection];
    if (!spec || !Array.isArray(message.upserts) || !Array.isArray(message.remove)) return { ok: false, error: 'invalid-collection' };
    const [key, limit] = spec;
    await pull();
    const data = { [message.collection]: [], favoriteIds: [], ...await chrome.storage.local.get(null) };
    const removed = new Set(message.remove.filter(value => typeof value === 'string'));
    const map = new Map(data[message.collection].filter(item => !removed.has(key ? item[key] : item)).map(item => [key ? item[key] : item, item]));
    for (const raw of message.upserts) { const item = validate(message.collection, raw); if (!item) return { ok: false, error: 'invalid-item' }; map.set(key ? item[key] : item, item); }
    if (map.size > limit && map.size > data[message.collection].length) return { ok: false, error: 'collection-full', limit };
    const order = message.collection === 'favorites' && Array.isArray(message.order) ? [...new Set(message.order)].filter(id => map.has(id)) : [];
    const ordered = new Set(order);
    const values = [...order.map(id => map.get(id)), ...[...map].filter(([id]) => !ordered.has(id)).map(([, item]) => item)];
    const update = { [message.collection]: values };
    if (message.collection === 'favorites') {
      const ids = new Set(data.favoriteIds.filter(id => !removed.has(id)));
      for (const item of message.upserts) ids.add(item.id);
      update.favoriteIds = [...ids];
    }
    return saveCollections(data, update);
  }

  async function importLibrary(collections) {
    if (!collections || typeof collections !== 'object') return { ok: false, error: 'invalid-import' };
    await pull();
    const data = { favorites: [], blockedAuthors: [], blockedKeywords: [], favoriteIds: [], ...await chrome.storage.local.get(null) };
    const update = {};
    for (const [collection, values] of Object.entries(collections)) {
      const spec = fields[collection];
      if (!spec || !Array.isArray(values)) return { ok: false, error: 'invalid-import' };
      const [key, limit] = spec;
      const map = new Map(data[collection].map(item => [key ? item[key] : item, item]));
      for (const raw of values) {
        const item = validate(collection, raw);
        if (!item) return { ok: false, error: 'invalid-item' };
        const id = key ? item[key] : item;
        if (!map.has(id)) map.set(id, item);
      }
      if (map.size > limit) return { ok: false, error: 'collection-full', limit };
      update[collection] = [...map.values()];
    }
    if (update.favorites) update.favoriteIds = [...new Set([...data.favoriteIds, ...update.favorites.map(item => item.id)])];
    return saveCollections(data, update);
  }

  function execute(message) {
    return enqueue(async () => {
      await migrate();
      if (message.type === 'SN_BLOCK_RECORD') {
        const entry = message.entry;
        const profile = entry && SyrinNext.facebookProfile(entry.profile);
        if (!profile || profile.key !== entry.key || entry.verified !== true || typeof entry.operationId !== 'string') return { ok: false, error: 'invalid-block-record' };
        const stored = await chrome.storage.local.get({ fbBlockHistory: [] });
        if (stored.fbBlockHistory.some(item => item.operationId === entry.operationId)) return { ok: true };
        const record = { operationId: entry.operationId.slice(0, 80), key: profile.key, profile: profile.url, name: String(entry.name || '').slice(0, 150), account: /^\d{1,25}$/.test(entry.account || '') ? entry.account : null, at: Date.now(), verified: true };
        await chrome.storage.local.set({ fbBlockHistory: [...stored.fbBlockHistory, record].slice(-200) });
        return { ok: true };
      }
      if (message.type === 'SN_COLLECTION_EDIT') return edit(message);
      if (message.type === 'SN_LIBRARY_IMPORT') return importLibrary(message.collections);
      if (message.type === 'SN_SYNC_PULL') { await pull(); return { ok: true }; }
      if (message.type === 'SN_SYNC_RETRY') { await pull(); return publish(); }
      return { ok: false, error: 'unknown-operation' };
    });
  }
  globalThis.SyrinStore = Object.freeze({ migrate: () => enqueue(migrate), execute, onChanged: (changes, area) => {
    if (area === 'sync' && Object.keys(changes).some(key => key === headKey || key.startsWith(prefix) || ['blockedSync', 'blockedKw', 'favIds'].includes(key))) return enqueue(pull);
    return Promise.resolve();
  } });
})();
