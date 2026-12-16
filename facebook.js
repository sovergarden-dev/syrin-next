(() => {
  'use strict';
  if (globalThis.SyrinFacebook) return;
  const normalize = value => String(value || '').normalize('NFC').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  const visible = element => {
    if (!element?.isConnected) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity) !== 0;
  };
  const identity = raw => SyrinNext.facebookProfile(raw);
  const CONFIRM_LABELS = [/^(block|chặn|confirm|xác nhận)$/];
  const PROFILE_OPTIONS_PRIMARY = [
    /^xem thêm lựa chọn trong phần cài đặt trang cá nhân$/,
    /^(?:see more options in )?profile settings$/,
    /^(?:more profile options|actions for this (?:profile|page)|tùy chọn trang cá nhân|cài đặt trang cá nhân)$/
  ];
  const PROFILE_OPTIONS_FALLBACK = [/^(?:see options|more options|more|xem tùy chọn|xem thêm|lựa chọn khác)$/];
  const BLOCK_EXCLUDE = /\b(?:messages?|calls?|stories|reels?|tin nhắn|cuộc gọi)\b/;
  const PROOF_ROOTS = '[role="dialog"], [role="alert"], [role="status"]';
  const PROOF_CHILDREN = 'span, p, h1, h2, div';

  function visibleText(root) {
    const parts = [];
    const walk = node => {
      if (node.nodeType === 3) {
        if ((node.nodeValue || '').trim()) parts.push(node.nodeValue);
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'SVG' || tag === 'SCRIPT' || tag === 'STYLE') return;
      if (node.hidden || node.getAttribute('aria-hidden') === 'true') return;
      const cls = typeof node.className === 'string' ? node.className : '';
      if (/(?:^|\s)(?:sr-only|visually-hidden|screen-reader)(?:\s|$)/i.test(cls)) return;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0 || style.fontSize === '0px') return;
      const rect = node.getBoundingClientRect();
      if (rect.width <= 1 && rect.height <= 1 && (style.overflow === 'hidden' || style.position === 'absolute' || style.clip === 'rect(0px, 0px, 0px, 0px)')) return;
      for (const child of node.childNodes) walk(child);
    };
    walk(root);
    return parts.join(' ').replace(/\s+/g, ' ').replace(/\s*(?:verified account|tài khoản đã xác minh|đã xác minh)\s*$/i, '').trim();
  }

  function target(context) {
    if (!context?.container || !context.id) return null;
    const candidates = new Map();
    for (const anchor of context.container.querySelectorAll('a[href]')) {
      if (anchor.closest('[role="comment"], [data-ad-preview="message"], [data-testid*="caption"]')) continue;
      const id = identity(anchor.href);
      if (!id || !visible(anchor)) continue;
      const textName = visibleText(anchor);
      const name = textName || (anchor.getAttribute('aria-label') || '').trim();
      if (!name) continue;
      const prev = candidates.get(id.key);
      if (!prev || (!prev.fromText && !!textName)) candidates.set(id.key, { ...id, name, clipId: context.id, fromText: !!textName });
    }
    if (candidates.size !== 1) return null;
    const { fromText: _fromText, ...result } = [...candidates.values()][0];
    if (context.author && context.author.replace(/^fb:/, '').toLowerCase() !== result.key) return null;
    return result;
  }

  function viewer() { return document.cookie.match(/(?:^|;\s*)c_user=(\d+)/)?.[1] || null; }

  function waitFor(find, signal, timeout = 5000) {
    return new Promise((resolve, reject) => {
      let observer, timer;
      const cleanup = () => { observer?.disconnect(); clearTimeout(timer); signal?.removeEventListener('abort', abort); };
      const abort = () => { cleanup(); reject(new Error('cancelled')); };
      const check = () => { const value = find(); if (value) { cleanup(); resolve(value); return true; } return false; };
      if (signal?.aborted) return abort();
      if (check()) return;
      observer = new MutationObserver(check);
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
      timer = setTimeout(() => { cleanup(); reject(new Error('unverified')); }, timeout);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }

  function button(root, labels, { exclude = null, excludeClosest = null } = {}) {
    return [...root.querySelectorAll('button, [role="button"], [role="menuitem"]')].find(element => {
      if (!visible(element) || (excludeClosest && element.closest(excludeClosest))) return false;
      const label = normalize(element.getAttribute('aria-label') || element.textContent);
      return labels.some(pattern => pattern.test(label)) && (!exclude || !exclude.test(label));
    });
  }

  function findProfileOptions() {
    const scope = document.querySelector('main, [role="main"]') || document;
    return button(scope, PROFILE_OPTIONS_PRIMARY) || button(scope, PROFILE_OPTIONS_FALLBACK, { excludeClosest: 'article, [role="article"]' });
  }

  function matchesTarget(root, author, profile = null) {
    const keys = new Set([author?.key, profile?.key].filter(Boolean));
    const links = [...root.querySelectorAll('a[href]')].map(anchor => identity(anchor.href)).filter(Boolean);
    if (links.length) return links.some(link => keys.has(link.key));
    const name = normalize(author.name);
    return [...root.querySelectorAll('span, h1, h2, h3, p, div')].some(element => {
      if (element.childElementCount && !/^H[1-3]$/.test(element.tagName)) return false;
      const value = normalize(element.textContent).replace(/[?.!]+$/, '');
      return value === name || value === `chặn ${name}` || value === `block ${name}`;
    });
  }

  function snapshotProofNodes() {
    const previous = new Map();
    for (const root of document.querySelectorAll(PROOF_ROOTS)) {
      for (const element of [root, ...root.querySelectorAll(PROOF_CHILDREN)]) previous.set(element, normalize(element.textContent).replace(/[.!]+$/, ''));
    }
    return previous;
  }

  function proof(author, previous) {
    const name = normalize(author.name);
    const prefixes = [`bạn đã chặn ${name}`, `đã chặn ${name}`, `you blocked ${name}`, `you've blocked ${name}`, `you have blocked ${name}`];
    const matchesPhrase = message => prefixes.some(prefix => message === prefix || message.startsWith(prefix + '.') || message.startsWith(prefix + '!') || message.startsWith(prefix + ' thành công')) || message === `${name} has been blocked` || message.startsWith(`${name} has been blocked.`);
    for (const root of document.querySelectorAll(PROOF_ROOTS)) {
      if (!visible(root)) continue;
      for (const element of [root, ...root.querySelectorAll(PROOF_CHILDREN)]) {
        const message = normalize(element.textContent).replace(/[.!]+$/, '');
        if (matchesPhrase(message) && previous.get(element) !== message) return root;
      }
    }
    return null;
  }

  function waitForApproval(dialog, signal, submit) {
    return new Promise((resolve, reject) => {
      let observer, timer;
      const cleanup = () => {
        observer?.disconnect();
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        dialog.removeEventListener('click', onAction, true);
        dialog.removeEventListener('keydown', onAction, true);
      };
      const finish = error => { cleanup(); error ? reject(error) : resolve(); };
      const abort = () => finish(new Error('cancelled'));
      const onAction = event => {
        if (event.type === 'keydown') {
          if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
          if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
        }
        const raw = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
        const control = raw?.closest?.('button, [role="button"], [role="menuitem"]');
        if (!control || !dialog.contains(control) || !visible(control)) return;
        const label = normalize(control.getAttribute('aria-label') || control.textContent);
        if (!CONFIRM_LABELS.some(pattern => pattern.test(label))) return;
        try { submit(); finish(); }
        catch (error) { event.preventDefault(); event.stopImmediatePropagation(); finish(error); }
      };
      if (signal.aborted) return abort();
      dialog.addEventListener('click', onAction, true);
      dialog.addEventListener('keydown', onAction, true);
      signal.addEventListener('abort', abort, { once: true });
      observer = new MutationObserver(() => { if (!visible(dialog)) finish(new Error('cancelled')); });
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
      timer = setTimeout(() => finish(new Error('confirmation-expired')), 120000);
    });
  }

  let profileOperation = null;
  async function blockProfile({ operationId, target: author, account, profileUrl }) {
    if (profileOperation) return { ok: false, error: 'busy', submitted: false };
    const operation = { id: operationId, controller: new AbortController(), submitted: false };
    profileOperation = operation;
    const signal = operation.controller.signal;
    const profile = identity(profileUrl);
    const assertCurrent = () => {
      if (signal.aborted) throw new Error('cancelled');
      if (!account || viewer() !== account || !profile || identity(location.href)?.key !== profile.key) throw new Error('target-changed');
    };
    try {
      assertCurrent();
      const options = await waitFor(findProfileOptions, signal, 15000);
      assertCurrent();
      const previousMenus = new Map([...document.querySelectorAll('[role="menu"]')].map(element => [element, visible(element)]));
      SyrinNext.click(options);
      const menu = await waitFor(() => [...document.querySelectorAll('[role="menu"]')].find(element => visible(element) && !previousMenus.get(element)), signal, 8000);
      assertCurrent();
      const blockItem = button(menu, [/^(block|chặn)(?:\s|$)/], { exclude: BLOCK_EXCLUDE });
      if (!blockItem) throw new Error('block-unavailable');
      SyrinNext.click(blockItem);
      const dialog = await waitFor(() => [...document.querySelectorAll('[role="dialog"]')].find(element => visible(element) && matchesTarget(element, author, profile)), signal, 15000);
      assertCurrent();
      const confirmation = button(dialog, CONFIRM_LABELS);
      if (!confirmation) throw new Error('confirmation-unavailable');
      const previous = snapshotProofNodes();
      await waitForApproval(dialog, signal, () => { assertCurrent(); operation.submitted = true; });
      await waitFor(() => proof(author, previous), signal, 15000);
      if (viewer() !== account) throw new Error('target-changed');
      return { ok: true, submitted: true };
    } catch (error) {
      return { ok: false, error: operation.submitted && error.message === 'cancelled' ? 'unverified' : error.message || 'unverified', submitted: operation.submitted };
    } finally { profileOperation = null; }
  }

  function cancelProfile(operationId) {
    if (profileOperation?.id !== operationId) return { submitted: null };
    const submitted = profileOperation.submitted;
    profileOperation.controller.abort();
    return { submitted };
  }

  function create({ api, notify = () => {} }) {
    let operation = null;
    async function block() {
      if (operation) return { ok: false, error: 'busy' };
      const context = api.context();
      const author = target(context);
      if (!author) { notify('ambiguous-target'); return { ok: false, error: 'ambiguous-target' }; }
      const account = viewer();
      if (!account) { notify('account-unavailable', author); return { ok: false, error: 'account-unavailable' }; }
      const operationId = crypto.randomUUID();
      const controller = new AbortController();
      const signal = controller.signal;
      const current = () => !signal.aborted && api.clipId() === author.clipId && context.video.isConnected && api.getActiveVideo() === context.video && viewer() === account;
      operation = { controller, current };
      const release = api.hold('facebook-block');
      const wasPaused = context.video.paused;
      const assertCurrent = () => { if (!current()) throw new Error(signal.aborted ? 'cancelled' : 'target-changed'); };
      let confirmed = false;
      const abort = () => { chrome.runtime.sendMessage({ type: 'SN_FB_CANCEL_BLOCK', operationId }).catch(() => {}); };
      signal.addEventListener('abort', abort, { once: true });
      try {
        if (!wasPaused) context.video.pause();
        assertCurrent();
        notify('working', author);
        const result = await chrome.runtime.sendMessage({ type: 'SN_FB_BLOCK_PROFILE', operationId, target: author, account });
        if (!result?.ok) throw new Error(result?.error || 'unverified');
        confirmed = true;
        notify(result.historySaved === false ? 'history-unavailable' : 'blocked', author);
        return { ok: true, target: author };
      } catch (error) {
        const reason = error.message || 'unverified';
        notify(reason, author);
        return { ok: false, error: reason, target: author };
      } finally {
        operation = null;
        signal.removeEventListener('abort', abort);
        release();
        if (!confirmed && !wasPaused && context.video.isConnected && api.clipId() === author.clipId) context.video.play().catch(() => {});
      }
    }
    return { block, cancel: () => operation?.controller.abort(), checkContext: () => { if (operation && !operation.current()) operation.controller.abort(); }, get busy() { return !!operation; } };
  }

  globalThis.SyrinFacebook = Object.freeze({ identity, target, create, blockProfile, cancelProfile });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return false;
    if (message?.type === 'SN_FB_PROFILE_RUN') {
      blockProfile(message.request).then(respond, () => respond({ ok: false, error: 'unverified' }));
      return true;
    }
    if (message?.type === 'SN_FB_PROFILE_CANCEL') { respond(cancelProfile(message.operationId)); return false; }
    return false;
  });
  // Top-level profile pages signal readiness so background.js can resolve owned native-block tabs.
  if (window.top === window && identity(location.href)) chrome.runtime.sendMessage({ type: 'SN_FB_PROFILE_READY' }).catch(() => {});
})();
