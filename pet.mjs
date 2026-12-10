const reactions = { pat: 'nuzzle', feed: 'happy', sleep: 'happy' };
const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function setupPet(store) {
  const widget = document.createElement('aside');
  widget.id = 'desktop-pet';
  widget.className = 'pet-widget';
  widget.setAttribute('aria-label', '猫咪桌宠团团');
  widget.innerHTML = `
    <div class="pet-dock">
      <button type="button" id="pet-avatar" class="pet-avatar" aria-label="抚摸团团" title="抚摸团团">
        <span class="pet-sprite" aria-hidden="true"></span>
        <span class="pet-heart" aria-hidden="true">♥</span>
      </button>
      <p class="pet-bubble" aria-hidden="true" hidden></p>
      <div class="pet-controls">
        <button type="button" id="pet-drag" class="pet-drag" aria-label="移动团团" aria-describedby="pet-keyboard" title="拖动团团">
          <span aria-hidden="true"></span>
        </button>
        <span id="pet-keyboard" class="pet-sr">方向键移动，Home 键恢复默认位置。</span>
        <button type="button" id="pet-toggle" class="pet-toggle" aria-controls="pet-panel" aria-expanded="false" aria-label="照料团团">
          团团 <span aria-hidden="true"></span>
        </button>
        <button type="button" id="pet-minimize" class="pet-icon" aria-label="收起团团" title="收起团团">−</button>
      </div>
    </div>
    <button type="button" id="pet-restore" class="pet-restore" aria-label="叫出团团" hidden>
      <span class="pet-sprite" aria-hidden="true"></span> 团团
    </button>
    <section id="pet-panel" class="pet-panel" aria-labelledby="pet-title" hidden>
      <div class="pet-panel-top">
        <div><h2 id="pet-title">照料团团</h2><p class="pet-mood"></p></div>
        <button type="button" id="pet-close" class="pet-icon" aria-label="关闭照料面板" title="关闭照料面板">×</button>
      </div>
      <div class="pet-stat">
        <span id="pet-hunger-label">饱腹</span><strong data-value="hunger"></strong>
        <div class="pet-meter" role="meter" aria-labelledby="pet-hunger-label" aria-valuemin="0" aria-valuemax="100" data-meter="hunger"><i></i></div>
      </div>
      <div class="pet-stat">
        <span id="pet-energy-label">精力</span><strong data-value="energy"></strong>
        <div class="pet-meter" role="meter" aria-labelledby="pet-energy-label" aria-valuemin="0" aria-valuemax="100" data-meter="energy"><i></i></div>
      </div>
      <p class="pet-bond">亲密度 <strong></strong></p>
      <div class="pet-actions">
        <button type="button" id="pet-feed" aria-describedby="pet-feed-note">喂食 · 3 叶币</button>
        <button type="button" id="pet-sleep">睡觉</button>
      </div>
      <p id="pet-feed-note" class="pet-note"></p>
      <p class="pet-note pet-message" hidden></p>
      <p class="pet-note pet-storage" hidden>当前无法保存，刷新后团团的进度和位置可能丢失。</p>
      <button type="button" id="pet-reset-position" class="pet-reset">恢复默认位置</button>
    </section>
    <span class="pet-sr pet-announcement" role="status" aria-atomic="true"></span>`;
  document.body.append(widget);

  const find = selector => widget.querySelector(selector);
  const dock = find('.pet-dock');
  const avatar = find('#pet-avatar');
  const handle = find('#pet-drag');
  const toggle = find('#pet-toggle');
  const restore = find('#pet-restore');
  const panel = find('#pet-panel');
  const close = find('#pet-close');
  const feed = find('#pet-feed');
  const sleep = find('#pet-sleep');
  const mood = find('.pet-mood');
  const bond = find('.pet-bond strong');
  const feedNote = find('#pet-feed-note');
  const bubble = find('.pet-bubble');
  const message = find('.pet-message');
  const announcement = find('.pet-announcement');
  const storage = find('.pet-storage');
  const meters = ['hunger', 'energy'].map(name => ({
    name, value: find(`[data-value="${name}"]`), meter: find(`[data-meter="${name}"]`),
  }));
  const nav = document.querySelector('.bottom-nav');
  const listeners = new AbortController();
  const listen = (target, name, callback) => target.addEventListener(name, callback, { signal: listeners.signal });
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  let drag = null;
  let reaction = '';
  let feedbackTimer = 0;

  function viewport() {
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const navBox = nav?.getBoundingClientRect();
    return { width, height, bottom: navBox?.height ? Math.min(height, navBox.top) : height, inset: 12 };
  }

  function place(position) {
    const { width, height, bottom, inset } = viewport();
    widget.style.setProperty('--pet-viewport', `${width}px`);
    widget.style.setProperty('--pet-bottom', `${height - bottom + inset}px`);
    widget.toggleAttribute('data-positioned', Boolean(position));
    if (position) {
      const bounds = widget.getBoundingClientRect();
      const x = Math.max(inset, Math.min(position.x, width - bounds.width - inset));
      const y = Math.max(inset, Math.min(position.y, bottom - bounds.height - inset));
      widget.style.setProperty('--pet-x', `${x}px`);
      widget.style.setProperty('--pet-y', `${y}px`);
    }
    if (panel.hidden) {
      dock.inert = false;
      return;
    }

    const bounds = widget.getBoundingClientRect();
    const panelWidth = panel.offsetWidth;
    const above = bounds.top - 2 * inset;
    const below = bottom - bounds.bottom - 2 * inset;
    const opensBelow = below > above;
    const adjacentHeight = Math.max(above, below);
    const overlaysDock = adjacentHeight < 160;
    const left = Math.max(inset, Math.min(bounds.right - panelWidth, width - panelWidth - inset));
    panel.toggleAttribute('data-below', opensBelow);
    panel.toggleAttribute('data-overlay', overlaysDock);
    panel.style.setProperty('--pet-panel-left', `${left - bounds.left}px`);
    panel.style.setProperty('--pet-panel-top', `${inset - bounds.top}px`);
    const availableHeight = overlaysDock ? bottom - 2 * inset : adjacentHeight;
    panel.style.setProperty('--pet-panel-height', `${Math.max(0, availableHeight)}px`);
    const moveFocus = overlaysDock && dock.contains(document.activeElement);
    dock.inert = overlaysDock;
    if (moveFocus) close.focus();
  }

  function arrange() {
    place(drag?.position ?? store.preferences.petPosition);
  }

  function setPose() {
    widget.dataset.pose = reaction || (store.state.pet.sleeping ? 'sleep' : 'idle');
  }

  function clearFeedback() {
    clearTimeout(feedbackTimer);
    reaction = '';
    bubble.hidden = true;
    message.hidden = true;
    setPose();
  }

  function showFeedback(text, pose = '') {
    clearFeedback();
    reaction = pose;
    setPose();
    announcement.textContent = text;
    setText(message, text);
    message.hidden = false;
    if (!pose || pose === 'sleep') {
      setText(bubble, text);
      bubble.hidden = false;
    }
    feedbackTimer = setTimeout(clearFeedback, 1200);
  }

  listen(avatar, 'click', () => store.act({ type: 'pat' }));
  listen(feed, 'click', () => store.act({ type: 'feed' }));
  listen(sleep, 'click', () => store.act({ type: 'sleep' }));
  listen(toggle, 'click', () => store.setPrefs({ petPanel: panel.hidden }));
  listen(close, 'click', () => {
    store.setPrefs({ petPanel: false });
    toggle.focus();
  });
  listen(find('#pet-minimize'), 'click', () => {
    store.setPrefs({ petMinimized: true, petPanel: false });
    restore.focus();
  });
  listen(restore, 'click', () => {
    store.setPrefs({ petMinimized: false });
    toggle.focus();
  });
  listen(find('#pet-reset-position'), 'click', () => store.setPrefs({ petPosition: null }));
  listen(document, 'keydown', event => {
    if (event.key !== 'Escape' || panel.hidden || event.defaultPrevented) return;
    const returnFocus = panel.contains(document.activeElement);
    store.setPrefs({ petPanel: false });
    if (returnFocus) toggle.focus();
  });

  listen(handle, 'pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || drag) return;
    const bounds = widget.getBoundingClientRect();
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: bounds.x, y: bounds.y };
    handle.setPointerCapture(event.pointerId);
  });
  listen(handle, 'pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.position && Math.hypot(dx, dy) < 5) return;
    drag.position = { x: drag.x + dx, y: drag.y + dy };
    widget.setAttribute('data-dragging', '');
    arrange();
  });
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    const moved = Boolean(drag.position);
    drag = null;
    widget.removeAttribute('data-dragging');
    if (moved && event.type === 'pointerup') {
      const { x, y } = widget.getBoundingClientRect();
      store.setPrefs({ petPosition: { x, y } });
    } else if (moved) {
      arrange();
    }
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(handle, name, finishDrag);
  listen(handle, 'keydown', event => {
    if (event.key === 'Home') {
      event.preventDefault();
      store.setPrefs({ petPosition: null });
      return;
    }
    const direction = directions[event.key];
    if (!direction || drag) return;
    event.preventDefault();
    const { x, y } = widget.getBoundingClientRect();
    const step = event.shiftKey ? 40 : 12;
    place({ x: x + step * direction[0], y: y + step * direction[1] });
    const bounds = widget.getBoundingClientRect();
    store.setPrefs({ petPosition: { x: bounds.x, y: bounds.y } });
  });

  function syncVisibility() {
    widget.toggleAttribute('data-page-hidden', document.hidden);
    if (document.hidden) clearFeedback();
  }
  listen(document, 'visibilitychange', syncVisibility);
  listen(window, 'resize', arrange);
  const sizes = new ResizeObserver(arrange);
  sizes.observe(widget);
  if (nav) sizes.observe(nav);
  syncVisibility();

  const unsubscribe = store.subscribe(({ state, prefs, storageAvailable, event }) => {
    dock.hidden = prefs.petMinimized;
    restore.hidden = !prefs.petMinimized;
    panel.hidden = prefs.petMinimized || !prefs.petPanel;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    widget.toggleAttribute('data-panel', !panel.hidden);
    if (!event || event.kind === 'preferences') arrange();
    if (prefs.petMinimized || event?.kind === 'reset') clearFeedback();

    const pet = state.pet;
    setPose();
    for (const { name, value, meter } of meters) {
      const amount = Math.floor(pet[name]);
      if (meter.getAttribute('aria-valuenow') === String(amount)) continue;
      setText(value, `${amount}%`);
      meter.setAttribute('aria-valuenow', amount);
      meter.style.setProperty('--pet-fill', `${amount}%`);
    }
    setText(bond, String(pet.bond));
    setText(mood, pet.sleeping ? '团团在小睡' : pet.hunger < 35 ? '团团有点饿' : pet.energy < 25 ? '团团想歇一会儿' : '团团醒着');
    setText(sleep, pet.sleeping ? '唤醒' : '睡觉');
    const feedHint = pet.hunger >= 95 ? '团团已经吃饱了。' : state.leaves < 3 ? '叶币不足 3 枚。' : `剩余 ${state.leaves} 枚叶币`;
    feed.disabled = pet.hunger >= 95 || state.leaves < 3;
    setText(feedNote, feedHint);
    storage.hidden = storageAvailable;
    if (event?.kind === 'action' && Object.hasOwn(reactions, event.action.type) && !prefs.petMinimized) {
      const { result, action } = event;
      const justFellAsleep = action.type === 'sleep' && pet.sleeping;
      const pose = result.ok ? (justFellAsleep ? 'sleep' : reactions[action.type]) : '';
      showFeedback(result.message, pose);
    }
  });

  return () => {
    unsubscribe();
    listeners.abort();
    sizes.disconnect();
    clearTimeout(feedbackTimer);
    widget.remove();
  };
}
