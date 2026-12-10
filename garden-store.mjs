import { createGarden, normalizeGarden, resolveEnvironment, advanceGarden, performAction } from './garden-model.mjs';

const STORAGE_KEYS = { state: 'xuanwu-garden-v1', prefs: 'xuanwu-garden-v1-preferences' };

function defaultPrefs() {
  return {
    mode: 'demo', demo: { temp: 24, humi: 62, light: 70 }, reverseLight: true, activePlot: 0,
    petMinimized: false, petPanel: false, petPosition: null,
    syncCode: '', syncUrl: '',
  };
}

function applyPrefs(prefs, patch) {
  if (!patch || typeof patch !== 'object') return;
  if (['demo', 'device'].includes(patch.mode)) prefs.mode = patch.mode;
  if (typeof patch.reverseLight === 'boolean') prefs.reverseLight = patch.reverseLight;
  if (Number.isInteger(patch.activePlot) && patch.activePlot >= 0 && patch.activePlot < 3) {
    prefs.activePlot = patch.activePlot;
  }
  for (const name of ['petMinimized', 'petPanel']) {
    if (typeof patch[name] === 'boolean') prefs[name] = patch[name];
  }
  if (patch.petPosition === null) prefs.petPosition = null;
  else if (Number.isFinite(patch.petPosition?.x) && Number.isFinite(patch.petPosition?.y)) {
    prefs.petPosition = { x: patch.petPosition.x, y: patch.petPosition.y };
  }
  for (const name of ['syncCode', 'syncUrl']) {
    if (typeof patch[name] === 'string') prefs[name] = patch[name].slice(0, 200);
  }
  for (const [name, min, max] of [['temp', -10, 45], ['humi', 0, 100], ['light', 0, 100]]) {
    const value = patch.demo?.[name];
    if (Number.isFinite(value)) prefs.demo[name] = Math.min(max, Math.max(min, value));
  }
}

function decode(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

function nextRevision(raw) {
  const current = decode(raw)?.revision;
  return Number.isSafeInteger(current) && current >= 0 && current < Number.MAX_SAFE_INTEGER ? current + 1 : 1;
}

function startsNewSession(link) {
  return link === 'offline' || link === 'connecting' || !link;
}

export function createGardenStore() {
  let state = createGarden(Date.now());
  let prefs = defaultPrefs();
  let sample = null;
  let storageAvailable = true;
  let lastSaved = 0;
  const saved = { state: null, prefs: null };
  const dirty = { state: false, prefs: false };
  const remote = { enabled: false, status: 'off', lastSync: 0, pending: false, timer: 0 };
  let remoteBooted = false;
  const listeners = new Set();

  function readStorage() {
    try {
      return { state: localStorage.getItem(STORAGE_KEYS.state), prefs: localStorage.getItem(STORAGE_KEYS.prefs) };
    } catch {
      storageAvailable = false;
      return null;
    }
  }

  function syncStorage(now) {
    const latest = readStorage();
    if (!latest) return false;
    const stateChanged = latest.state !== saved.state;
    const prefsChanged = latest.prefs !== saved.prefs;
    if (stateChanged) {
      saved.state = latest.state;
      state = normalizeGarden(decode(saved.state), now);
      dirty.state = false;
      lastSaved = now;
    }
    if (prefsChanged) {
      saved.prefs = latest.prefs;
      prefs = defaultPrefs();
      applyPrefs(prefs, decode(saved.prefs));
      dirty.prefs = false;
    }
    return stateChanged || prefsChanged;
  }

  function save(now, force = false) {
    if ((!dirty.state && !dirty.prefs) || (!force && now - lastSaved < 5000)) return true;
    const latest = readStorage();
    if (!latest) return true;
    // A stale tab may refresh its copy, but it must not write its old snapshot.
    if (latest.state !== saved.state || latest.prefs !== saved.prefs) return false;
    let savedState = false;
    try {
      for (const [name, value] of Object.entries({ state, prefs })) {
        if (!dirty[name]) continue;
        const raw = JSON.stringify({ ...value, revision: nextRevision(saved[name]) });
        localStorage.setItem(STORAGE_KEYS[name], raw);
        saved[name] = raw;
        dirty[name] = false;
        if (name === 'state') savedState = true;
      }
      lastSaved = now;
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
    if (savedState) schedulePush();
    return true;
  }

  function remoteConfigured() {
    return Boolean(String(prefs.syncCode || '').trim() && String(prefs.syncUrl || '').trim());
  }

  function remoteApiUrl() {
    if (!remoteConfigured()) return null;
    const base = String(prefs.syncUrl).trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(base);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    } catch { return null; }
    return `${base}/api/save?code=${encodeURIComponent(String(prefs.syncCode).trim())}`;
  }

  function currentRevision() {
    const current = decode(saved.state)?.revision;
    return Number.isSafeInteger(current) && current >= 0 ? current : 0;
  }

  function setRemoteStatus(status) {
    remote.status = status;
    remote.enabled = remoteConfigured();
    emit({ kind: 'sync' });
  }

  function adoptRemote(remoteState, revision) {
    const now = Date.now();
    const next = normalizeGarden(remoteState, now);
    state = next;
    const raw = JSON.stringify({ ...next, revision });
    try {
      localStorage.setItem(STORAGE_KEYS.state, raw);
      saved.state = raw;
      dirty.state = false;
      lastSaved = now;
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }

  async function pushRemote(force = false) {
    const target = remoteApiUrl();
    if (!target) return false;
    if (!force && !remoteBooted) return true;
    if (remote.pending) {
      if (!force) schedulePush();
      return true;
    }
    remote.pending = true;
    setRemoteStatus('syncing');
    try {
      const payload = { revision: currentRevision(), state };
      const res = await fetch(target, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: force,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => ({}));
      if (Number.isSafeInteger(data.revision) && data.revision > currentRevision()) {
        await pullRemote();
        return true;
      }
      remote.lastSync = Date.now();
      setRemoteStatus('synced');
      return true;
    } catch {
      setRemoteStatus('error');
      return false;
    } finally {
      remote.pending = false;
    }
  }

  async function pullRemote() {
    const target = remoteApiUrl();
    if (!target) return;
    setRemoteStatus('syncing');
    try {
      const res = await fetch(target, { method: 'GET' });
      if (res.status === 404) { await pushRemote(true); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || data.exists !== true || typeof data.state !== 'object' || data.state === null) {
        remote.lastSync = Date.now();
        setRemoteStatus('synced');
        return;
      }
      if (!Number.isSafeInteger(data.revision) || data.revision < 0) throw new Error('bad revision');
      const local = currentRevision();
      if (data.revision > local) {
        adoptRemote(data.state, data.revision);
        remote.lastSync = Date.now();
        setRemoteStatus('pulled');
      } else if (local > data.revision) {
        await pushRemote(true);
      } else {
        remote.lastSync = Date.now();
        setRemoteStatus('synced');
      }
    } catch {
      setRemoteStatus('error');
    }
  }

  function reconcileRemote() {
    if (!remoteConfigured()) {
      remoteBooted = true;
      setRemoteStatus('off');
      return;
    }
    if (!remoteApiUrl()) {
      remoteBooted = true;
      setRemoteStatus('error');
      return;
    }
    pullRemote().finally(() => { remoteBooted = true; });
  }

  function schedulePush() {
    if (!remoteBooted || !remoteConfigured()) return;
    clearTimeout(remote.timer);
    remote.timer = setTimeout(() => { pushRemote().catch(() => {}); }, 2500);
  }

  function sessionLink(records) {
    const link = document.body.dataset.link || 'offline';
    if (startsNewSession(link) || records.some(record => startsNewSession(record.oldValue))) sample = null;
    return link;
  }

  function environment(now = Date.now()) {
    const link = sessionLink(observer.takeRecords());
    return resolveEnvironment({ mode: prefs.mode, demo: prefs.demo, sample, link, now, reverseLight: prefs.reverseLight });
  }

  function advance(now) {
    const updated = advanceGarden(state, now, environment(now));
    if (updated.updatedAt !== state.updatedAt) dirty.state = true;
    state = updated;
  }

  function commit(change) {
    const now = Date.now();
    syncStorage(now);
    const before = { state, prefs: { ...prefs, demo: { ...prefs.demo } }, dirty: { ...dirty } };
    let result = change(now);
    if (!save(now, true)) {
      state = before.state;
      prefs = before.prefs;
      Object.assign(dirty, before.dirty);
      syncStorage(now);
      result = change(now);
      if (!save(now, true)) storageAvailable = false;
    }
    return result;
  }

  function snapshot(event = null) {
    return { state, prefs, env: environment(), storageAvailable, remote: { enabled: remote.enabled, status: remote.status, lastSync: remote.lastSync }, event };
  }

  function emit(event) {
    const data = snapshot(event);
    for (const listener of listeners) listener(data);
  }

  function tick() {
    if (document.hidden) return;
    const now = Date.now();
    syncStorage(now);
    advance(now);
    if (!save(now)) syncStorage(now);
    emit({ kind: 'tick' });
  }

  function telemetry(event) {
    const packet = event.detail;
    if (!packet?.data || !Number.isFinite(packet.receivedAt)) return;
    // A packet may arrive in the same task as the link transition.
    const link = sessionLink(observer.takeRecords());
    if (link !== 'online') return;
    const now = Date.now();
    syncStorage(now);
    advance(now);
    sample = packet;
    emit({ kind: 'telemetry' });
  }

  function flush() {
    const now = Date.now();
    syncStorage(now);
    if (!save(now, true)) syncStorage(now);
    if (remoteConfigured()) pushRemote(true).catch(() => {});
  }

  function visibility() {
    if (document.hidden) flush();
    else tick();
  }

  function storageChanged(event) {
    if (event.key !== null && !Object.values(STORAGE_KEYS).includes(event.key)) return;
    if (syncStorage(Date.now())) emit({ kind: 'storage' });
  }

  const observer = new MutationObserver(records => {
    sessionLink(records);
    emit({ kind: 'link' });
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-link'], attributeOldValue: true });
  window.addEventListener('xuanwu:telemetry', telemetry);
  window.addEventListener('storage', storageChanged);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', visibility);
  const timer = setInterval(tick, 1000);

  commit(() => {
    dirty.state ||= saved.state === null;
    dirty.prefs ||= saved.prefs === null;
  });

  reconcileRemote();

  return {
    get state() { return state; },
    get preferences() { return prefs; },
    get environment() { return environment(); },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    act(action) {
      const result = commit(now => {
        advance(now);
        const outcome = performAction(state, action, now);
        state = outcome.state;
        dirty.state ||= outcome.ok;
        return outcome;
      });
      emit({ kind: 'action', action, result });
      return result;
    },
    setPrefs(patch) {
      commit(now => {
        advance(now);
        applyPrefs(prefs, patch);
        dirty.prefs = true;
      });
      emit({ kind: 'preferences' });
    },
    sync() { reconcileRemote(); },
    reset() {
      commit(now => {
        state = createGarden(now);
        dirty.state = true;
      });
      emit({ kind: 'reset' });
    },
    destroy() {
      clearInterval(timer);
      clearTimeout(remote.timer);
      observer.disconnect();
      window.removeEventListener('xuanwu:telemetry', telemetry);
      window.removeEventListener('storage', storageChanged);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibility);
      listeners.clear();
    },
  };
}
