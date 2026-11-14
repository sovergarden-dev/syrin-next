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
        const stored = await chrome.storage.local.get({ [collection]: [] });
        applyLocalCollection(collection, stored[collection]);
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
  // VIP features run only in the top frame: this avoids duplicate downloads when
  // the popup broadcasts an action to every frame, and skips wasted work in ad
  // iframes. The player video on FB Reels / TikTok / YT Shorts lives in the top
  // document, so nothing is lost.
  if (!isTop) return;

  function siteEnabled() { return SyrinNext.enabledOnSite(settings, platform); }
  function pageRelevant() { return !!SyrinNext.platforms[platform]?.path.test(location.pathname); }

  try {
    chrome.storage?.sync?.get(DEFAULTS, (stored) => {
      settings = { ...settings, ...(stored || {}) };
      applyBackgroundPlay(settings.backgroundPlay);
      refreshHud();
    });
  } catch {}

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'sync') return;
    const updates = Object.entries(changes).filter(([key]) => key in DEFAULTS);
    if (!updates.length) return;
    for (const [key, value] of updates) settings[key] = value.newValue;
    applyBackgroundPlay(settings.backgroundPlay);
    if (!siteEnabled()) {
      try { navigator.mediaSession?.setActionHandler('nexttrack', null); navigator.mediaSession?.setActionHandler('previoustrack', null); } catch {}
      facebookBlock?.cancel();
      if (pipWin) { try { pipWin.close(); } catch {} pipReset(); }
      nativePipWanted = false;
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    }
    refreshHud();
  });

  // HUD position is per-device (screen sizes differ), so it lives in storage.local.
  // Vị trí + hướng lưu RIÊNG cho từng trang (hudPos_facebook/tiktok/youtube) vì
  // bố cục mỗi trang khác nhau; khóa hudPos cũ dùng làm dự phòng lần đầu.
  const HUD_POS_KEY = 'hudPos_' + platform;
  try {
    chrome.storage?.local?.get({ hudPos: null, [HUD_POS_KEY]: null, hudMini: null }, (s) => {
      // Mặc định: thu nhỏ thành nút tròn. Chỉ mở sẵn khi người dùng đã tự ghim (đã lưu hudMini = false).
      if (s?.hudMini === true) setHudMini(true);
      const pos = (s && s[HUD_POS_KEY]) || (s && s.hudPos) || null;
      if (pos && typeof pos.left === 'number') {
        settings.hudPos = pos;
        if (hudRoot) applyHudPos();
      }
    });
  } catch {}

  // ---------- helpers ----------
  function getActiveVideo() { return window.__autoNextApi.getActiveVideo(); }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // ---------- toast ----------
  let toastEl = null, toastTimer = null;
  function toast(msg, ms) {
    if (!isTop) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:96px;transform:translateX(-50%);background:rgba(17,17,20,.93);color:#fff;font:600 13px/1.4 system-ui,sans-serif;padding:10px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none;opacity:0;transition:opacity .18s ease;max-width:80vw;text-align:center;';
      document.documentElement.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.style.opacity = '0'; }, ms || 2200);
  }

  // ---------- nhật ký hoạt động (đọc trong popup, 50 sự kiện gần nhất) ----------
  function alog(kind, msg) {
    try {
      chrome.storage?.local?.get({ actLog: [] }, (st) => {
        const arr = Array.isArray(st && st.actLog) ? st.actLog : [];
        arr.push({ t: Date.now(), k: kind, m: String(msg).slice(0, 180), site: platform });
        try { chrome.storage?.local?.set({ actLog: arr.slice(-50) }); } catch {}
      });
    } catch {}
  }
  window.__anLog = alog;

  // ---------- tự chẩn đoán: đếm thất bại liên tiếp của từng tính năng ----------
  // Trang đổi giao diện âm thầm → tính năng hỏng lặp lại. Vượt ngưỡng 3 lần
  // liên tiếp thì báo rõ cho người dùng thay vì hỏng trong im lặng.
  const featFails = {};
  const featWarned = {};
  function noteFeature(name, ok, hint) {
    if (ok) { featFails[name] = 0; featWarned[name] = false; return; }
    featFails[name] = (featFails[name] || 0) + 1;
    if (featFails[name] >= 3 && !featWarned[name]) {
      featWarned[name] = true;
      toast('⚠️ ' + hint + ' (' + featFails[name] + SyrinNext.text(settings, " lần liên tiếp) — trang có thể vừa đổi giao diện", " consecutive failures). The website may have changed."), 4600);
      alog('warn', '⚠️ ' + hint + SyrinNext.text(settings, " — nghi trang đổi giao diện", " — the website may have changed"));
    }
  }
  window.__anNoteFeature = noteFeature;

  // ---------- collected media (bulk) ----------
  const collected = new Map();
  // Các clip được tick chọn trong tab "Danh sách tải" (chọn từng clip để tải).
  const bulkSel = new Set();
  // Các mục được tick chọn trong tab "Chặn" (để bỏ chặn hàng loạt).
  function clipKey() {
    try {
      const api = window.__autoNextApi;
      if (api && typeof api.clipId === 'function') return api.clipId();
    } catch {}
    return null;
  }
  function recordMedia(v) {
    if (!v) return;
    // Chế độ siêu nhẹ: không thu thập link tải.
    if (settings.liteMode || !settings.collectDownloads) return;
    let src = v.currentSrc || v.src || '';
    let dlNote = '';
    if (!src || src.indexOf('http') !== 0) {
      // blob/MSE (FB Reels, TikTok khi đăng nhập): video.src không tải được,
      // dò link file thật để gom vào danh sách tải.
      const s = resolveDownloadSource(v);
      if (!s || !s.url) return;
      src = s.url;
      dlNote = s.note || '';
    }
    // Dedup by clip ID: signed CDN URLs change for the same clip, so keying by
    // URL produced duplicates. Fallback to the URL when the ID is unknown.
    const key = clipKey() || src;
    const prev = collected.get(key);
    if (prev) {
      // Same clip seen again — keep the freshest (non-expired) link.
      prev.url = src;
      prev.ts = Date.now();
      return;
    }
    collected.set(key, { url: src, platform, title: (document.title || '').slice(0, 120), author: currentAuthor() || '', page: location.href, ts: Date.now(), note: dlNote, dur: (isFinite(v.duration) && v.duration > 0) ? Math.round(v.duration) : 0 });
    // Giới hạn danh sách tải: đầy thì tự bỏ link CŨ nhất để không phình vô hạn trong phiên xem dài.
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


  // ---------- tên file theo mẫu ----------
  // Mẫu chỉnh trong popup; hỗ trợ {tacgia} {tieude} {ngay} {site} {id}.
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
    let name = tpl
      .replace(/\{site\}/g, (it && it.platform) || platform)
      .replace(/\{tacgia\}/g, author || 'an-danh')
      .replace(/\{tieude\}/g, title || ('clip_' + (id || Date.now())))
      .replace(/\{ngay\}/g, date)
      .replace(/\{id\}/g, cleanPart(id, 40) || String(Date.now()));
    name = cleanPart(name, 140) || ('SyrinNext_' + Date.now());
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
      if (['complete', 'failed', 'cancelled'].includes(state)) alog('dl', 'Download ' + state + ' #' + job.id);
    }
  });
  function resolveDownloadSource(video) {
    const context = window.__autoNextApi.context();
    return context?.video === video ? media.source(context) : null;
  }
  function downloadCurrent() { return media.download(); }

  // ---------- PiP thông minh (Document Picture-in-Picture) ----------
  // Giải pháp triệt để: mở CỬA SỔ PiP dạng tài liệu (Chrome 116+) chứa một
  // video trung gian chiếu luồng hình của clip thật (captureStream). Khi lướt
  // sang clip mới chỉ cần gắn lại luồng — cửa sổ KHÔNG bao giờ tự đóng.
  // Cửa sổ phóng to/thu nhỏ tự do tới cỡ màn hình, kích thước được lưu lại
  // để lần sau mở đúng như đã chỉnh. Tiếng vẫn phát từ trang chính.
  let pipWin = null, pipProxy = null, pipSrcVideo = null, pipSrcKey = '';
  let pipPending = null;
  let pipSize = { w: 460, h: 780 };
  try { chrome.storage.local.get({ pipSize: null }).then((st) => { if (st && st.pipSize && st.pipSize.w > 120 && st.pipSize.h > 120) pipSize = st.pipSize; }); } catch {}
  function pipSrcKeyOf(v) { return (v && (v.srcObject?.id || v.currentSrc || v.src)) || ''; }
  function stopPipStream(stream) { for (const track of stream?.getTracks?.() || []) track.stop(); }
  function pipReset() {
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
        const stream = v.captureStream ? v.captureStream() : (v.mozCaptureStream ? v.mozCaptureStream() : null);
        if (!stream) return 'unsupported';
        pipPending = { video: v, key, stream };
      }
      const stream = pipPending.stream;
      if (!stream.getVideoTracks().some(track => track.readyState === 'live')) return 'waiting';
      stopPipStream(pipProxy.srcObject);
      pipProxy.srcObject = stream;
      pipProxy.muted = true;
      pipProxy.play().catch(() => {});
      pipSrcVideo = v; pipSrcKey = key; pipPending = null;
      return 'attached';
    } catch { return 'unsupported'; }
  }
  function pipTick() {
    if (!pipWin || !pipProxy) return;
    const v = getActiveVideo();
    if (!v) return;
    // Đổi thẻ video / đổi nguồn / luồng chưa có hình → gắn lại luồng mới.
    const live = pipProxy.srcObject?.getVideoTracks().some(track => track.readyState === 'live');
    if (v !== pipSrcVideo || pipSrcKeyOf(v) !== pipSrcKey || !live || (!pipProxy.videoWidth && v.readyState >= 2 && !v.paused)) pipAttach(v);
    else if (pipProxy.paused) pipProxy.play().catch(() => {});
  }
  async function openSmartPip() {
    if (!window.documentPictureInPicture || !documentPictureInPicture.requestWindow) return false;
    const v = getActiveVideo();
    if (!v) return false;
    try { pipWin = await documentPictureInPicture.requestWindow({ width: pipSize.w, height: pipSize.h }); }
    catch { pipWin = null; return false; }
    try {
      const d = pipWin.document;
      d.title = SyrinNext.text(settings, "Phát nổi — Syrin Next", "Picture-in-Picture — Syrin Next");
      const st = d.createElement('style');
      st.textContent = 'html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;background:#000;cursor:pointer}';
      d.head.appendChild(st);
      pipProxy = d.createElement('video');
      pipProxy.autoplay = true; pipProxy.muted = true; pipProxy.playsInline = true;
      d.body.appendChild(pipProxy);
      // Bấm vào hình = phát/tạm dừng clip thật; nháy đúp = chuyển clip kế.
      pipProxy.addEventListener('click', () => { const rv = pipSrcVideo || getActiveVideo(); if (!rv) return; if (rv.paused) rv.play().catch(() => {}); else rv.pause(); });
      pipProxy.addEventListener('dblclick', () => nextVideo());
      let szT = 0;
      pipWin.addEventListener('resize', () => { clearTimeout(szT); szT = setTimeout(() => { if (!pipWin) return; pipSize = { w: pipWin.innerWidth, h: pipWin.innerHeight }; try { chrome.storage.local.set({ pipSize }); } catch {} }, 350); });
      pipWin.addEventListener('pagehide', () => { autoPipSuppressed = true; pipReset(); });
      if (pipAttach(v) === 'unsupported') { try { pipWin.close(); } catch {} pipReset(); return false; }
      toast(SyrinNext.text(settings, "Phát nổi thông minh: tự bám theo clip mới • bấm = dừng/phát • nháy đúp = clip kế", "PiP follows new clips. Click to pause/play; double-click for the next clip."), 3600);
      return true;
    } catch { try { if (pipWin) pipWin.close(); } catch {} pipReset(); return false; }
  }
  let nativePipWanted = false;
  document.addEventListener('leavepictureinpicture', (e) => {
    const old = e.target;
    setTimeout(() => {
      if (pipWin || !nativePipWanted || document.pictureInPictureElement) return;
      const nv = getActiveVideo();
      if (nv && (old !== nv || !old.isConnected)) {
        try { nv.disablePictureInPicture = false; } catch {}
        nv.requestPictureInPicture().catch(() => { nativePipWanted = false; toast(SyrinNext.text(settings, "Trang chặn mở lại PiP tự động — bấm nút PiP thêm lần nữa nhé", "Automatic PiP reopening was blocked. Click PiP to reopen it."), 3200); });
      } else {
        nativePipWanted = false;
        autoPipSuppressed = true;
      }
    }, 400);
  }, true);
  async function togglePiP() {
    if (pipWin) { try { pipWin.close(); } catch {} pipReset(); toast(SyrinNext.text(settings, "Đã tắt phát nổi", "Picture-in-Picture closed")); return; }
    if (document.pictureInPictureElement) { nativePipWanted = false; try { await document.exitPictureInPicture(); } catch {} toast(SyrinNext.text(settings, "Đã tắt phát nổi", "Picture-in-Picture closed")); return; }
    if (await openSmartPip()) return;
    const v = getActiveVideo();
    if (!v) { toast(SyrinNext.text(settings, "Không có video", "No video is available")); return; }
    try {
      try { v.disablePictureInPicture = false; } catch {}
      await v.requestPictureInPicture();
      nativePipWanted = true;
      toast(SyrinNext.text(settings, "Đang phát nổi (PiP thường)", "Picture-in-Picture is open"));
    } catch { toast(SyrinNext.text(settings, "Không mở được PiP ở trang này", "Picture-in-Picture could not be opened on this page")); }
  }

  // ---------- auto PiP (tự bật khi rời tab) ----------
  // Best effort: tùy phiên bản Chrome có thể yêu cầu thao tác người dùng hoặc
  // bật "Automatically enter picture-in-picture" trong cài đặt trang web.
  let autoPipActive = false;
  let autoPipOpening = false;
  let autoPipSuppressed = false;
  async function tryAutoPip() {
    if (!settings.autoPip || !siteEnabled() || !pageRelevant() || autoPipOpening || autoPipSuppressed) return;
    if (pipWin || document.pictureInPictureElement) return;
    const v = getActiveVideo();
    if (!v || v.paused || v.ended) return;
    try {
      autoPipOpening = true;
      v.disablePictureInPicture = false;
      await v.requestPictureInPicture();
      autoPipActive = true;
    } catch {}
    finally { autoPipOpening = false; }
  }
  async function exitAutoPip() {
    autoPipSuppressed = false;
    if (!autoPipActive) return;
    autoPipActive = false;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); } catch {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') tryAutoPip();
    else exitAutoPip();
  });
  // Chrome auto-PiP hook (nếu trình duyệt hỗ trợ hành động này).
  try {
    navigator.mediaSession?.setActionHandler?.('enterpictureinpicture', () => tryAutoPip());
  } catch {}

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
  });
  let favIdsSync = new Set();
  function saveFavorites() { return persistCollection('favorites', favorites); }
  function favId() { return clipKey() || location.href; }
  // Link mở lại clip: ưu tiên link chuẩn do content script dò được (quan trọng
  // với TikTok trang For You — location.href không chứa ID clip).
  function favPage() {
    try {
      const api = window.__autoNextApi;
      if (api && typeof api.clipUrl === 'function') return api.clipUrl() || location.href;
    } catch {}
    return location.href;
  }
  function isFavorited() {
    const id = favId();
    return favIdsSync.has(id) || favorites.some((f) => f.id === id);
  }
  async function toggleFavorite() {
    if (!chrome.runtime?.id) { toast(SyrinUI.text(settings, 'reconnect')); return; }
    const id = favId();
    const index = favorites.findIndex(item => item.id === id);
    const removing = index >= 0;
    if (removing) { favorites.splice(index, 1); favIdsSync.delete(id); }
    else {
      favorites.push({ id, page: favPage(), title: (document.title || '').slice(0, 120), platform, ts: Date.now() });
      favIdsSync.add(id);
    }
    const result = await saveFavorites();
    if (result?.ok) toast(removing ? SyrinNext.text(settings, 'Đã bỏ khỏi yêu thích.', 'Removed from favorites.') : SyrinNext.text(settings, 'Đã lưu yêu thích.', 'Favorite saved.'));
    refreshHud();
  }

  // ---------- phát lần lượt clip yêu thích ----------
  // Hàng đợi nằm trong storage.local nên sống qua cả điều hướng đổi trang /
  // đổi nền tảng. Khi __anFavPlayback bật, content.js tạm ngưng auto-next,
  // seen-skip và marathon; features.js tự điều hướng sang clip kế tiếp.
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
    try {
      const u = new URL(cur);
      return u.hostname.replace(/^www\./, '') === location.hostname.replace(/^www\./, '') && u.pathname === location.pathname;
    } catch { return false; }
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
      toast(SyrinNext.text(settings, "Marathon tác giả: TẮT", "Author marathon is off"));
    } else {
      const a = currentAuthor();
      if (!a) {
        toast(SyrinNext.text(settings, "Không nhận diện được tác giả clip này — đợi clip hiện đầy đủ rồi thử lại", "The author could not be identified. Wait for the clip to load, then try again."), 3000);
        refreshHud();
        return;
      }
      window.__anMarathon = { author: a, skips: 0 };
      toast(SyrinNext.text(settings, "🎯 Marathon: chỉ xem clip của ", "Marathon: only clips from ") + a, 3000);
    }
    refreshHud();
  }

  // ---------- chặn tác giả (blacklist) ----------
  // Danh sách nằm trong storage.local; content.js đọc cùng key để tự lướt
  // qua clip của tác giả bị chặn (blocked-skip).
  let blockedAuthors = [];
  let blockedKeywords = [];
  function platformOfKey(k) { return k.slice(0, 3) === 'tt:' ? 'tiktok' : k.slice(0, 3) === 'yt:' ? 'youtube' : k.slice(0, 3) === 'ig:' ? 'instagram' : k.slice(0, 2) === 'x:' ? 'x' : 'facebook'; }
  // Áp bản đồng bộ (danh sách key gọn trong storage.sync) vào danh sách đầy đủ.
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
  function authorKeyOf(a) { return (isTikTok ? 'tt:' : isYouTube ? 'yt:' : isInstagram ? 'ig:' : isX ? 'x:' : 'fb:') + a; }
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
        if (state === 'blocked') alog('block', 'Facebook block confirmed');
      }
    });
    const before = window.__autoNextApi.context();
    const result = await facebookBlock.block();
    if (result.ok && before && window.__autoNextApi.clipId() === before.id && getActiveVideo() === before.video) window.__autoNextApi.next();
    return result;
  }

  // Đè giữ chuột/tay lên video ~0,35s => tạm tăng 2x như TikTok mobile;
  // thả ra là về tốc độ cũ. Cú click sinh ra sau khi thả được nuốt để
  // trang không tạm dừng video.
  const HOLD_MS = 350;
  const HOLD_RATE = 2;
  let holdFastActive = false;
  let holdTimer = null;
  let holdVideo = null;
  let holdSuppressClick = false;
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
    const v = pointOnVideo(e);
    if (!v || v.paused || v.ended) return;
    clearTimeout(holdTimer);
    holdVideo = v;
    holdTimer = setTimeout(() => {
      holdFastActive = true;
      try { holdVideo.playbackRate = HOLD_RATE; } catch {}
      toast('\u23E9 ' + HOLD_RATE + SyrinNext.text(settings, "x — thả ra để về ", "× — release to return to ") + (settings.playbackRate || 1) + 'x');
    }, HOLD_MS);
  }, true);
  function holdFastEnd() {
    clearTimeout(holdTimer);
    if (!holdFastActive) { holdVideo = null; return; }
    holdFastActive = false;
    holdSuppressClick = true;
    setTimeout(() => { holdSuppressClick = false; }, 420);
    try { if (holdVideo) holdVideo.playbackRate = settings.playbackRate || 1; } catch {}
    holdVideo = null;
    toast(SyrinNext.text(settings, "Tốc độ phát: ", "Playback speed: ") + (settings.playbackRate || 1) + 'x', 1200);
  }
  document.addEventListener('pointerup', holdFastEnd, true);
  document.addEventListener('pointercancel', holdFastEnd, true);
  document.addEventListener('click', (e) => {
    if (!holdSuppressClick) return;
    holdSuppressClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  // ---------- speed ----------
  const RATES = [1, 1.25, 1.5, 2, 0.5, 0.75];
  function enforceRate() {
    if (holdFastActive) return; // đang đè giữ tua nhanh — không ghi đè tốc độ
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
    toast(SyrinNext.text(settings, "Tốc độ phát: ", "Playback speed: ") + RATES[i] + 'x');
  }

  // ---------- nút âm lượng (hình tròn 2 nửa: trái giảm / phải tăng) ----------
  let userVolume = null;
  let userUnmuted = null; // true = người dùng muốn có tiếng; false = muốn tắt tiếng; null = chưa can thiệp
  try { chrome.storage.local.get({ userVolume: null, userUnmuted: null }).then((st) => { if (st && typeof st.userVolume === 'number') userVolume = st.userVolume; if (st && typeof st.userUnmuted === 'boolean') userUnmuted = st.userUnmuted; }); } catch {}
  const volApplied = new WeakMap();
  const volWatched = new WeakSet();
  let volOwnChangeUntil = 0; // dấu thời gian: thay đổi âm lượng do chính extension gây ra
  let lastGestureAt = 0;
  try {
    document.addEventListener('pointerdown', event => { if (event.isTrusted) lastGestureAt = Date.now(); }, true);
    document.addEventListener('keydown', () => { lastGestureAt = Date.now(); }, true);
  } catch {}
  // Tìm nút loa CỦA TRANG (FB Reels…) gần video. Nút aria-label "Bật tiếng"/"Unmute"
  // chỉ tồn tại khi trang đang coi là mute (và ngược lại) → thấy nút nghĩa là cần bấm để đồng bộ.
  function findSiteMuteToggle(v, wantMuted) {
    const re = wantMuted ? /^(mute|tắt tiếng|tắt âm thanh)/i : /^(unmute|bật tiếng|bật âm thanh)/i;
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
  // Đổi mute/unmute ĐỒNG BỘ với UI của trang: bấm chính nút loa của FB (nếu thấy)
  // để state nội bộ của FB cập nhật + tự ghi nhớ cho clip sau; rồi chốt lại trên thẻ video.
  function setMutedSynced(video, muted) {
    if (!video || (!muted && !navigator.userActivation?.hasBeenActive)) return false;
    volOwnChangeUntil = Date.now() + 900;
    const wasPaused = video.paused;
    if (isFacebook) {
      const button = findSiteMuteToggle(video, muted);
      if (button) { button.click(); noteFeature('volSync', true); }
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

  // Khi NGƯỜI DÙNG tự chỉnh bằng nút loa gốc của trang → tôn trọng và ghi nhớ lựa chọn đó,
  // không giành quyền ở clip sau. (Thay đổi do script của trang thì bỏ qua.)
  function watchVolume(v) {
    if (volWatched.has(v)) return;
    volWatched.add(v);
    v.addEventListener('volumechange', () => {
      if (Date.now() < volOwnChangeUntil) return; // thay đổi do extension
      if (Date.now() - lastGestureAt > 1200) return; // thay đổi do script của trang
      userUnmuted = !v.muted;
      if (!v.muted && v.volume > 0) userVolume = Math.round(v.volume * 100) / 100;
      try { chrome.storage?.local?.set({ userVolume, userUnmuted }); } catch {}
    });
  }
  function adjustVolume(delta) {
    const v = getActiveVideo();
    if (!v) { toast(SyrinNext.text(settings, "Không tìm thấy video", "No video was found")); return; }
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
    toast((nv === 0 ? '🔇' : (nv < 0.5 ? '🔉' : '🔊')) + SyrinNext.text(settings, " Âm lượng: ", " Volume: ") + Math.round(nv * 100) + '%');
  }
  // Áp lựa chọn âm lượng cho MỖI thẻ video mới (FB/TikTok tạo thẻ mới khi lướt clip).
  // Chỉ áp 1 lần mỗi thẻ; đồng bộ luôn trạng thái mute với nút loa của trang.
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
    if (userVolume != null && userVolume > 0) { volOwnChangeUntil = Date.now() + 900; video.volume = userVolume; }
    if (applied) volApplied.set(video, key);
  }

  // ---------- loop ----------
  function toggleLoop() {
    const v = getActiveVideo();
    window.__anLoopHold = !window.__anLoopHold;
    try { if (v) v.loop = window.__anLoopHold; } catch {}
    if (window.__autoNextApi && window.__autoNextApi.setLoopHold) window.__autoNextApi.setLoopHold(window.__anLoopHold);
    toast(window.__anLoopHold ? SyrinNext.text(settings, "Lặp lại clip: BẬT (tạm dừng tự chuyển)", "Repeat is on; auto-next is paused") : SyrinNext.text(settings, "Lặp lại clip: TẮT", "Repeat is off"));
    refreshHud();
  }

  // ---------- next ----------
  function nextVideo() {
    if (window.__autoNextApi && window.__autoNextApi.next) { window.__autoNextApi.next(); toast(SyrinNext.text(settings, 'Đã yêu cầu chuyển clip', 'Next clip requested')); }
    else toast(SyrinNext.text(settings, 'Chưa sẵn sàng', 'Not ready yet'));
  }

  // ---------- điều khiển bằng phím media / tai nghe ----------
  // Nút "bài kế tiếp" trên tai nghe / phím media (⏭) => chuyển clip; nút "bài
  // trước" (⏮) => phát lại clip hiện tại từ đầu. Các trang (YouTube/TikTok)
  // hay tự ghi đè handler nên main loop khẳng định lại định kỳ. Play/pause
  // vẫn để nguyên cho trang xử lý.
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

  // ---------- background play ----------
  // Delegated to the service worker, which injects a MAIN-world override of
  // document.visibilityState/hidden. The page believes it stays visible while
  // our own content scripts keep seeing the real visibility state.
  let bgLast = null;
  function applyBackgroundPlay(on) {
    on = !!on && siteEnabled() && pageRelevant();
    if (!on) window.dispatchEvent(new Event('syrin:background-off'));
    if (bgLast === on) return;
    bgLast = on;
    try {
      chrome.runtime?.sendMessage?.({ type: 'AUTONEXT_BGPLAY', on }, () => void chrome.runtime.lastError);
    } catch {}
  }

  // ---------- HUD (top frame only) ----------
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
<button data-act="toggle" data-i18n-title="autoNext" data-i18n-aria="autoNext">
<span aria-hidden="true">↻</span>
<span class="toggle-label" data-i18n="autoNext">
</span>
</button>
<button data-act="next" data-i18n-title="next" data-i18n-aria="next">
<svg viewBox="0 0 24 24" fill="currentColor">
<path d="M5.2 5.3v13.4c0 .9 1 1.4 1.7.9l9.4-6.7c.6-.4.6-1.4 0-1.8L6.9 4.4c-.7-.5-1.7 0-1.7.9z">
</path>
<rect x="17.2" y="4.8" width="2.4" height="14.4" rx="1.2">
</rect>
</svg>
</button>
<button data-act="pip" data-i18n-title="pip" data-i18n-aria="pip">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
<rect x="3.2" y="5" width="17.6" height="14" rx="2.2">
</rect>
<rect x="11.6" y="11.4" width="6.4" height="4.4" rx="1" fill="currentColor" stroke="none">
</rect>
</svg>
</button>
<button data-act="block" data-i18n-title="block" data-i18n-aria="block">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
<circle cx="12" cy="12" r="8.3">
</circle>
<path d="M6.3 6.3l11.4 11.4">
</path>
</svg>
</button>
<button data-act="more" data-i18n-title="more" data-i18n-aria="more" aria-controls="syrin-more" aria-expanded="false">•••</button>
<button data-act="min" data-i18n-title="minimize" data-i18n-aria="minimize">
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
<button data-act="previous" data-i18n-title="previous" data-i18n-aria="previous">↶</button>
<button data-act="download" data-i18n-title="download" data-i18n-aria="download">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
<path d="M12 4.2v9.6">
</path>
<path d="M7.8 10l4.2 4.2L16.2 10">
</path>
<path d="M4.8 19.4h14.4">
</path>
</svg>
</button>
<button data-act="copy" data-i18n-title="copyLink" data-i18n-aria="copyLink">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
<path d="M10.4 13.6a4.4 4.4 0 006.2 0l2.6-2.6a4.4 4.4 0 00-6.2-6.2l-1.3 1.3">
</path>
<path d="M13.6 10.4a4.4 4.4 0 00-6.2 0l-2.6 2.6a4.4 4.4 0 006.2 6.2l1.3-1.3">
</path>
</svg>
</button>
<button data-act="fav" data-i18n-title="favorites" data-i18n-aria="favorites">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
<path d="M12 3.7l2.7 5.4 5.9.8-4.3 4.2 1 5.9-5.3-2.8-5.3 2.8 1-5.9-4.3-4.2 5.9-.8z">
</path>
</svg>
</button>
<button data-act="loop" data-i18n-title="loop" data-i18n-aria="loop">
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
<button data-act="marathon" data-advanced="true" data-i18n-title="marathon" data-i18n-aria="marathon">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
<circle cx="12" cy="12" r="8.3">
</circle>
<circle cx="12" cy="12" r="4.6">
</circle>
<circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none">
</circle>
</svg>
</button>
<button data-act="speed" data-i18n-title="speed" data-i18n-aria="speed">
<span class="lbl">1x</span>
</button>
<button data-act="vol" data-i18n-title="volume" data-i18n-aria="volume">
<span class="vh" data-vol="down">−</span>
<span class="vsep">
</span>
<span class="vh" data-vol="up">+</span>
</button>
<button data-act="bulk" data-i18n-title="downloads" data-i18n-aria="downloads" data-advanced="true">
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
<button data-act="snooze" data-i18n-title="snooze" data-i18n-aria="snooze">15m</button>
<button data-act="settings" data-i18n-title="settings" data-i18n-aria="settings">⚙</button>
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
      if (action !== 'more') setMore(false);
      runAction(action, event).then(result => { refreshHud(); if (result?.error === 'cancelled') button.focus(); }).catch(() => toast(SyrinUI.text(settings, 'error')));
    });
    document.addEventListener('pointerdown', event => { if (!event.composedPath().includes(hudRoot)) setMore(false); });
    shadow.addEventListener('keydown', event => { if (event.key === 'Escape' && !els.extras.hidden) { event.preventDefault(); event.stopPropagation(); setMore(false); } });
    makeDraggable(shadow.querySelector('.handle'), hudRoot);
    if (hudMini) setHudMini(true);
    if (settings.hudPos && typeof settings.hudPos.left === 'number') applyHudPos();
    else { hudRoot.style.right = '18px'; hudRoot.style.bottom = '104px'; }
    wrap.addEventListener('mouseenter', () => { if (hudMini) setHudPeek(true); });
    wrap.addEventListener('mouseleave', () => { if (hudMini) setHudPeek(false); });
    refreshHud();
  }

  async function runAction(action, event) {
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
    else if (action === 'vol') adjustVolume(event?.target?.closest('[data-vol]')?.dataset.vol === 'down' ? -0.1 : 0.1);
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
  function setMore(open) {
    if (open && !controlsRelease) controlsRelease = window.__autoNextApi.hold('controls');
    if (!open && controlsRelease) { controlsRelease(); controlsRelease = null; }
    els.extras.hidden = !open;
    els.more.setAttribute('aria-expanded', String(open));
    if (open) els.extras.classList.toggle('below', hudRoot.getBoundingClientRect().top < 180);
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
    SyrinUI.setText(els.speed, (settings.playbackRate || 1) + 'x');
    if (els.loopBtn) els.loopBtn.classList.toggle('active', !!window.__anLoopHold);
    if (els.favBtn) {
      const fav = isFavorited();
      els.favBtn.classList.toggle('active', fav);
      els.favBtn.setAttribute('aria-pressed', String(fav));
      els.favBtn.title = fav ? SyrinNext.text(settings, "Bỏ yêu thích (Alt+Shift+F)", "Remove favorite (Alt+Shift+F)") : SyrinNext.text(settings, "Yêu thích (Alt+Shift+F)", "Save favorite (Alt+Shift+F)");
    }
    // Hiện số clip đã lưu ngay trên tab ⭐ để không phải đoán.
    if (els.marBtn) els.marBtn.classList.toggle('active', !!(window.__anMarathon && window.__anMarathon.author));
    if (els.blockBtn) { if (!isFacebook) { els.blockBtn.title = SyrinUI.text(settings, 'skipAuthors'); els.blockBtn.setAttribute('aria-label', SyrinUI.text(settings, 'skipAuthors')); } els.blockBtn.classList.toggle('active', !isFacebook && currentAuthorBlocked()); els.blockBtn.disabled = !!facebookBlock?.busy || !settings.enabled; }
    updateBulkCount();
  }
  function updateBulkCount() { SyrinUI.setText(els.count, collected.size); }
  let hudMini = false;
  // Điểm neo của HUD là TÂM TAY NẮM ⠿ (khi đang bung) hoặc TÂM NÚT TRÒN (khi
  // đang thu gọn). Thu gọn/bung ra đều giữ nguyên đúng chỗ tay nắm — nút tròn
  // nằm ngay vị trí 6 dấu chấm, KHÔNG phải giữa thanh.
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
  // Đặt vị trí đã lưu theo ĐIỂM NEO (ax/ay = tâm tay nắm / nút tròn) nếu có.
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
    updateHudOrient();
  }
  // HUD xoay dọc khi neo sát mép trái/phải màn hình — đỡ che video hơn.
  function updateHudOrient() {
    if (!els.wrap || !hudRoot || !hudRoot.style.left) return;
    // Xét theo ĐIỂM NEO (tay nắm/nút tròn) để thu gọn/bung ra không làm đổi hướng.
    const a = anchorPoint();
    const vert = (a.x < 70) || (a.x > window.innerWidth - 70);
    const right = a.x > window.innerWidth / 2;
    if (els.wrap.classList.contains('vert') !== vert) {
      recenterHud(() => els.wrap.classList.toggle('vert', vert));
    }
    els.wrap.classList.toggle('edge-right', vert && right);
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
    if (els.minBtn) els.minBtn.title = hudMini ? SyrinNext.text(settings, "Ghim lại thanh điều khiển", "Keep the toolbar expanded") : SyrinNext.text(settings, "Thu nhỏ thành nút tròn (di chuột vào để mở tạm)", "Minimize the toolbar; hover to preview it");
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
    handle.addEventListener('pointerup', () => {
      if (!drag) return;
      drag = false;
      updateHudOrient();
      const r = target.getBoundingClientRect();
      const ap = anchorPoint();
      settings.hudPos = { left: Math.round(r.left), top: Math.round(r.top), ax: Math.round(ap.x), ay: Math.round(ap.y) };
      try { chrome.storage?.local?.set({ [HUD_POS_KEY]: settings.hudPos }); } catch {}
    });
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

  // ---------- main loop ----------
  setInterval(() => {
    if (!siteEnabled() || !pageRelevant()) {
      refreshHud();
      return;
    }
    // Chế độ siêu nhẹ: tắt mọi việc phụ (HUD, thu thập link, chuẩn hoá âm lượng…),
    // chỉ giữ lõi tự chuyển clip + Phát nền + phím tắt + auto-PiP.
    pipTick();
    favPlaybackTick();
    if (settings.liteMode) {
      if (document.hidden) tryAutoPip(); else exitAutoPip();
      return;
    }
    // Tiết kiệm CPU/pin: tab ẩn mà video không phát (không dùng Phát nền) →
    // nghỉ nhịp này, chỉ giữ auto-PiP hoạt động.
    if (document.hidden) {
      const v0 = getActiveVideo();
      if (!v0 || v0.paused) { tryAutoPip(); return; }
    }
    enforceRate();
    enforceVolume();
    assertMediaKeys();
    // Fallback cho auto-PiP: khi bật Phát nền, sự kiện visibilitychange bị
    // nuốt ở tầng trang, nhưng isolated world vẫn đọc được document.hidden thật.
    if (document.hidden) tryAutoPip(); else exitAutoPip();
    recordMedia(getActiveVideo());
    refreshHud();
  }, 800);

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
    }
    refreshHud();
  });

  refreshHud();
})();
