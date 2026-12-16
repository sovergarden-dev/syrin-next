export function installObserver(binding, observeSponsored = false) {
  const api = window.__autoNextApi;
  if (!api) throw new Error('Extension core is unavailable');
  window.__syrinWatchProbe?.stop();
  const account = document.cookie.match(/(?:^|;\s*)c_user=(\d+)/)?.[1];
  if (!account) throw new Error('Secondary Facebook login is required');
  const started = performance.now(), clips = new Map(), streams = new Map(), abort = new AbortController();
  let sequence = 0, timer, lastClip = null, audio = null, adContainer = null;
  const observedAds = new Set();
  const identity = (map, key) => key ? (map.has(key) || map.set(key, map.size + 1), map.get(key)) : null;
  const emit = (type, data = {}) => globalThis[binding](JSON.stringify({ sequence: ++sequence, type, ms: Math.round(performance.now() - started), ...data }));
  const inspectSponsored = () => {
    if (!adContainer) return;
    for (const element of adContainer.querySelectorAll('a,span')) {
      const label = element.textContent.trim().toLowerCase(), box = element.getBoundingClientRect();
      if (element.children.length || !['sponsored', 'được tài trợ', 'advertisement', 'quảng cáo'].includes(label) || box.width <= 0 || box.height <= 0 || element.closest('[data-ad-preview="message"],[data-testid*="caption"],[role="comment"]')) continue;
      const adLink = /facebook\.com\/(?:ads\/|adpreferences)/i.test(element.closest('a')?.href || '');
      const clip = identity(clips, api.clipId()), key = clip + ':' + label + ':' + adLink;
      if (observedAds.has(key)) continue;
      observedAds.add(key);
      emit('native-sponsored-label', { clip, label, adLink, box: { x: box.left + scrollX, y: box.top + scrollY, width: box.width, height: box.height } });
    }
  };
  const adObserver = new MutationObserver(inspectSponsored);
  const bindSponsored = () => {
    if (!observeSponsored) return;
    const container = api.context()?.container;
    if (container !== adContainer) { adObserver.disconnect(); adContainer = container; if (container) adObserver.observe(container, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'] }); }
    inspectSponsored();
  };
  const sample = () => {
    bindSponsored();
    const video = api.getActiveVideo(), quality = video?.getVideoPlaybackQuality?.();
    const pip = window.documentPictureInPicture?.window?.document.querySelector('video');
    let audioRms = null;
    if (audio?.context.state === 'running') { audio.analyser.getFloatTimeDomainData(audio.data); audioRms = Math.sqrt(audio.data.reduce((sum, value) => sum + value * value, 0) / audio.data.length); }
    const row = { clip: identity(clips, api.clipId()), status: api.status(), pageVisibility: document.visibilityState,
      time: video?.currentTime ?? null, duration: Number.isFinite(video?.duration) ? video.duration : null,
      paused: video?.paused ?? null, ended: video?.ended ?? null, muted: video?.muted ?? null, volume: video?.volume ?? null,
      readyState: video?.readyState ?? null, width: video?.videoWidth ?? 0, frames: quality?.totalVideoFrames ?? null, droppedFrames: quality?.droppedVideoFrames ?? null,
      pip: !!pip, pipWidth: pip?.videoWidth ?? 0, pipTime: pip?.currentTime ?? null, pipStream: identity(streams, pip?.srcObject?.id),
      pipLive: !!pip?.srcObject?.getVideoTracks().some(track => track.readyState === 'live'), nativePip: !!document.pictureInPictureElement,
      audioRms, audioContext: audio?.context.state || null, audioSameClip: audio ? audio.clip === api.clipId() && audio.video === video : null,
      audioTrackLive: audio ? audio.stream.getAudioTracks().some(track => track.readyState === 'live') : null,
      accountChanged: document.cookie.match(/(?:^|;\s*)c_user=(\d+)/)?.[1] !== account };
    emit('sample', row);
    if (lastClip !== row.clip) { emit('clip', row); lastClip = row.clip; }
    return row;
  };
  for (const type of ['ended', 'waiting', 'stalled', 'playing', 'pause', 'error']) document.addEventListener(type, event => {
    if (event.target === api.getActiveVideo()) emit(type, { clip: identity(clips, api.clipId()), time: event.target.currentTime, mediaError: event.target.error?.code ?? null });
  }, { capture: true, signal: abort.signal });
  for (const type of ['freeze', 'resume', 'visibilitychange']) document.addEventListener(type, () => emit(type), { capture: true, signal: abort.signal });
  window.addEventListener('pagehide', () => emit('pagehide'), { signal: abort.signal });
  const badges = new Set(), observers = [];
  const badge = node => {
    if (node.nodeType !== 1 || !node.matches('[data-syrin-badge], .an-skip-badge') || badges.has(node)) return;
    badges.add(node);
    const inspect = () => {
      const target = node.shadowRoot?.querySelector('[role="status"], .an-skip-badge') || node;
      if (node.hidden || target.hidden || node.style.opacity === '0' || target.style.opacity === '0') return;
      const text = (target.textContent || '').trim();
      if (!text) return;
      const reason = /quảng cáo|được tài trợ|sponsored/i.test(text) ? 'ad' : 'other';
      const container = api.context()?.container;
      const labels = container ? [...container.querySelectorAll('a,span')].filter(element => !element.children.length && ['sponsored', 'được tài trợ', 'advertisement', 'quảng cáo'].includes(element.textContent.trim().toLowerCase()) && element.getBoundingClientRect().width > 0).slice(0, 8).map(element => ({ text: element.textContent.trim().toLowerCase(), caption: !!element.closest('[data-ad-preview="message"],[data-testid*="caption"],[role="comment"]'), adLink: /facebook\.com\/(?:ads\/|adpreferences)/i.test(element.closest('a')?.href || '') })) : [];
      emit('skip-badge', { reason, clip: identity(clips, api.clipId()), labels });
    };
    const observer = new MutationObserver(inspect);
    observer.observe(node.shadowRoot || node, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
    if (node.shadowRoot) observer.observe(node, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
    observers.push(observer); inspect();
  };
  const rootObserver = new MutationObserver(rows => { for (const row of rows) for (const node of row.addedNodes) badge(node); });
  rootObserver.observe(document.documentElement, { childList: true });
  document.querySelectorAll('[data-syrin-badge], .an-skip-badge').forEach(badge);
  const unsubscribe = api.onClipChange(sample);
  timer = setInterval(sample, 5000);
  const stopAudio = () => { if (!audio) return; audio.stream.getTracks().forEach(track => track.stop()); audio.context.close().catch(() => {}); audio = null; };
  const startAudio = async () => {
    stopAudio();
    const video = api.getActiveVideo();
    const stream = typeof video.srcObject?.clone === 'function' ? video.srcObject.clone() : video.captureStream();
    const context = new AudioContext(), analyser = context.createAnalyser(), silent = context.createGain();
    analyser.fftSize = 2048; silent.gain.value = 0;
    context.createMediaStreamSource(stream).connect(analyser); analyser.connect(silent); silent.connect(context.destination);
    audio = { video, clip: api.clipId(), stream, context, analyser, data: new Float32Array(analyser.fftSize) };
    video.muted = false; video.volume = 0.15; await context.resume(); sample();
    return { context: context.state, audioTracks: stream.getAudioTracks().length };
  };
  window.__syrinWatchProbe = { sample, startAudio, stopAudio, stop() { stopAudio(); clearInterval(timer); abort.abort(); unsubscribe(); rootObserver.disconnect(); adObserver.disconnect(); observers.forEach(observer => observer.disconnect()); delete window.__syrinWatchProbe; } };
  sample();
  return { installed: true };
}
