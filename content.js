(() => {
  if (window.__autoNextInjected) return;
  window.__autoNextInjected = true;

  const DEFAULTS = {
    ...SyrinNext.defaults,
    hiddenEndThresholdMs: 250, visibleEndThresholdMs: 50,
    cooldownMs: 1600, confirmWindowMs: 1300, confirmPollMs: 90,
    useKeyboardFallback: true, useButtonFallback: true, useSwipeFallback: true
  };

  let settings = { ...DEFAULTS };
  let settingsLoaded = false;
  const videoRegistry = new Set();
  let activeCache = null;
  let activeCacheAt = 0;
  const seenVideos = new WeakSet();
  const endedGuard = new WeakMap();
  const lastTimeMap = new WeakMap();
  let lastAdvanceAt = 0;
  let advanceFromId = null;
  let advanceFiredAt = 0;
  let lastLandId = null;
  let lastLandAt = 0;
  let lastRollbackAt = 0;
  let rollbackHoldUntil = 0;
  let lastEntryAt = 0;
  let pendingEntryId = null;
  let lastUserInputAt = 0;
  for (const evName of ['wheel', 'keydown', 'pointerdown', 'touchstart']) {
    try {
      window.addEventListener(evName, (e) => { if (e.isTrusted) { lastUserInputAt = Date.now(); navigationGeneration++; } }, { capture: true, passive: true });
    } catch {}
  }
  let preferredStrat = null;
  function rememberStrat(name) {
    if (name) preferredStrat = name;
  }
  let advancing = false;
  let navigationGeneration = 0;
  let snoozeUntil = 0;
  let previousClip = null;
  let navigationStatus = 'ready';
  let failedAutoAdvanceKey = null;
  const actionHolds = new Set();
  const clipSubscribers = new Set();
  const notifyClipChange = () => { for (const listener of clipSubscribers) listener(); };
  const originalLoops = new Map();
  let endDelayTimer = null;
  let endDelayKey = null;
  let currentUrl = location.href;

  const host = location.hostname;
  const platform = SyrinNext.siteOf(location.href);
  const isFacebook = platform === 'facebook';
  const isInstagram = platform === 'instagram';
  const isX = platform === 'x';
  const isTikTok = platform === 'tiktok';
  const isYouTube = platform === 'youtube';

  function videoSourceKey(video) {
    return video ? (video.currentSrc || video.src || video.srcObject?.id || '') : '';
  }
  function clipSourceKey(video, clipId = currentClipId()) {
    return `${clipId || ''}:${videoSourceKey(video)}`;
  }

  function log(...args) {
    if (settings.debug) console.log('[Syrin Next]', ...args);
  }

  function automationEnabled(reason = 'ended') {
    const option = reason === 'ad-skip' ? 'adSkip' : 'autoNext';
    return settingsLoaded && settings[option] !== false && Date.now() >= snoozeUntil && SyrinNext.enabledOnSite(settings, platform);
  }

  function pageIsRelevant() { return !!SyrinNext.platforms[platform]?.path.test(location.pathname); }

  let syncReady = !chrome.storage?.sync?.get;
  let localReady = !chrome.storage?.local?.get;
  function finishStartup() {
    if (!syncReady || !localReady || settingsLoaded) return;
    settingsLoaded = true;
    updateObservation();
    handleClipEntry();
    clearTimeout(tickTimer);
    scheduleTick();
    log('settings loaded', settings);
  }
  chrome.storage?.sync?.get(DEFAULTS, (stored) => {
    settings = { ...DEFAULTS, ...stored };
    syncReady = true;
    finishStartup();
  });
  chrome.storage?.local?.get({ snoozeUntil: 0, seenIds: [], blockedAuthors: [], blockedKeywords: [] }, (stored) => {
    snoozeUntil = Number(stored?.snoozeUntil) || 0;
    try { seenIds = new Set(Array.isArray(stored?.seenIds) ? stored.seenIds : []); } catch {}
    seenLoaded = true;
    try { blockedKeys = new Set((stored?.blockedAuthors || []).map((b) => b && b.key).filter(Boolean)); } catch {}
    try { blockedKw = (Array.isArray(stored?.blockedKeywords) ? stored.blockedKeywords : []).map((k) => String(k).toLowerCase()).filter(Boolean); } catch {}
    localReady = true;
    finishStartup();
  });
  if (syncReady && localReady) { seenLoaded = true; finishStartup(); }

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes.snoozeUntil) {
      snoozeUntil = Number(changes.snoozeUntil.newValue) || 0;
      if (Date.now() < snoozeUntil) { for (const [video, loop] of originalLoops) if (video.isConnected) video.loop = loop; originalLoops.clear(); }
      navigationGeneration++;
      clearTimeout(endDelayTimer);
      endDelayTimer = null;
      scheduleAdChecks();
      return;
    }
    if (area !== 'sync') return;
    if (!Object.keys(changes).some(key => key in DEFAULTS)) return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (!(key in DEFAULTS)) continue;
      settings[key] = newValue === undefined ? DEFAULTS[key] : newValue;
    }
    if (!automationEnabled()) {
      for (const [video, loop] of originalLoops) if (video.isConnected) video.loop = loop;
      originalLoops.clear();
      clearTimeout(endDelayTimer);
      endDelayTimer = null;
    }
    if (['enabled', 'autoNext', 'adSkip', platform].some(key => key in changes)) { navigationGeneration++; navigationStatus = 'ready'; failedAutoAdvanceKey = null; preferredStrat = null; }
    if (['enabled', 'adSkip', platform].some(key => key in changes)) scheduleAdChecks();
    updateObservation();
    clearTimeout(tickTimer);
    scheduleTick();
    log('settings updated', settings);
  });

  chrome.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'AUTONEXT_CONFIG' && message.settings) {
      for (const [key, value] of Object.entries(message.settings)) {
        if (key in DEFAULTS) settings[key] = value === undefined ? DEFAULTS[key] : value;
      }
      if (typeof message.settings.snoozeUntil === 'number') snoozeUntil = message.settings.snoozeUntil;
      urlTick();
      sendResponse({ ok: true });
      return true;
    }
    if (message?.type === 'AUTONEXT_STATUS') {
      if (window.top !== window) return false;
      sendResponse({
        ok: true,
        site: platform || 'other',
        relevant: pageIsRelevant(),
        enabled: automationEnabled() || automationEnabled('ad-skip'),
        state: window.__autoNextApi?.status(),
        clip: currentClipId(),
        snoozeUntil
      });
      return true;
    }
    return false;
  });

  function safePing() {
    try {
      chrome.runtime?.sendMessage?.({ type: 'AUTONEXT_PING' }, () => void chrome.runtime.lastError);
    } catch {}
  }
  safePing();

  const SEEN_LIMIT = 5000;
  const SEEN_MARK_AFTER_MS = 3000;
  let seenIds = new Set();
  let seenLoaded = false;
  let seenDirty = false;
  let seenMarkTimer = null;
  let seenSkipTimer = null;
  let seenFlushTimer = null;

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || !changes.seenIds) return;
    try { seenIds = new Set(changes.seenIds.newValue || []); } catch {}
  });

  function flushSeen() {
    clearTimeout(seenFlushTimer);
    seenFlushTimer = null;
    if (!seenDirty) return;
    seenDirty = false;
    try { chrome.storage?.local?.set({ seenIds: [...seenIds].slice(-SEEN_LIMIT) }); } catch {}
  }

  function currentClipId() {
    const p = location.pathname;
    let m;
    if (isYouTube) return (m = p.match(/\/shorts\/([\w-]+)/i)) ? 'yt:' + m[1] : null;
    if (isTikTok) return (m = p.match(/\/(?:video|photo)\/(\d+)/i)) ? 'tt:' + m[1] : domClipId('tt');
    if (isFacebook) return (m = p.match(/\/reels?\/(\d+)/i)) ? 'fb:' + m[1] : domClipId('fb');
    if (isInstagram) return (m = p.match(/\/(?:reels?|p)\/([\w-]+)/i)) ? 'ig:' + m[1] : domClipId('ig');
    if (isX) return (m = p.match(/\/status\/(\d+)/i)) ? 'x:' + m[1] : domClipId('x');
    return null;
  }

  // Fallback for feeds whose URL omits the clip ID; returns null rather than reusing location.href across clips.
  let lastDomClip = { id: '', url: '' };
  function domClipId(kind) {
    try {
      const v = getActiveVideo();
      if (!v) return null;
      const vr = v.getBoundingClientRect();
      let el = v;
      for (let i = 0; i < 9 && el; i++, el = el.parentElement) {
        const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (r && (r.width > Math.max(vr.width + 560, innerWidth * 0.95) || r.height > vr.height * 2.5 + 240)) break;
        const links = el.querySelectorAll ? el.querySelectorAll('a[href*="/video/"], a[href*="/photo/"], a[href*="/reel"], a[href*="/p/"], a[href*="/status/"]') : [];
        for (const a of links) {
          const h = a.href || '';
          let mm;
          if (kind === 'tt' && (mm = h.match(/\/(?:video|photo)\/(\d+)/))) { lastDomClip = { id: 'tt:' + mm[1], url: h }; return lastDomClip.id; }
          if (kind === 'fb' && (mm = h.match(/\/reels?\/(\d+)/))) { lastDomClip = { id: 'fb:' + mm[1], url: h.split('?')[0] }; return lastDomClip.id; }
          if (kind === 'ig' && (mm = h.match(/\/(?:reels?|p)\/([\w-]+)/))) { lastDomClip = { id: 'ig:' + mm[1], url: h.split('?')[0] }; return lastDomClip.id; }
          if (kind === 'x' && (mm = h.match(/\/status\/(\d+)/))) { lastDomClip = { id: 'x:' + mm[1], url: h.split('?')[0] }; return lastDomClip.id; }
        }
      }
    } catch {}
    return null;
  }

  function currentClipUrl() {
    const id = currentClipId();
    if (id && lastDomClip.id === id && lastDomClip.url) return lastDomClip.url;
    return location.href;
  }

  function markSeen(id) {
    if (!id || seenIds.has(id)) return;
    seenIds.add(id);
    if (seenIds.size > SEEN_LIMIT + 500) seenIds = new Set([...seenIds].slice(-SEEN_LIMIT));
    seenDirty = true;
    if (!seenFlushTimer) seenFlushTimer = setTimeout(flushSeen, 4000);
  }

  const bufferingSince = new WeakMap();
  function isTyping() { return SyrinNext.typing(document); }
  let typingWait = false;
  let typingTimer = null;
  let typingToastAt = 0;
  function deferWhileTyping(video, reason) {
    if (typingWait) return;
    typingWait = true;
    log('typing: deferring navigation (' + reason + ')');
    if (Date.now() - typingToastAt > 15000) {
      typingToastAt = Date.now();
      try { window.__anToast?.(SyrinNext.text(settings, 'Đang gõ: sẽ chuyển clip khi bạn gõ xong.', 'Typing: the clip will advance when you finish.')); } catch {}
    }
    const startedAt = Date.now();
    clearInterval(typingTimer);
    typingTimer = setInterval(() => {
      const stale = !automationEnabled(reason) || !pageIsRelevant() || getActiveVideo() !== video || Date.now() - startedAt > 600000;
      if (stale) { typingWait = false; clearInterval(typingTimer); typingTimer = null; return; }
      if (!isTyping()) {
        typingWait = false;
        clearInterval(typingTimer);
        typingTimer = null;
        goNext(video, reason);
      }
    }, 700);
  }

  let blockedKeys = new Set();
  let blockedKw = [];
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.blockedAuthors) { try { blockedKeys = new Set((changes.blockedAuthors.newValue || []).map((b) => b && b.key).filter(Boolean)); } catch {} }
    if (changes.blockedKeywords) { try { blockedKw = (changes.blockedKeywords.newValue || []).map((k) => String(k).toLowerCase()).filter(Boolean); } catch {} }
  });
  function authorKey(a) { return (isTikTok ? 'tt:' : isYouTube ? 'yt:' : isInstagram ? 'ig:' : isX ? 'x:' : 'fb:') + a; }
  let blockTimer = null;
  function blockCheck() {
    if ((!blockedKeys.size && !blockedKw.length) || window.__anLoopHold || window.__anFavPlayback) return;
    const a = currentAuthor();
    const authorHit = !!(a && blockedKeys.has(authorKey(a)));
    const ttl = (document.title || '').toLowerCase();
    const kwHit = !authorHit && blockedKw.some((k) => k && ttl.includes(k));
    if (!authorHit && !kwHit) return;
    log(authorHit ? 'blocked author, skipping' : 'blocked keyword, skipping');
    goNext(getActiveVideo(), authorHit ? 'blocked-skip' : 'keyword-skip');
  }

  function fbProfileKeyFromHref(href) { return SyrinNext.facebookProfile(href)?.key || null; }

  function currentAuthor() {
    try {
      if (isTikTok) {
        const m = location.pathname.match(/^\/(@[\w.-]+)(\/|$)/);
        if (m) return m[1].toLowerCase();
        const el = document.querySelector('[data-e2e="video-author-uniqueid"]');
        const t = el && el.textContent ? el.textContent.trim() : '';
        return t ? ('@' + t.replace(/^@/, '').toLowerCase()) : null;
      }
      if (isYouTube) {
        const scopes = [
          'ytd-reel-video-renderer[is-active] ',
          'yt-reel-metapanel-view-model ',
          'ytd-shorts '
        ];
        for (const s of scopes) {
          const el = document.querySelector(s + 'a[href^="/@"]');
          if (el) {
            const m = (el.getAttribute('href') || '').match(/^\/(@[^\/?#]+)/);
            if (m) return m[1].toLowerCase();
          }
        }
        return null;
      }
      if (isInstagram) {
        const el = document.querySelector('header a[role="link"][href^="/"], a[role="link"][href^="/"] span');
        const link = el ? (el.closest('a') || el) : null;
        if (link) {
          const m = (link.getAttribute('href') || '').match(/^\/([a-zA-Z0-9._]+)\/?/);
          if (m && !['explore', 'reels', 'direct', 'stories'].includes(m[1].toLowerCase())) return '@' + m[1].toLowerCase();
        }
        return null;
      }
      if (isX) {
        const m = location.pathname.match(/^\/([a-zA-Z0-9_]{1,20})\/status\//);
        if (m && !['i', 'home', 'explore', 'messages', 'notifications'].includes(m[1].toLowerCase())) {
          return '@' + m[1].toLowerCase();
        }
        const nameEl = document.querySelector('[data-testid="User-Name"] a[href^="/"]');
        if (nameEl) {
          const hm = (nameEl.getAttribute('href') || '').match(/^\/([a-zA-Z0-9_]{1,20})/);
          if (hm && !['i', 'home', 'explore'].includes(hm[1].toLowerCase())) return '@' + hm[1].toLowerCase();
        }
        return null;
      }
      const scope = containerFor(getActiveVideo());
      if (!scope) return null;
      if (globalThis.SyrinFacebook?.target) {
        return globalThis.SyrinFacebook.target({ container: scope, id: currentClipId() || 'probe' })?.key || null;
      }
      const authors = new Set();
      for (const anchor of scope.querySelectorAll('a[href]')) {
        if (anchor.closest('[role="comment"], [data-ad-preview="message"], [data-testid*="caption"]')) continue;
        const key = fbProfileKeyFromHref(anchor.href);
        if (key && isElementVisibleInViewport(anchor) && (anchor.textContent || anchor.getAttribute('aria-label') || '').trim()) authors.add(key);
      }
      return authors.size === 1 ? [...authors][0] : null;
    } catch {
      return null;
    }
  }

  let marathonTimer = null;
  function marathonCheck() {
    const mar = window.__anMarathon;
    if (!mar || !mar.author || window.__anLoopHold || window.__anFavPlayback) return;
    if (!automationEnabled() || !pageIsRelevant()) return;
    if (advancing || advancedRecently() || Date.now() < rollbackHoldUntil) {
      const wait = Math.max(250, settings.cooldownMs - (Date.now() - lastAdvanceAt) + 150, rollbackHoldUntil - Date.now() + 150);
      clearTimeout(marathonTimer);
      marathonTimer = setTimeout(marathonCheck, wait);
      return;
    }
    const a = currentAuthor();
    if (!a) return;
    if (a === mar.author) { mar.skips = 0; return; }
    mar.skips = (mar.skips || 0) + 1;
    if (mar.skips > 12) {
      window.__anMarathon = null;
      try { window.__anToast?.(SyrinNext.text(settings, 'Marathon: không gặp clip của ' + mar.author + ' gần đây, đã tắt.', 'Marathon: no recent clips from ' + mar.author + ' were found. Marathon is off.'), 3400); } catch {}
      try { window.__anMarathonSync?.(); } catch {}
      return;
    }
    log('marathon skip (' + a + ' ≠ ' + mar.author + ')');
    goNext(getActiveVideo(), 'marathon-skip');
  }

  let lastEntryId = null;
  function handleClipEntry() {
    if (!settingsLoaded || !SyrinNext.enabledOnSite(settings, platform) || !pageIsRelevant()) return;
    const entryId = currentClipId();
    if (entryId && entryId === lastEntryId) return;
    const prevEntryId = lastEntryId;
    lastEntryId = entryId;
    navigationStatus = 'ready';
    failedAutoAdvanceKey = null;
    clearTimeout(endDelayTimer);
    endDelayTimer = null;
    endDelayKey = null;
    clearTimeout(marathonTimer);
    clearTimeout(blockTimer);
    clearTimeout(seenMarkTimer);
    clearTimeout(seenSkipTimer);
    notifyClipChange();
    if (!automationEnabled() && !automationEnabled('ad-skip')) return;
    const nowT = Date.now();
    lastEntryAt = nowT;
    if (
      entryId && prevEntryId && lastLandId &&
      entryId !== advanceFromId && lastLandId !== advanceFromId && lastLandId !== entryId &&
      nowT - advanceFiredAt < 3500 && nowT - lastLandAt < 1700 &&
      nowT - lastUserInputAt > 1500 && nowT - lastRollbackAt > 4000
    ) {
      lastRollbackAt = nowT;
      rollbackHoldUntil = nowT + 2500;
      lastAdvanceAt = nowT;
      lastLandId = entryId;
      lastLandAt = nowT;
      log('double-land detected — rolling back one clip');
      try { window.__anToast?.(SyrinNext.text(settings, 'Đã quay lại clip vừa bị lướt quá.', 'Returned to the clip skipped during a double transition.')); } catch {}
      pressPrevKey();
      return;
    }
    lastLandId = entryId;
    lastLandAt = nowT;
    scheduleAdChecks();
    if (!automationEnabled()) return;
    if (window.__anMarathon) {
      const wait = Math.max(isTikTok ? 150 : 700, settings.cooldownMs - (Date.now() - lastAdvanceAt) + 150);
      marathonTimer = setTimeout(marathonCheck, wait);
    }
    if (blockedKeys.size || blockedKw.length) blockTimer = setTimeout(blockCheck, isTikTok ? 200 : 750);
    const id = entryId;
    if (!id) return;
    if (settings.skipSeen && seenLoaded && seenIds.has(id) && !window.__anLoopHold && !window.__anFavPlayback) {
      log('already seen, skipping', id);
      const wait = Math.max(0, settings.cooldownMs - (Date.now() - lastAdvanceAt)) + 250;
      seenSkipTimer = setTimeout(() => {
        seenSkipTimer = null;
        if (currentClipId() !== id || window.__anLoopHold || window.__anFavPlayback) return;
        goNext(getActiveVideo(), 'seen-skip');
      }, wait);
      return;
    }
    if (!settings.skipSeen) return;
    seenMarkTimer = setTimeout(() => {
      if (currentClipId() === id) markSeen(id);
    }, SEEN_MARK_AFTER_MS);
  }

  // Sponsored labels may arrive after the initial clip metadata.
  const AD_LABELS = ['được tài trợ', 'sponsored', 'quảng cáo', 'advertisement'];
  const AD_EXCLUDE_ANCESTOR = '[data-ad-preview="message"], [data-testid*="caption"], [role="comment"], [contenteditable="true"]';
  const AD_NOISE_ANCESTOR = '[role="slider"], [role="progressbar"], input[type="range"], time';
  const normalizeAdText = value => String(value || '').normalize('NFC').replace(/[\u00a0\u200b-\u200d\ufeff]+/g, ' ').replace(/[·•.,:;!?]+$/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  function isElementVisibleInViewport(el) {
    if (!el?.isConnected || el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0 || style.fontSize === '0px') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < (window.innerHeight || document.documentElement.clientHeight);
  }
  function visibleInlineText(root) {
    const rootRect = root.getBoundingClientRect();
    const chunks = [];
    const walk = node => {
      if (node.nodeType === 3) { chunks.push(node.nodeValue || ''); return; }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'SVG' || node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
      if (node.hidden || node.getAttribute('aria-hidden') === 'true' || node.matches(AD_EXCLUDE_ANCESTOR)) return;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0 || style.fontSize === '0px') return;
      const r = node.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      if (r.right < rootRect.left - 4 || r.left > rootRect.right + 4 || r.bottom < rootRect.top - 4 || r.top > rootRect.bottom + 4) return;
      let children = [...node.childNodes];
      if (style.display.includes('flex') && children.length > 1) {
        children.sort((a, b) => (a.nodeType === 1 ? parseInt(getComputedStyle(a).order, 10) || 0 : 0) - (b.nodeType === 1 ? parseInt(getComputedStyle(b).order, 10) || 0 : 0));
      }
      for (const child of children) walk(child);
    };
    walk(root);
    return normalizeAdText(chunks.join(''));
  }
  function adLabelVisible() {
    const v = getActiveVideo();
    if (!v) return false;
    if (isYouTube) {
      try { if (document.querySelector('ytd-reel-video-renderer[is-active] ytd-ad-slot-renderer')) return true; } catch {}
    }
    const scope = containerFor(v);
    if (!scope) return false;
    let els;
    try { els = scope.querySelectorAll('span,div,a,p,strong,b,[aria-label]'); } catch { return false; }
    for (const el of els) {
      if (el.closest(AD_EXCLUDE_ANCESTOR)) continue;
      const aria = normalizeAdText(el.getAttribute('aria-label'));
      if (aria && aria.length <= 24 && AD_LABELS.includes(aria) && isElementVisibleInViewport(el)) return true;
      if (el.childElementCount === 0) {
        const t = normalizeAdText(el.textContent);
        if (t && t.length <= 24 && AD_LABELS.includes(t) && isElementVisibleInViewport(el)) return true;
        continue;
      }
      if (el.childElementCount <= 32 && (el.tagName === 'SPAN' || el.tagName === 'A' || el.tagName === 'DIV') && !el.querySelector('video, article, [role="article"], [role="comment"], [data-ad-preview="message"], [data-testid*="caption"]')) {
        const rawLen = (el.textContent || '').length;
        if (rawLen === 0 || rawLen > 96 || !isElementVisibleInViewport(el)) continue;
        const visibleText = visibleInlineText(el);
        if (visibleText && visibleText.length <= 24 && AD_LABELS.includes(visibleText)) return true;
      }
    }
    return false;
  }
  let adTimers = [];
  let adRetryTimer = null;
  let adScope = null, adMutationTimer = 0;
  function isRelevantAdMutation(mutation) {
    const target = mutation.target?.nodeType === 1 ? mutation.target : mutation.target?.parentElement;
    if (!target || target.closest(AD_EXCLUDE_ANCESTOR) || target.closest(AD_NOISE_ANCESTOR) || target.tagName === 'VIDEO') return false;
    if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
      const prev = mutation.oldValue || '';
      const next = target.getAttribute('style') || '';
      return /(?:display|visibility|opacity)/i.test(prev) || /(?:display|visibility|opacity)/i.test(next);
    }
    if (mutation.type === 'characterData') {
      const value = (mutation.target.nodeValue || '').trim();
      if (/^\d+:\d+(?:\s*\/\s*\d+:\d+)?$/.test(value)) return false;
    }
    return true;
  }
  const adObserver = new MutationObserver(mutations => {
    if (mutations.some(isRelevantAdMutation)) queueAdCheck();
  });
  function queueAdCheck() {
    if (adMutationTimer) return;
    adMutationTimer = setTimeout(() => { adMutationTimer = 0; adCheck(); }, 200);
  }
  function updateAdObservation() {
    const scope = automationEnabled('ad-skip') && pageIsRelevant() ? containerFor(getActiveVideo()) : null;
    if (scope === adScope) return;
    adObserver.disconnect();
    clearTimeout(adMutationTimer); adMutationTimer = 0;
    adScope = scope;
    if (scope) {
      adObserver.observe(scope, { childList: true, subtree: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'aria-hidden', 'style', 'class'] });
      queueAdCheck();
    }
  }
  function adCheck() {
    if (settings.adSkip === false || window.__anLoopHold || window.__anFavPlayback) return;
    if (!automationEnabled('ad-skip') || !pageIsRelevant()) return;
    if (actionHolds.size || isTyping()) return;
    if (!adLabelVisible()) return;
    if (advancing || advancedRecently() || Date.now() < rollbackHoldUntil) {
      const wait = Math.max(250, settings.cooldownMs - (Date.now() - lastAdvanceAt) + 120, rollbackHoldUntil - Date.now() + 120);
      clearTimeout(adRetryTimer);
      adRetryTimer = setTimeout(() => { adRetryTimer = null; adCheck(); }, wait);
      return;
    }
    log('sponsored clip — skipping');
    goNext(getActiveVideo(), 'ad-skip');
  }
  function scheduleAdChecks() {
    adTimers.forEach(clearTimeout);
    clearTimeout(adRetryTimer);
    adRetryTimer = null;
    updateAdObservation();
    if (!automationEnabled('ad-skip')) { adTimers = []; return; }
    adTimers = [600, 1600, 3200].map((ms) => setTimeout(adCheck, ms));
  }

  const introDone = new WeakMap();
  function introSkipCheck(video) {
    const s = Math.max(0, Number(settings.introSkip) || 0);
    if (!s || !video || window.__anLoopHold) return;
    if (video.paused || !isFinite(video.duration) || video.duration <= 0) return;
    if (video.duration < s * 3) return;
    const key = videoSourceKey(video);
    if (introDone.get(video) === key) return;
    introDone.set(video, key);
    if (video.currentTime < s) {
      try { video.currentTime = s; log('intro skip →', s + 's'); } catch {}
    }
  }

  function durationCheck(video) {
    if (!settings.durFilter || window.__anLoopHold || window.__anFavPlayback) return;
    if (!video || video.paused || !isFinite(video.duration) || video.duration <= 0) return;
    if (isLiveVideo(video)) return;
    const min = Number(settings.durMin) || 0;
    const max = Number(settings.durMax) || 0;
    if ((max > 0 && video.duration > max) || (min > 0 && video.duration < min)) {
      log('duration skip', video.duration);
      goNext(video, 'duration-skip');
    }
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    return rect.bottom > 0 && rect.top < (window.innerHeight || document.documentElement.clientHeight);
  }

  function containerFor(video) {
    if (!video) return null;
    const semantic = video.closest('article, [role="article"], [data-reel-id]');
    if (semantic && semantic.querySelectorAll('video').length === 1) return semantic;
    let container = video.parentElement || video;
    const bounds = video.getBoundingClientRect();
    const maxWidth = Math.max(bounds.width + 760, (window.innerWidth || 0) * 0.96);
    const maxHeight = Math.max(bounds.height * 1.8 + 180, (window.innerHeight || 0) * 1.05);
    for (let depth = 0; depth < 16 && container.parentElement; depth++) {
      const parent = container.parentElement;
      if (parent === document.body || parent === document.documentElement) break;
      if (parent.querySelectorAll('video').length > 1) break;
      const rect = parent.getBoundingClientRect();
      if (bounds.width > 0 && bounds.height > 0 && (rect.width > maxWidth || rect.height > maxHeight)) break;
      container = parent;
    }
    return container;
  }
  function currentContext() {
    const video = getActiveVideo();
    if (!video) return null;
    return { id: currentClipId(), url: currentClipUrl(), video, container: containerFor(video), author: currentAuthor(), title: document.title || '', source: videoSourceKey(video) };
  }

  function visibleArea(el) {
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const w = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
    const h = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
    return w * h;
  }

  function getActiveVideo() {
    if (activeCache?.isConnected && Date.now() - activeCacheAt < 100) return activeCache;
    for (const video of videoRegistry) if (!video.isConnected) { videoRegistry.delete(video); originalLoops.delete(video); }
    if (!videoRegistry.size) document.querySelectorAll('video').forEach(video => videoRegistry.add(video));
    const videos = [...videoRegistry];
    const visible = videos.length === 1 ? videos : videos.filter(isVisible).sort((a, b) => visibleArea(b) - visibleArea(a));
    activeCache = visible[0] || videos.find(video => !video.paused && !video.ended && video.readyState >= 2) || videos[0] || null;
    activeCacheAt = Date.now();
    return activeCache;
  }

  function findScrollableAncestor(el, minOverflow = 10, maxDepth = 32) {
    let node = el?.parentElement || null;
    for (let depth = 0; depth < maxDepth && node; depth++, node = node.parentElement) {
      try {
        if (node.scrollHeight > node.clientHeight + minOverflow) {
          const style = getComputedStyle(node);
          if (/(auto|scroll)/.test(style.overflowY)) return node;
        }
      } catch {}
    }
    return null;
  }
  function scrollProbe(v) {
    const sc = findScrollableAncestor(v, 120, 12);
    return (sc ? sc.scrollTop : 0) + (window.scrollY || 0);
  }
  function scrollInFlight(before) {
    const v = before.el && before.el.isConnected ? before.el : getActiveVideo();
    return Math.abs(scrollProbe(v) - before.scroll) > 40;
  }

  function snapshot() {
    const v = getActiveVideo();
    return {
      id: currentClipId(),
      url: location.href,
      el: v,
      src: videoSourceKey(v),
      t: v ? (v.currentTime || 0) : 0,
      scroll: scrollProbe(v)
    };
  }

  function advancedFrom(before) {
    if (!before) return false;
    const id = currentClipId();
    if (id && before.id) return id !== before.id;
    const v = getActiveVideo();
    if (!v) return false;
    if (v !== before.el) return true;
    if (videoSourceKey(v) !== before.src) return true;
    return false;
  }

  async function waitForAdvance(before, timeoutMs, valid = () => true) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      await sleep(settings.confirmPollMs);
      if (!valid()) return false;
      if (advancedFrom(before)) return true;
    }
    return false;
  }

  function replayingAtOrigin(before) {
    const v = getActiveVideo();
    return !!(
      v && v === before.el &&
      videoSourceKey(v) === before.src &&
      !v.paused && !v.ended &&
      v.currentTime > 0.15 && v.currentTime < before.t - 0.75
    );
  }
  async function waitForAdvanceOrReplay(before, timeoutMs, valid = () => true) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      await sleep(settings.confirmPollMs);
      if (!valid()) return 'cancelled';
      if (advancedFrom(before)) return 'advanced';
      if (replayingAtOrigin(before)) return 'replaying';
    }
    return 'timeout';
  }

  function dispatchKeyOnce(key, code, keyCode) {
    const opts = {
      key,
      code,
      keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
      composed: true
    };
    let target = document.activeElement;
    // Never dispatch into editable inputs or extension shadow hosts outside document.body (which bypass React roots).
    if (!target || SyrinNext.typing(document) || target === document.body || !target.isConnected || (document.body && !document.body.contains(target))) {
      target = getActiveVideo() || document.body || document.documentElement;
    }
    try {
      target.dispatchEvent(new KeyboardEvent('keydown', opts));
      target.dispatchEvent(new KeyboardEvent('keyup', opts));
    } catch {}
  }

  function pressNextKey() {
    dispatchKeyOnce('ArrowDown', 'ArrowDown', 40);
    log('pressed ArrowDown (single target)');
  }

  function pressPrevKey() {
    dispatchKeyOnce('ArrowUp', 'ArrowUp', 38);
    log('pressed ArrowUp (rollback one clip)');
  }

  function realClick(el) { return SyrinNext.click(el); }

  function findFacebookNextButton() {
    const exactLabels = new Set([
      'next card', 'next video', 'next reel', 'next',
      'thẻ tiếp theo', 'video tiếp theo', 'reel tiếp theo', 'tiếp theo', 'xem thẻ tiếp theo', 'xem video tiếp theo', 'thẻ sau',
      'card suivante', 'suivant', 'siguiente', 'weiter', '次へ', '다음'
    ]);
    const phraseLabels = ['next card', 'next video', 'next reel', 'thẻ tiếp theo', 'video tiếp theo', 'reel tiếp theo', 'xem thẻ tiếp theo', 'xem video tiếp theo', 'card suivante'];
    const matchesLabel = label => exactLabels.has(label) || phraseLabels.some(phrase => label.includes(phrase));
    const pickIn = root => {
      if (!root) return null;
      for (const el of root.querySelectorAll('button[aria-label], [role="button"][aria-label], a[aria-label]')) {
        if (el.closest('[role="dialog"], [role="complementary"], [role="navigation"], [role="banner"], [role="comment"]')) continue;
        const label = (el.getAttribute('aria-label') || '').normalize('NFC').trim().toLowerCase();
        if (label && matchesLabel(label) && isElementVisibleInViewport(el)) return el;
      }
      return null;
    };
    try {
      const v = getActiveVideo();
      const scope = v ? (v.closest('[role="main"], main') || v.closest('[role="feed"]') || containerFor(v)) : null;
      const localMatch = pickIn(scope);
      if (localMatch) return localMatch;
    } catch {}
    return pickIn(document.querySelector('[role="main"], main') || document);
  }

  function findInstagramNextButton() {
    const labels = ['next', 'tiếp', 'tiếp theo', 'down', 'xuống'];
    const candidates = Array.from(
      document.querySelectorAll('button[aria-label], [role="button"][aria-label], svg[aria-label]')
    );
    for (const el of candidates) {
      const label = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      if (!label) continue;
      if (labels.some((l) => label === l || label.includes(l))) {
        const btn = el.closest('button, [role="button"]') || el;
        if (isVisible(btn) || btn.getClientRects().length > 0) return btn;
      }
    }
    return null;
  }

  function findTikTokNextButton() {
    const selectors = [
      'button[data-e2e="arrow-right"]',
      'button[data-e2e="video-switch-next"]',
      'button[data-e2e="feed-video-next"]',
      '[data-e2e="slideList"] button[aria-label]'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && (isVisible(el) || el.getClientRects().length > 0)) return el;
    }
    const labels = ['next video', 'video tiếp theo', 'tiếp theo', 'next'];
    const candidates = Array.from(document.querySelectorAll('button[aria-label]'));
    for (const el of candidates) {
      const label = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      if (labels.some((l) => label.includes(l))) return el;
    }
    return null;
  }

  function findYouTubeNextButton() {
    const selectors = [
      '#navigation-button-down button',
      '#navigation-button-down #button',
      'ytd-shorts #navigation-button-down button',
      'button[aria-label="Next video"]'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && (isVisible(el) || el.getClientRects().length > 0)) return el;
    }
    const labels = ['next video', 'next short', 'video tiếp theo', 'tiếp theo', 'next'];
    const candidates = Array.from(document.querySelectorAll('button[aria-label], a[aria-label]'));
    for (const el of candidates) {
      const label = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      if (labels.some((l) => label.includes(l)) && (isVisible(el) || el.getClientRects().length > 0)) return el;
    }
    return null;
  }

  function scrollOnce(video) {
    try {
      const scroller =
        findScrollableAncestor(video, 10, 32) || document.scrollingElement || document.documentElement;
      scroller.scrollBy({ top: window.innerHeight, behavior: 'smooth' });
      log('scroll action');
      return true;
    } catch {
      return false;
    }
  }

  function wheelOnce(video) {
    // Real mouse-wheel fallback: works on desktop where TouchEvent doesn't.
    try {
      const el = video || getActiveVideo() || document.body;
      const rect = el.getBoundingClientRect();
      const evt = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        deltaY: 240,
        deltaMode: 0
      });
      el.dispatchEvent(evt);
      log('wheel action');
      return true;
    } catch {
      return false;
    }
  }

  function swipeOnce(video) {
    try {
      const target = video?.closest('div') || document.body;
      const rect = (video || document.body).getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const startY = rect.top + rect.height * 0.7;
      const endY = rect.top + rect.height * 0.2;
      const mk = (type, y) =>
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target, clientX: cx, clientY: y })],
          changedTouches: [new Touch({ identifier: 1, target, clientX: cx, clientY: y })]
        });
      target.dispatchEvent(mk('touchstart', startY));
      target.dispatchEvent(mk('touchmove', (startY + endY) / 2));
      target.dispatchEvent(mk('touchend', endY));
      log('swipe action');
      return true;
    } catch {
      return false;
    }
  }

  function buildStrategies(video) {
    const list = [];
    if (isFacebook) {
      // On Facebook Reels a single ArrowDown advances exactly one reel.
      if (settings.useKeyboardFallback) list.push({ name: 'fb-key', run: () => pressNextKey() });
      if (settings.useButtonFallback) {
        list.push({
          name: 'fb-button',
          run: () => {
            const btn = findFacebookNextButton();
            return btn ? realClick(btn) : false;
          }
        });
      }
    } else if (isTikTok) {
      if (settings.useKeyboardFallback) list.push({ name: 'tt-key', run: () => pressNextKey() });
      if (settings.useButtonFallback) {
        list.push({
          name: 'tt-button',
          run: () => {
            const btn = findTikTokNextButton();
            return btn ? realClick(btn) : false;
          }
        });
      }
    } else if (isYouTube) {
      // On YouTube Shorts a single ArrowDown navigates to the next short.
      if (settings.useKeyboardFallback) list.push({ name: 'yt-key', run: () => pressNextKey() });
      if (settings.useButtonFallback) {
        list.push({
          name: 'yt-button',
          run: () => {
            const btn = findYouTubeNextButton();
            return btn ? realClick(btn) : false;
          }
        });
      }
    } else if (isInstagram) {
      if (settings.useKeyboardFallback) list.push({ name: 'ig-key', run: () => pressNextKey() });
      if (settings.useButtonFallback) {
        list.push({
          name: 'ig-button',
          run: () => {
            const btn = findInstagramNextButton();
            return btn ? realClick(btn) : false;
          }
        });
      }
    } else if (isX) {
      if (settings.useKeyboardFallback) list.push({ name: 'x-key', run: () => pressNextKey() });
    }
    list.push({ name: 'wheel', run: () => wheelOnce(video) });
    list.push({ name: 'scroll', run: () => scrollOnce(video) });
    if (settings.useSwipeFallback) list.push({ name: 'swipe', run: () => swipeOnce(video) });
    // Đưa cách đã ăn gần nhất lên đầu — chuyển clip gần như tức thì từ lần 2.
    if (preferredStrat) {
      const i = list.findIndex((s) => s.name === preferredStrat);
      if (i > 0) list.unshift(list.splice(i, 1)[0]);
    }
    return list;
  }

  function advancedRecently() {
    return Date.now() - lastAdvanceAt < settings.cooldownMs;
  }

  let badgeHost = null;
  let badgeEl = null;
  let badgeTimer = null;
  function skipBadgeLabel(reason) {
    const uiKey = { 'blocked-skip': 'skipBadgeBlocked', 'keyword-skip': 'skipBadgeKeyword', 'ad-skip': 'skipBadgeAd', 'seen-skip': 'skipBadgeSeen' }[reason];
    if (uiKey && globalThis.SyrinUI?.text) {
      const text = globalThis.SyrinUI.text(settings, uiKey);
      if (text && text !== uiKey) return text;
    }
    const fallback = {
      'blocked-skip': SyrinNext.text(settings, 'Tự lướt: Tác giả trong danh sách bỏ qua', 'Skipping an author on your skip list'),
      'keyword-skip': SyrinNext.text(settings, 'Tự lướt: Tiêu đề khớp từ khóa bỏ qua', 'Skipping a clip matching a skipped keyword'),
      'ad-skip': SyrinNext.text(settings, 'Tự lướt: Quảng cáo / Được tài trợ', 'Skipping a sponsored clip'),
      'seen-skip': SyrinNext.text(settings, 'Tự lướt: Clip đã xem', 'Skipping a clip you already watched'),
      'copyright-audio-skip': SyrinNext.text(settings, 'Tự lướt: Âm thanh bị gỡ do bản quyền', 'Skipping a clip with removed audio'),
      'duration-skip': SyrinNext.text(settings, 'Tự lướt: Thời lượng ngoài phạm vi', 'Skipping a clip outside your duration range'),
      'marathon-skip': SyrinNext.text(settings, 'Tự lướt: Không khớp tác giả Marathon', 'Skipping a different author in Marathon mode'),
      'error-skip': SyrinNext.text(settings, 'Tự lướt: Video gặp sự cố phát', 'Moving past a playback error')
    };
    return fallback[reason] || '';
  }
  function showSkipBadge(reason) {
    if (settings.showSkipBadge === false) return;
    const label = skipBadgeLabel(reason);
    if (!label) return;
    try {
      if (!badgeHost) {
        badgeHost = document.createElement('div');
        badgeHost.dataset.syrinBadge = '';
        badgeHost.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
        const shadow = badgeHost.attachShadow({ mode: 'open' });
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = chrome.runtime.getURL('theme.css');
        const style = document.createElement('style');
        style.textContent = ':host{all:initial;color-scheme:dark}.sn-badge{position:fixed;top:24px;left:50%;transform:translateX(-50%) translateY(-6px);background:var(--sn-surface,#1b1925);color:var(--sn-text,#f2eff9);border:1px solid var(--sn-border,#373244);border-radius:999px;padding:7px 16px;font:600 12.5px/1.35 var(--sn-font,system-ui,sans-serif);box-shadow:0 10px 25px rgb(0 0 0/.4);pointer-events:none;opacity:0;transition:opacity .2s ease,transform .2s ease;max-width:80vw;text-align:center}.sn-badge.show{opacity:1;transform:translateX(-50%) translateY(0)}';
        badgeEl = document.createElement('div');
        badgeEl.className = 'sn-badge';
        badgeEl.setAttribute('role', 'status');
        badgeEl.setAttribute('aria-live', 'polite');
        shadow.append(link, style, badgeEl);
        document.documentElement.appendChild(badgeHost);
      }
      badgeEl.textContent = label;
      badgeEl.classList.add('show');
      clearTimeout(badgeTimer);
      badgeTimer = setTimeout(() => { badgeEl?.classList.remove('show'); }, 1800);
    } catch {}
  }

  async function goNext(video, reason) {
    if (actionHolds.size) return;
    if (!settingsLoaded || !SyrinNext.enabledOnSite(settings, platform) || !pageIsRelevant()) return;
    if (reason !== 'manual' && !automationEnabled(reason)) return;
    if (reason !== 'manual' && window.__anLoopHold) return;
    if (reason !== 'manual' && window.__anFavPlayback) return;
    if (reason !== 'manual' && isTyping()) { deferWhileTyping(video, reason); return; }
    if (advancing || (reason !== 'manual' && advancedRecently())) {
      log('skip advance (busy/cooldown)');
      return;
    }
    if (reason !== 'manual' && Date.now() < rollbackHoldUntil) {
      log('skip advance (rollback hold)');
      return;
    }
    if (reason === 'manual') failedAutoAdvanceKey = null;
    advancing = true;
    const generation = ++navigationGeneration;
    const valid = () => generation === navigationGeneration && SyrinNext.enabledOnSite(settings, platform) && pageIsRelevant() && (reason === 'manual' || automationEnabled(reason));
    previousClip = currentClipUrl();
    navigationStatus = 'advancing';
    lastAdvanceAt = Date.now();
    advanceFromId = currentClipId();
    advanceFiredAt = Date.now();
    log('advance start:', reason);
    showSkipBadge(reason);

    try {
      const strategies = buildStrategies(video);
      const origin = snapshot();
      for (const strat of strategies) {
        if (!valid()) return;
        if (advancedFrom(origin)) {
          log('advance landed late — stopping further strategies');
          lastAdvanceAt = Date.now();
          return;
        }
        let fired = false;
        try {
          fired = strat.run() !== false;
        } catch {
          fired = false;
        }
        if (!fired) {
          log('strategy no-op:', strat.name);
          if (preferredStrat === strat.name) preferredStrat = null;
          continue;
        }
        const res = await waitForAdvanceOrReplay(origin, settings.confirmWindowMs, valid);
        if (res === 'cancelled') return;
        if (res === 'advanced') {
          log('advance confirmed via', strat.name);
          lastAdvanceAt = Date.now();
          rememberStrat(strat.name);
          try { window.__anNoteFeature && window.__anNoteFeature('nav', true); } catch {}
          return;
        }
        if (res === 'replaying') {
          log('origin clip replaying — strategy failed fast:', strat.name);
          if (preferredStrat === strat.name) preferredStrat = null;
          continue;
        }
        if (scrollInFlight(origin)) {
          log('possible in-flight transition — waiting it out instead of next strategy');
          const late = await waitForAdvanceOrReplay(origin, 1000, valid);
          if (late === 'cancelled') return;
          if (late === 'advanced') {
            log('advance landed after extended wait');
            lastAdvanceAt = Date.now();
            rememberStrat(strat.name);
            try { window.__anNoteFeature && window.__anNoteFeature('nav', true); } catch {}
            return;
          }
          if (late === 'replaying') log('origin clip replaying — no transition in flight');
        }
        if (preferredStrat === strat.name) preferredStrat = null;
        log('strategy did not advance:', strat.name);
      }
      if (!valid()) return;
      if (await waitForAdvance(origin, 700, valid)) {
        log('advance landed during grace wait');
        lastAdvanceAt = Date.now();
        return;
      }
      navigationStatus = 'navigation-failed';
      failedAutoAdvanceKey = clipSourceKey(origin.el, origin.id);
      lastAdvanceAt = Date.now();
      log('advance not confirmed after all strategies');
      const vNow = getActiveVideo();
      const diag = [
        'url:' + (location.href !== origin.url ? 'diff' : 'same'),
        'el:' + (vNow !== origin.el ? 'diff' : 'same'),
        'src:' + (videoSourceKey(vNow) !== origin.src ? 'diff' : 'same')
      ].join(';');
      log('advance fail diagnostics:', diag);
      try {
        SyrinNext.report('NAVIGATION_FAILED', { status: navigationStatus, readyState: vNow?.readyState, paused: vNow?.paused, enabled: settings.enabled, autoNext: settings.autoNext, adSkip: settings.adSkip });
        window.__anNoteFeature && window.__anNoteFeature('nav', false, SyrinNext.text(settings, 'Tự chuyển clip liên tục thất bại', 'Auto-next has repeatedly failed'));
      } catch {}
    } finally {
      advancing = false;
      if (navigationStatus === 'advancing') navigationStatus = 'ready';
    }
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function forceNoLoop(video) {
    if ((!automationEnabled() && !window.__anFavPlayback) || !pageIsRelevant()) return;
    if (window.__anLoopHold) return;
    try {
      if (video.loop) {
        if (!originalLoops.has(video)) originalLoops.set(video, true);
        video.loop = false;
        video.removeAttribute('loop');
        log('forced loop off');
      }
    } catch {}
  }

  const liveDurMap = new WeakMap();
  function isLiveVideo(video) {
    if (!video) return false;
    const dur = video.duration;
    if (dur === Infinity) return true;
    const src = videoSourceKey(video);
    let st = liveDurMap.get(video);
    if (!st || st.src !== src) {
      st = { src, dur: isFinite(dur) && dur > 0 ? dur : 0, grow: 0, live: false };
      liveDurMap.set(video, st);
      return false;
    }
    if (st.live) return true;
    if (isFinite(dur) && dur > 0) {
      if (st.dur > 0 && dur > st.dur + 1.5) st.grow++;
      st.dur = Math.max(st.dur, dur);
    }
    if (st.grow >= 2) {
      st.live = true;
      log('live video detected - auto-next paused');
      return true;
    }
    return false;
  }

  function nearEndCheck(video) {
    if (!video || !isFinite(video.duration) || video.duration <= 0) return;
    if (isLiveVideo(video)) return;
    if (video.paused && !video.ended) return;
    const remaining = video.duration - video.currentTime;
    const hidden = document.visibilityState === 'hidden';
    let thresholdSec = (hidden ? settings.hiddenEndThresholdMs : settings.visibleEndThresholdMs) / 1000;
    const off = Number(settings.endOffset) || 0;
    if (off < 0) thresholdSec = Math.max(thresholdSec, Math.min(-off, video.duration * 0.5));
    if (remaining <= thresholdSec) {
      triggerEnded(video, hidden ? 'near-end-hidden' : 'near-end');
    }
  }

  function loopWrapCheck(video) {
    const dur = video.duration;
    const src = videoSourceKey(video);
    const prev = lastTimeMap.get(video);
    const now = video.currentTime;
    lastTimeMap.set(video, { src, t: now });
    if (!prev || typeof prev !== 'object' || prev.src !== src) return;
    if (!isFinite(dur) || dur <= 1.2 || video.paused) return;
    if (Date.now() - lastUserInputAt < 1200) return;
    const hidden = document.visibilityState === 'hidden';
    const endMargin = hidden ? Math.min(2.0, dur * 0.35) : 0.6;
    const startMargin = hidden ? Math.min(2.0, dur * 0.35) : Math.min(0.6, dur * 0.3);
    const wasNearEnd = prev.t > dur - endMargin;
    const jumpedToStart = now < startMargin;
    const bigBackJump = prev.t - now > 0.6;
    if (wasNearEnd && jumpedToStart && bigBackJump) {
      triggerEnded(video, 'loop-wrap');
    }
  }

  function triggerEnded(video, reason) {
    if (!automationEnabled() || actionHolds.size) return;
    if (video !== getActiveVideo()) return;
    if (isLiveVideo(video)) return;
    if (reason === 'ended' && !video.ended) return;
    if (reason !== 'ended' && Date.now() - lastEntryAt < 900) return;
    if (Date.now() < rollbackHoldUntil) return;
    if (failedAutoAdvanceKey && failedAutoAdvanceKey === clipSourceKey(video)) return;
    const key = `${Math.floor(video.duration || 0)}:${videoSourceKey(video) || 'na'}`;
    if (endedGuard.get(video) === key) return;
    endedGuard.set(video, key);
    const off = Number(settings.endOffset) || 0;
    if (off > 0) {
      if (endDelayTimer && endDelayKey === key) return;
      clearTimeout(endDelayTimer);
      endDelayKey = key;
      const delayedClip = currentClipId();
      const delayedSrc = videoSourceKey(video);
      endDelayTimer = setTimeout(() => {
        endDelayTimer = null;
        endDelayKey = null;
        if (advancedRecently() || !automationEnabled() || !pageIsRelevant()) return;
        const v = getActiveVideo();
        if (!v || currentClipId() !== delayedClip || videoSourceKey(v) !== delayedSrc) return;
        if (!v.ended && (v.paused || (isFinite(v.duration) && v.duration - v.currentTime > 1.5))) return;
        goNext(v, reason);
      }, Math.min(off, 30) * 1000);
      return;
    }
    goNext(video, reason);
  }

  let errorSkipTimer = null;
  function watchVideo(video) {
    if (!video) return;
    videoRegistry.add(video);
    if (seenVideos.has(video)) return;
    seenVideos.add(video);
    log('watching video', video);

    const noLoop = () => forceNoLoop(video);
    noLoop();
    video.addEventListener('loadedmetadata', () => { endedGuard.delete(video); noLoop(); }, { passive: true });
    video.addEventListener('play', noLoop, { passive: true });
    video.addEventListener('playing', () => {
      activeCacheAt = 0;
      bufferingSince.delete(video);
      if (!video.ended && (!isFinite(video.duration) || video.currentTime < video.duration - 1)) {
        endedGuard.delete(video);
        failedAutoAdvanceKey = null;
      }
      noLoop();
    }, { passive: true });

    video.addEventListener('ended', () => triggerEnded(video, 'ended'), { passive: true });

    video.addEventListener('error', () => {
      if (!automationEnabled() || !pageIsRelevant()) return;
      if (window.__anLoopHold || window.__anFavPlayback) return;
      clearTimeout(errorSkipTimer);
      errorSkipTimer = setTimeout(() => {
        errorSkipTimer = null;
        if (!video.error || getActiveVideo() !== video) return;
        log('video error, skipping');
        goNext(video, 'error-skip');
      }, 2500);
    }, { passive: true });

    video.addEventListener('waiting', () => bufferingSince.set(video, Date.now()), { passive: true });
    video.addEventListener('stalled', () => { if (video.readyState < 3) bufferingSince.set(video, Date.now()); }, { passive: true });
    video.addEventListener('canplaythrough', () => bufferingSince.delete(video), { passive: true });

    video.addEventListener(
      'timeupdate',
      () => {
        if (video.readyState >= 3) bufferingSince.delete(video);
        if (!automationEnabled() || !pageIsRelevant()) return;
        noLoop();
        loopWrapCheck(video);
        nearEndCheck(video);
      },
      { passive: true }
    );
  }

  function scanVideos() {
    document.querySelectorAll('video').forEach(watchVideo);
  }

  const observer = new MutationObserver(mutations => {
    const visit = (node, action) => {
      if (node.nodeType !== 1) return;
      if (node.tagName === 'VIDEO') action(node);
      else node.querySelectorAll('video').forEach(action);
    };
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) visit(node, video => { watchVideo(video); activeCacheAt = 0; });
      for (const node of mutation.removedNodes) visit(node, video => {
        if (!video.isConnected) { videoRegistry.delete(video); originalLoops.delete(video); if (activeCache === video) activeCache = null; }
      });
    }
  });
  let observing = false;
  function updateObservation() {
    updateAdObservation();
    const wanted = settingsLoaded && SyrinNext.enabledOnSite(settings, platform) && pageIsRelevant();
    if (wanted === observing) return;
    observing = wanted;
    if (wanted) { observer.observe(document.documentElement, { childList: true, subtree: true }); scanVideos(); }
    else { observer.disconnect(); activeCache = null; videoRegistry.clear(); for (const [video, loop] of originalLoops) if (video.isConnected) video.loop = loop; originalLoops.clear(); }
  }
  for (const name of ['scroll', 'resize']) window.addEventListener(name, () => { activeCacheAt = 0; }, { passive: true });

  function urlTick() {
    if (location.href !== currentUrl) {
      if (!pageIsRelevant()) {
        navigationGeneration++;
        lastEntryId = null;
        pendingEntryId = null;
        failedAutoAdvanceKey = null;
      }
      currentUrl = location.href;
      log('url changed', currentUrl);
      activeCacheAt = 0;
      updateObservation();
      if (observing) scanVideos();
      handleClipEntry();
      if (!pageIsRelevant()) notifyClipChange();
    }
  }
  window.addEventListener('popstate', urlTick);
  window.addEventListener('hashchange', urlTick);
  try { window.navigation?.addEventListener?.('navigatesuccess', urlTick); } catch {}

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (observing) scanVideos();
      clearTimeout(tickTimer);
      scheduleTick();
    } else {
      flushSeen();
    }
  });

  window.addEventListener('pageshow', updateObservation);
  updateObservation();

  function rescanTick() {
    if (!settingsLoaded || !SyrinNext.enabledOnSite(settings, platform) || !pageIsRelevant()) return;
    updateAdObservation();
    const cid = currentClipId();
    if (cid !== lastEntryId) {
      if (cid && cid === pendingEntryId) { pendingEntryId = null; handleClipEntry(); }
      else pendingEntryId = cid;
    } else {
      pendingEntryId = null;
    }
    const video = getActiveVideo();
    if (video && window.__anFavPlayback) forceNoLoop(video);
    if (!automationEnabled()) return;
    if (video) {
      forceNoLoop(video);
      introSkipCheck(video);
      durationCheck(video);
      blockCheck();
      loopWrapCheck(video);
      nearEndCheck(video);
      updatePlaybackStatus(video);
      copyrightSkipCheck(video);
    }
  }

  function isCopyrightMuted(video) {
    if (!settings.copyrightMutedSkip) return false;
    try {
      const scope = containerFor(video);
      if (!scope) return false;
      if (isTikTok) {
        const soundEl = scope.querySelector('[data-e2e="video-sound-desc"], [class*="DivMusicText"]');
        if (soundEl && isElementVisibleInViewport(soundEl)) {
          const txt = (soundEl.textContent || '').normalize('NFC').toLowerCase();
          if (txt.includes('not available') || txt.includes('không khả dụng') || txt.includes('copyright') || txt.includes('bản quyền') || txt.includes('sound removed') || txt.includes('đã bị tắt tiếng')) return true;
        }
        const warnBanner = scope.querySelector('[class*="DivMuteIconContainer"], [data-e2e="video-music-mute-notice"]');
        if (warnBanner && isElementVisibleInViewport(warnBanner)) return true;
      } else if (isFacebook) {
        for (const el of scope.querySelectorAll('span[dir="auto"]')) {
          if (el.closest(AD_EXCLUDE_ANCESTOR) || !isElementVisibleInViewport(el)) continue;
          const txt = (el.textContent || '').normalize('NFC').toLowerCase();
          if (txt.includes('âm thanh này không khả dụng') || txt.includes('audio is no longer available') || txt.includes('tắt tiếng do bản quyền') || txt.includes('muted due to copyright')) return true;
        }
      } else if (isInstagram) {
        for (const el of scope.querySelectorAll('span, div[role="button"] span')) {
          if (el.closest(AD_EXCLUDE_ANCESTOR) || !isElementVisibleInViewport(el)) continue;
          const txt = (el.textContent || '').normalize('NFC').toLowerCase();
          if (txt.includes('âm thanh này hiện không khả dụng') || txt.includes('audio unavailable') || txt.includes('song is currently unavailable')) return true;
        }
      }
    } catch {}
    return false;
  }

  let lastCopyrightSkipAt = 0;
  function copyrightSkipCheck(video) {
    if (!settings.copyrightMutedSkip || advancing || window.__anLoopHold || window.__anFavPlayback) return;
    if (Date.now() - lastCopyrightSkipAt < 4000) return;
    if (video && !video.paused && video.currentTime >= 0.8 && isCopyrightMuted(video)) {
      lastCopyrightSkipAt = Date.now();
      goNext(video, 'copyright-audio-skip');
    }
  }

  let playbackSample = null;
  function updatePlaybackStatus(video) {
    if (advancing || actionHolds.size || window.__anLoopHold || window.__anFavPlayback || isTyping() || video.paused || video.ended || isLiveVideo(video)) {
      playbackSample = null;
      if (navigationStatus === 'buffering') navigationStatus = 'ready';
      return;
    }
    const now = Date.now(), source = videoSourceKey(video);
    if (!playbackSample || playbackSample.video !== video || playbackSample.source !== source || Math.abs(video.currentTime - playbackSample.time) > 0.05) {
      playbackSample = { video, source, time: video.currentTime, at: now };
      if (navigationStatus === 'buffering') navigationStatus = 'ready';
    } else if (now - playbackSample.at >= 10000) {
      navigationStatus = 'buffering';
    }
  }
  let tickTimer = 0;
  function scheduleTick() {
    if (snoozeUntil && Date.now() >= snoozeUntil) { snoozeUntil = 0; safePing(); scheduleAdChecks(); }
    let idle = false;
    if (!settingsLoaded || !SyrinNext.enabledOnSite(settings, platform) || !pageIsRelevant()) idle = true;
    else if (document.hidden) {
      const v = getActiveVideo();
      idle = !v || v.paused;
    }
    tickTimer = setTimeout(() => {
      try {
        urlTick();
        const activeNow = settingsLoaded && SyrinNext.enabledOnSite(settings, platform) && pageIsRelevant();
        const vNow = activeNow ? getActiveVideo() : null;
        if (activeNow && (!document.hidden || (vNow && !vNow.paused))) rescanTick();
      } catch {}
      scheduleTick();
    }, idle ? 4000 : 600);
  }
  scheduleTick();

  function teardown() {
    flushSeen();
    observer.disconnect();
    adObserver.disconnect();
    clearTimeout(adMutationTimer);
    clearTimeout(adRetryTimer);
    adTimers.forEach(clearTimeout);
    clearTimeout(tickTimer);
    clearTimeout(seenFlushTimer);
    clearTimeout(seenMarkTimer);
    clearTimeout(seenSkipTimer);
    clearTimeout(marathonTimer);
    clearTimeout(blockTimer);
    clearTimeout(endDelayTimer);
    clearTimeout(badgeTimer);
    clearTimeout(errorSkipTimer);
    clearInterval(typingTimer);
  }
  window.addEventListener('pagehide', teardown);
  window.addEventListener('beforeunload', teardown);

  window.__autoNextApi = {
    getActiveVideo,
    next: () => goNext(getActiveVideo(), 'manual'),
    cancel: () => { navigationGeneration++; clearTimeout(endDelayTimer); endDelayTimer = null; },
    previous: () => {
      navigationGeneration++;
      const before = snapshot();
      pressPrevKey();
      if (previousClip && previousClip !== currentClipUrl()) {
        const fallbackUrl = previousClip;
        setTimeout(() => { if (!advancedFrom(before) && currentClipUrl() !== fallbackUrl) location.assign(fallbackUrl); }, 500);
      }
    },
    status: () => !automationEnabled() && !automationEnabled('ad-skip') ? (Date.now() < snoozeUntil ? 'snoozed' : 'off') : isTyping() ? 'typing' : actionHolds.has('facebook-block') ? 'blocking' : actionHolds.size ? 'held' : window.__anLoopHold ? 'held' : !getActiveVideo() ? 'waiting' : navigationStatus === 'ready' && settings.autoNext === false ? 'ads-only' : navigationStatus,
    context: currentContext,
    onClipChange: listener => { clipSubscribers.add(listener); return () => clipSubscribers.delete(listener); },
    hold: reason => {
      navigationGeneration++;
      actionHolds.add(reason);
      return () => {
        actionHolds.delete(reason);
        if (!actionHolds.size && automationEnabled('ad-skip')) queueAdCheck();
      };
    },
    setLoopHold: (on) => { window.__anLoopHold = !!on; if (on) navigationGeneration++; },
    isTyping,
    visibleArea,
    realClick,
    clipId: currentClipId,
    clipUrl: currentClipUrl,
    author: currentAuthor,
    authorKey
  };

  log('content script ready on', host);
})();
