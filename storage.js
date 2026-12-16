(() => {
  'use strict';
  const headKey = 'syrinSyncHead';
  const prefix = 'syrinSyncData_';
  const enqueue = SyrinNext.serialize();
  const fields = { favorites: ['id', 1000], blockedAuthors: ['key', 500], blockedKeywords: [null, 100] };
  const collections = { blocked: 'blockedAuthors', keywords: 'blockedKeywords', favorites: 'favorites' };
  const itemKeyPattern = /^(fb|tt|yt|ig|x):\S+$/;
  const seenLimit = 5000;
  const importedHistoryLimit = 2000;
  const backupLimits = Object.freeze({ favorites: 5000, blockedAuthors: 2500, blockedKeywords: 500, favoriteIds: 5000, seenIds: 10000, blockHistory: 2000 });
  const encoder = new TextEncoder();
  const utf8 = value => encoder.encode(value).length;
  const isPlainObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
  function isNonEmptyRetained(value) {
    if (value == null) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object') return Object.keys(value).length > 0;
    return true;
  }
  async function retainedVersion(value) {
    const bytes = encoder.encode(JSON.stringify(value ?? null));
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }
  function maxClock(state, base = 0) {
    let max = Number.isSafeInteger(base) && base >= 0 ? base : 0;
    for (const records of Object.values(state)) for (const record of records) if (record[1] > max) max = record[1];
    return max;
  }
  function chunkRevision(key) {
    if (!key.startsWith(prefix)) return null;
    const rest = key.slice(prefix.length);
    const split = rest.lastIndexOf('_');
    return split > 0 && /^\d+$/.test(rest.slice(split + 1)) ? rest.slice(0, split) : null;
  }

  async function migrate() {
    const local = await chrome.storage.local.get(null);
    if (local.syrinDataVersion === 1) return;
    const sync = await chrome.storage.sync.get({ blockedSync: [], blockedKw: [], favIds: [] });
    const blockedSync = Array.isArray(sync.blockedSync) ? sync.blockedSync.filter(key => typeof key === 'string') : [];
    const blockedKw = Array.isArray(sync.blockedKw) ? sync.blockedKw.filter(word => typeof word === 'string') : [];
    const favIds = Array.isArray(sync.favIds) ? sync.favIds.filter(id => typeof id === 'string') : [];
    const localAuthors = Array.isArray(local.blockedAuthors) ? local.blockedAuthors.map(item => item?.key).filter(key => typeof key === 'string') : [];
    const localFavorites = Array.isArray(local.favorites) ? local.favorites.map(item => item?.id).filter(id => typeof id === 'string') : [];
    const localKeywords = Array.isArray(local.blockedKeywords) ? local.blockedKeywords.filter(word => typeof word === 'string') : [];
    const backup = Object.fromEntries(['favorites', 'blockedAuthors', 'blockedKeywords', 'seenIds', 'favQueue', 'fbBlockedAccounts'].filter(key => key in local).map(key => [key, local[key]]));
    await chrome.storage.local.set({
      ...(Object.keys(backup).length ? { syrinLegacyBackup: backup } : {}),
      syrinDataVersion: 1,
      ...(local.favQueue && !local.favQueue.sessionId ? { favQueue: null } : {}),
      syrinLegacySyncKeys: blockedSync,
      syrinUnpublishedAuthors: localAuthors.filter(key => !blockedSync.includes(key)),
      syrinUnpublishedFavorites: localFavorites.filter(id => !favIds.includes(id)),
      syrinUnpublishedKeywords: localKeywords.filter(word => !blockedKw.includes(word)),
      favoriteIds: [...new Set([...favIds, ...localFavorites])]
    });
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
    return {
      blocked: Array.isArray(local.blockedAuthors) ? local.blockedAuthors.map(item => item?.key).filter(key => typeof key === 'string') : [],
      keywords: Array.isArray(local.blockedKeywords) ? local.blockedKeywords.filter(word => typeof word === 'string') : [],
      favorites: Array.isArray(local.favoriteIds) ? local.favoriteIds.filter(id => typeof id === 'string') : []
    };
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
        if (typeof id !== 'string' || !id || id.length > (name === 'keywords' ? 60 : 200) || (name !== 'keywords' && !itemKeyPattern.test(id)) || seen.has(id)) return null;
        if (!Number.isSafeInteger(counter) || counter < 0 || counter >= Number.MAX_SAFE_INTEGER || !Number.isInteger(device) || device < 0 || device >= data.devices.length || ![0, 1].includes(removed)) return null;
        seen.add(id); state[name].push([id, counter, data.devices[device], removed]);
      }
    }
    return merge({ blocked: [], keywords: [], favorites: [] }, state);
  }

  function materialize(state, local) {
    const active = Object.fromEntries(Object.keys(collections).map(name => [name, state[name].filter(record => !record[3]).map(record => record[0])]));
    const existing = new Map((Array.isArray(local.blockedAuthors) ? local.blockedAuthors : []).map(item => [item.key, item]));
    const favoriteIds = new Set(active.favorites);
    return {
      blockedAuthors: active.blocked.map(key => existing.get(key) || { key, author: key.slice(key.indexOf(':') + 1), platform: platform(key), ts: Date.now() }),
      blockedKeywords: active.keywords, favoriteIds: active.favorites,
      favorites: (Array.isArray(local.favorites) ? local.favorites : []).filter(item => favoriteIds.has(item.id))
    };
  }

  async function saveCollections(local, update, { deferPublish = false } = {}) {
    const state = membership(local), desired = members({ ...local, ...update });
    const device = local.syrinDeviceId || crypto.randomUUID();
    const counter = maxClock(state, local.syrinSyncClock) + 1;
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
    const pendingStatus = changed ? { state: deferPublish ? 'pending' : 'local-only', reason: 'pending-write', at: Date.now() } : null;
    await chrome.storage.local.set({ ...update, syrinMembership: merge(state, changes), syrinDeviceId: device, syrinSyncClock: changed ? counter : counter - 1, ...(pendingStatus ? { syrinSyncStatus: pendingStatus } : {}) });
    if (deferPublish) return { ok: true, synced: false, state: 'pending', pending: true };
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
    const allSync = await chrome.storage.sync.get(null);
    const previousHead = allSync[headKey];
    const previousRevision = typeof previousHead?.revision === 'string' && previousHead.revision ? previousHead.revision : '';
    const keepRevisions = new Set([revision, ...(previousRevision ? [previousRevision] : [])]);
    const orphaned = Object.keys(allSync).filter(key => key.startsWith(prefix) && !keepRevisions.has(chunkRevision(key)));
    if (orphaned.length) await chrome.storage.sync.remove(orphaned).catch(() => {});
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
    if (previousRevision) {
      const stalePrevious = Object.keys(allSync).filter(key => key.startsWith(prefix) && chunkRevision(key) === previousRevision);
      if (stalePrevious.length) await chrome.storage.sync.remove(stalePrevious).catch(() => {});
    }
    return { ok: true, synced: true };
  }

  async function pull() {
    const sync = await chrome.storage.sync.get(null);
    const local = { blockedAuthors: [], blockedKeywords: [], favorites: [], favoriteIds: [], syrinLegacySyncKeys: [], syrinAppliedRevision: '', syrinSyncStatus: null, syrinUnpublishedAuthors: [], syrinUnpublishedFavorites: [], syrinUnpublishedKeywords: [], ...await chrome.storage.local.get(null) };
    const head = sync[headKey];
    const hasPendingWrite = local.syrinSyncStatus?.reason === 'pending-write';
    if (hasPendingWrite && (!head || head.revision === local.syrinAppliedRevision)) { await publish(); return 'ok'; }
    if (!head) {
      if (local.syrinMembership) return 'ok';
      if (!Array.isArray(sync.blockedSync)) return 'ok';
      const incoming = new Set(sync.blockedSync.filter(key => typeof key === 'string'));
      const legacyKeys = Array.isArray(local.syrinLegacySyncKeys) ? local.syrinLegacySyncKeys : [];
      const removed = new Set(legacyKeys.filter(key => !incoming.has(key)));
      const map = new Map((Array.isArray(local.blockedAuthors) ? local.blockedAuthors : []).filter(item => !removed.has(item.key)).map(item => [item.key, item]));
      for (const key of incoming) if (!map.has(key)) map.set(key, { key, author: key.slice(key.indexOf(':') + 1), platform: platform(key), ts: Date.now() });
      await chrome.storage.local.set({ blockedAuthors: [...map.values()], syrinLegacySyncKeys: [...incoming], ...(map.size > fields.blockedAuthors[1] ? { syrinSyncStatus: { state: 'local-only', reason: 'merge-capacity', at: Date.now() } } : {}) });
      return 'ok';
    }
    const invalidRemote = async () => {
      if (!hasPendingWrite) await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'invalid-remote', at: Date.now() } });
      return 'invalid';
    };
    if (!isPlainObject(head) || ![1, 2].includes(head.version) || typeof head.revision !== 'string' || !head.revision || head.revision.length > 80 || !Number.isInteger(head.parts) || head.parts < 1 || head.parts > 20 || !Number.isInteger(head.bytes) || head.bytes < 0 || head.bytes > 40000) return invalidRemote();
    if (head.revision === local.syrinAppliedRevision) return 'ok';
    const parts = Array.from({ length: head.parts }, (_, index) => sync[`${prefix}${head.revision}_${index}`]);
    if (parts.some(part => typeof part !== 'string')) {
      await chrome.storage.local.set({ syrinSyncStatus: { state: 'pending', ...(hasPendingWrite ? { reason: 'pending-write' } : {}), at: Date.now() } });
      return 'pending';
    }
    const text = parts.join('');
    if (utf8(text) !== head.bytes) return invalidRemote();
    let data;
    try { data = JSON.parse(text); } catch { return invalidRemote(); }
    if (head.version === 2) {
      const incoming = decode(data);
      if (!incoming) return invalidRemote();
      const state = merge(membership(local), incoming);
      const differs = JSON.stringify(state) !== JSON.stringify(incoming);
      await chrome.storage.local.set({ ...materialize(state, local), syrinMembership: state, syrinDeviceId: local.syrinDeviceId || crypto.randomUUID(), syrinSyncClock: maxClock(state, local.syrinSyncClock), syrinAppliedRevision: head.revision, syrinSyncStatus: { state: differs ? 'local-only' : 'synced', ...(differs ? { reason: 'pending-write' } : {}), at: Date.now() } });
      if (differs) await publish();
      return 'ok';
    }
    if (local.syrinMembership) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'older-protocol', at: Date.now() } }); return 'ok'; }
    if (!isPlainObject(data) || !Array.isArray(data.blocked) || !Array.isArray(data.keywords) || !Array.isArray(data.favorites) || data.blocked.length > 500 || data.keywords.length > 100 || data.favorites.length > 1000) return invalidRemote();
    const existing = new Map((Array.isArray(local.blockedAuthors) ? local.blockedAuthors : []).map(item => [item.key, item]));
    const unpublishedAuthors = Array.isArray(local.syrinUnpublishedAuthors) ? local.syrinUnpublishedAuthors : [];
    const unpublishedKeywords = Array.isArray(local.syrinUnpublishedKeywords) ? local.syrinUnpublishedKeywords : [];
    const unpublishedFavorites = Array.isArray(local.syrinUnpublishedFavorites) ? local.syrinUnpublishedFavorites : [];
    const blockedAuthors = [...new Set([...unpublishedAuthors.filter(key => existing.has(key)), ...data.blocked].filter(key => typeof key === 'string' && itemKeyPattern.test(key)))].map(key => existing.get(key) || { key, author: key.slice(key.indexOf(':') + 1), platform: platform(key), ts: Date.now() });
    if (blockedAuthors.length > 500) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'merge-capacity', at: Date.now() } }); return 'ok'; }
    const keywords = [...new Set([...unpublishedKeywords, ...data.keywords.filter(value => typeof value === 'string').map(value => SyrinNext.clipText(value, 60)).filter(Boolean)])];
    const favorites = [...new Set([...unpublishedFavorites, ...data.favorites.filter(value => typeof value === 'string' && itemKeyPattern.test(value))])];
    if (keywords.length > 100 || favorites.length > 1000) { await chrome.storage.local.set({ syrinSyncStatus: { state: 'local-only', reason: 'merge-capacity', at: Date.now() } }); return 'ok'; }
    await chrome.storage.local.set({ blockedAuthors, blockedKeywords: keywords, favoriteIds: favorites, syrinAppliedRevision: head.revision, syrinSyncStatus: { state: 'synced', at: Date.now() } });
    return 'ok';
  }

  function platform(key) { return ({ fb: 'facebook', tt: 'tiktok', yt: 'youtube', ig: 'instagram', x: 'x' })[key.split(':')[0]] || 'facebook'; }

  function validate(collection, item) {
    if (collection === 'blockedKeywords') return typeof item === 'string' ? SyrinNext.clipText(item.normalize('NFC').trim().toLowerCase(), 60) : null;
    if (!item || typeof item !== 'object') return null;
    if (collection === 'favorites') {
      const page = SyrinNext.cleanPage(item.page);
      if (!page || typeof item.id !== 'string' || !itemKeyPattern.test(item.id) || item.id.length > 200) return null;
      return { id: item.id, page, title: SyrinNext.clipText(item.title || '', 120), platform: SyrinNext.siteOf(page), note: SyrinNext.clipText(item.note || '', 200), folder: SyrinNext.clipText(item.folder || '', 30), ts: Number(item.ts) || Date.now() };
    }
    if (typeof item.key !== 'string' || !itemKeyPattern.test(item.key) || item.key.length > 200) return null;
    return { key: item.key, author: SyrinNext.clipText(item.author || item.key.slice(item.key.indexOf(':') + 1), 150), platform: platform(item.key), ts: Number(item.ts) || Date.now() };
  }

  async function edit(message) {
    const spec = fields[message.collection];
    if (!spec || !Array.isArray(message.upserts) || !Array.isArray(message.remove)) return { ok: false, error: 'invalid-collection' };
    const [key, limit] = spec;
    const pullState = await pull();
    const data = { [message.collection]: [], favoriteIds: [], ...await chrome.storage.local.get(null) };
    const removed = new Set(message.remove.filter(value => typeof value === 'string'));
    const map = new Map(data[message.collection].filter(item => !removed.has(key ? item[key] : item)).map(item => [key ? item[key] : item, item]));
    const validated = [];
    for (const raw of message.upserts) { const item = validate(message.collection, raw); if (!item) return { ok: false, error: 'invalid-item' }; map.set(key ? item[key] : item, item); validated.push(item); }
    let favoriteIds;
    if (message.collection === 'favorites') {
      const ids = new Set(data.favoriteIds.filter(id => !removed.has(id)));
      for (const item of validated) ids.add(item.id);
      favoriteIds = [...ids];
      if (favoriteIds.length > limit && favoriteIds.length > data.favoriteIds.length) return { ok: false, error: 'collection-full', limit };
    }
    if (map.size > limit && map.size > data[message.collection].length) return { ok: false, error: 'collection-full', limit };
    const order = message.collection === 'favorites' && Array.isArray(message.order) ? [...new Set(message.order)].filter(id => map.has(id)) : [];
    const ordered = new Set(order);
    const values = [...order.map(id => map.get(id)), ...[...map].filter(([id]) => !ordered.has(id)).map(([, item]) => item)];
    const update = { [message.collection]: values, ...(favoriteIds ? { favoriteIds } : {}) };
    return saveCollections(data, update, { deferPublish: pullState === 'pending' });
  }

  async function importLibrary(collections) {
    if (!collections || typeof collections !== 'object') return { ok: false, error: 'invalid-import' };
    const pullState = await pull();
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
    if (update.favorites) {
      const mergedFavIds = [...new Set([...data.favoriteIds, ...update.favorites.map(item => item.id)])];
      if (mergedFavIds.length > fields.favorites[1] && mergedFavIds.length > data.favoriteIds.length) return { ok: false, error: 'collection-full', limit: fields.favorites[1] };
      update.favoriteIds = mergedFavIds;
    }
    return saveCollections(data, update, { deferPublish: pullState === 'pending' });
  }

  const preferenceKeys = ['hudMini', 'userVolume', 'userUnmuted', 'favLoop', 'pipSize', 'hudPos', ...Object.keys(SyrinNext.platforms).map(site => `hudPos_${site}`)];
  function sanitizeSetting(key, raw, fallback) {
    if (typeof raw !== typeof fallback || SyrinNext.bytes(key, raw) > 8192) return fallback;
    if (typeof raw === 'number') {
      if (!Number.isFinite(raw)) return fallback;
      const range = SyrinNext.settingRanges[key];
      if (range) return Math.round(Math.max(range[0], Math.min(range[1], raw)) / range[2]) * range[2];
      if (key === 'playbackRate') return Math.max(.0625, Math.min(16, raw));
    }
    if (key === 'language' && !['auto', 'en', 'vi'].includes(raw)) return fallback;
    return raw;
  }
  function sanitizePreference(key, value) {
    if (['hudMini', 'favLoop'].includes(key)) return typeof value === 'boolean' ? { ok: true, value } : { ok: false };
    if (key === 'userUnmuted') return value === null || typeof value === 'boolean' ? { ok: true, value } : { ok: false };
    if (key === 'userVolume') return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1) ? { ok: true, value } : { ok: false };
    if (key === 'pipSize') return isPlainObject(value) && Number.isFinite(value.w) && Number.isFinite(value.h) && value.w > 120 && value.h > 120 ? { ok: true, value: { w: value.w, h: value.h } } : { ok: false };
    if (key.startsWith('hudPos')) {
      if (value === null) return { ok: true, value: null };
      if (!isPlainObject(value) || !Number.isFinite(value.left) || !Number.isFinite(value.top)) return { ok: false };
      const cleaned = { left: value.left, top: value.top };
      if (Number.isFinite(value.ax)) cleaned.ax = value.ax;
      if (Number.isFinite(value.ay)) cleaned.ay = value.ay;
      return { ok: true, value: cleaned };
    }
    return { ok: false };
  }
  function snapshot(sync, local) {
    const cleanSettings = Object.fromEntries(Object.entries(SyrinNext.defaults).map(([key, fallback]) => [key, sanitizeSetting(key, sync[key], fallback)]));
    const cleanCollections = {};
    for (const [collection, [keyField]] of Object.entries(fields)) {
      const seen = new Set(), items = [];
      for (const raw of Array.isArray(local[collection]) ? local[collection] : []) {
        const item = validate(collection, raw);
        if (!item) continue;
        const id = keyField ? item[keyField] : item;
        if (seen.has(id)) continue;
        seen.add(id); items.push(item);
      }
      cleanCollections[collection] = items;
    }
    const cleanFavoriteIds = [...new Set([...(Array.isArray(local.favoriteIds) ? local.favoriteIds : []), ...cleanCollections.favorites.map(item => item.id)])].filter(id => typeof id === 'string' && id.length > 0 && id.length <= 200 && itemKeyPattern.test(id));
    const cleanPreferences = {};
    for (const key of preferenceKeys) {
      if (!(key in local)) continue;
      const result = sanitizePreference(key, local[key]);
      if (result.ok) cleanPreferences[key] = result.value;
    }
    const cleanSeenIds = [...new Set((Array.isArray(local.seenIds) ? local.seenIds : []).filter(id => typeof id === 'string' && id.length > 0 && id.length <= 200))].slice(-seenLimit);
    const historySeen = new Set(), cleanBlockHistory = [];
    for (const entry of [...(Array.isArray(local.fbBlockHistory) ? local.fbBlockHistory : []), ...(Array.isArray(local.fbImportedBlockHistory) ? local.fbImportedBlockHistory : [])]) {
      if (cleanBlockHistory.length >= backupLimits.blockHistory) break;
      if (!isPlainObject(entry)) continue;
      const profile = SyrinNext.facebookProfile(entry.profile);
      if (!profile || entry.key !== profile.key || typeof entry.operationId !== 'string' || !entry.operationId || entry.operationId.length > 80 || typeof entry.name !== 'string' || !Number.isFinite(entry.at) || entry.at < 0 || entry.at > 8.64e15) continue;
      if (historySeen.has(entry.operationId)) continue;
      historySeen.add(entry.operationId);
      cleanBlockHistory.push({ operationId: entry.operationId, key: profile.key, profile: profile.url, name: SyrinNext.clipText(entry.name, 300), account: /^\d{1,25}$/.test(entry.account || '') ? entry.account : null, at: entry.at, verified: entry.verified === true, ...(entry.imported ? { imported: true } : {}) });
    }
    return {
      product: 'Syrin Next', kind: 'full-backup', format: 1, createdAt: new Date().toISOString(),
      settings: cleanSettings, collections: cleanCollections, favoriteIds: cleanFavoriteIds,
      preferences: cleanPreferences, seenIds: cleanSeenIds, blockHistory: cleanBlockHistory
    };
  }
  function parseBackup(input) {
    const ids = (values, max, predicate) => Array.isArray(values) && values.length <= max && values.every(value => typeof value === 'string' && value.length > 0 && value.length <= 200 && predicate(value));
    if (!isPlainObject(input) || utf8(JSON.stringify(input)) > SyrinNext.backupLimit || input.product !== 'Syrin Next' || input.kind !== 'full-backup' || input.format !== 1 || typeof input.createdAt !== 'string' || !Number.isFinite(Date.parse(input.createdAt))) return null;
    if (!isPlainObject(input.settings) || !isPlainObject(input.collections) || !isPlainObject(input.preferences)) return null;
    const config = { ...SyrinNext.defaults };
    for (const [key, value] of Object.entries(input.settings)) {
      if (!Object.hasOwn(config, key) || typeof value !== typeof config[key]) return null;
      if (SyrinNext.bytes(key, value) > 8192) return null;
      const range = SyrinNext.settingRanges[key];
      if (typeof value === 'number' && (!Number.isFinite(value) || (range && (value < range[0] || value > range[1] || Math.abs(value / range[2] - Math.round(value / range[2])) > 1e-8)))) return null;
      if (key === 'language' && !['auto', 'en', 'vi'].includes(value)) return null;
      if (key === 'playbackRate' && (value < .0625 || value > 16)) return null;
      config[key] = value;
    }
    const collectionData = {};
    if (Object.keys(input.collections).some(key => !Object.hasOwn(fields, key))) return null;
    for (const [collection, [key]] of Object.entries(fields)) {
      if (!Array.isArray(input.collections[collection]) || input.collections[collection].length > backupLimits[collection]) return null;
      const values = input.collections[collection].map(item => validate(collection, item));
      if (values.some(item => !item) || new Set(values.map(item => key ? item[key] : item)).size !== values.length) return null;
      collectionData[collection] = values;
    }
    if (!ids(input.favoriteIds, backupLimits.favoriteIds, id => itemKeyPattern.test(id)) || !ids(input.seenIds, backupLimits.seenIds, () => true)) return null;
    const preferences = {};
    for (const [key, value] of Object.entries(input.preferences)) {
      if (!preferenceKeys.includes(key)) return null;
      if (['hudMini', 'favLoop'].includes(key) && typeof value !== 'boolean') return null;
      if (key === 'userUnmuted' && value !== null && typeof value !== 'boolean') return null;
      if (key === 'userVolume' && value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)) return null;
      if (key === 'pipSize' && (!isPlainObject(value) || !['w', 'h'].every(field => Number.isFinite(value[field]) && value[field] > 120))) return null;
      if (key.startsWith('hudPos') && value !== null && (!isPlainObject(value) || !['left', 'top'].every(field => Number.isFinite(value[field])) || Object.keys(value).some(field => !['left', 'top', 'ax', 'ay'].includes(field) || !Number.isFinite(value[field])))) return null;
      preferences[key] = key === 'pipSize' ? { w: value.w, h: value.h } : value;
    }
    if (!Array.isArray(input.blockHistory) || input.blockHistory.length > backupLimits.blockHistory) return null;
    const history = [];
    for (const entry of input.blockHistory) {
      if (!isPlainObject(entry)) return null;
      const profile = SyrinNext.facebookProfile(entry?.profile);
      if (!profile || entry.key !== profile.key || typeof entry.operationId !== 'string' || !entry.operationId || entry.operationId.length > 80 || typeof entry.name !== 'string' || entry.name.length > 300 || !Number.isFinite(entry.at) || entry.at < 0 || entry.at > 8.64e15 || (entry.account != null && !/^\d{1,25}$/.test(entry.account))) return null;
      history.push({ operationId: entry.operationId, key: profile.key, profile: profile.url, name: entry.name, account: entry.account || null, at: entry.at, verified: false, imported: true });
    }
    if (new Set(history.map(entry => entry.operationId)).size !== history.length) return null;
    return { product: 'Syrin Next', kind: 'full-backup', format: 1, createdAt: input.createdAt, settings: config, collections: collectionData, favoriteIds: [...new Set(input.favoriteIds)], seenIds: [...new Set(input.seenIds)], preferences, blockHistory: history };
  }
  async function restoreConfig(config) {
    const values = { ...config }, permissionsNeeded = [];
    for (const site of Object.keys(SyrinNext.platforms)) {
      if (site !== 'facebook' && values[site] && !await chrome.permissions.contains({ origins: SyrinNext.origins(site) })) { values[site] = false; permissionsNeeded.push(site); }
    }
    return { values, permissionsNeeded };
  }
  function mergeBackup(local, backup) {
    const update = { ...backup.preferences };
    for (const [collection, [key]] of Object.entries(fields)) {
      const map = new Map();
      for (const raw of Array.isArray(local[collection]) ? local[collection] : []) {
        const item = validate(collection, raw);
        if (item) map.set(key ? item[key] : item, item);
      }
      for (const item of backup.collections[collection]) if (!map.has(key ? item[key] : item)) map.set(key ? item[key] : item, item);
      update[collection] = [...map.values()];
    }
    update.favoriteIds = [...new Set([...(Array.isArray(local.favoriteIds) ? local.favoriteIds : []), ...backup.favoriteIds, ...update.favorites.map(item => item.id)])].filter(id => typeof id === 'string' && itemKeyPattern.test(id));
    update.seenIds = [...new Set([...(Array.isArray(local.seenIds) ? local.seenIds : []), ...backup.seenIds])].slice(-seenLimit);
    const confirmed = new Set((Array.isArray(local.fbBlockHistory) ? local.fbBlockHistory : []).map(entry => entry.operationId));
    const history = new Map((Array.isArray(local.fbImportedBlockHistory) ? local.fbImportedBlockHistory : []).map(entry => [entry.operationId, entry]));
    for (const entry of backup.blockHistory) if (!confirmed.has(entry.operationId) && !history.has(entry.operationId)) history.set(entry.operationId, entry);
    update.fbImportedBlockHistory = [...history.values()].slice(-importedHistoryLimit);
    return update;
  }
  async function finishRestore() {
    const pending = await chrome.storage.local.get('syrinRestorePending');
    if (!pending.syrinRestorePending) return { ok: true };
    const pullState = await pull();
    const local = await chrome.storage.local.get(null);
    const backup = parseBackup(local.syrinRestorePending);
    if (!backup) return { ok: false, error: 'invalid-backup' };
    try {
      const config = await restoreConfig(backup.settings);
      await chrome.storage.sync.set(config.values);
      const result = await saveCollections(local, { ...mergeBackup(local, backup), syrinRestorePending: null }, { deferPublish: pullState === 'pending' });
      return { ...result, permissionsNeeded: config.permissionsNeeded };
    } catch { return { ok: false, error: 'restore-pending' }; }
  }
  async function backupCommand(message) {
    if (message.type === 'SN_BACKUP_RECOVERY') {
      const { syrinRestoreRecovery } = await chrome.storage.local.get('syrinRestoreRecovery');
      return syrinRestoreRecovery ? { ok: true, backup: syrinRestoreRecovery } : { ok: false, error: 'no-recovery' };
    }
    if (message.type === 'SN_BACKUP_RETRY') return finishRestore();
    const local = await chrome.storage.local.get(null);
    if (message.type === 'SN_BACKUP_CANCEL') {
      if (!local.syrinRestorePending) return { ok: true };
      if (!isPlainObject(local.syrinRestoreRecovery?.settings)) return { ok: false, error: 'recovery-unavailable' };
      try {
        const config = await restoreConfig(local.syrinRestoreRecovery.settings);
        await chrome.storage.sync.set(config.values);
        await chrome.storage.local.remove('syrinRestorePending');
        return { ok: true };
      } catch { return { ok: false, error: 'restore-pending' }; }
    }
    if (message.type === 'SN_BACKUP_EXPORT') {
      const backup = snapshot(await chrome.storage.sync.get(SyrinNext.defaults), local);
      if (utf8(JSON.stringify(backup)) > SyrinNext.backupLimit) return { ok: false, error: 'backup-too-large' };
      return parseBackup(backup) ? { ok: true, backup } : { ok: false, error: 'invalid-backup' };
    }
    const backup = parseBackup(message.backup);
    if (!backup) return { ok: false, error: 'invalid-backup' };
    const config = await restoreConfig(backup.settings);
    if (message.type === 'SN_BACKUP_PREVIEW') return { ok: true, createdAt: backup.createdAt, counts: { favorites: backup.collections.favorites.length, authors: backup.collections.blockedAuthors.length, keywords: backup.collections.blockedKeywords.length, blockHistory: backup.blockHistory.length, seen: backup.seenIds.length }, permissionsNeeded: config.permissionsNeeded };
    if (message.type !== 'SN_BACKUP_RESTORE') return { ok: false, error: 'unknown-operation' };
    if (local.syrinRestorePending) return { ok: false, error: 'restore-pending' };
    const recovery = snapshot(await chrome.storage.sync.get(SyrinNext.defaults), local);
    if (!parseBackup(recovery)) return { ok: false, error: 'recovery-unavailable' };
    await chrome.storage.local.set({ syrinRestoreRecovery: recovery, syrinRestorePending: backup });
    await migrate();
    return finishRestore();
  }

  function execute(message) {
    return enqueue(async () => {
      if (message.type === 'SN_DATA_CLEAR_LOG') { await chrome.storage.local.remove('actLog'); return { ok: true }; }
      if (message.type === 'SN_DATA_CLEAR_SEEN') { await chrome.storage.local.set({ seenIds: [], dlDone: {} }); return { ok: true }; }
      if (message.type === 'SN_DATA_EXPORT') {
        const { syrinLegacyBackup } = await chrome.storage.local.get('syrinLegacyBackup');
        return { ok: true, legacyBackup: isNonEmptyRetained(syrinLegacyBackup) ? syrinLegacyBackup : null };
      }
      if (message.type === 'SN_DIAGNOSTIC_RECORD') {
        const event = SyrinNext.diagnosticEvent({ ...message.event, t: Date.now() });
        if (!event?.code) return { ok: false, error: 'invalid-diagnostic' };
        const { actLog = [] } = await chrome.storage.local.get({ actLog: [] });
        const existing = Array.isArray(actLog) ? actLog : [];
        await chrome.storage.local.set({ actLog: [...existing.map(SyrinNext.diagnosticEvent).filter(Boolean), event].slice(-50) });
        return { ok: true };
      }
      if (['SN_DATA_PREVIEW', 'SN_DATA_DELETE'].includes(message.type)) {
        if (!Object.hasOwn(SyrinNext.retainedData, message.group)) return { ok: false, error: 'invalid-data-group' };
        const key = SyrinNext.retainedData[message.group];
        const data = await chrome.storage.local.get([key, 'syrinRestorePending']);
        const present = isNonEmptyRetained(data[key]);
        if (message.type === 'SN_DATA_PREVIEW') return { ok: true, group: message.group, count: Array.isArray(data[key]) ? data[key].length : present ? 1 : 0, present, restorePending: !!data.syrinRestorePending, version: await retainedVersion(data[key]) };
        if (data.syrinRestorePending) return { ok: false, error: 'cleanup-restore-pending' };
        if (message.version !== await retainedVersion(data[key])) return { ok: false, error: 'data-changed' };
        await chrome.storage.local.remove(key);
        return { ok: true };
      }
      if (message.type?.startsWith('SN_BACKUP_')) return backupCommand(message);
      await migrate();
      if (message.type === 'SN_BLOCK_RECORD') {
        const entry = message.entry;
        const profile = entry && SyrinNext.facebookProfile(entry.profile);
        if (!profile || profile.key !== entry.key || entry.verified !== true || typeof entry.operationId !== 'string') return { ok: false, error: 'invalid-block-record' };
        const stored = await chrome.storage.local.get({ fbBlockHistory: [] });
        const history = Array.isArray(stored.fbBlockHistory) ? stored.fbBlockHistory : [];
        if (history.some(item => item.operationId === entry.operationId)) return { ok: true };
        const record = { operationId: SyrinNext.clipText(entry.operationId, 80), key: profile.key, profile: profile.url, name: SyrinNext.clipText(entry.name || '', 150), account: /^\d{1,25}$/.test(entry.account || '') ? entry.account : null, at: Date.now(), verified: true };
        await chrome.storage.local.set({ fbBlockHistory: [...history, record].slice(-200) });
        return { ok: true };
      }
      const recovery = await finishRestore();
      if (!recovery.ok) return recovery;
      if (message.type === 'SN_COLLECTION_EDIT') return edit(message);
      if (message.type === 'SN_LIBRARY_IMPORT') return importLibrary(message.collections);
      if (message.type === 'SN_SYNC_PULL') { await pull(); return { ok: true }; }
      if (message.type === 'SN_SYNC_RETRY') {
        const status = await pull();
        if (status === 'pending') return { ok: true, synced: false, state: 'pending', pending: true };
        return publish();
      }
      return { ok: false, error: 'unknown-operation' };
    });
  }
  globalThis.SyrinStore = Object.freeze({ migrate: () => enqueue(async () => { await migrate(); return finishRestore(); }), execute, onChanged: (changes, area) => {
    if (area === 'sync' && Object.keys(changes).some(key => key === headKey || key.startsWith(prefix) || ['blockedSync', 'blockedKw', 'favIds'].includes(key))) return enqueue(pull);
    if (area === 'local' && Array.isArray(changes.seenIds?.newValue) && changes.seenIds.newValue.length === 0 && !changes.dlDone) return enqueue(() => chrome.storage.local.set({ dlDone: {} }));
    return Promise.resolve();
  } });
})();
