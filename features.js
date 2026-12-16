(() => {
  if (window.__autoNextVipInjected) return;
  window.__autoNextVipInjected = true;

  const DEFAULTS = SyrinNext.defaults;
  let settings = { ...DEFAULTS };
  const collectionBaseline = { favorites: [], blockedAuthors: [], blockedKeywords: [] };
  const collectionPending = {};
  const clone = value => JSON.parse(JSON.stringify(value));
  async function persistCollection(collection, values) {
    const key = collection === 'favorites' ? 'id' : collection === 'blockedAuthors' ? 'key' : null;
    const identify = item => key ? item[key] : item;
    const old = new Map(collectionBaseline[collection].map(item => [identify(item), item]));
    const next = new Map(values.map(item => [identify(item), item]));
    const upserts = values.filter(item => JSON.stringify(old.get(identify(item))) !== JSON.stringify(item));
    const remove = [...old.keys()].filter(id => !next.has(id));
    const order = collection === 'favorites' ? values.map(identify) : null;
    const reordered = order && JSON.stringify(order) !== JSON.stringify(collectionBaseline[collection].map(identify));
    if (!upserts.length && !remove.length && !reordered) return;
    collectionBaseline[collection] = clone(values);
    collectionPending[collection] = (collectionPending[collection] || 0) + 1;
    let result = { ok: false };
    try {
      result = await chrome.runtime.sendMessage({ type: 'SN_COLLECTION_EDIT', collection, upserts, remove, order });
      if (!result?.ok) toast(SyrinNext.text(settings, 'Chưa lưu được thay đổi. Kiểm tra dung lượng trong Cài đặt.', 'Changes could not be saved. Check storage in Settings.'), 4200);
    } catch { toast(SyrinNext.text(settings, 'Hãy tải lại trang để kết nối lại tiện ích.', 'Reload this page to reconnect the extension.'), 4200); }
    finally {
      collectionPending[collection]--;
      if (!collectionPending[collection]) {
        try {
          const stored = await chrome.storage.local.get({ [collection]: [] });
          applyLocalCollection(collection, stored[collection]);
        } catch {}
      }
    }
    return result;
  }
  function applyLocalCollection(collection, values) {
    if (collectionPending[collection]) return;
    const valid = Array.isArray(values) ? values : [];
    collectionBaseline[collection] = clone(valid);
    if (collection === 'favorites') favorites = valid;
    else if (collection === 'blockedAuthors') blockedAuthors = valid;
    else if (collection === 'blockedKeywords') blockedKeywords = valid;
    refreshHud();
  }

  const platform = SyrinNext.siteOf(location.href) || 'other';
  const isFacebook = platform === 'facebook';
  const isInstagram = platform === 'instagram';
  const isX = platform === 'x';
  const isTikTok = platform === 'tiktok';
  const isYouTube = platform === 'youtube';
  const isTop = window.top === window;
  // Run only in the top frame to avoid duplicate actions and iframe overhead.
  if (!isTop) return;

  function siteEnabled() { return SyrinNext.enabledOnSite(settings, platform); }
  function pageRelevant() { return !!SyrinNext.platforms[platform]?.path.test(location.pathname); }

  try {
    chrome.storage?.sync?.get(DEFAULTS, (stored) => {
      settings = { ...settings, ...(stored || {}) };
      applyBackgroundPlay(settings.backgroundPlay);
      syncMainLoop();
      refreshHud();
    });
  } catch {}

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'sync') return;
    const updates = Object.entries(changes).filter(([key]) => key in DEFAULTS);
    if (!updates.length) return;
    for (const [key, value] of updates) settings[key] = value.newValue === undefined ? DEFAULTS[key] : value.newValue;
    applyBackgroundPlay(settings.backgroundPlay);
    if (!siteEnabled()) {
      try { navigator.mediaSession?.setActionHandler('nexttrack', null); navigator.mediaSession?.setActionHandler('previoustrack', null); } catch {}
      facebookBlock?.cancel();
      if (pipWin) { try { pipWin.close(); } catch {} pipReset(); }
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    }
    syncMainLoop();
    refreshHud();
  });

  const HUD_POS_KEY = 'hudPos_' + platform;
  try {
    chrome.storage?.local?.get({ hudPos: null, [HUD_POS_KEY]: null, hudMini: null }, (s) => {
      if (s?.hudMini === true) setHudMini(true);
      const pos = (s && s[HUD_POS_KEY]) || (s && s.hudPos) || null;
      if (pos && typeof pos.left === 'number') {
        settings.hudPos = pos;
        if (hudRoot) applyHudPos();
      }
    });
  } catch {}

  function getActiveVideo() { return window.__autoNextApi.getActiveVideo(); }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  let toastHost = null, toastEl = null, toastTimer = null;
  function toast(msg, ms) {
    if (!isTop) return;
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.dataset.syrinToast = '';
      toastHost.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
      const root = toastHost.attachShadow({ mode: 'open' });
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('theme.css');
      const style = document.createElement('style');
      style.textContent = ':host{all:initial;color-scheme:dark}.sn-toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:var(--sn-surface,#1b1925);color:var(--sn-text,#f2eff9);border:1px solid var(--sn-border,#373244);border-radius:var(--sn-radius,14px);font:600 13px/1.4 var(--sn-font,system-ui,sans-serif);padding:10px 14px;box-shadow:0 8px 24px rgb(0 0 0/.35);pointer-events:none;opacity:0;transition:opacity .18s ease;max-width:80vw;text-align:center}.sn-toast.show{opacity:1}';
      toastEl = document.createElement('div');
      toastEl.className = 'sn-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      root.append(link, style, toastEl);
      document.documentElement.appendChild(toastHost);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl?.classList.remove('show'); }, ms || 2200);
  }

  function diagnostic(code) {
    const video = getActiveVideo();
    return SyrinNext.report(code, { readyState: video?.readyState, paused: video?.paused, status: window.__autoNextApi.status(), enabled: settings.enabled, backgroundPlay: settings.backgroundPlay, liteMode: settings.liteMode, online: navigator.onLine });
  }

  const featFails = {};
  const featWarned = {};
  function noteFeature(name, ok, hint) {
    if (ok) { featFails[name] = 0; featWarned[name] = false; return; }
    featFails[name] = (featFails[name] || 0) + 1;
    if (featFails[name] >= 3 && !featWarned[name]) {
      featWarned[name] = true;
      toast(hint + ' (' + featFails[name] + SyrinNext.text(settings, ' lần liên tiếp). Giao diện trang có thể đã thay đổi.', ' consecutive failures). The page layout may have changed.'), 4600);
    }
  }
  window.__anNoteFeature = noteFeature;

  const collected = new Map();
  const bulkSel = new Set();
  function clipKey() {
    try {
      const api = window.__autoNextApi;
      if (api && typeof api.clipId === 'function') return api.clipId();
    } catch {}
    return null;
  }
  function recordMedia(v) {
    if (!v) return;
    if (settings.liteMode || !settings.collectDownloads) return;
    let src = v.currentSrc || v.src || '';
    if (!src.startsWith('https:')) {
      const s = resolveDownloadSource(v);
      if (!s || !s.url) return;
      src = s.url;
    }
    const key = clipKey() || src;
    const prev = collected.get(key);
    if (prev) {
      prev.url = src;
      prev.ts = Date.now();
      return;
    }
    collected.set(key, { url: src, platform, title: SyrinNext.clipText(document.title || '', 120), author: currentAuthor() || '', page: location.href, ts: Date.now(), dur: (isFinite(v.duration) && v.duration > 0) ? Math.round(v.duration) : 0 });
    const lim = Math.max(10, Math.min(500, Number(settings.bulkLimit) || 100));
    if (collected.size > lim) {
      const oldest = [...collected.entries()].sort((a, b) => a[1].ts - b[1].ts);
      let over = collected.size - lim;
      for (const en of oldest) {
        if (over-- <= 0) break;
        collected.delete(en[0]);
        bulkSel.delete(en[0]);
      }
    }
    updateBulkCount();
  }

  function cleanPart(s, max) {
    return [...String(s || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max || 64).join('');
  }
  function buildFileName(it, i) {
    const tpl = cleanPart(settings.fileTemplate, 120) || '{site} - {tacgia} - {tieude} - {ngay}';
    const d = new Date((it && it.ts) || Date.now());
    const pad = (n) => (n < 10 ? '0' : '') + n;
    const date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    let id = '';
    try { const p = ((it && it.page) ? new URL(it.page).pathname : location.pathname).split('/').filter(Boolean); id = p[p.length - 1] || ''; } catch {}
    const title = cleanPart((it && it.title) || document.title, 64).replace(/\s*[|•·–—-]\s*(Facebook|TikTok|YouTube).*$/i, '').trim();
    const author = cleanPart((it && it.author) || currentAuthor(), 40);
    const siteVal = (it && it.platform) || platform;
    const titleVal = title || ('clip_' + (id || Date.now()));
    const authorVal = author || 'an-danh';
    const idVal = cleanPart(id, 40) || String(Date.now());
    let name = tpl
      .replace(/\{site\}/g, siteVal)
      .replace(/\{(?:tacgia|author)\}/g, authorVal)
      .replace(/\{(?:tieude|title)\}/g, titleVal)
      .replace(/\{(?:ngay|date)\}/g, date)
      .replace(/\{id\}/g, idVal);
    name = cleanPart(name, 140).replace(/[. ]+$/g, '');
    if (!name || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = 'SyrinNext_' + Date.now();
    return 'SyrinNext/' + name + (i != null ? (' (' + i + ')') : '') + '.mp4';
  }

  const media = SyrinMedia.create({
    context: () => window.__autoNextApi.context(),
    filename: item => buildFileName(item),
    completed: key => markDownloaded(key),
    notify: (state, job) => {
      const labels = {
        'no-video': ['Không tìm thấy video đang xem.', 'No active video was found.'],
        'source-unverified': ['Chưa xác định được nguồn tải đúng clip. Hãy mở Reel riêng rồi thử lại.', 'A source for this exact clip could not be verified. Open the individual Reel and try again.'],
        'permission-required': ['Cho phép tải video trong Cài đặt rồi thử lại.', 'Allow downloads in Settings, then try again.'],
        starting: ['Đang bắt đầu tải…', 'Starting download…'],
        started: ['Đã bắt đầu tải. Theo dõi tiến trình trong Cài đặt.', 'Download started. Track it in Settings.'],
        complete: ['Tải hoàn tất.', 'Download complete.'],
        failed: ['Tải không thành công. Mở lại clip rồi thử tải lại.', 'Download failed. Reopen the clip and try again.'],
        cancelled: ['Đã hủy tải.', 'Download cancelled.']
      };
      const pair = labels[state] || labels.failed;
      toast(SyrinNext.text(settings, ...pair), 3400);
      if (state === 'permission-required') chrome.runtime.sendMessage({ type: 'SN_OPEN_OPTIONS', section: 'downloads' }).catch(() => {});
      const code = { 'no-video': 'DOWNLOAD_NO_VIDEO', 'source-unverified': 'DOWNLOAD_SOURCE_UNVERIFIED', 'permission-required': 'DOWNLOAD_PERMISSION_REQUIRED', complete: 'DOWNLOAD_COMPLETE', failed: 'DOWNLOAD_FAILED', cancelled: 'DOWNLOAD_CANCELLED' }[state];
      if (code) diagnostic(code);
    }
  });
  function resolveDownloadSource(video) {
    const context = window.__autoNextApi.context();
    return context?.video === video ? media.source(context) : null;
  }
  function downloadCurrent() { return media.download(); }

  let pipWin = null, pipProxy = null, pipSrcVideo = null, pipSrcKey = '';
  let pipPending = null;
  let pipOpening = false;
  let pipResizeTimer = 0;
  let pipSize = { w: 460, h: 780 };
  try { chrome.storage.local.get({ pipSize: null }).then((st) => { if (st && st.pipSize && st.pipSize.w > 120 && st.pipSize.h > 120) pipSize = st.pipSize; }); } catch {}
  function pipSrcKeyOf(v) {
    const stream = v?.srcObject;
    return stream?.getVideoTracks ? stream.id + ':' + stream.getVideoTracks().map(track => track.id + '/' + track.readyState + '/' + track.enabled).join(',') : v?.currentSrc || v?.src || '';
  }
  function stopPipStream(stream) { for (const track of stream?.getTracks?.() || []) track.stop(); }
  function pipSourceEnded(video) {
    const tracks = video.srcObject?.getVideoTracks?.();
    return !!tracks && (video.ended || (tracks.length > 0 && tracks.every(track => track.readyState === 'ended')));
  }
  function syncPipPlayback(video) {
    if (!pipProxy?.srcObject || !video) return;
    if (pipSourceEnded(video)) { stopPipStream(pipProxy.srcObject); pipProxy.pause(); return; }
    if (video.paused || video.ended || video.readyState < 2) { if (!pipProxy.paused) pipProxy.pause(); }
    else if (pipProxy.paused) {
      const proxy = pipProxy, stream = proxy.srcObject;
      proxy.play().catch(() => { if (pipProxy === proxy && proxy.srcObject === stream && !video.paused && !video.ended) diagnostic('PIP_PLAY_FAILED'); });
    }
  }
  for (const type of ['play', 'playing', 'pause', 'ended']) document.addEventListener(type, event => { if (pipSrcVideo && event.target === pipSrcVideo) syncPipPlayback(pipSrcVideo); }, true);
  function pipReset() {
    clearTimeout(pipResizeTimer);
    pipResizeTimer = 0;
    stopPipStream(pipProxy?.srcObject);
    stopPipStream(pipPending?.stream);
    if (pipProxy) pipProxy.srcObject = null;
    pipWin = null; pipProxy = null; pipSrcVideo = null; pipSrcKey = ''; pipPending = null;
  }
  function pipAttach(v) {
    if (!pipWin || !pipProxy || !v) return 'waiting';
    const key = pipSrcKeyOf(v);
    if (pipPending && (pipPending.video !== v || pipPending.key !== key)) { stopPipStream(pipPending.stream); pipPending = null; }
    if (v.readyState < 2) return 'waiting';
    try {
      if (pipPending?.stream.getVideoTracks().some(track => track.readyState === 'ended')) { stopPipStream(pipPending.stream); pipPending = null; }
      if (!pipPending) {
        // Recapturing a MediaStream element can couple stop() to its source tracks.
        const stream = typeof v.srcObject?.clone === 'function' ? v.srcObject.clone() : v.captureStream ? v.captureStream() : (v.mozCaptureStream ? v.mozCaptureStream() : null);
        if (!stream) { diagnostic('PIP_CAPTURE_UNSUPPORTED'); return 'unsupported'; }
        pipPending = { video: v, key, stream };
      }
      const stream = pipPending.stream;
      if (!stream.getVideoTracks().some(track => track.readyState === 'live')) {
        if (!pipPending.reported) { pipPending.reported = true; diagnostic('PIP_CAPTURE_PENDING'); }
        return 'waiting';
      }
      stopPipStream(pipProxy.srcObject);
      pipProxy.srcObject = stream;
      pipProxy.muted = true;
      pipSrcVideo = v; pipSrcKey = key; pipPending = null;
      syncPipPlayback(v);
      return 'attached';
    } catch { diagnostic('PIP_CAPTURE_UNSUPPORTED'); return 'unsupported'; }
  }
  function pipTick() {
    if (!pipWin || !pipProxy) return;
    const v = getActiveVideo();
    if (!v) return;
    if (pipSourceEnded(v)) {
      stopPipStream(pipPending?.stream);
      pipPending = null;
      if (v === pipSrcVideo) syncPipPlayback(v);
      return;
    }
    const live = pipProxy.srcObject?.getVideoTracks().some(track => track.readyState === 'live');
    if (v !== pipSrcVideo || pipSrcKeyOf(v) !== pipSrcKey || !live) pipAttach(v);
    if (pipSrcVideo) syncPipPlayback(pipSrcVideo);
  }
  async function openSmartPip() {
    if (!window.documentPictureInPicture || !documentPictureInPicture.requestWindow) return false;
    const v = getActiveVideo();
    if (!v) return false;
    try { pipWin = await documentPictureInPicture.requestWindow({ width: pipSize.w, height: pipSize.h }); }
    catch { pipWin = null; return false; }
    try {
      const d = pipWin.document;
      d.title = SyrinNext.text(settings, 'Phát nổi - Syrin Next', 'Picture-in-Picture - Syrin Next');
      const st = d.createElement('style');
      st.textContent = 'html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;background:#000;cursor:pointer}';
      d.head.appendChild(st);
      pipProxy = d.createElement('video');
      pipProxy.muted = true; pipProxy.playsInline = true;
      d.body.appendChild(pipProxy);
      pipProxy.addEventListener('click', () => { const rv = pipSrcVideo || getActiveVideo(); if (!rv) return; if (rv.paused) rv.play().catch(() => {}); else rv.pause(); });
      pipProxy.addEventListener('dblclick', () => nextVideo());
      pipWin.addEventListener('resize', () => {
        clearTimeout(pipResizeTimer);
        pipResizeTimer = setTimeout(() => {
          if (!pipWin) return;
          const w = Math.round(pipWin.innerWidth), h = Math.round(pipWin.innerHeight);
          if (w > 120 && h > 120) {
            pipSize = { w, h };
            try { chrome.storage.local.set({ pipSize }); } catch {}
          }
        }, 350);
      });
      pipWin.addEventListener('pagehide', pipReset);
      if (pipAttach(v) === 'unsupported') { try { pipWin.close(); } catch {} pipReset(); return false; }
      toast(SyrinNext.text(settings, 'Đang phát nổi: bấm để dừng hoặc phát, nháy đúp để sang clip kế.', 'Picture-in-Picture open. Click to pause or play; double-click for the next clip.'), 3600);
      return true;
    } catch { try { if (pipWin) pipWin.close(); } catch {} pipReset(); return false; }
  }
  async function togglePiP() {
    if (pipOpening) return;
    if (pipWin) { try { pipWin.close(); } catch {} pipReset(); toast(SyrinNext.text(settings, 'Đã tắt phát nổi.', 'Picture-in-Picture closed.')); return; }
    if (document.pictureInPictureElement) { try { await document.exitPictureInPicture(); } catch {} toast(SyrinNext.text(settings, 'Đã tắt phát nổi.', 'Picture-in-Picture closed.')); return; }
    pipOpening = true;
    try {
      if (await openSmartPip()) return;
      const v = getActiveVideo();
      if (!v) { toast(SyrinNext.text(settings, 'Không có video.', 'No video is available.')); return; }
      try {
        try { v.disablePictureInPicture = false; } catch {}
        await v.requestPictureInPicture();
        toast(SyrinNext.text(settings, 'Đang phát nổi.', 'Picture-in-Picture is open.'));
      } catch { diagnostic('PIP_OPEN_FAILED'); toast(SyrinNext.text(settings, 'Không mở được phát nổi ở trang này.', 'Picture-in-Picture could not be opened on this page.')); }
    } finally {
      pipOpening = false;
    }
  }

  // ---------- favorites (clip yêu thích) ----------
  let favorites = [];
  try {
    chrome.storage?.local?.get({ favorites: [], favoriteIds: [] }, (s) => {
      favorites = Array.isArray(s?.favorites) ? s.favorites : [];
      collectionBaseline.favorites = clone(favorites);
      favIdsSync = new Set(s.favoriteIds || []);
      refreshHud();
    });
  } catch {}
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const collection of Object.keys(collectionBaseline)) if (changes[collection]) applyLocalCollection(collection, changes[collection].newValue);
    if (changes.favQueue && favQueue && (changes.favQueue.newValue?.ownerTabId !== ownTabId || changes.favQueue.newValue?.sessionId !== favQueue.sessionId)) { favQueue = null; window.__anFavPlayback = false; refreshHud(); }
    if (changes.favLoop) favLoop = !!changes.favLoop.newValue;
    if (changes.favoriteIds) { favIdsSync = new Set(changes.favoriteIds.newValue || []); refreshHud(); }
    if (changes.dlDone) dlDone = (changes.dlDone.newValue && typeof changes.dlDone.newValue === 'object') ? { ...changes.dlDone.newValue } : {};
  });
  let favIdsSync = new Set();
  function saveFavorites() { return persistCollection('favorites', favorites); }
  function favPage() {
    try {
      const api = window.__autoNextApi;
      if (api && typeof api.clipUrl === 'function') return api.clipUrl() || location.href;
    } catch {}
    return location.href;
  }
  function isFavorited() {
    const id = clipKey();
    return !!id && (favIdsSync.has(id) || favorites.some((f) => f.id === id));
  }
  async function toggleFavorite() {
    if (!chrome.runtime?.id) { toast(SyrinUI.text(settings, 'reconnect')); return; }
    const id = clipKey();
    if (!id) {
      toast(SyrinNext.text(settings, 'Chưa nhận diện được clip để lưu yêu thích.', 'This clip could not be identified yet.'));
      return { ok: false, error: 'unknown-clip' };
    }
    const index = favorites.findIndex(item => item.id === id);
    const removing = index >= 0;
    if (removing) { favorites.splice(index, 1); favIdsSync.delete(id); }
    else {
      favorites.push({ id, page: favPage(), title: SyrinNext.clipText(document.title || '', 120), platform, ts: Date.now() });
      favIdsSync.add(id);
    }
    const result = await saveFavorites();
    if (result?.ok) toast(removing ? SyrinNext.text(settings, 'Đã bỏ khỏi yêu thích.', 'Removed from favorites.') : SyrinNext.text(settings, 'Đã lưu yêu thích.', 'Favorite saved.'));
    refreshHud();
  }

  // Playlist queue persists in storage.local across page navigations and disables content.js auto-next while active.
  let favQueue = null;
  const ownTab = chrome.runtime.sendMessage({ type: 'SN_TAB_ID' }).then(result => result?.tabId ?? null).catch(() => null);
  let ownTabId = null;
  ownTab.then(id => { ownTabId = id; });
  let favAdvancing = false;
  let favLoop = false;
  window.__anFavPlayback = false;
  try { chrome.storage?.local?.get({ favLoop: false }, (s) => { favLoop = !!(s && s.favLoop); refreshHud(); }); } catch {}

  function favQueueMatchesHere(q) {
    const cur = q && q.active && Array.isArray(q.pages) ? q.pages[q.pos] : null;
    if (!cur) return false;
    const normalized = SyrinNext.normalizePageUrl(cur);
    return !!normalized && normalized === SyrinNext.normalizePageUrl(location.href);
  }

  function stopFavPlayback(silent) {
    const sessionId = favQueue?.sessionId;
    favQueue = null; favAdvancing = false; window.__anFavPlayback = false;
    if (sessionId) chrome.runtime.sendMessage({ type: 'SN_STOP_PLAYLIST', sessionId }).catch(() => {});
    if (!silent) toast(SyrinNext.text(settings, 'Đã dừng playlist.', 'Playlist stopped.'));
    refreshHud();
  }
  async function favPlaybackAdvance() {
    if (favAdvancing || !favQueue?.active) return;
    favAdvancing = true;
    const sessionId = favQueue.sessionId;
    try {
      const result = await chrome.runtime.sendMessage({ type: 'SN_ADVANCE_PLAYLIST', sessionId });
      if (!result?.ok || result.finished) {
        if (favQueue?.sessionId === sessionId) { favQueue = null; window.__anFavPlayback = false; }
        if (result?.finished) toast(SyrinNext.text(settings, 'Đã phát hết playlist.', 'Playlist finished.'));
      } else if (result.replay && favQueue?.sessionId === sessionId) {
        favQueue.pos = result.pos;
        const video = getActiveVideo();
        if (video) { video.currentTime = 0; await video.play().catch(() => {}); }
      }
    } catch { toast(SyrinUI.text(settings, 'reconnect')); }
    finally { favAdvancing = false; refreshHud(); }
  }

  // Đang gõ ở ô nhập liệu? (đồng bộ với logic hoãn auto-next của content.js)
  function typingNow() { return SyrinNext.typing(document); }
  function favPlaybackTick() {
    if (!window.__anFavPlayback || !favQueue || !favQueue.active || favAdvancing) return;
    if (!favQueueMatchesHere(favQueue)) return;
    // Đang gõ bình luận — giữ nguyên clip, tick sau sẽ tự kiểm tra lại.
    if (typingNow()) return;
    const v = getActiveVideo();
    if (!v) return;
    const nearEnd = isFinite(v.duration) && v.duration > 0 && !v.paused && (v.duration - v.currentTime) <= 0.3;
    if (v.ended || nearEnd) favPlaybackAdvance();
  }
  // Khôi phục hàng đợi sau khi trang tải lại (điều hướng giữa các clip).
  try {
    chrome.storage?.local?.get({ favQueue: null }, async (s) => {
      const q = s && s.favQueue;
      if (!q || !q.active || !Array.isArray(q.pages) || !q.sessionId) return;
      const ownerTabId = await ownTab;
      if (ownerTabId == null || (q.ownerTabId != null && q.ownerTabId !== ownerTabId)) return;
      if (q.ownerTabId == null && !favQueueMatchesHere(q)) return;
      q.ownerTabId = ownerTabId;
      // Hàng đợi quá 2 giờ coi như bỏ dở — xoá để tránh kẹt trạng thái.
      if (Date.now() - (q.startedTs || 0) > 7200000) {
        chrome.runtime.sendMessage({ type: 'SN_STOP_PLAYLIST', sessionId: q.sessionId }).catch(() => {});
        return;
      }
      favQueue = q;
      if (favQueueMatchesHere(q)) {
        window.__anFavPlayback = true;
        toast(SyrinNext.text(settings, "▶ Yêu thích: clip ", "Favorites: clip ") + (q.pos + 1) + '/' + q.pages.length);
        refreshHud();
      } else {
        stopFavPlayback(true);
      }
    });
  } catch {}

  // ---------- marathon (chỉ xem clip cùng tác giả) ----------
  // content.js (handleClipEntry) — hai script dùng chung isolated world.
  window.__anToast = toast;
  window.__anMarathonSync = () => refreshHud();
  function currentAuthor() {
    try {
      const api = window.__autoNextApi;
      if (api && typeof api.author === 'function') return api.author();
    } catch {}
    return null;
  }
  function toggleMarathon() {
    if (window.__anMarathon) {
      window.__anMarathon = null;
      toast(SyrinNext.text(settings, 'Đã tắt Marathon tác giả.', 'Author marathon is off.'));
    } else {
      const a = currentAuthor();
      if (!a) {
        toast(SyrinNext.text(settings, 'Chưa nhận diện được tác giả. Chờ clip tải xong rồi thử lại.', 'The author could not be identified. Wait for the clip to load, then try again.'), 3000);
        refreshHud();
        return;
      }
      window.__anMarathon = { author: a, skips: 0 };
      toast(SyrinNext.text(settings, 'Marathon: chỉ xem clip của ', 'Marathon: only clips from ') + a, 3000);
    }
    refreshHud();
  }

  let blockedAuthors = [];
  let blockedKeywords = [];
  try {
    chrome.storage.local.get({ blockedAuthors: [], blockedKeywords: [] }, stored => {
      blockedAuthors = stored.blockedAuthors;
      blockedKeywords = stored.blockedKeywords;
      collectionBaseline.blockedAuthors = clone(blockedAuthors);
      collectionBaseline.blockedKeywords = clone(blockedKeywords);
      refreshHud();
      chrome.runtime.sendMessage({ type: 'SN_SYNC_PULL' }).catch(() => {});
    });
  } catch {}
  function saveBlocked() {
    return Promise.all([persistCollection('blockedAuthors', blockedAuthors), persistCollection('blockedKeywords', blockedKeywords)]);
  }
  function authorKeyOf(a) {
    return window.__autoNextApi?.authorKey ? window.__autoNextApi.authorKey(a) : (isTikTok ? 'tt:' : isYouTube ? 'yt:' : isInstagram ? 'ig:' : isX ? 'x:' : 'fb:') + a;
  }
  function currentAuthorBlocked() {
    const a = currentAuthor();
    return a ? blockedAuthors.some((b) => b.key === authorKeyOf(a)) : false;
  }
  async function toggleBlockAuthor() {
    const author = currentAuthor();
    if (!author) { toast(SyrinNext.text(settings, 'Chưa nhận diện được tác giả.', 'The author could not be identified.')); return { ok: false, error: 'unknown-author' }; }
    const key = authorKeyOf(author);
    const index = blockedAuthors.findIndex(item => item.key === key);
    const removing = index >= 0;
    if (removing) blockedAuthors.splice(index, 1);
    else blockedAuthors.push({ key, author, platform, ts: Date.now() });
    const results = await saveBlocked();
    if (results.every(result => !result || result.ok)) toast(removing ? SyrinNext.text(settings, 'Đã ngừng bỏ qua tác giả.', 'Stopped skipping this author.') : SyrinNext.text(settings, 'Đã thêm tác giả vào danh sách bỏ qua.', 'Added this author to the skip list.'));
    refreshHud();
    return { ok: results.every(result => !result || result.ok) };
  }
  let facebookBlock = null;
  async function blockFacebookAuthor() {
    if (!isFacebook || !window.__autoNextApi) return;
    if (!facebookBlock) facebookBlock = SyrinFacebook.create({
      api: window.__autoNextApi,
      notify: (state, author) => {
        const name = author?.name || '';
        const messages = {
          working: ['Đang mở xác nhận chặn của Facebook…', 'Opening Facebook’s block confirmation…'],
          blocked: ['Đã xác nhận chặn ' + name + ' trên Facebook.', 'Confirmed: ' + name + ' is blocked on Facebook.'],
          'ambiguous-target': ['Chưa xác định chắc tác giả. Hãy mở hồ sơ để chặn trên Facebook.', 'The author could not be identified. Open their profile to block them on Facebook.'],
          'target-changed': ['Clip hoặc tài khoản đã đổi. Đã dừng thao tác.', 'The clip or account changed. The operation stopped.'],
          cancelled: ['Đã hủy thao tác chặn.', 'Blocking cancelled.'],
          'account-unavailable': ['Hãy đăng nhập Facebook trước khi chặn.', 'Sign in to Facebook before blocking.'],
          'profile-unavailable': ['Chưa mở được hồ sơ. Hãy thử lại khi Facebook tải xong.', 'The profile could not load. Try again when Facebook finishes loading.'],
          'confirmation-expired': ['Hộp xác nhận đã hết thời gian chờ. Hãy thử lại.', 'The confirmation timed out. Try again.'],
          'history-unavailable': ['Đã chặn nhưng chưa lưu được nhật ký.', 'Blocked, but the local history could not be saved.']
        };
        const pair = messages[state] || ['Chưa xác minh được kết quả. Hãy kiểm tra trên Facebook.', 'The result could not be verified. Check on Facebook.'];
        toast(SyrinNext.text(settings, ...pair), 4200);
        if (state === 'blocked') diagnostic('FACEBOOK_BLOCK_CONFIRMED');
      }
    });
    const before = window.__autoNextApi.context();
    const result = await facebookBlock.block();
    if (result.ok && before && window.__autoNextApi.clipId() === before.id && getActiveVideo() === before.video) window.__autoNextApi.next();
    return result;
  }

  const HOLD_MS = 350;
  const HOLD_RATE = 2;
  const HOLD_IGNORE_CONTROL = 'button, a, input, select, textarea, [role="button"], [role="link"], [role="slider"], [role="textbox"], [contenteditable="true"]';
  let holdFastActive = false;
  let holdTimer = null;
  let holdVideo = null;
  let holdSuppressVideo = null;
  let holdSuppressTimer = null;
  function pointOnVideo(e) {
    const v = getActiveVideo();
    if (!v) return null;
    const r = v.getBoundingClientRect();
    return (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) ? v : null;
  }
  document.addEventListener('pointerdown', (e) => {
    if (!settings.holdFast || !siteEnabled() || !pageRelevant()) return;
    if (e.button !== 0) return;
    try { if (hudRoot && e.composedPath && e.composedPath().includes(hudRoot)) return; } catch {}
    if (e.target?.closest?.(HOLD_IGNORE_CONTROL)) return;
    const v = pointOnVideo(e);
    if (!v || v.paused || v.ended) return;
    clearTimeout(holdTimer);
    holdVideo = v;
    holdTimer = setTimeout(() => {
      holdFastActive = true;
      try { holdVideo.playbackRate = HOLD_RATE; } catch {}
      toast(HOLD_RATE + SyrinNext.text(settings, '×. Thả ra để về ', '×. Release to return to ') + (settings.playbackRate || 1) + '×');
    }, HOLD_MS);
  }, true);
  function holdFastEnd() {
    clearTimeout(holdTimer);
    if (!holdFastActive) { holdVideo = null; return; }
    holdFastActive = false;
    const held = holdVideo;
    holdSuppressVideo = held;
    clearTimeout(holdSuppressTimer);
    holdSuppressTimer = setTimeout(() => { holdSuppressVideo = null; }, 420);
    try { if (held) held.playbackRate = settings.playbackRate || 1; } catch {}
    holdVideo = null;
    toast(SyrinNext.text(settings, 'Tốc độ phát: ', 'Playback speed: ') + (settings.playbackRate || 1) + '×', 1200);
  }
  document.addEventListener('pointerup', holdFastEnd, true);
  document.addEventListener('pointercancel', holdFastEnd, true);
  document.addEventListener('click', (e) => {
    if (!holdSuppressVideo) return;
    const targetVideo = holdSuppressVideo;
    const onHeldVideo = e.target === targetVideo || targetVideo.contains?.(e.target) || pointOnVideo(e) === targetVideo;
    holdSuppressVideo = null;
    clearTimeout(holdSuppressTimer);
    if (!onHeldVideo) return;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  const RATES = [1, 1.25, 1.5, 2, 0.5, 0.75];
  function enforceRate() {
    if (holdFastActive) return;
    const r = settings.playbackRate || 1;
    const video = getActiveVideo();
    if (video && Math.abs(video.playbackRate - r) > 0.01) video.playbackRate = r;
  }
  function setRate(r) {
    settings.playbackRate = r;
    try { chrome.storage?.sync?.set({ playbackRate: r }); } catch {}
    enforceRate();
    refreshHud();
  }
  function cycleSpeed(dir) {
    let i = RATES.indexOf(settings.playbackRate);
    if (i < 0) i = 0;
    i = (i + (dir || 1) + RATES.length) % RATES.length;
    setRate(RATES[i]);
    toast(SyrinNext.text(settings, 'Tốc độ phát: ', 'Playback speed: ') + RATES[i] + '×');
  }

  let userVolume = null;
  let userUnmuted = null;
  try { chrome.storage.local.get({ userVolume: null, userUnmuted: null }).then((st) => { if (st && typeof st.userVolume === 'number') userVolume = st.userVolume; if (st && typeof st.userUnmuted === 'boolean') userUnmuted = st.userUnmuted; }); } catch {}
  const volApplied = new WeakMap();
  const volWatched = new WeakSet();
  let volOwnChangeUntil = 0;
  let lastGestureAt = 0;
  try {
    document.addEventListener('pointerdown', event => { if (event.isTrusted) lastGestureAt = Date.now(); }, true);
    document.addEventListener('keydown', event => { if (event.isTrusted) lastGestureAt = Date.now(); }, true);
  } catch {}
  function findSiteMuteToggle(v, wantMuted) {
    const re = wantMuted ? /^(mute|tắt tiếng|tắt âm thanh)/i : /^(unmute|bật tiếng|bật âm thanh|mở tiếng)/i;
    let node = v;
    for (let i = 0; i < 8 && node; i++) {
      node = node.parentElement;
      if (!node) break;
      const cands = node.querySelectorAll('[role="button"][aria-label], button[aria-label]');
      for (const b of cands) {
        const l = (b.getAttribute('aria-label') || '').trim();
        if (!re.test(l)) continue;
        const r = b.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return b;
      }
    }
    return null;
  }
  function setMutedSynced(video, muted) {
    if (!video || (!muted && !navigator.userActivation?.hasBeenActive)) return false;
    volOwnChangeUntil = Date.now() + 900;
    const wasPaused = video.paused;
    if (isFacebook) {
      const button = findSiteMuteToggle(video, muted);
      if (button) button.click();
    }
    try {
      video.muted = muted;
      if (!muted && !wasPaused && video.paused) {
        video.muted = true;
        video.play().catch(() => {});
        return false;
      }
      if (!muted && userVolume != null && userVolume > 0) video.volume = userVolume;
      return video.muted === muted;
    } catch { return false; }
  }

  function watchVolume(v) {
    if (volWatched.has(v)) return;
    volWatched.add(v);
    v.addEventListener('volumechange', () => {
      if (Date.now() < volOwnChangeUntil) return;
      if (Date.now() - lastGestureAt > 1200) return;
      userUnmuted = !v.muted;
      if (!v.muted && v.volume > 0) userVolume = Math.round(v.volume * 100) / 100;
      try { chrome.storage?.local?.set({ userVolume, userUnmuted }); } catch {}
    });
  }
  function adjustVolume(delta) {
    const v = getActiveVideo();
    if (!v) { toast(SyrinNext.text(settings, 'Không tìm thấy video.', 'No video was found.')); return; }
    const base = (userVolume != null) ? userVolume : (v.muted ? 0 : (v.volume || 0));
    const nv = Math.max(0, Math.min(1, Math.round((base + delta) * 10) / 10));
    userVolume = nv;
    userUnmuted = nv > 0;
    watchVolume(v);
    if (setMutedSynced(v, nv === 0)) volApplied.set(v, clipKey() || v.currentSrc || v.src);
    else volApplied.delete(v);
    volOwnChangeUntil = Date.now() + 900;
    try { if (nv > 0) v.volume = nv; } catch {}
    try { chrome.storage?.local?.set({ userVolume: nv, userUnmuted }); } catch {}
    toast(SyrinNext.text(settings, 'Âm lượng: ', 'Volume: ') + Math.round(nv * 100) + '%');
  }
  function enforceVolume() {
    if (userVolume == null && userUnmuted == null) return;
    const video = getActiveVideo();
    if (!video) return;
    const key = clipKey() || video.currentSrc || video.src;
    if (volApplied.get(video) === key) return;
    watchVolume(video);
    let applied = true;
    if (userUnmuted === true && video.muted) applied = setMutedSynced(video, false);
    else if (userUnmuted === false && !video.muted) applied = setMutedSynced(video, true);
    if (userVolume != null && userVolume > 0 && Math.abs(video.volume - userVolume) > 0.01) {
      volOwnChangeUntil = Date.now() + 900;
      video.volume = userVolume;
    }
    if (applied) volApplied.set(video, key);
  }

  function toggleLoop() {
    const v = getActiveVideo();
    window.__anLoopHold = !window.__anLoopHold;
    try { if (v) v.loop = window.__anLoopHold; } catch {}
    if (window.__autoNextApi && window.__autoNextApi.setLoopHold) window.__autoNextApi.setLoopHold(window.__anLoopHold);
    toast(window.__anLoopHold ? SyrinNext.text(settings, 'Đang lặp lại clip (tạm dừng tự chuyển).', 'Repeat is on; auto-next is paused.') : SyrinNext.text(settings, 'Đã tắt lặp lại clip.', 'Repeat is off.'));
    refreshHud();
  }

  function nextVideo() {
    if (window.__autoNextApi && window.__autoNextApi.next) { window.__autoNextApi.next(); toast(SyrinNext.text(settings, 'Đã yêu cầu chuyển clip.', 'Next clip requested.')); }
    else toast(SyrinNext.text(settings, 'Chưa sẵn sàng.', 'Not ready yet.'));
  }

  // Reassert media-session handlers periodically because sites overwrite them.
  function assertMediaKeys() {
    if (!settings.shortcuts) return;
    try {
      const ms = navigator.mediaSession;
      if (!ms || !ms.setActionHandler) return;
      ms.setActionHandler('nexttrack', () => { nextVideo(); });
      ms.setActionHandler('previoustrack', () => {
        const v = getActiveVideo();
        if (!v) return;
        try {
          v.currentTime = 0;
          const p = v.play();
          if (p && p.catch) p.catch(() => {});
        } catch {}
        toast(SyrinNext.text(settings, "⏮ Phát lại từ đầu", "Playing this clip from the start"));
      });
    } catch {}
  }

  // ---------- copy link sạch ----------
  // Sao chép URL clip hiện tại đã bỏ hết query/hash (tham số theo dõi).
  async function copyCleanLink() {
    let raw = location.href;
    try {
      const api = window.__autoNextApi;
      if (api && typeof api.clipUrl === 'function') {
        const u = api.clipUrl();
        if (u) raw = u;
      }
    } catch {}
    let clean = location.origin + location.pathname;
    try {
      const u = new URL(raw);
      clean = u.origin + u.pathname;
    } catch {}
    let ok = false;
    try { await navigator.clipboard.writeText(clean); ok = true; } catch {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.style.cssText = 'position:fixed;opacity:0;';
        document.documentElement.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch {}
    }
    toast(ok ? SyrinNext.text(settings, "🔗 Đã sao chép link sạch (bỏ tham số theo dõi)", "Copied the clip link without tracking parameters") : SyrinNext.text(settings, "Không sao chép được link", "The link could not be copied"), 2600);
  }

  let bgLast = false;
  function applyBackgroundPlay(on) {
    on = !!on && siteEnabled() && pageRelevant();
    if (bgLast === on) return;
    bgLast = on;
    if (!on) window.dispatchEvent(new Event('syrin:background-off'));
    try {
      chrome.runtime?.sendMessage?.({ type: 'AUTONEXT_BGPLAY', on }, () => void chrome.runtime.lastError);
    } catch {}
  }

  const HUD_HTML = `
<button class="dot" data-i18n-title="expand" data-i18n-aria="expand" type="button">
<svg viewBox="0 0 24 24" fill="currentColor">
<rect x="4" y="4" width="7" height="7" rx="1.6">
</rect>
<rect x="13" y="4" width="7" height="7" rx="1.6">
</rect>
<rect x="4" y="13" width="7" height="7" rx="1.6">
</rect>
<rect x="13" y="13" width="7" height="7" rx="1.6">
</rect>
</svg>
</button>
<div class="bar" role="toolbar" aria-label="Syrin Next">
<div class="handle" data-i18n-title="drag" data-i18n-aria="drag">⠿</div>
<button type="button" data-act="toggle" data-i18n-title="autoNext" data-i18n-aria="autoNext">
<span aria-hidden="true">↻</span>
<span class="toggle-label" data-i18n="autoNextShort">
</span>
</button>
<button type="button" data-act="next" data-i18n-title="next" data-i18n-aria="next">
<svg viewBox="0 0 24 24" fill="currentColor">
<path d="M5.2 5.3v13.4c0 .9 1 1.4 1.7.9l9.4-6.7c.6-.4.6-1.4 0-1.8L6.9 4.4c-.7-.5-1.7 0-1.7.9z">
</path>
<rect x="17.2" y="4.8" width="2.4" height="14.4" rx="1.2">
</rect>
</svg>
</button>
<button type="button" data-act="pip" data-i18n-title="pip" data-i18n-aria="pip">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
<rect x="3.2" y="5" width="17.6" height="14" rx="2.2">
</rect>
<rect x="11.6" y="11.4" width="6.4" height="4.4" rx="1" fill="currentColor" stroke="none">
</rect>
</svg>
</button>
<button type="button" data-act="block" data-i18n-title="block" data-i18n-aria="block">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
<circle cx="12" cy="12" r="8.3">
</circle>
<path d="M6.3 6.3l11.4 11.4">
</path>
</svg>
</button>
<button type="button" data-act="more" data-i18n-title="more" data-i18n-aria="more" aria-controls="syrin-more" aria-expanded="false">•••</button>
<button type="button" data-act="min" data-i18n-title="minimize" data-i18n-aria="minimize">
<svg class="ic-min" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
<path d="M5.5 12h13">
</path>
</svg>
<svg class="ic-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
<path d="M12 5.5v13">
</path>
<path d="M5.5 12h13">
</path>
</svg>
</button>
</div>
<div class="extras" hidden="" role="group" id="syrin-more">
<button type="button" data-act="previous" data-i18n-title="previous" data-i18n-aria="previous">↶</button>
<button type="button" data-act="download" data-i18n-title="download" data-i18n-aria="download">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
<path d="M12 4.2v9.6">
</path>
<path d="M7.8 10l4.2 4.2L16.2 10">
</path>
<path d="M4.8 19.4h14.4">
</path>
</svg>
</button>
<button type="button" data-act="copy" data-i18n-title="copyLink" data-i18n-aria="copyLink">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
<path d="M10.4 13.6a4.4 4.4 0 006.2 0l2.6-2.6a4.4 4.4 0 00-6.2-6.2l-1.3 1.3">
</path>
<path d="M13.6 10.4a4.4 4.4 0 00-6.2 0l-2.6 2.6a4.4 4.4 0 006.2 6.2l1.3-1.3">
</path>
</svg>
</button>
<button type="button" data-act="fav" data-i18n-title="favorites" data-i18n-aria="favorites">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
<path d="M12 3.7l2.7 5.4 5.9.8-4.3 4.2 1 5.9-5.3-2.8-5.3 2.8 1-5.9-4.3-4.2 5.9-.8z">
</path>
</svg>
</button>
<button type="button" data-act="loop" data-i18n-title="loop" data-i18n-aria="loop">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
<path d="M4.9 12a7.1 7.1 0 0112.1-5l2.1 1.9">
</path>
<path d="M19.1 4.7v4.2h-4.2">
</path>
<path d="M19.1 12a7.1 7.1 0 01-12.1 5l-2.1-1.9">
</path>
<path d="M4.9 19.3v-4.2h4.2">
</path>
</svg>
</button>
<button type="button" data-act="marathon" data-advanced="true" data-i18n-title="marathon" data-i18n-aria="marathon">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
<circle cx="12" cy="12" r="8.3">
</circle>
<circle cx="12" cy="12" r="4.6">
</circle>
<circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none">
</circle>
</svg>
</button>
<button type="button" data-act="speed" data-i18n-title="speed" data-i18n-aria="speed">
<span class="lbl">1×</span>
</button>
<button type="button" data-act="vol-down" data-i18n-title="volDown" data-i18n-aria="volDown">−</button>
<button type="button" data-act="vol-up" data-i18n-title="volUp" data-i18n-aria="volUp">+</button>
<button type="button" data-act="bulk" data-i18n-title="downloads" data-i18n-aria="downloads" data-advanced="true">
<svg viewBox="0 0 24 24" fill="currentColor">
<rect x="4" y="4" width="7" height="7" rx="1.6">
</rect>
<rect x="13" y="4" width="7" height="7" rx="1.6">
</rect>
<rect x="4" y="13" width="7" height="7" rx="1.6">
</rect>
<rect x="13" y="13" width="7" height="7" rx="1.6">
</rect>
</svg>
<span class="bulk-count">0</span>
</button>
<button type="button" data-act="snooze" data-i18n-title="snooze" data-i18n-aria="snooze">15m</button>
<button type="button" data-act="settings" data-i18n-title="settings" data-i18n-aria="settings">⚙</button>
</div>
<div class="hud-status" role="status" aria-live="polite">
</div>

`;

  let hudRoot = null, shadow = null, els = {};
  function buildHud() {
    if (hudRoot || !isTop) return;
    hudRoot = document.createElement('div');
    hudRoot.style.cssText = 'position:fixed;z-index:2147483647;';
    shadow = hudRoot.attachShadow({ mode: 'open' });
    const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = chrome.runtime.getURL('hud.css');
    const wrap = document.createElement('div'); wrap.className = 'wrap'; wrap.lang = SyrinNext.language(settings); wrap.innerHTML = HUD_HTML;
    SyrinUI.translate(wrap, settings); shadow.append(style, wrap); document.documentElement.append(hudRoot);
    els.wrap = wrap;
    for (const [name, selector] of Object.entries({ speed: '[data-act=speed] .lbl', loopBtn: '[data-act=loop]', favBtn: '[data-act=fav]', marBtn: '[data-act=marathon]', count: '.bulk-count', minBtn: '[data-act=min]', dot: '.dot', blockBtn: '[data-act=block]', extras: '.extras', more: '[data-act=more]', status: '.hud-status', toggle: '[data-act=toggle]' })) els[name] = shadow.querySelector(selector);
    els.dot.addEventListener('click', () => setHudMini(false));
    for (const button of shadow.querySelectorAll('[data-act]')) button.addEventListener('click', event => {
      const action = button.dataset.act;
      const fromExtras = !!els.extras?.contains(button);
      if (action !== 'more') setMore(false, fromExtras);
      runAction(action, event).then(result => {
        refreshHud();
        if (result?.error === 'cancelled') (fromExtras ? els.more : button)?.focus();
      }).catch(() => toast(SyrinUI.text(settings, 'error')));
    });
    document.addEventListener('pointerdown', event => { if (!event.composedPath().includes(hudRoot)) setMore(false); });
    shadow.addEventListener('keydown', event => { if (event.key === 'Escape' && !els.extras.hidden) { event.preventDefault(); event.stopPropagation(); setMore(false, true); } });
    makeDraggable(shadow.querySelector('.handle'), hudRoot);
    if (hudMini) setHudMini(true);
    if (settings.hudPos && typeof settings.hudPos.left === 'number') applyHudPos();
    else { hudRoot.style.right = '18px'; hudRoot.style.bottom = '104px'; }
    wrap.addEventListener('mouseenter', () => { if (hudMini) setHudPeek(true); });
    wrap.addEventListener('mouseleave', () => { if (hudMini) setHudPeek(false); });
    refreshHud();
  }

  async function runAction(action) {
    if (action === 'settings' || action === 'bulk' || action === 'favlist') return chrome.runtime.sendMessage({ type: 'SN_OPEN_OPTIONS', section: action === 'bulk' ? 'bulk-downloads' : action === 'favlist' ? 'library' : 'viewing' });
    if (!siteEnabled()) return { ok: false, error: 'disabled' };
    if (action === 'toggle') { settings.autoNext = settings.autoNext === false; await chrome.storage.sync.set({ autoNext: settings.autoNext }); refreshHud(); }
    else if (action === 'more') setMore(els.extras.hidden);
    else if (action === 'snooze') await chrome.storage.local.set({ snoozeUntil: Date.now() + 900000 });
    else if (action === 'previous') window.__autoNextApi.previous();
    else if (action === 'next') nextVideo();
    else if (action === 'download') return downloadCurrent();
    else if (action === 'pip') await togglePiP();
    else if (action === 'loop') toggleLoop();
    else if (action === 'speed') cycleSpeed(1);
    else if (action === 'vol-down') adjustVolume(-0.1);
    else if (action === 'vol-up') adjustVolume(0.1);
    else if (action === 'fav') await toggleFavorite();
    else if (action === 'marathon') toggleMarathon();
    else if (action === 'skip-author') return toggleBlockAuthor();
    else if (action === 'block') { if (isFacebook) return blockFacebookAuthor(); else return toggleBlockAuthor(); }
    else if (action === 'copy') await copyCleanLink();
    else if (action === 'min') setHudMini(!hudMini);
    else if (action === 'hud') { settings.hud = !settings.hud; await chrome.storage.sync.set({ hud: settings.hud }); refreshHud(); }
    else return { ok: false, error: 'unknown-action' };
    return { ok: true };
  }

  let controlsRelease = null;
  function setMore(open, restoreFocus = false) {
    if (open && !controlsRelease) controlsRelease = window.__autoNextApi.hold('controls');
    if (!open && controlsRelease) { controlsRelease(); controlsRelease = null; }
    els.extras.hidden = !open;
    els.more.setAttribute('aria-expanded', String(open));
    if (open) {
      const rect = hudRoot.getBoundingClientRect();
      els.extras.classList.toggle('below', rect.top < 180);
      els.extras.classList.toggle('edge-left', rect.right < 260);
    } else if (restoreFocus) {
      els.more?.focus();
    }
  }

  function syncMinLabel() {
    if (!els.minBtn) return;
    const label = hudMini ? SyrinNext.text(settings, 'Ghim lại thanh điều khiển', 'Keep the toolbar expanded') : SyrinNext.text(settings, 'Thu gọn thanh điều khiển (di chuột vào để mở tạm)', 'Minimize the toolbar; hover to preview it');
    els.minBtn.title = label;
    els.minBtn.setAttribute('aria-label', label);
  }

  function refreshHud() {
    const show = isTop && settings.hud !== false && !settings.liteMode && siteEnabled() && pageRelevant();
    if (show) { buildHud(); if (hudRoot) hudRoot.style.display = 'block'; }
    else if (hudRoot) { hudRoot.style.display = 'none'; setMore(false); }
    if (els.wrap) {
      if (els.wrap.lang !== SyrinNext.language(settings)) { els.wrap.lang = SyrinNext.language(settings); SyrinUI.translate(els.wrap, settings); }
      els.wrap.querySelectorAll('[data-advanced]').forEach(element => { element.hidden = element.dataset.act === 'bulk' ? !settings.advancedLibrary && !settings.collectDownloads : !settings.advancedLibrary; });
    }
    if (els.toggle) { els.toggle.classList.toggle('active', settings.autoNext !== false); els.toggle.setAttribute('aria-pressed', String(settings.autoNext !== false)); }
    if (els.status) { const state = window.__autoNextApi?.status() || 'waiting'; SyrinUI.setText(els.status, state === 'ready' ? 'Syrin Next' : SyrinUI.text(settings, state)); }
    SyrinUI.setText(els.speed, (settings.playbackRate || 1) + '×');
    if (els.loopBtn) { els.loopBtn.classList.toggle('active', !!window.__anLoopHold); els.loopBtn.setAttribute('aria-pressed', String(!!window.__anLoopHold)); }
    if (els.favBtn) {
      const fav = isFavorited();
      els.favBtn.classList.toggle('active', fav);
      els.favBtn.setAttribute('aria-pressed', String(fav));
      const favLabel = fav ? SyrinNext.text(settings, 'Bỏ yêu thích (Alt+Shift+F)', 'Remove favorite (Alt+Shift+F)') : SyrinNext.text(settings, 'Lưu yêu thích (Alt+Shift+F)', 'Save favorite (Alt+Shift+F)');
      els.favBtn.title = favLabel;
      els.favBtn.setAttribute('aria-label', favLabel);
    }
    if (els.marBtn) { const on = !!(window.__anMarathon && window.__anMarathon.author); els.marBtn.classList.toggle('active', on); els.marBtn.setAttribute('aria-pressed', String(on)); }
    if (els.blockBtn) {
      const blockLabel = isFacebook ? SyrinUI.text(settings, 'block') : SyrinUI.text(settings, 'skipAuthorAction');
      els.blockBtn.title = blockLabel;
      els.blockBtn.setAttribute('aria-label', blockLabel);
      const skipped = !isFacebook && currentAuthorBlocked();
      els.blockBtn.classList.toggle('active', skipped);
      if (isFacebook) els.blockBtn.removeAttribute('aria-pressed');
      else els.blockBtn.setAttribute('aria-pressed', String(skipped));
      els.blockBtn.disabled = !!facebookBlock?.busy || !settings.enabled;
    }
    syncMinLabel();
    updateBulkCount();
  }
  function updateBulkCount() { SyrinUI.setText(els.count, collected.size); }
  let hudMini = false;
  function anchorPoint() {
    const cands = [els.dot, els.wrap ? els.wrap.querySelector('.handle') : null];
    for (const el of cands) {
      if (!el) continue;
      const t = el.getBoundingClientRect();
      if (t.width > 0 && t.height > 0) return { x: t.left + t.width / 2, y: t.top + t.height / 2 };
    }
    const r = hudRoot ? hudRoot.getBoundingClientRect() : { left: 0, top: 0 };
    return { x: r.left + 15, y: r.top + 15 };
  }
  function recenterHud(apply) {
    if (!hudRoot || !hudRoot.style.left) { apply(); return; }
    const a0 = anchorPoint();
    apply();
    const a1 = anchorPoint();
    const r = hudRoot.getBoundingClientRect();
    let nl = Math.round(r.left + (a0.x - a1.x));
    let nt = Math.round(r.top + (a0.y - a1.y));
    nl = Math.max(4, Math.min(window.innerWidth - Math.max(44, r.width) - 4, nl));
    nt = Math.max(4, Math.min(window.innerHeight - 44, nt));
    hudRoot.style.left = nl + 'px';
    hudRoot.style.top = nt + 'px';
    hudRoot.style.right = 'auto';
    hudRoot.style.bottom = 'auto';
  }
  function applyHudPos() {
    const pos = settings.hudPos;
    if (!hudRoot || !pos || typeof pos.left !== 'number') return;
    hudRoot.style.left = Math.max(4, pos.left) + 'px';
    hudRoot.style.top = Math.max(4, Math.min(window.innerHeight - 44, pos.top)) + 'px';
    hudRoot.style.right = 'auto';
    hudRoot.style.bottom = 'auto';
    if (typeof pos.ax === 'number' && typeof pos.ay === 'number') {
      const a = anchorPoint();
      const r = hudRoot.getBoundingClientRect();
      let nl = Math.round(r.left + (pos.ax - a.x));
      let nt = Math.round(r.top + (pos.ay - a.y));
      nl = Math.max(4, Math.min(window.innerWidth - Math.max(44, r.width) - 4, nl));
      nt = Math.max(4, Math.min(window.innerHeight - 44, nt));
      hudRoot.style.left = nl + 'px';
      hudRoot.style.top = nt + 'px';
    }
    updateHudOrient(typeof pos.ax === 'number' ? pos.ax : pos.left);
  }
  function updateHudOrient(anchorX = null) {
    if (!els.wrap || !hudRoot || !hudRoot.style.left) return;
    const x = typeof anchorX === 'number' ? anchorX : anchorPoint().x;
    const vert = (x < 70) || (x > window.innerWidth - 70);
    const right = x > window.innerWidth / 2;
    if (els.wrap.classList.contains('vertical') !== vert) {
      recenterHud(() => els.wrap.classList.toggle('vertical', vert));
    }
    els.wrap.classList.toggle('edge-right', vert && right);
    els.wrap.classList.toggle('edge-left', vert && !right);
    const r1 = hudRoot.getBoundingClientRect();
    if (r1.bottom > window.innerHeight - 4) {
      hudRoot.style.top = Math.max(4, window.innerHeight - r1.height - 4) + 'px';
      hudRoot.style.bottom = 'auto';
    }
  }
  function setHudPeek(on) {
    recenterHud(() => { if (els.wrap) els.wrap.classList.toggle('peek', !!on); });
  }
  function setHudMini(on) {
    hudMini = !!on;
    recenterHud(() => {
      if (els.wrap) { els.wrap.classList.toggle('mini', hudMini); if (!hudMini) els.wrap.classList.remove('peek'); }
    });
    syncMinLabel();
    if (hudMini && els.extras) setMore(false);
    try { chrome.storage?.local?.set({ hudMini }); } catch {}
  }

  // ---------- tải hàng loạt thông minh ----------
  // Sổ ghi clip đã tải xong (chống tải trùng giữa các phiên).
  let dlDone = {};
  try { chrome.storage.local.get({ dlDone: {} }).then((st) => { if (st && st.dlDone && typeof st.dlDone === 'object') dlDone = st.dlDone; }); } catch {}
  function markDownloaded(key) {
    if (!key) return;
    dlDone[key] = Date.now();
    const ks = Object.keys(dlDone);
    if (ks.length > 500) ks.sort((a, b) => dlDone[a] - dlDone[b]).slice(0, ks.length - 500).forEach((k) => { delete dlDone[k]; });
    try { chrome.storage?.local?.set({ dlDone }); } catch {}
  }
  let bulkBusy = false;
  async function downloadAllCollected() {
    if (bulkBusy) return { ok: false, error: 'busy' };
    const selected = bulkSel.size ? [...collected].filter(([key]) => bulkSel.has(key)) : [...collected].filter(([key]) => !dlDone[key]);
    if (!selected.length) { toast(SyrinNext.text(settings, 'Chưa có clip mới để tải.', 'There are no new clips to download.')); return; }
    bulkBusy = true;
    let started = 0;
    try {
      for (const [key, item] of selected) {
        const result = await media.download({ ...item, key });
        if (result.ok) started++;
        if (result.error === 'permission-required') break;
        await sleep(500);
      }
    } finally { bulkBusy = false; bulkSel.clear(); updateBulkCount(); }
    toast(SyrinNext.text(settings, 'Đã bắt đầu tải ', 'Started ') + started + '/' + selected.length + SyrinNext.text(settings, ' clip. Xem trạng thái trong Cài đặt.', ' downloads. See Settings for their status.'));
    return { ok: true, started, total: selected.length };
  }

  function makeDraggable(handle, target) {
    if (!handle) return;
    let sx = 0, sy = 0, ox = 0, oy = 0, drag = false;
    handle.addEventListener('pointerdown', (e) => {
      drag = true;
      const r = target.getBoundingClientRect();
      ox = r.left; oy = r.top; sx = e.clientX; sy = e.clientY;
      target.style.left = ox + 'px'; target.style.top = oy + 'px';
      target.style.right = 'auto'; target.style.bottom = 'auto';
      try { handle.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      let nx = ox + (e.clientX - sx), ny = oy + (e.clientY - sy);
      nx = Math.max(4, Math.min(window.innerWidth - 44, nx));
      ny = Math.max(4, Math.min(window.innerHeight - 44, ny));
      target.style.left = nx + 'px'; target.style.top = ny + 'px';
    });
    const endDrag = () => {
      if (!drag) return;
      drag = false;
      updateHudOrient();
      const r = target.getBoundingClientRect();
      const ap = anchorPoint();
      settings.hudPos = { left: Math.round(r.left), top: Math.round(r.top), ax: Math.round(ap.x), ay: Math.round(ap.y) };
      try { chrome.storage?.local?.set({ [HUD_POS_KEY]: settings.hudPos }); } catch {}
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    handle.addEventListener('lostpointercapture', endDrag);
  }

  // ---------- keyboard shortcuts ----------
  function onKey(event) {
    if (!settings.shortcuts || !siteEnabled() || !pageRelevant() || SyrinNext.typing(document)) return;
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;
    const action = ({ n: 'next', d: 'download', p: 'pip', l: 'loop', s: 'speed', f: 'fav', m: 'marathon', x: 'block', c: 'copy', h: 'hud', b: 'bulk' })[(event.key || '').toLowerCase()];
    if (!action || (action === 'marathon' && !settings.advancedLibrary)) return;
    event.preventDefault(); event.stopPropagation();
    if (els.extras) setMore(false);
    runAction(action).catch(() => toast(SyrinUI.text(settings, 'error')));
  }
  document.addEventListener('keydown', onKey, true);

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type === 'SN_SOURCE_INFO') { const context = window.__autoNextApi.context(); respond({ ok: pageRelevant(), author: isFacebook ? SyrinFacebook.target(context)?.name || currentAuthor() : currentAuthor(), platform }); return false; }
    if (message?.type === 'SN_GET_COLLECTED') { respond({ ok: true, items: [...collected].map(([key, item]) => ({ key, ...item })) }); return false; }
    if (message?.type === 'SN_CLEAR_COLLECTED') { collected.clear(); bulkSel.clear(); updateBulkCount(); respond({ ok: true }); return false; }
    if (message?.type === 'SN_DOWNLOAD_COLLECTED') {
      if (!siteEnabled()) { respond({ ok: false, error: 'disabled' }); return false; }
      const keys = message.keys;
      if (!Array.isArray(keys) || !keys.length || keys.some(key => !collected.has(key)) || bulkBusy) { respond({ ok: false, error: 'stale-selection' }); return false; }
      bulkSel.clear(); keys.forEach(key => bulkSel.add(key));
      downloadAllCollected().then(respond, error => respond({ ok: false, error: String(error) })); return true;
    }
    if (message?.type === 'VIP_ACTION') {
      runAction(message.action).then(result => respond(result || { ok: true }), error => respond({ ok: false, error: String(error) })); return true;
    }
    return false;
  });

  let mainTimer = null;
  function mainTick() {
    if (!siteEnabled() || !pageRelevant()) {
      syncMainLoop();
      refreshHud();
      return;
    }
    pipTick();
    favPlaybackTick();
    if (settings.liteMode) return;
    if (document.hidden) {
      const v0 = getActiveVideo();
      if (!v0 || v0.paused) return;
    }
    enforceRate();
    enforceVolume();
    assertMediaKeys();
    recordMedia(getActiveVideo());
    refreshHud();
  }
  function syncMainLoop() {
    const active = siteEnabled() && pageRelevant();
    if (active && !mainTimer) mainTimer = setInterval(mainTick, 800);
    else if (!active && mainTimer) { clearInterval(mainTimer); mainTimer = null; }
  }
  syncMainLoop();

  window.__autoNextApi.onClipChange(() => {
    facebookBlock?.checkContext();
    applyBackgroundPlay(settings.backgroundPlay);
    window.__anLoopHold = false;
    if (els.extras) setMore(false);
    favAdvancing = false;
    if (favQueue?.active) {
      if (favQueueMatchesHere(favQueue)) window.__anFavPlayback = true;
      else if (window.__anFavPlayback) stopFavPlayback();
    }
    if (!pageRelevant()) {
      facebookBlock?.cancel();
      if (pipWin) { try { pipWin.close(); } catch {} pipReset(); }
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    } else {
      pipTick();
    }
    syncMainLoop();
    refreshHud();
  });

  function teardown() {
    clearInterval(mainTimer); mainTimer = null;
    clearTimeout(toastTimer);
    clearTimeout(holdTimer);
    clearTimeout(holdSuppressTimer);
    if (controlsRelease) { controlsRelease(); controlsRelease = null; }
    facebookBlock?.cancel();
    if (pipWin) { try { pipWin.close(); } catch {} }
    pipReset();
  }
  window.addEventListener('pagehide', teardown);

  refreshHud();
})();
