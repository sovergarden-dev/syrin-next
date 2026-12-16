let config = { ...SyrinNext.defaults };
let libraryView;
let dataGeneration = 0;
let restoreDraft = null, restorePreview = null, restoreGeneration = 0, restoreBusy = false;
let cleanupGeneration = 0, cleanupBusy = false;
const t = (key, values) => SyrinUI.text(config, key, values);
const groups = {
  viewing: ['enabled', 'autoNext', 'adSkip', 'backgroundPlay'],
  playback: ['hud', 'shortcuts', 'holdFast', 'showSkipBadge', 'liteMode', 'endOffset'],
  downloads: ['collectDownloads', 'bulkLimit', 'fileTemplate'],
  library: ['advancedLibrary'],
  advanced: ['skipSeen', 'durFilter', 'durMin', 'durMax', 'introSkip', 'copyrightMutedSkip', 'debug']
};
const ranges = SyrinNext.settingRanges;
const hints = { liteMode: 'liteHint', endOffset: 'endHint', collectDownloads: 'collectHint', advancedLibrary: 'advancedHint', skipSeen: 'seenHint', fileTemplate: 'fileTemplateHint' };
function element(tag, className, value) { const node = document.createElement(tag); if (className) node.className = className; if (value != null) node.textContent = value; return node; }
function notice(key, error = false) { const node = document.getElementById('notice'); node.textContent = key ? t(key) : ''; node.classList.toggle('error', error); }
async function save(key, value) { await chrome.storage.sync.set({ [key]: value }); config[key] = value; notice('saved'); }

function renderPreferences() {
  document.documentElement.lang = SyrinNext.language(config);
  document.title = t('title');
  SyrinUI.translate(document, config);
  document.getElementById('help').href = `help.html#${SyrinNext.language(config)}`;
  renderSettings(); renderPlatforms();
  renderRestorePreview();
  renderCleanup().catch(() => notice('error', true));
}

function renderSettings() {
  for (const [group, keys] of Object.entries(groups)) {
    const root = document.querySelector(`[data-settings="${group}"]`); root.replaceChildren();
    for (const key of keys) {
      const checkbox = typeof SyrinNext.defaults[key] === 'boolean';
      const label = element('label', checkbox ? 'row toggle' : 'field');
      const name = element('span', '', t(key)); const input = document.createElement('input'); input.id = key;
      input.type = checkbox ? 'checkbox' : ranges[key] ? 'number' : 'text';
      if (checkbox) input.checked = !!config[key]; else input.value = config[key] ?? '';
      if (key === 'fileTemplate') input.placeholder = t('fileTemplatePlaceholder');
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
  const data = await chrome.storage.local.get({ favorites: [], blockedAuthors: [], blockedKeywords: [], fbBlockHistory: [], fbImportedBlockHistory: [], downloadJobs: [], syrinSyncStatus: null, favQueue: null, favLoop: false, syrinRestoreRecovery: null, syrinRestorePending: null, snoozeUntil: 0 });
  if (generation !== dataGeneration) return;
  const remaining = Math.max(0, (Number(data.snoozeUntil) || 0) - Date.now());
  document.getElementById('snooze-state').textContent = remaining > 0 ? t('snoozeActive', { minutes: Math.max(1, Math.ceil(remaining / 60000)) }) : '';
  document.getElementById('resume').disabled = remaining <= 0;
  libraryView.render(data);
  list('author-list', data.blockedAuthors, item => {
    const row = element('div', 'item'); const title = element('div', 'title', item.author); title.append(element('small', '', SyrinNext.platforms[item.platform]?.name || item.platform));
    const remove = element('button', '', t('remove')); remove.type = 'button'; remove.addEventListener('click', () => edit('blockedAuthors', [], [item.key]).catch(() => notice('error', true))); row.append(title, remove); return row;
  });
  list('block-history', [...data.fbBlockHistory.filter(item => item.verified), ...data.fbImportedBlockHistory.filter(item => item.imported)].sort((a, b) => b.at - a.at), item => {
    const row = element('div', 'item'); const title = SyrinUI.link(item.profile, item.name); title.append(element('small', '', new Date(item.at).toLocaleString(SyrinNext.language(config)))); row.append(title, element('span', 'badge', t(item.imported ? 'importedHistory' : 'blockVerified'))); return row;
  });
  list('download-list', [...data.downloadJobs].reverse(), job => {
    const row = element('div', 'item'); const title = job.page ? SyrinUI.link(job.page, job.title || job.filename) : element('div', 'title', job.title || job.filename);
    title.append(element('small', '', job.filename)); row.append(title, element('span', 'badge', t(job.state === 'in-progress' ? 'inProgress' : job.state)));
    if (job.state === 'in-progress') { const cancel = element('button', '', t('cancel')); cancel.type = 'button'; cancel.addEventListener('click', async () => { try { await chrome.runtime.sendMessage({ type: 'SN_CANCEL_DOWNLOAD', id: job.id }); } catch { notice('error', true); } }); row.append(cancel); }
    return row;
  });
  const syncLabel = ({ capacity: 'syncCapacity', 'merge-capacity': 'syncCapacity', 'older-protocol': 'syncUpgrade' })[data.syrinSyncStatus?.reason] || ({ synced: 'synced', pending: 'pending' })[data.syrinSyncStatus?.state] || 'localOnly';
  document.getElementById('sync-status').textContent = t(syncLabel);
  const granted = await chrome.permissions.contains({ permissions: ['downloads'] });
  const permission = document.getElementById('allow-downloads'); permission.disabled = granted; permission.textContent = granted ? t('downloadsAllowed') : t('allowDownloads');
  document.getElementById('export-restore-recovery').disabled = !data.syrinRestoreRecovery;
  document.getElementById('retry-restore').hidden = !data.syrinRestorePending;
  document.getElementById('cancel-pending-restore').hidden = !data.syrinRestorePending;
  document.getElementById('restore-status').textContent = data.syrinRestorePending ? t('restorePending') : '';
  await renderCleanup();
}

async function renderCleanup() {
  const generation = ++cleanupGeneration, group = document.getElementById('cleanup-group').value;
  const exportButton = document.getElementById('export-retained');
  exportButton.textContent = t(({ importedHistory: 'exportFullBackup', restoreBackup: 'exportRecovery', legacyBackup: 'exportBackup' })[group]);
  const result = await chrome.runtime.sendMessage({ type: 'SN_DATA_PREVIEW', group });
  if (generation !== cleanupGeneration) return;
  document.getElementById('cleanup-summary').textContent = !result?.ok ? t('error') : result.restorePending ? t('cleanupProtected') : result.present && result.count ? t('cleanupSummary', result) : t('cleanupEmpty');
  const empty = !result?.ok || !result.present || result.count === 0;
  exportButton.disabled = cleanupBusy || empty;
  document.getElementById('delete-retained').disabled = cleanupBusy || empty || !!result?.restorePending;
  document.getElementById('cleanup-group').disabled = cleanupBusy;
}
async function exportRetained() {
  const group = document.getElementById('cleanup-group').value;
  if (group === 'legacyBackup') {
    const result = await chrome.runtime.sendMessage({ type: 'SN_DATA_EXPORT' });
    if (!result?.ok || !result.legacyBackup) { notice('cleanupEmpty', true); return; }
    downloadJson(result.legacyBackup, 'SyrinNext-upgrade-backup.json');
  } else await exportPortable(group === 'restoreBackup' ? 'SN_BACKUP_RECOVERY' : 'SN_BACKUP_EXPORT', group === 'restoreBackup' ? 'SyrinNext-before-restore.json' : 'SyrinNext-backup.json');
}
async function deleteRetained() {
  if (cleanupBusy) return;
  cleanupBusy = true;
  try {
    await renderCleanup();
    const group = document.getElementById('cleanup-group').value;
    const preview = await chrome.runtime.sendMessage({ type: 'SN_DATA_PREVIEW', group });
    if (!preview?.ok) { notice('error', true); return; }
    if (preview.restorePending) { notice('cleanupProtected', true); return; }
    if (!preview.present || !preview.count) return;
    if (!await SyrinUI.confirm({ title: t('deleteRetained'), detail: t('cleanupConfirm', { count: preview.count, group: t(group === 'importedHistory' ? 'importedHistory' : group) }), accept: t('deleteRetained'), settings: config })) return;
    const result = await chrome.runtime.sendMessage({ type: 'SN_DATA_DELETE', group, version: preview.version });
    notice(result?.ok ? 'cleanupDone' : result?.error === 'cleanup-restore-pending' ? 'cleanupProtected' : result?.error === 'data-changed' ? 'cleanupChanged' : 'error', !result?.ok);
  } catch { notice('error', true); }
  finally { cleanupBusy = false; await renderCleanup(); }
}

function downloadJson(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function backupError(error) {
  notice(({ 'invalid-backup': 'invalidBackup', 'backup-too-large': 'backupTooLarge', 'recovery-unavailable': 'recoveryUnavailable', 'restore-pending': 'restorePending' })[error] || 'error', true);
}
async function exportPortable(type, filename) {
  const result = await chrome.runtime.sendMessage({ type });
  if (!result?.ok) { backupError(result?.error); return; }
  downloadJson(result.backup, filename);
}
function cancelRestore() {
  restoreGeneration++; restoreDraft = null; restorePreview = null; document.getElementById('restore-preview').hidden = true;
}
function renderRestorePreview() {
  if (!restorePreview) return;
  document.getElementById('restore-summary').textContent = t('restoreSummary', { ...restorePreview.counts, date: new Date(restorePreview.createdAt).toLocaleString(SyrinNext.language(config)) });
  document.getElementById('restore-permissions').textContent = restorePreview.permissionsNeeded.length ? t('restorePermissions', { sites: restorePreview.permissionsNeeded.map(site => SyrinNext.platforms[site].name).join(', ') }) : '';
}
async function previewRestore(file) {
  cancelRestore();
  const generation = restoreGeneration;
  if (!file || file.size > SyrinNext.backupLimit) { backupError(file ? 'backup-too-large' : 'invalid-backup'); return; }
  try {
    const backup = JSON.parse(await file.text());
    const result = await chrome.runtime.sendMessage({ type: 'SN_BACKUP_PREVIEW', backup });
    if (generation !== restoreGeneration) return;
    if (!result?.ok) { backupError(result?.error); return; }
    restoreDraft = backup; restorePreview = result;
    notice(''); renderRestorePreview();
    document.getElementById('restore-preview').hidden = false;
    document.getElementById('cancel-restore').focus();
  } catch { if (generation === restoreGeneration) backupError('invalid-backup'); }
}
async function restorePortable(operation = 'SN_BACKUP_RESTORE') {
  if (restoreBusy || (operation === 'SN_BACKUP_RESTORE' && !restoreDraft)) return;
  restoreBusy = true;
  for (const id of ['apply-restore', 'cancel-restore', 'import-full-backup', 'retry-restore', 'cancel-pending-restore']) document.getElementById(id).disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: operation, ...(operation === 'SN_BACKUP_RESTORE' ? { backup: restoreDraft } : {}) });
    if (!result?.ok) { if (result?.error === 'restore-pending') cancelRestore(); backupError(result?.error); return; }
    cancelRestore();
    config = await chrome.storage.sync.get(SyrinNext.defaults);
    renderPreferences();
    notice(operation === 'SN_BACKUP_CANCEL' ? 'restoreCancelled' : 'restored');
  } catch { backupError('restore-pending'); }
  finally {
    restoreBusy = false;
    for (const id of ['apply-restore', 'cancel-restore', 'import-full-backup', 'retry-restore', 'cancel-pending-restore']) document.getElementById(id).disabled = false;
    await renderData();
  }
}

async function exportLibrary() {
  const data = await chrome.storage.local.get({ favorites: [], blockedAuthors: [], blockedKeywords: [] });
  downloadJson({ product: 'Syrin Next', format: 1, ...data }, 'SyrinNext-library.json');
}

async function importLibrary(file) {
  if (!file || file.size > SyrinNext.backupLimit) throw new Error('invalid-file');
  const data = JSON.parse(await file.text());
  if (data?.kind === 'full-backup') { SyrinUI.revealSection('data'); await previewRestore(file); return; }
  if (file.size > 1_000_000) throw new Error('invalid-file');
  const collections = Array.isArray(data) ? { favorites: data } : { favorites: data.favorites || [], blockedAuthors: data.blockedAuthors || data.authors || [], blockedKeywords: data.blockedKeywords || data.keywords || [] };
  if (Object.values(collections).some(value => !Array.isArray(value))) throw new Error('invalid-file');
  const result = await chrome.runtime.sendMessage({ type: 'SN_LIBRARY_IMPORT', collections });
  if (!result?.ok) throw new Error(result?.error || 'invalid-file');
  await renderData(); notice(result.synced === false ? 'localOnly' : 'saved');
}

async function init() {
  config = await chrome.storage.sync.get(SyrinNext.defaults);
  document.getElementById('version').textContent = chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version;
  libraryView = SyrinLibrary.create({ settings: () => config, notify: notice, refresh: renderData, edit });
  renderPreferences(); await renderData(); await libraryView.init();
  document.querySelectorAll('nav a').forEach(link => link.addEventListener('click', () => SyrinUI.revealSection(link.hash.slice(1))));
  window.addEventListener('hashchange', () => SyrinUI.revealSection(location.hash.slice(1)));
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !document.getElementById('restore-preview').hidden) cancelRestore(); });
  SyrinUI.revealSection(location.hash.slice(1));
  document.getElementById('language').addEventListener('change', async event => {
    try { await save('language', event.target.value); renderPreferences(); await renderData(); await libraryView.sources(); }
    catch { notice('error', true); }
  });
  document.getElementById('allow-downloads').addEventListener('click', async () => { try { const granted = await chrome.permissions.request({ permissions: ['downloads'] }); notice(granted ? 'saved' : 'permissionDenied', !granted); await renderData(); } catch { notice('error', true); } });
  document.getElementById('snooze').addEventListener('click', async () => {
    try { await chrome.storage.local.set({ snoozeUntil: Date.now() + 900000 }); notice('snoozed'); await renderData(); }
    catch { notice('error', true); }
  });
  document.getElementById('resume').addEventListener('click', async () => {
    try { await chrome.storage.local.set({ snoozeUntil: 0 }); notice('saved'); await renderData(); }
    catch { notice('error', true); }
  });
  document.getElementById('export-library').addEventListener('click', () => exportLibrary().catch(() => notice('error', true)));
  document.getElementById('import-library').addEventListener('click', () => document.getElementById('import-file').click());
  document.getElementById('import-file').addEventListener('change', async event => { try { await importLibrary(event.target.files[0]); } catch { notice('invalidFile', true); } finally { event.target.value = ''; } });
  document.getElementById('retry-sync').addEventListener('click', async () => {
    try {
      const result = await chrome.runtime.sendMessage({ type: 'SN_SYNC_RETRY' });
      await renderData();
      notice(!result?.ok ? 'error' : result.synced ? 'synced' : result.state === 'pending' ? 'pending' : 'localOnly', !result?.ok);
    } catch { notice('error', true); }
  });
  document.getElementById('export-full-backup').addEventListener('click', () => exportPortable('SN_BACKUP_EXPORT', 'SyrinNext-backup.json').catch(() => notice('error', true)));
  document.getElementById('export-restore-recovery').addEventListener('click', () => exportPortable('SN_BACKUP_RECOVERY', 'SyrinNext-before-restore.json').catch(() => notice('error', true)));
  document.getElementById('import-full-backup').addEventListener('click', () => document.getElementById('full-backup-file').click());
  document.getElementById('full-backup-file').addEventListener('change', async event => { await previewRestore(event.target.files[0]); event.target.value = ''; });
  document.getElementById('cancel-restore').addEventListener('click', cancelRestore);
  document.getElementById('apply-restore').addEventListener('click', () => restorePortable());
  document.getElementById('retry-restore').addEventListener('click', () => restorePortable('SN_BACKUP_RETRY'));
  document.getElementById('cancel-pending-restore').addEventListener('click', () => restorePortable('SN_BACKUP_CANCEL'));
  document.getElementById('cleanup-group').addEventListener('change', () => renderCleanup().catch(() => notice('error', true)));
  document.getElementById('export-retained').addEventListener('click', () => exportRetained().catch(() => notice('error', true)));
  document.getElementById('delete-retained').addEventListener('click', deleteRetained);
  document.getElementById('diagnostics').addEventListener('click', async () => { try { await navigator.clipboard.writeText(await SyrinUI.diagnostics()); notice('copied'); } catch { notice('error', true); } });
  document.getElementById('clear-seen').addEventListener('click', async () => {
    try {
      if (!await SyrinUI.confirm({ title: t('clearSeen'), detail: t('clearSeenConfirm'), accept: t('clearSeen'), settings: config })) return;
      await chrome.storage.local.set({ seenIds: [], dlDone: {} });
      notice('saved');
    } catch { notice('error', true); }
  });
  document.getElementById('clear-log').addEventListener('click', async () => {
    try {
      if (!await SyrinUI.confirm({ title: t('clearLog'), detail: t('clearLogConfirm'), accept: t('clearLog'), settings: config })) return;
      const result = await chrome.runtime.sendMessage({ type: 'SN_DATA_CLEAR_LOG' });
      notice(result?.ok ? 'saved' : 'error', !result?.ok);
    } catch { notice('error', true); }
  });
  document.getElementById('reset').addEventListener('click', async () => {
    try {
      if (!await SyrinUI.confirm({ title: t('reset'), detail: t('resetHint'), accept: t('reset'), settings: config })) return;
      await chrome.storage.sync.set(SyrinNext.defaults); location.reload();
    } catch { notice('error', true); }
  });
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && ['favorites', 'blockedAuthors', 'blockedKeywords', 'fbBlockHistory', 'fbImportedBlockHistory', 'downloadJobs', 'syrinSyncStatus', 'favQueue', 'favLoop', 'syrinRestoreRecovery', 'syrinRestorePending', 'syrinLegacyBackup', 'snoozeUntil'].some(key => key in changes)) renderData().catch(() => notice('error', true)); });
}
init().catch(() => notice('error', true));
