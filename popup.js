let config = { ...SyrinNext.defaults };
let activeTab = null;
let snoozeUntil = 0;
const t = (key, values) => SyrinUI.text(config, key, values);
const notice = (key, error = false) => { const element = document.getElementById('notice'); element.textContent = t(key); element.classList.toggle('error', error); };

async function status() {
  let result;
  try {
    [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.id) result = await chrome.tabs.sendMessage(activeTab.id, { type: 'AUTONEXT_STATUS' });
  } catch {}
  const site = result?.site || SyrinNext.siteOf(activeTab?.url || '');
  const relevant = !!result?.relevant;
  const remaining = Math.max(0, snoozeUntil - Date.now());
  const snoozed = remaining > 0;
  document.getElementById('platform').textContent = SyrinNext.platforms[site]?.name || 'Syrin Next';
  const state = relevant ? (snoozed ? 'snoozed' : result.state || (result.enabled ? 'ready' : 'off')) : site ? 'reconnect' : 'unsupported';
  document.getElementById('status').textContent = state === 'snoozed' && snoozed ? t('snoozeRemaining', { minutes: Math.max(1, Math.ceil(remaining / 60000)) }) : t(state);
  document.querySelectorAll('[data-action]').forEach(button => { button.disabled = !relevant || !config.enabled; });
  const snoozeButton = document.getElementById('snooze');
  snoozeButton.textContent = t(snoozed ? 'resume' : 'snooze');
  snoozeButton.disabled = !snoozed && (!relevant || !config.enabled);
}

async function init() {
  [config, { snoozeUntil }] = await Promise.all([chrome.storage.sync.get(SyrinNext.defaults), chrome.storage.local.get({ snoozeUntil: 0 })]);
  document.documentElement.lang = SyrinNext.language(config);
  SyrinUI.translate(document, config);
  document.getElementById('help').href = `help.html#${SyrinNext.language(config)}`;
  document.getElementById('version').textContent = chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version;
  for (const input of document.querySelectorAll('[data-setting]')) {
    input.checked = !!config[input.dataset.setting];
    input.addEventListener('change', async () => {
      const key = input.dataset.setting;
      try {
        config[key] = input.checked;
        await chrome.storage.sync.set({ [key]: input.checked });
        if (activeTab?.id) await chrome.tabs.sendMessage(activeTab.id, { type: 'AUTONEXT_CONFIG', settings: { [key]: input.checked } }).catch(() => {});
        await status();
      } catch { input.checked = !input.checked; config[key] = input.checked; notice('error', true); }
    });
  }
  for (const button of document.querySelectorAll('[data-action]')) button.addEventListener('click', async () => {
    try { await chrome.tabs.sendMessage(activeTab.id, { type: 'VIP_ACTION', action: button.dataset.action }); window.close(); }
    catch { notice('reconnect', true); }
  });
  document.getElementById('snooze').addEventListener('click', async () => {
    const previous = snoozeUntil;
    try {
      snoozeUntil = snoozeUntil > Date.now() ? 0 : Date.now() + 15 * 60 * 1000;
      await chrome.storage.local.set({ snoozeUntil });
      await status();
    } catch { snoozeUntil = previous; notice('error', true); }
  });
  document.getElementById('options').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'SN_OPEN_OPTIONS', sourceTabId: activeTab?.id, section: 'viewing' }));
  document.getElementById('diagnostics').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(await SyrinUI.diagnostics()); notice('copied'); } catch { notice('error', true); }
  });
  await status();
}
init().catch(() => notice('error', true));
