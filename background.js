importScripts('shared.js', 'storage.js');

const tabInjection = new Map();
const supportedPatterns = Object.keys(SyrinNext.platforms).flatMap(SyrinNext.origins);

async function settings() {
  const [sync, local] = await Promise.all([chrome.storage.sync.get(SyrinNext.defaults), chrome.storage.local.get({ snoozeUntil: 0 })]);
  return { ...sync, ...local };
}

async function badge(tab) {
  const config = await settings();
  const relevant = SyrinNext.relevant(tab.url || '');
  const on = relevant && (config.autoNext !== false || config.adSkip !== false) && SyrinNext.enabled(config, tab.url) && Date.now() >= config.snoozeUntil;
  await chrome.action.setBadgeText({ tabId: tab.id, text: relevant ? (on ? config.autoNext !== false ? 'ON' : 'AD' : 'OFF') : '' });
  await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: on ? '#427565' : '#6b7280' });
}

async function inject(tab) {
  if (!SyrinNext.relevant(tab.url || '')) return;
  const config = await settings();
  if (!SyrinNext.enabled(config, tab.url)) return;
  if (Date.now() - (tabInjection.get(tab.id) || 0) < 1500) return;
  tabInjection.set(tab.id, Date.now());
  try { await chrome.tabs.sendMessage(tab.id, { type: 'AUTONEXT_CONFIG', settings: config }); }
  catch { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: SyrinNext.scripts }); }
}

async function registrations() {
  const config = await settings();
  const registered = await chrome.scripting.getRegisteredContentScripts();
  for (const site of Object.keys(SyrinNext.platforms)) {
    if (site === 'facebook') continue;
    const id = `syrin-${site}`;
    const exists = registered.some(script => script.id === id);
    const granted = await chrome.permissions.contains({ origins: SyrinNext.origins(site) });
    const wanted = config.enabled && config[site] !== false && granted;
    if (!wanted && exists) await chrome.scripting.unregisterContentScripts({ ids: [id] });
    if (wanted && !exists) await chrome.scripting.registerContentScripts([{ id, matches: SyrinNext.origins(site), js: SyrinNext.scripts, runAt: 'document_idle', allFrames: false }]);
  }
}

async function refreshTabs() {
  const tabs = await chrome.tabs.query({ url: supportedPatterns });
  await Promise.allSettled(tabs.map(async tab => { await badge(tab); await inject(tab); }));
}

async function retireRemotePermissions() {
  const { origins = [] } = await chrome.permissions.getAll();
  const obsolete = origins.filter(origin => !supportedPatterns.includes(origin));
  if (obsolete.length) await chrome.permissions.remove({ origins: obsolete });
}

function backgroundOverride(on) {
  const key = '__syrinBackgroundPlay';
  const existing = window[key];
  if (!on) { existing?.restore(); return; }
  if (existing) return;
  const descriptors = Object.fromEntries(['visibilityState', 'hidden'].map(name => [name, Object.getOwnPropertyDescriptor(Document.prototype, name)]));
  const listener = event => event.stopImmediatePropagation();
  const restore = () => {
    for (const [name, descriptor] of Object.entries(descriptors)) if (descriptor) Object.defineProperty(Document.prototype, name, descriptor);
    window.removeEventListener('visibilitychange', listener, true);
    window.removeEventListener('syrin:background-off', restore, true);
    delete window[key];
  };
  for (const [name, descriptor] of Object.entries(descriptors)) if (descriptor?.get) Object.defineProperty(Document.prototype, name, { configurable: true, get: () => name === 'hidden' ? false : 'visible' });
  window.addEventListener('visibilitychange', listener, true);
  window.addEventListener('syrin:background-off', restore, true);
  window[key] = { restore };
}

function downloadAllowed(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && /(^|\.)(fbcdn\.net|facebook\.com|cdninstagram\.com|instagram\.com|tiktokcdn[\w-]*\.com|tiktokv\.com|tiktok\.com|ttwstatic\.com|googlevideo\.com|ytimg\.com|youtube\.com|twimg\.com|x\.com|twitter\.com)$/i.test(url.hostname);
  } catch { return false; }
}

const downloadTask = SyrinNext.serialize();
const playlistTask = SyrinNext.serialize();
const facebookBlocks = new Map();

function loadProfileTab(operation, url) {
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (error, tab) => {
      clearTimeout(timer); operation.ready = null; chrome.tabs.onRemoved.removeListener(removed);
      error ? reject(error) : resolve(tab);
    };
    operation.ready = profileUrl => finish(null, { id: operation.tabId, url: profileUrl });
    const removed = tabId => { if (tabId === operation.tabId) finish(new Error('profile-closed')); };
    chrome.tabs.onRemoved.addListener(removed);
    timer = setTimeout(() => finish(new Error('profile-unavailable')), 20000);
    chrome.tabs.update(operation.tabId, { url, active: true }).catch(error => finish(error));
  });
}

async function closeBlockTab(operation) {
  if (operation.tabId == null) return;
  const tab = await chrome.tabs.get(operation.tabId).catch(() => null);
  if (tab && (tab.url === 'about:blank' || SyrinNext.facebookProfile(tab.url)?.key === SyrinNext.facebookProfile(operation.profileUrl).key)) await chrome.tabs.remove(tab.id).catch(() => {});
}

async function cancelFacebookBlock(operationId, sourceTabId) {
  const operation = facebookBlocks.get(operationId);
  if (!operation || operation.sourceTabId !== sourceTabId) return { ok: false, error: 'unknown-operation' };
  operation.cancelled = true;
  if (operation.tabId != null) {
    const state = await chrome.tabs.sendMessage(operation.tabId, { type: 'SN_FB_PROFILE_CANCEL', operationId }).catch(() => null);
    if (typeof state?.submitted === 'boolean') operation.submitted = state.submitted;
    if (operation.submitted !== true) await closeBlockTab(operation);
  }
  return { ok: true };
}

async function blockFacebookProfile(message, sender) {
  const profile = SyrinNext.facebookProfile(message.target?.url);
  if (!sender.tab?.id || (sender.frameId || 0) !== 0 || SyrinNext.siteOf(sender.tab.url || '') !== 'facebook' || !SyrinNext.relevant(sender.tab.url || '')) return { ok: false, error: 'invalid-source' };
  if (!profile || profile.key !== message.target?.key || typeof message.target?.name !== 'string' || !message.target.name.trim() || message.target.name.length > 300 || !/^\d{1,25}$/.test(message.account || '') || typeof message.operationId !== 'string' || !message.operationId || message.operationId.length > 80) return { ok: false, error: 'invalid-target' };
  if (facebookBlocks.has(message.operationId)) return { ok: false, error: 'busy' };
  const target = { ...profile, name: message.target.name.normalize('NFC').trim() };
  const operation = { sourceTabId: sender.tab.id, tabId: null, profileUrl: profile.url, cancelled: false, submitted: false };
  facebookBlocks.set(message.operationId, operation);
  try {
    const config = await settings();
    if (operation.cancelled) throw new Error('cancelled');
    if (!SyrinNext.enabledOnSite(config, 'facebook')) return { ok: false, error: 'disabled' };
    const tab = await chrome.tabs.create({ url: 'about:blank', active: true });
    operation.tabId = tab.id;
    if (operation.cancelled) throw new Error('cancelled');
    const loaded = await loadProfileTab(operation, profile.url);
    operation.profileUrl = SyrinNext.cleanPage(loaded.url);
    if (operation.cancelled) throw new Error('cancelled');
    operation.submitted = null;
    const result = await chrome.tabs.sendMessage(tab.id, { type: 'SN_FB_PROFILE_RUN', request: { operationId: message.operationId, target, account: message.account, profileUrl: operation.profileUrl } });
    if (typeof result?.submitted === 'boolean') operation.submitted = result.submitted;
    if (!result?.ok) {
      if (result?.error === 'cancelled' || result?.error === 'confirmation-expired') await closeBlockTab(operation);
      return result || { ok: false, error: 'unverified' };
    }
    const saved = await SyrinStore.execute({ type: 'SN_BLOCK_RECORD', entry: { operationId: message.operationId, key: target.key, profile: target.url, name: target.name, account: message.account, verified: true } }).catch(() => ({ ok: false }));
    await closeBlockTab(operation);
    await chrome.tabs.update(sender.tab.id, { active: true }).catch(() => {});
    return { ok: true, historySaved: !!saved.ok };
  } catch (error) {
    if (operation.cancelled && operation.submitted === false) { await closeBlockTab(operation); return { ok: false, error: 'cancelled' }; }
    return { ok: false, error: error.message === 'profile-unavailable' ? 'profile-unavailable' : 'unverified' };
  } finally { facebookBlocks.delete(message.operationId); }
}

async function playlist(message, sender) {
  const stored = await chrome.storage.local.get({ favQueue: null, favLoop: false });
  const current = stored.favQueue;
  if (message.type === 'SN_STOP_PLAYLIST') {
    if (message.sessionId && current?.sessionId !== message.sessionId) return { ok: false, stale: true };
    await chrome.storage.local.remove('favQueue');
    return { ok: true, finished: true };
  }
  if (message.type === 'SN_START_PLAYLIST') {
    if (!Array.isArray(message.pages) || !message.pages.length || message.pages.length > 1000) return { ok: false, error: 'invalid-playlist' };
    const pages = message.pages.map(SyrinNext.cleanPage);
    if (pages.some(page => !page || !SyrinNext.relevant(page))) return { ok: false, error: 'invalid-playlist' };
    const config = await settings();
    if (!config.enabled) return { ok: false, error: 'disabled' };
    for (const site of new Set(pages.map(SyrinNext.siteOf))) if (config[site] === false || !await chrome.permissions.contains({ origins: SyrinNext.origins(site) })) return { ok: false, error: 'platform-disabled' };
    if (message.shuffle) for (let index = pages.length - 1; index > 0; index--) { const other = Math.floor(Math.random() * (index + 1)); [pages[index], pages[other]] = [pages[other], pages[index]]; }
    let tab = Number.isInteger(message.tabId) ? await chrome.tabs.get(message.tabId).catch(() => null) : null;
    if (tab && !SyrinNext.relevant(tab.url || '')) return { ok: false, error: 'invalid-tab' };
    const created = !tab;
    if (!tab) tab = await chrome.tabs.create({ url: 'about:blank', active: true });
    const queue = { pages, pos: 0, active: true, ownerTabId: tab.id, sessionId: crypto.randomUUID(), startedTs: Date.now() };
    try {
      await chrome.storage.local.set({ favQueue: queue, favLoop: !!message.loop });
      await chrome.tabs.update(tab.id, { url: pages[0], active: true });
      return { ok: true, tabId: tab.id };
    } catch (error) {
      await chrome.storage.local.remove('favQueue');
      if (created) await chrome.tabs.remove(tab.id).catch(() => {});
      throw error;
    }
  }
  if (!current?.active || current.ownerTabId !== sender.tab?.id || current.sessionId !== message.sessionId) return { ok: false, stale: true };
  const tab = await chrome.tabs.get(current.ownerTabId).catch(() => null);
  if (!tab || SyrinNext.cleanPage(tab.url) !== SyrinNext.cleanPage(current.pages[current.pos])) {
    await chrome.storage.local.remove('favQueue'); return { ok: false, stale: true };
  }
  let next = current.pos + 1;
  if (next >= current.pages.length) {
    if (!stored.favLoop) { await chrome.storage.local.remove('favQueue'); return { ok: true, finished: true }; }
    next = 0;
  }
  const target = SyrinNext.cleanPage(current.pages[next]);
  if (!target || !SyrinNext.relevant(target)) { await chrome.storage.local.remove('favQueue'); return { ok: false, error: 'invalid-playlist' }; }
  const config = await settings();
  if (!SyrinNext.enabled(config, target) || !await chrome.permissions.contains({ origins: SyrinNext.origins(SyrinNext.siteOf(target)) })) { await chrome.storage.local.remove('favQueue'); return { ok: false, error: 'platform-disabled' }; }
  await chrome.storage.local.set({ favQueue: { ...current, pos: next } });
  if (target === SyrinNext.cleanPage(tab.url)) return { ok: true, replay: true, pos: next };
  await chrome.tabs.update(tab.id, { url: target });
  return { ok: true, navigating: true, pos: next };
}
async function updateDownload(id, patch) {
  return downloadTask(async () => {
    const { downloadJobs = [] } = await chrome.storage.local.get('downloadJobs');
    const job = downloadJobs.find(item => item.id === id);
    if (!job) return;
    Object.assign(job, patch);
    await chrome.storage.local.set({ downloadJobs: downloadJobs.slice(-50) });
    if (job.tabId != null) await chrome.tabs.sendMessage(job.tabId, { type: 'SN_DOWNLOAD_STATUS', job }).catch(() => {});
  });
}

let downloadsBound = false;
function bindDownloads() {
  if (downloadsBound || !chrome.downloads?.onChanged) return;
  downloadsBound = true;
  chrome.downloads.onChanged.addListener(change => {
    if (change.state?.current === 'complete') updateDownload(change.id, { state: 'complete', completedAt: Date.now() });
    else if (change.state?.current === 'interrupted') updateDownload(change.id, { state: change.error?.current === 'USER_CANCELED' ? 'cancelled' : 'failed', error: change.error?.current || 'interrupted' });
  });
}
bindDownloads();

chrome.runtime.onInstalled.addListener(async details => {
  await SyrinStore.migrate();
  if (details.reason === 'install') await chrome.storage.sync.set(SyrinNext.defaults);
  await retireRemotePermissions();
  await registrations(); await refreshTabs();
});
chrome.runtime.onStartup.addListener(() => SyrinStore.migrate().then(retireRemotePermissions).then(registrations).catch(() => {}));
chrome.permissions.onAdded.addListener(() => { bindDownloads(); registrations().then(refreshTabs).catch(() => {}); });
chrome.permissions.onRemoved.addListener(() => registrations().then(refreshTabs).catch(() => {}));
chrome.storage.onChanged.addListener((changes, area) => {
  SyrinStore.onChanged(changes, area).catch(() => {});
  if ((area === 'sync' && ['enabled', 'autoNext', 'adSkip', 'facebook', 'instagram', 'tiktok', 'youtube', 'x'].some(key => key in changes)) || (area === 'local' && changes.snoozeUntil)) registrations().then(refreshTabs).catch(() => {});
});
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.url || change.status === 'complete') badge(tab).then(() => inject(tab)).catch(() => {}); });
chrome.tabs.onActivated.addListener(({ tabId }) => chrome.tabs.get(tabId).then(async tab => { await badge(tab); await inject(tab); }).catch(() => {}));
chrome.tabs.onRemoved.addListener(id => {
  tabInjection.delete(id);
  for (const [operationId, operation] of facebookBlocks) if (operation.sourceTabId === id) cancelFacebookBlock(operationId, id).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  (async () => {
    if (sender.id !== chrome.runtime.id) return { ok: false, error: 'unknown-sender' };
    if (message?.type?.startsWith('SN_BACKUP_') || message?.type?.startsWith('SN_DATA_')) {
      if (!sender.url?.startsWith(`chrome-extension://${chrome.runtime.id}/`) || (sender.frameId || 0) !== 0) return { ok: false, error: 'extension-page-required' };
      return SyrinStore.execute(message);
    }
    if (message?.type === 'SN_DIAGNOSTIC_RECORD') {
      const platform = SyrinNext.siteOf(sender.url || sender.tab?.url || '');
      if (!platform || (sender.frameId || 0) !== 0) return { ok: false, error: 'supported-page-required' };
      return SyrinStore.execute({ ...message, event: { ...message.event, platform } });
    }
    if (message?.type === 'SN_FB_PROFILE_READY') {
      const operation = [...facebookBlocks.values()].find(item => item.tabId === sender.tab?.id);
      const profile = SyrinNext.facebookProfile(sender.url || '');
      if (!operation?.ready || !profile || (sender.frameId || 0) !== 0) return { ok: false };
      operation.ready(profile.url);
      return { ok: true };
    }
    if (message?.type === 'SN_FB_BLOCK_PROFILE') return blockFacebookProfile(message, sender);
    if (message?.type === 'SN_FB_CANCEL_BLOCK') return cancelFacebookBlock(message.operationId, sender.tab?.id);
    if (['SN_START_PLAYLIST', 'SN_ADVANCE_PLAYLIST', 'SN_STOP_PLAYLIST'].includes(message?.type)) return playlistTask(() => playlist(message, sender));
    if (['SN_COLLECTION_EDIT', 'SN_SYNC_PULL', 'SN_SYNC_RETRY', 'SN_BLOCK_RECORD', 'SN_LIBRARY_IMPORT'].includes(message?.type)) return SyrinStore.execute(message);
    if (message?.type === 'SN_TAB_ID') return { ok: true, tabId: sender.tab?.id ?? null };
    if (message?.type === 'SN_OPEN_OPTIONS') {
      const id = sender.tab && SyrinNext.relevant(sender.tab.url || '') ? sender.tab.id : message.sourceTabId;
      const source = Number.isInteger(id) ? await chrome.tabs.get(id).catch(() => null) : null;
      await chrome.storage.session.set({ optionsSource: { tabId: source && SyrinNext.relevant(source.url || '') ? source.id : null, section: ['viewing', 'downloads', 'bulk-downloads', 'library', 'data'].includes(message.section) ? message.section : 'viewing' } });
      await chrome.runtime.openOptionsPage(); return { ok: true };
    }
    if (message?.type === 'AUTONEXT_PING') { if (sender.tab) await badge(sender.tab); return { ok: true }; }
    if (message?.type === 'AUTONEXT_BGPLAY') {
      if (!sender.tab?.id) return { ok: false };
      const config = await settings();
      const on = !!message.on && config.backgroundPlay && SyrinNext.enabled(config, sender.tab.url) && SyrinNext.relevant(sender.tab.url) ;
      await chrome.scripting.executeScript({ target: { tabId: sender.tab.id }, world: 'MAIN', func: backgroundOverride, args: [on] });
      return { ok: true, on };
    }
    if (message?.type === 'SN_CANCEL_DOWNLOAD') {
      const { downloadJobs = [] } = await chrome.storage.local.get('downloadJobs');
      if (!downloadJobs.some(job => job.id === message.id) || !await chrome.permissions.contains({ permissions: ['downloads'] })) return { ok: false };
      await chrome.downloads.cancel(message.id);
      await updateDownload(message.id, { state: 'cancelled' });
      return { ok: true };
    }
    if (message?.type === 'AUTONEXT_DOWNLOAD') {
      if (!sender.tab?.id || !SyrinNext.siteOf(sender.tab.url || '') || !downloadAllowed(message.url)) return { ok: false, error: 'blocked-url' };
      if (!await chrome.permissions.contains({ permissions: ['downloads'] })) return { ok: false, error: 'permission-required' };
      const filename = String(message.filename || 'SyrinNext/video.mp4').replace(/\\/g, '/');
      if (filename.startsWith('/') || filename.split('/').includes('..')) return { ok: false, error: 'invalid-filename' };
      const id = await chrome.downloads.download({ url: message.url, filename, saveAs: false });
      const job = { id, tabId: sender.tab.id, clipId: String(message.clipId || '').slice(0, 200), title: String(message.title || '').slice(0, 120), page: SyrinNext.cleanPage(message.page), filename, state: 'in-progress', createdAt: Date.now() };
      await downloadTask(async () => { const { downloadJobs = [] } = await chrome.storage.local.get('downloadJobs'); await chrome.storage.local.set({ downloadJobs: [...downloadJobs, job].slice(-50) }); });
      const [actual] = await chrome.downloads.search({ id });
      if (actual?.state === 'complete') await updateDownload(id, { state: 'complete', completedAt: Date.now() });
      if (actual?.state === 'interrupted') await updateDownload(id, { state: 'failed', error: actual.error || 'interrupted' });
      return { ok: true, id, state: actual?.state || 'in_progress' };
    }
    return { ok: false, error: 'unknown-operation' };
  })().then(respond, error => respond({ ok: false, error: String(error) }));
  return true;
});
