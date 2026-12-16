(() => {
  'use strict';
  function create({ settings, notify, refresh, edit }) {
    const t = key => SyrinUI.text(settings(), key);
    let data = { favorites: [], blockedKeywords: [] }, sourceTabId = null, collected = [], search = '', folder = '', page = 0, sourcesGeneration = 0;
    const perPage = 50;
    const selected = new Set();
    const node = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text != null) element.textContent = text; return element; };
    const visibleFavorites = () => [...data.favorites].reverse().filter(item => (!folder || (item.folder || '') === folder) && (!search || [item.title, item.note, item.folder].join(' ').normalize('NFC').toLowerCase().includes(search)));
    const action = (key, task) => { const button = node('button', '', t(key)); button.type = 'button'; button.addEventListener('click', () => Promise.resolve(task()).catch(() => notify('error', true))); return button; };

    async function reorder(id, direction) {
      const visible = visibleFavorites();
      const index = visible.findIndex(item => item.id === id);
      if (index < 0) return;
      const neighbor = visible[index + direction];
      if (!neighbor) return;
      const all = [...data.favorites].reverse();
      const from = all.findIndex(item => item.id === id);
      if (from < 0) return;
      const [item] = all.splice(from, 1);
      const to = all.findIndex(entry => entry.id === neighbor.id);
      if (to < 0) return;
      all.splice(direction < 0 ? to : to + 1, 0, item);
      page = Math.floor((index + direction) / perPage);
      const result = await chrome.runtime.sendMessage({ type: 'SN_COLLECTION_EDIT', collection: 'favorites', upserts: [], remove: [], order: all.reverse().map(entry => entry.id) });
      if (!result?.ok) throw new Error('save-failed');
      await refresh();
    }

    async function field(item, key) {
      const value = await SyrinUI.prompt({ title: t(key), value: item[key] || '', maxLength: key === 'note' ? 200 : 30, multiline: key === 'note', settings: settings() });
      if (value === null) return;
      await edit('favorites', [{ ...item, [key]: value }]);
    }

    function renderFavorites() {
      const advanced = !!settings().advancedLibrary;
      document.querySelectorAll('[data-library-advanced]').forEach(element => { element.hidden = !advanced; });
      const select = document.getElementById('favorite-folder');
      const folders = [...new Set(data.favorites.map(item => item.folder || '').filter(Boolean))].sort();
      select.replaceChildren(new Option(t('allFolders'), ''), ...folders.map(name => new Option(name, name)));
      if (!folders.includes(folder)) folder = '';
      select.value = folder;
      const items = visibleFavorites();
      page = Math.max(0, Math.min(page, Math.ceil(items.length / perPage) - 1));
      const list = document.getElementById('favorite-list'); list.replaceChildren();
      if (!items.length) list.append(node('p', 'hint', t('empty')));
      for (const item of items.slice(page * perPage, (page + 1) * perPage)) {
        const row = node('div', 'item'); row.dataset.favoriteId = item.id;
        const title = node('div', 'title'); title.append(SyrinUI.link(item.page, item.title || item.id));
        if (item.folder) title.append(node('small', '', item.folder));
        if (item.note) title.append(node('small', 'favorite-note', item.note));
        const buttons = node('div', 'item-actions');
        if (advanced) {
          const up = action('moveUp', () => reorder(item.id, -1)); up.disabled = items[0]?.id === item.id;
          const down = action('moveDown', () => reorder(item.id, 1)); down.disabled = items.at(-1)?.id === item.id;
          buttons.append(up, down, action('folder', () => field(item, 'folder')));
        }
        buttons.append(action('note', () => field(item, 'note')), action('remove', () => edit('favorites', [], [item.id])));
        row.append(title, buttons); list.append(row);
      }
      const pager = document.getElementById('favorite-pager') || document.getElementById('favorite-prev')?.parentElement;
      if (pager) pager.hidden = !items.length;
      document.getElementById('favorite-page').textContent = items.length ? `${page * perPage + 1}–${Math.min(items.length, (page + 1) * perPage)} / ${items.length}` : '';
      document.getElementById('favorite-prev').disabled = page === 0;
      document.getElementById('favorite-next').disabled = (page + 1) * perPage >= items.length;
      document.getElementById('playlist-loop').checked = !!data.favLoop;
      document.getElementById('playlist-state').textContent = data.favQueue?.active ? `${t('playlist')}: ${data.favQueue.pos + 1} / ${data.favQueue.pages.length}` : '';
      document.getElementById('playlist-stop').disabled = !data.favQueue?.active;
    }

    function renderKeywords() {
      const root = document.getElementById('keyword-list'); root.replaceChildren();
      const keywords = data.blockedKeywords || [];
      if (!keywords.length) { root.append(node('p', 'hint', t('empty'))); return; }
      for (const word of keywords) {
        const row = node('div', 'item'); row.append(node('span', 'title', word), action('remove', () => edit('blockedKeywords', [], [word]))); root.append(row);
      }
    }

    async function loadCollected() {
      const id = sourceTabId;
      collected = []; selected.clear();
      if (id != null) {
        try { const result = await chrome.tabs.sendMessage(id, { type: 'SN_GET_COLLECTED' }); if (sourceTabId !== id) return; collected = result?.ok ? result.items : []; }
        catch { notify('reconnect', true); }
      }
      renderCollected();
    }

    function renderCollected() {
      const root = document.getElementById('collected-list'); root.replaceChildren();
      if (!collected.length) root.append(node('p', 'hint', t(sourceTabId == null ? 'chooseSource' : 'empty')));
      for (const item of collected) {
        const row = node('label', 'item'); const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'item-check'; checkbox.setAttribute('aria-label', item.title || item.key);
        checkbox.addEventListener('change', () => { if (checkbox.checked) selected.add(item.key); else selected.delete(item.key); });
        row.append(checkbox, node('span', 'title', item.title || item.key)); root.append(row);
      }
      document.getElementById('download-collected').disabled = !collected.length;
      document.getElementById('clear-collected').disabled = !collected.length;
      document.getElementById('skip-current-author').disabled = sourceTabId == null;
    }

    async function sources(preferred) {
      const generation = ++sourcesGeneration;
      const patterns = Object.keys(SyrinNext.platforms).flatMap(SyrinNext.origins);
      const tabs = (await chrome.tabs.query({ url: patterns })).filter(tab => SyrinNext.relevant(tab.url || ''));
      if (generation !== sourcesGeneration) return;
      const choices = await Promise.all(tabs.map(async tab => {
        let detail;
        try { detail = await chrome.tabs.sendMessage(tab.id, { type: 'SN_SOURCE_INFO' }); } catch {}
        const label = `${SyrinNext.platforms[SyrinNext.siteOf(tab.url)].name} · ${detail?.author || tab.title || new URL(tab.url).pathname}`;
        return new Option(label, String(tab.id));
      }));
      if (generation !== sourcesGeneration) return;
      const selector = document.getElementById('source-tab');
      selector.replaceChildren(new Option(t('chooseSource'), ''), ...choices);
      const candidate = preferred ?? sourceTabId;
      sourceTabId = tabs.some(tab => tab.id === candidate) ? candidate : null;
      selector.value = sourceTabId == null ? '' : String(sourceTabId);
      await loadCollected();
    }

    async function play(shuffle) {
      const pages = visibleFavorites().map(item => item.page);
      if (!pages.length) { notify('empty'); return; }
      const result = await chrome.runtime.sendMessage({ type: 'SN_START_PLAYLIST', pages, shuffle, loop: document.getElementById('playlist-loop').checked, tabId: sourceTabId });
      if (!result?.ok) { notify(result?.error === 'platform-disabled' ? 'platformUnavailable' : result?.error === 'disabled' ? 'enableExtension' : 'error', true); return; }
      sourceTabId = result.tabId; await sources(sourceTabId); await refresh();
    }

    async function init() {
      document.getElementById('favorite-search').addEventListener('input', event => { search = event.target.value.normalize('NFC').toLowerCase(); page = 0; renderFavorites(); });
      document.getElementById('favorite-folder').addEventListener('change', event => { folder = event.target.value; page = 0; renderFavorites(); });
      document.getElementById('favorite-prev').addEventListener('click', () => { page--; renderFavorites(); });
      document.getElementById('favorite-next').addEventListener('click', () => { page++; renderFavorites(); });
      document.getElementById('playlist-play').addEventListener('click', () => play(false).catch(() => notify('error', true)));
      document.getElementById('playlist-shuffle').addEventListener('click', () => play(true).catch(() => notify('error', true)));
      document.getElementById('playlist-stop').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'SN_STOP_PLAYLIST' }).then(refresh).catch(() => notify('error', true)));
      document.getElementById('playlist-loop').addEventListener('change', event => { chrome.storage.local.set({ favLoop: event.target.checked }).catch(() => notify('error', true)); });
      document.getElementById('source-tab').addEventListener('change', event => { sourceTabId = event.target.value ? Number(event.target.value) : null; loadCollected().catch(() => notify('error', true)); });
      document.getElementById('refresh-source').addEventListener('click', () => sources().catch(() => notify('error', true)));
      document.getElementById('download-collected').addEventListener('click', async () => {
        let granted = false;
        try {
          granted = await chrome.permissions.request({ permissions: ['downloads'] });
          if (!granted) { notify('permissionDenied', true); return; }
          const result = await chrome.tabs.sendMessage(sourceTabId, { type: 'SN_DOWNLOAD_COLLECTED', keys: selected.size ? [...selected] : collected.map(item => item.key) });
          notify(result?.ok ? 'downloadsStarted' : result?.error === 'disabled' ? 'enableExtension' : 'sourceChanged', !result?.ok);
        } catch { notify('reconnect', true); }
        finally { if (granted) await refresh().catch(() => {}); }
      });
      document.getElementById('clear-collected').addEventListener('click', async () => { try { await chrome.tabs.sendMessage(sourceTabId, { type: 'SN_CLEAR_COLLECTED' }); await loadCollected(); } catch { notify('reconnect', true); } });
      document.getElementById('skip-current-author').addEventListener('click', async () => { try { const result = await chrome.tabs.sendMessage(sourceTabId, { type: 'VIP_ACTION', action: 'skip-author' }); notify(result?.ok ? 'saved' : 'error', !result?.ok); await refresh(); } catch { notify('reconnect', true); } });
      const addKeyword = async () => { const input = document.getElementById('keyword-input'); if (!input.value.trim()) return; try { await edit('blockedKeywords', [input.value]); input.value = ''; } catch { notify('error', true); } };
      document.getElementById('add-keyword').addEventListener('click', addKeyword);
      document.getElementById('keyword-input').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addKeyword(); } });
      const { optionsSource } = await chrome.storage.session.get('optionsSource');
      await sources(optionsSource?.tabId);
      if (optionsSource?.section) SyrinUI.revealSection(optionsSource.section);
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'session' && changes.optionsSource) { const source = changes.optionsSource.newValue; sources(source?.tabId).then(() => SyrinUI.revealSection(source?.section)).catch(() => notify('error', true)); }
      });
    }
    return { init, render: value => { data = value; renderFavorites(); renderKeywords(); }, sources };
  }
  globalThis.SyrinLibrary = Object.freeze({ create });
})();
