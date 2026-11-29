(function () {
  'use strict';
  const Native = window.AudioContext || window.webkitAudioContext;
  if (Native && !Native.__rsLimited) {
    const realDest = Object.getOwnPropertyDescriptor((window.BaseAudioContext || Native).prototype, 'destination');
    class Limited extends Native {
      constructor(...args) {
        super(...args);
        try {
          const out = realDest.get.call(this), input = this.createGain(), comp = this.createDynamicsCompressor(), trim = this.createGain();
          comp.threshold.value = -3; comp.knee.value = 0; comp.ratio.value = 20; comp.attack.value = 0.003; comp.release.value = 0.25;
          trim.gain.value = 0.821;
          input.connect(comp); comp.connect(trim); trim.connect(out);
          Object.defineProperty(this, 'destination', { value: input, configurable: true });
          this.__rsLimiter = comp; this.__rsOut = out;
        } catch (e) { console.warn('page-sound limiter', e); }
      }
    }
    Limited.__rsLimited = true;
    window.AudioContext = Limited; if (window.webkitAudioContext) window.webkitAudioContext = Limited;
  }
  const viewer = /\/(replay|watch|live)\.html$/.test(location.pathname);
  const embeddedGame = window.parent !== window && location.pathname.endsWith('/storm.html');
  if (viewer || embeddedGame) return;

  const muted = () => { const k = window.__keys; return new URLSearchParams(location.search).has('mute') || (k && k.get('audio') === false); };
  const volume = () => { const k = window.__keys, v = k ? Number(k.get('volume')) : 100; return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 1; };
  const VOL = { click: 0.2, toggle_on: 0.2, toggle_off: 0.2, open: 0.15, tick: 0.45, go: 0.55, win: 0.55, loss: 0.5 };
  const FILES = { click: 'ui_click', toggle_on: 'ui_toggle_on', toggle_off: 'ui_toggle_off', open: 'ui_open', tick: 'ui_tick', go: 'ui_go', win: 'ui_win', loss: 'ui_loss' };

  let ctx = null; const buffers = {}; let loading = null;
  function ensure() {
    if (ctx || !Native || muted()) return;
    try { ctx = new window.AudioContext(); } catch (e) { return; }
    loading = Promise.all(Object.entries(FILES).map(([k, f]) => fetch('audio/' + f + '.wav').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => ctx.decodeAudioData(b)).then(d => { buffers[k] = d; }).catch(() => { })));
  }
  function play(kind) {
    if (muted() || !ctx) return;
    const b = buffers[kind]; if (!b) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => { });
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = (VOL[kind] || 0.2) * volume();
    s.connect(g); g.connect(ctx.destination); s.start();
  }
  let audioRevision = 0;
  addEventListener('rs-pref', event => {
    if (event.detail?.key !== 'audio') return;
    audioRevision++;
    if (event.detail.value) ensure();
  });
  function prepareMenuSound() {
    if (window !== window.parent || !window.requestIdleCallback) return;
    window.requestIdleCallback(() => {
      if (document.visibilityState === 'visible' && window.__menu && window.__keys && !muted()) ensure();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepareMenuSound, { once: true });
  else prepareMenuSound();
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, ensure, { capture: true, passive: true });
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target.closest('button, [data-pref], [data-open], a.btn, [role="button"]') : null;
    if (!t || t.disabled) return;
    if (t.matches('[data-pref]')) {
      const revision = t.dataset.pref === 'audio' ? audioRevision + 1 : null;
      setTimeout(() => {
        if (revision !== null && revision !== audioRevision) return;
        const kind = t.classList.contains('on') ? 'toggle_on' : 'toggle_off';
        if (revision !== null && kind === 'toggle_on' && !buffers[kind] && loading) {
          loading.then(() => { if (revision === audioRevision && t.isConnected) play(kind); });
        } else play(kind);
      }, 0);
      return;
    }
    if (t.matches('[data-open]')) { play('open'); return; }
    play('click');
  }, true);

  let lastCount = '', lastOutcome = null;
  const watch = () => {
    const n = document.getElementById('gx-n'), c = n ? n.textContent.trim() : '';
    if (c !== lastCount) { if (c === 'Go') play('go'); else if (/^[123]$/.test(c)) play('tick'); lastCount = c; }
    const o = document.querySelector('#overlay .gx-overlay'), title = o && o.querySelector('.gx-outcome');
    if (title && o !== lastOutcome) { lastOutcome = o; if (o.classList.contains('is-win')) play('win'); else if (o.classList.contains('is-loss')) play('loss'); }
    if (!o) lastOutcome = null;
  };
  const startWatch = () => { const ov = document.getElementById('overlay'); if (ov) new MutationObserver(watch).observe(ov, { childList: true, subtree: true, characterData: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch); else startWatch();

  let sentScene = null, sentInst = null, sentMoves = null;
  const MOVES_KEY = 'rs-sound-moves';
  const DEFAULT_MOVES = 'today';
  const savedMoves = () => { try { return localStorage.getItem(MOVES_KEY) || DEFAULT_MOVES; } catch (e) { return DEFAULT_MOVES; } };
  function scene() {
    const G = window.__game, P = window.__play, st = P && P.state ? P.state() : 'idle';
    if (G && G.viewer) return 'replay';
    if (st === 'idle' || st === 'search') return 'lobby';
    if (st === 'found' || st === 'match') return 'match';
    if (st === 'result' || st === 'leaving') return 'result';
    return '';
  }
  setInterval(() => {
    const G = window.__game, inst = G && G.ready && G.instance; if (!inst) return;
    const s = scene(), m = savedMoves();
    try {
      if (s !== sentScene || inst !== sentInst) { inst.SendMessage('Storm edition', 'SoundScene', s); sentScene = s; }
      if (m && (m !== sentMoves || inst !== sentInst)) { inst.SendMessage('Storm edition', 'SoundMoves', m); sentMoves = m; }
      sentInst = inst;
    } catch (e) { }
  }, 250);
  window.__sound = {
    play,
    moves(set) { try { if (set) localStorage.setItem(MOVES_KEY, set); else localStorage.removeItem(MOVES_KEY); } catch (e) { } sentMoves = null; },
    scene,
  };
})();
