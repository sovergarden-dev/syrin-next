(() => {
  'use strict';
  const defaults = Object.freeze({
    enabled: true, autoNext: true, facebook: true, instagram: false, x: false, tiktok: false, youtube: false,
    hud: true, backgroundPlay: false, shortcuts: true, skipSeen: false,
    holdFast: true, liteMode: false, durFilter: false, durMin: 0, durMax: 0,
    adSkip: true, introSkip: 0, endOffset: 0, bulkLimit: 100, fileTemplate: '',
    copyrightMutedSkip: false, showSkipBadge: true, debug: false,
    playbackRate: 1, collectDownloads: false, advancedLibrary: false, language: 'auto'
  });
  const settingRanges = Object.freeze({ endOffset: [-10, 10, .5], bulkLimit: [10, 500, 1], durMin: [0, 36000, 1], durMax: [0, 36000, 1], introSkip: [0, 60, 1] });
  const backupLimit = 2_000_000;
  const retainedData = Object.freeze({ importedHistory: 'fbImportedBlockHistory', restoreBackup: 'syrinRestoreRecovery', legacyBackup: 'syrinLegacyBackup' });
  const diagnosticCodes = new Set(['NAVIGATION_FAILED', 'DOWNLOAD_NO_VIDEO', 'DOWNLOAD_SOURCE_UNVERIFIED', 'DOWNLOAD_PERMISSION_REQUIRED', 'DOWNLOAD_FAILED', 'DOWNLOAD_CANCELLED', 'DOWNLOAD_COMPLETE', 'PIP_CAPTURE_PENDING', 'PIP_CAPTURE_UNSUPPORTED', 'PIP_OPEN_FAILED', 'PIP_PLAY_FAILED', 'FACEBOOK_BLOCK_CONFIRMED']);
  const platforms = Object.freeze({
    facebook: { name: 'Facebook Reels', hosts: ['facebook.com', 'www.facebook.com', 'm.facebook.com'], path: /^\/reels?(?:\/|$)/i },
    instagram: { name: 'Instagram Reels', hosts: ['www.instagram.com'], path: /^\/(?:reels?|p)(?:\/|$)/i },
    tiktok: { name: 'TikTok', hosts: ['www.tiktok.com', 'm.tiktok.com'], path: /^\// },
    youtube: { name: 'YouTube Shorts', hosts: ['www.youtube.com', 'm.youtube.com'], path: /^\/shorts(?:\/|$)/i },
    x: { name: 'X Videos', hosts: ['x.com', 'twitter.com'], path: /^\/(?:i\/videos|[^/]+\/status)(?:\/|$)/i }
  });
  const encoder = new TextEncoder();
  const reservedFacebookPaths = new Set(['reel', 'reels', 'watch', 'settings', 'groups', 'events', 'marketplace', 'share', 'sharer.php', 'help', 'home.php', 'login', 'photo', 'photos', 'stories', 'gaming', 'friends', 'notifications', 'messages', 'people']);
  function clipText(value, max) {
    return [...String(value ?? '')].slice(0, max).join('');
  }
  function safeHttpsUrl(raw, base) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    try {
      const url = base ? new URL(raw, base) : new URL(raw);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url : null;
    } catch { return null; }
  }
  function siteOf(raw) {
    const url = safeHttpsUrl(raw);
    return url ? Object.keys(platforms).find(site => platforms[site].hosts.includes(url.hostname)) || null : null;
  }
  function relevant(raw) { const site = siteOf(raw); return !!site && platforms[site].path.test(new URL(raw).pathname); }
  function enabledOnSite(settings, site) { return !!(settings.enabled && site && settings[site] !== false); }
  function enabled(settings, raw) { return enabledOnSite(settings, siteOf(raw)); }
  function typing(doc = document) {
    let element = doc.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    if (!element || element === doc.body) return false;
    const tag = element.tagName?.toLowerCase();
    if (tag === 'textarea' || tag === 'select') return true;
    if (tag === 'input') return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file', 'color'].includes(element.type);
    return !!(element.isContentEditable || element.getAttribute?.('role') === 'textbox');
  }
  function click(element) {
    if (!element?.isConnected || typeof element.click !== 'function') return false;
    const rect = element.getBoundingClientRect();
    const options = { bubbles: true, cancelable: true, composed: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, button: 0 };
    for (const [name, Constructor] of [['pointerdown', globalThis.PointerEvent], ['mousedown', globalThis.MouseEvent], ['pointerup', globalThis.PointerEvent], ['mouseup', globalThis.MouseEvent]]) {
      if (Constructor) element.dispatchEvent(new Constructor(name, options));
    }
    element.click();
    return true;
  }
  function language(settings = {}) { return ['en', 'vi'].includes(settings.language) ? settings.language : (globalThis.navigator?.language || 'en').startsWith('vi') ? 'vi' : 'en'; }
  function text(settings, vi, en) { return language(settings) === 'vi' ? vi : en; }
  function facebookProfile(raw) {
    const url = safeHttpsUrl(raw, 'https://www.facebook.com');
    if (!url || !/^(www\.|m\.)?facebook\.com$/.test(url.hostname)) return null;
    if (url.pathname === '/profile.php') {
      const id = url.searchParams.get('id');
      return /^\d+$/.test(id || '') ? { key: `id:${id}`, url: `https://www.facebook.com/profile.php?id=${id}` } : null;
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length === 3 && parts[0].toLowerCase() === 'people' && /^\d+$/.test(parts[2])) {
      return { key: `id:${parts[2]}`, url: `https://www.facebook.com/profile.php?id=${parts[2]}` };
    }
    const isProfilePath = parts.length === 1 || (parts.length >= 2 && parts[1].toLowerCase() === 'reels');
    if (!isProfilePath || reservedFacebookPaths.has(parts[0].toLowerCase()) || !/^[a-z0-9._-]+$/i.test(parts[0]) || /^\.+$/.test(parts[0])) return null;
    if (/^\d+$/.test(parts[0])) return { key: `id:${parts[0]}`, url: `https://www.facebook.com/profile.php?id=${parts[0]}` };
    return { key: parts[0].toLowerCase(), url: `https://www.facebook.com/${parts[0]}` };
  }
  function cleanPage(raw) {
    const url = safeHttpsUrl(raw);
    if (!url || !siteOf(url.href)) return null;
    const profileId = url.pathname === '/profile.php' ? url.searchParams.get('id') : null;
    url.search = '';
    if (/^\d+$/.test(profileId || '')) url.searchParams.set('id', profileId);
    url.hash = '';
    return url.href;
  }
  function normalizePageUrl(raw) {
    const cleaned = cleanPage(raw);
    if (!cleaned) return null;
    const url = new URL(cleaned);
    if (url.hostname === 'facebook.com') url.hostname = 'www.facebook.com';
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.href;
  }
  function bytes(key, value) { return encoder.encode(key + JSON.stringify(value)).length; }
  function serialize() {
    let pending = Promise.resolve();
    return task => { const result = pending.then(task, task); pending = result.catch(() => {}); return result; };
  }
  function diagnosticEvent(event) {
    if (!event || !Number.isFinite(event.t) || event.t < 0 || event.t > 8.64e15) return null;
    if (!diagnosticCodes.has(event.code)) return ['nav', 'dl', 'block', 'warn'].includes(event.k) && Object.hasOwn(platforms, event.site) ? { t: event.t, k: event.k, site: event.site } : null;
    if (!Object.hasOwn(platforms, event.platform)) return null;
    const state = {}, input = event.state || {};
    for (const key of ['paused', 'enabled', 'autoNext', 'adSkip', 'backgroundPlay', 'liteMode', 'online']) if (typeof input[key] === 'boolean') state[key] = input[key];
    if (Number.isInteger(input.readyState) && input.readyState >= 0 && input.readyState <= 4) state.readyState = input.readyState;
    if (['ready', 'advancing', 'navigation-failed', 'buffering', 'waiting', 'held', 'blocking', 'off', 'snoozed', 'typing', 'ads-only'].includes(input.status)) state.status = input.status;
    return { t: event.t, code: event.code, platform: event.platform, state };
  }
  function report(code, state = {}) {
    try { return chrome.runtime.sendMessage({ type: 'SN_DIAGNOSTIC_RECORD', event: { code, platform: siteOf(globalThis.location?.href), state } }).catch(() => {}); }
    catch { return Promise.resolve(); }
  }
  const origins = site => (platforms[site]?.hosts || []).map(host => `https://${host}/*`);
  const scripts = ['shared.js', 'ui.js', 'content.js', 'facebook.js', 'media.js', 'features.js'];
  globalThis.SyrinNext = Object.freeze({ defaults, settingRanges, backupLimit, retainedData, diagnosticEvent, report, platforms, clipText, siteOf, relevant, enabled, enabledOnSite, typing, click, language, text, facebookProfile, cleanPage, normalizePageUrl, bytes, serialize, origins, scripts });
})();
