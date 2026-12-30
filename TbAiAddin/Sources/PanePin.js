/* TbAi 0.4.1, BETA1045-only header guard. Runs in the existing pane closure.
 * No geometry/layout storage, no docking helpers or global close overrides.
 * Native instance rebind is owned by the DLL's OnClose/one-shot timer, not JS.
 * Never reinsert cached DOM from an unloaded owner. */
(function panePin() {
  'use strict';
  if (typeof root.__tbaiPinDispose === 'function') root.__tbaiPinDispose();
  var dead = false, timer = 0, tracked = new Map();
  var originalPane = window.toolWindowsById && window.toolWindowsById['TbAi.Pane'];
  var body = originalPane && originalPane.bodyElement;
  var field = root.querySelector('#tbaiPanePinned');
  function owner() {
    var p = window.toolWindowsById && window.toolWindowsById['TbAi.Pane'];
    if (!p || (p.shadowDom || p.bodyElement || p) !== root) return null;
    return p;
  }
  function pinned() { return !!field && field.value === '1'; }
  function protectedNow() { return pinned() && (!body || body.childNodes.length > 0); }
  function restoreOne(old, el) {
    if (el.style.getPropertyValue('visibility') === 'hidden') {
      if (old.visValue) el.style.setProperty('visibility', old.visValue, old.visPriority);
      else el.style.removeProperty('visibility');
    }
    if (el.style.getPropertyValue('pointer-events') === 'none') {
      if (old.peValue) el.style.setProperty('pointer-events', old.peValue, old.pePriority);
      else el.style.removeProperty('pointer-events');
    }
  }
  function restore() {
    tracked.forEach(restoreOne);
    tracked.clear();
  }
  function tick() {
    if (dead) return;
    var p = owner();
    /* A gripper drag temporarily detaches nodes. Do not dispose just because
     * isConnected=false; registration identity is the lifecycle authority. */
    if (!p) { dispose(); return; }
    if (body && !body.childNodes.length && !pinned()) { restore(); return; }
    if (!protectedNow()) { restore(); return; }
    var header = p.sectionHeader;
    if (!header || typeof header.querySelectorAll !== 'function') return;
    tracked.forEach(function (old, el) {
      if (!header.contains(el)) {
        restoreOne(old, el);
        tracked.delete(el);
      }
    });
    header.querySelectorAll('.codicon-close').forEach(function (el) {
      if (!tracked.has(el)) {
        tracked.set(el, {
          visValue: el.style.getPropertyValue('visibility'),
          visPriority: el.style.getPropertyPriority('visibility'),
          peValue: el.style.getPropertyValue('pointer-events'),
          pePriority: el.style.getPropertyPriority('pointer-events')
        });
      }
      el.style.setProperty('visibility', 'hidden', 'important');
      el.style.setProperty('pointer-events', 'none', 'important');
    });
  }
  function guard(event) {
    if (dead || !protectedNow()) return;
    var p = owner(), header = p && p.sectionHeader;
    if (!header) return;
    var path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (path.indexOf(header) < 0 && !(event.target && header.contains(event.target))) return;
    var close = path.some(function (el) { return el && el.classList && el.classList.contains('codicon-close') && header.contains(el); });
    if (!close) return;
    event.preventDefault(); event.stopImmediatePropagation();
  }
  function dispose() {
    if (dead) return;
    dead = true; restore();
    if (timer) clearInterval(timer);
    document.removeEventListener('click', guard, true);
    if (root.__tbaiPinDispose === dispose) delete root.__tbaiPinDispose;
  }
  root.__tbaiPinDispose = dispose;
  document.addEventListener('click', guard, true);
  timer = setInterval(tick, 150); tick();
})();
