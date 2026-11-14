let config = { ...SyrinNext.defaults };
let libraryView;
let dataGeneration = 0;
const t = key => SyrinUI.text(config, key);
const groups = {
  viewing: ['enabled', 'autoNext', 'adSkip', 'backgroundPlay'],
  playback: ['hud', 'shortcuts', 'autoPip', 'holdFast', 'showSkipBadge', 'liteMode', 'endOffset'],
  downloads: ['collectDownloads', 'bulkLimit', 'fileTemplate'],
  library: ['advancedLibrary'],
  advanced: ['skipSeen', 'durFilter', 'durMin', 'durMax', 'introSkip', 'copyrightMutedSkip', 'debug']
};
const ranges = { endOffset: [-10, 10, .5], bulkLimit: [10, 500, 1], durMin: [0, 36000, 1], durMax: [0, 36000, 1], introSkip: [0, 60, 1] };
const hints = { autoPip: 'autoPipHint', liteMode: 'liteHint', endOffset: 'endHint', collectDownloads: 'collectHint', advancedLibrary: 'advancedHint', skipSeen: 'seenHint' };
function element(tag, className, value) { const node = document.createElement(tag); if (className) node.className = className; if (value != null) node.textContent = value; return node; }
function notice(key, error = false) { const node = document.getElementById('notice'); node.textContent = t(key); node.classList.toggle('error', error); }
async function save(key, value) { await chrome.storage.sync.set({ [key]: value }); config[key] = value; notice('saved'); }

function renderSettings() {
  for (const [group, keys] of Object.entries(groups)) {
    const root = document.querySelector(`[data-settings="${group}"]`); root.replaceChildren();
    for (const key of keys) {
      const checkbox = typeof SyrinNext.defaults[key] === 'boolean';
      const label = element('label', checkbox ? 'row toggle' : 'field');
      const name = element('span', '', t(key)); const input = document.createElement('input'); input.id = key;
      input.type = checkbox ? 'checkbox' : ranges[key] ? 'number' : 'text';
      if (checkbox) input.checked = !!config[key]; else input.value = config[key] ?? '';
      if (ranges[key]) [input.min, input.max, input.step] = ranges[key];
      input.addEventListener('change', async () => {
        let value = checkbox ? input.checked : input.value.trim();
        if (ranges[key]) { const [min, max, step] = ranges[key]; value = Math.round(Math.max(min, Math.min(max, Number(value) || 0)) / step) * step; input.value = value; }
        try { await save(key, value); if (key === 'advancedLibrary') await renderData(); } catch { notice('error', true); renderSettings(); }
      });
      label.append(name, input); root.append(label);
      if (hints[key]) root.append(element('p', 'hint', t(hints[key])));
    }
  }
  document.getElementById('language').value = config.language;
}

function renderPlatforms() {
  const root = document.getElementById('platform-list'); root.replaceChildren();
  for (const [key, platform] of Object.entries(SyrinNext.platforms)) {
    const label = element('label', 'row toggle'); const name = element('span', 'platform-name', platform.name);
    name.append(element('span', 'badge', t(key === 'facebook' ? 'core' : 'experimental')));
    const input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!config[key]; input.setAttribute('aria-label', platform.name);
    input.addEventListener('change', async () => {
      try {
        const allowed = !input.checked || await chrome.permissions.request({ origins: SyrinNext.origins(key) });
        if (!allowed) { input.checked = false; notice('permissionDenied', true); return; }
        await save(key, input.checked);
      } catch { input.checked = !!config[key]; notice('error', true); }
    });
    label.append(name, input); root.append(label);
  }
}

async function edit(collection, upserts = [], remove = []) {
  const result = await chrome.runtime.sendMessage({ type: 'SN_COLLECTION_EDIT', collection, upserts, remove });
  if (!result?.ok) throw new Error(result?.error || 'write-failed');
  await renderData(); notice(result.synced === false ? 'localOnly' : 'saved');
}

function list(id, items, build) {
  const root = document.getElementById(id); root.replaceChildren();
  if (!items.length) root.append(element('p', 'hint', t('empty')));
  else items.forEach(item => root.append(build(item)));
}

async function renderData() {
  const generation = ++dataGeneration;
  const data = await chrome.storage.local.get({ favorites: [], blockedAuthors: [], blockedKeywords: [], fbBlockHistory: [], downloadJobs: [], syrinSyncStatus: null, favQueue: null, favLoop: false });
  if (generation !== dataGeneration) return;
  libraryView.render(data);
  list('author-list', data.blockedAuthors, item => {
    const row = element('div', 'item'); const title = element('div', 'title', item.author); title.append(element('small', '', SyrinNext.platforms[item.platform]?.name || item.platform));
    const remove = element('button', '', t('remove')); remove.addEventListener('click', () => edit('blockedAuthors', [], [item.key]).catch(() => notice('error', true))); row.append(title, remove); return row;
  });
  list('block-history', data.fbBlockHistory.filter(item => item.verified).reverse(), item => {
    const row = element('div', 'item'); const title = SyrinUI.link(item.profile, item.name); title.append(element('small', '', new Date(item.at).toLocaleString())); row.append(title, element('span', 'badge', t('complete'))); return row;
  });
  list('download-list', [...data.downloadJobs].reverse(), job => {
    const row = element('div', 'item'); const title = job.page ? SyrinUI.link(job.page, job.title || job.filename) : element('div', 'title', job.title || job.filename);
    title.append(element('small', '', job.filename)); row.append(title, element('span', 'badge', t(job.state === 'in-progress' ? 'inProgress' : job.state)));
    if (job.state === 'in-progress') { const cancel = element('button', '', t('cancel')); cancel.addEventListener('click', async () => { try { await chrome.runtime.sendMessage({ type: 'SN_CANCEL_DOWNLOAD', id: job.id }); } catch { notice('error', true); } }); row.append(cancel); }
    return row;
  });
  const syncLabel = ({ capacity: 'syncCapacity', 'merge-capacity': 'syncCapacity', 'older-protocol': 'syncUpgrade' })[data.syrinSyncStatus?.reason] || ({ synced: 'synced', pending: 'pending' })[data.syrinSyncStatus?.state] || 'localOnly';
  document.getElementById('sync-status').textContent = t(syncLabel);
  const granted = await chrome.permissions.contains({ permissions: ['downloads'] });
  const permission = document.getElementById('allow-downloads'); permission.disabled = granted; permission.textContent = granted ? t('downloadsAllowed') : t('allowDownloads');
}

async function exportLibrary() {
  const data = await chrome.storage.local.get({ favorites: [], blockedAuthors: [], blockedKeywords: [] });
  const url = URL.createObjectURL(new Blob([JSON.stringify({ product: 'Syrin Next', format: 1, ...data }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'SyrinNext-library.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function importLibrary(file) {
  if (!file || file.size > 1_000_000) throw new Error('invalid-file');
  const data = JSON.parse(await file.text());
  const collections = Array.isArray(data) ? { favorites: data } : { favorites: data.favorites || [], blockedAuthors: data.blockedAuthors || data.authors || [], blockedKeywords: data.blockedKeywords || data.keywords || [] };
  if (Object.values(collections).some(value => !Array.isArray(value))) throw new Error('invalid-file');
  const result = await chrome.runtime.sendMessage({ type: 'SN_LIBRARY_IMPORT', collections });
  if (!result?.ok) throw new Error(result?.error || 'invalid-file');
  await renderData(); notice(result.synced === false ? 'localOnly' : 'saved');
}

async function init() {
  config = await chrome.storage.sync.get(SyrinNext.defaults);
  document.documentElement.lang = SyrinNext.language(config); SyrinUI.translate(document, config);
  document.getElementById('version').textContent = chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version;
  libraryView = SyrinLibrary.create({ settings: () => config, notify: notice, refresh: renderData, edit });
  renderSettings(); renderPlatforms(); await renderData(); await libraryView.init();
  document.querySelectorAll('nav a').forEach(link => link.addEventListener('click', () => SyrinUI.revealSection(link.hash.slice(1))));
  window.addEventListener('hashchange', () => SyrinUI.revealSection(location.hash.slice(1)));
  SyrinUI.revealSection(location.hash.slice(1));
  document.getElementById('language').addEventListener('change', async event => { await save('language', event.target.value); document.documentElement.lang = SyrinNext.language(config); SyrinUI.translate(document, config); renderSettings(); renderPlatforms(); await renderData(); await libraryView.sources(); });
  document.getElementById('allow-downloads').addEventListener('click', async () => { try { const granted = await chrome.permissions.request({ permissions: ['downloads'] }); notice(granted ? 'saved' : 'permissionDenied', !granted); await renderData(); } catch { notice('error', true); } });
  document.getElementById('snooze').addEventListener('click', async () => { await chrome.storage.local.set({ snoozeUntil: Date.now() + 900000 }); notice('snoozed'); });
  document.getElementById('resume').addEventListener('click', async () => { await chrome.storage.local.set({ snoozeUntil: 0 }); notice('saved'); });
  document.getElementById('export-library').addEventListener('click', () => exportLibrary().catch(() => notice('error', true)));
  document.getElementById('import-library').addEventListener('click', () => document.getElementById('import-file').click());
  document.getElementById('import-file').addEventListener('change', async event => { try { await importLibrary(event.target.files[0]); } catch { notice('invalidFile', true); } finally { event.target.value = ''; } });
  document.getElementById('retry-sync').addEventListener('click', async () => { try { await chrome.runtime.sendMessage({ type: 'SN_SYNC_RETRY' }); await renderData(); } catch { notice('error', true); } });
  document.getElementById('export-backup').addEventListener('click', async () => {
    const { syrinLegacyBackup = {} } = await chrome.storage.local.get('syrinLegacyBackup');
    const url = URL.createObjectURL(new Blob([JSON.stringify(syrinLegacyBackup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'SyrinNext-upgrade-backup.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
  document.getElementById('diagnostics').addEventListener('click', async () => { try { await navigator.clipboard.writeText(await SyrinUI.diagnostics()); notice('copied'); } catch { notice('error', true); } });
  document.getElementById('clear-seen').addEventListener('click', async () => { await chrome.storage.local.set({ seenIds: [] }); notice('saved'); });
  document.getElementById('clear-log').addEventListener('click', async () => { await chrome.storage.local.set({ actLog: [] }); notice('saved'); });
  document.getElementById('reset').addEventListener('click', async () => {
    if (!await SyrinUI.confirm({ title: t('reset'), detail: t('resetHint'), accept: t('reset'), settings: config })) return;
    await chrome.storage.sync.set(SyrinNext.defaults); location.reload();
  });
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && ['favorites', 'blockedAuthors', 'blockedKeywords', 'fbBlockHistory', 'downloadJobs', 'syrinSyncStatus', 'favQueue', 'favLoop'].some(key => key in changes)) renderData().catch(() => notice('error', true)); });
}
init().catch(() => notice('error', true));
