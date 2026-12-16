(() => {
  'use strict';
  const urlValue = value => typeof value === 'string' ? value : value?.url_list?.[0] || value?.urlList?.[0] || '';
  const validUrl = value => typeof value === 'string' && value.startsWith('https:') ? value : '';

  const matchesId = (candidate, id) => candidate === id || (typeof candidate === 'number' && String(candidate) === id);

  function objectSource(object, site) {
    if (site === 'facebook') {
      const delivery = object.videoDeliveryLegacyFields || object;
      const legacy = validUrl(delivery.browser_native_hd_url || delivery.browser_native_sd_url || delivery.playable_url_quality_hd || delivery.playable_url);
      if (legacy) return legacy;
      const list = object.progressive_urls || object.videoDeliveryResponseResult?.progressive_urls || object.videoDeliveryResponseFragment?.videoDeliveryResponseResult?.progressive_urls;
      const progressive = Array.isArray(list) ? list.filter(item => !item?.failure_reason && validUrl(item?.progressive_url)) : [];
      return validUrl((progressive.find(item => item.metadata?.quality === 'HD') || progressive[0])?.progressive_url);
    }
    if (site === 'tiktok') return validUrl(urlValue(object.video?.downloadAddr || object.video?.playAddr || object.downloadAddr || object.playAddr));
    return '';
  }

  function associatedSource(value, id, site, key = '', depth = 0) {
    if (!value || typeof value !== 'object' || depth > 80) return '';
    const ids = [value.id, value.video_id, value.aweme_id].filter(item => item != null);
    const matches = ids.length ? ids.some(candidate => matchesId(candidate, id)) : key === id;
    if (!Array.isArray(value) && matches) {
      const result = objectSource(value, site) || (matchesId(value.video?.id, id) || matchesId(value.video?.video_id, id) ? objectSource(value.video, site) : '');
      if (result) return result;
    }
    for (const [childKey, child] of Object.entries(value)) {
      if (child && typeof child === 'object') {
        const result = associatedSource(child, id, site, childKey, depth + 1);
        if (result) return result;
      }
    }
    return '';
  }

  function playerResponse(text) {
    const marker = text.indexOf('ytInitialPlayerResponse');
    if (marker < 0) return null;
    const start = text.indexOf('{', marker);
    let depth = 0, quoted = false, escaped = false;
    for (let index = start; index >= 0 && index < text.length; index++) {
      const char = text[index];
      if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; }
      else if (char === '"') quoted = true;
      else if (char === '{') depth++;
      else if (char === '}' && --depth === 0) { try { return JSON.parse(text.slice(start, index + 1)); } catch { return null; } }
    }
    return null;
  }

  function resolve(context) {
    if (!context?.video) return null;
    const direct = context.video.currentSrc || context.video.src || '';
    if (direct.startsWith('https:')) return { url: direct };
    if (!context.id) return null;
    const site = SyrinNext.siteOf(context.url);
    const id = context.id.slice(context.id.indexOf(':') + 1);
    for (const script of document.querySelectorAll('script')) {
      const text = script.textContent || '';
      if (!text.includes(id)) continue;
      if (site === 'youtube') {
        const response = playerResponse(text);
        if (response?.videoDetails?.videoId !== id) continue;
        const formats = (response.streamingData?.formats || []).filter(format => format.url?.startsWith('https:') && format.mimeType?.startsWith('video/mp4')).sort((a, b) => (b.width || 0) - (a.width || 0));
        if (formats[0]) return { url: formats[0].url };
      } else {
        let data;
        try { data = JSON.parse(text); } catch { continue; }
        const url = associatedSource(data, id, site);
        if (url) return { url };
      }
    }
    return null;
  }

  let cache = null;
  function source(context, refresh = false) {
    const key = context?.id + ':' + (context?.video?.currentSrc || context?.video?.src || '');
    if (!refresh && cache?.key === key && Date.now() - cache.at < (cache.result ? 60000 : 5000)) return cache.result;
    const result = resolve(context);
    cache = { key, result, at: Date.now() };
    return result;
  }

  function create({ context, filename, notify, completed = () => {} }) {
    const terminal = new Set();
    const finishTerminal = (id, state, job) => {
      if (!['complete', 'failed', 'cancelled'].includes(state) || terminal.has(id)) return false;
      terminal.add(id);
      if (terminal.size > 100) terminal.delete(terminal.values().next().value);
      if (state === 'complete') completed(job.clipId);
      notify(state, job);
      return true;
    };
    async function download(item = null) {
      const current = item || context();
      if (!current) { notify('no-video'); return { ok: false, error: 'no-video' }; }
      const resolved = item ? (validUrl(item.url) ? { url: item.url } : null) : source(current, true);
      if (!resolved?.url) { notify('source-unverified'); return { ok: false, error: 'source-unverified' }; }
      const job = Object.freeze({
        clipId: current.id || current.key || current.page || '',
        page: current.page || current.url,
        platform: current.platform || SyrinNext.siteOf(current.url),
        title: current.title || '', author: current.author || '', ts: Date.now(), url: resolved.url
      });
      notify('starting', job);
      let result;
      try {
        result = await chrome.runtime.sendMessage({ type: 'AUTONEXT_DOWNLOAD', url: job.url, filename: filename(job), clipId: job.clipId, title: job.title, page: job.page });
      } catch { result = { ok: false, error: 'context-unavailable' }; }
      if (!result?.ok || typeof result.id !== 'number') {
        notify(result?.error === 'permission-required' ? 'permission-required' : 'failed', job);
        return { ok: false, error: result?.error || 'start-failed' };
      }
      const nextJob = { ...job, id: result.id };
      if (['complete', 'failed', 'cancelled'].includes(result.state)) {
        finishTerminal(result.id, result.state, { ...nextJob, state: result.state });
        return { ok: true, id: result.id, state: result.state };
      }
      if (!terminal.has(result.id)) notify('started', nextJob);
      return { ok: true, id: result.id, state: 'in-progress' };
    }
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (sender?.id && sender.id !== chrome.runtime.id) return false;
      if (message?.type !== 'SN_DOWNLOAD_STATUS' || !message.job) return false;
      const job = message.job;
      finishTerminal(job.id, job.state, job);
      return false;
    });
    return { download, source };
  }
  globalThis.SyrinMedia = Object.freeze({ source, create });
})();
