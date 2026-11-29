const WINDOW = 2000, MIN_FRAMES = 12, SLOW = 22, TARGET = 16.7, LONGEST = 1500, SETTLE = 1500, GAIN = .85, CPU_SHARE = .7, CPU_WAIT = 20000, SLOW_RUN = 2,
  HOLD = 60000, HOLD_MAX = 600000, UP_AFTER = 60000, UP_FAST = 18.5, UP_STEP = .1, MAX_DOWNS = 3;
const middle = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
export class RenderBudget {
  constructor() { this.enabled = false; this.ceiling = 1; this.floor = .5; this.scale = 1; this.changes = 0; this.fresh(); }
  fresh() { this.upAt = 0; this.slowRun = 0; this.tried = null; this.holdUntil = 0; this.holdFor = HOLD; this.cpuUntil = 0; this.goodSince = 0; this.downs = 0; this.upWait = UP_AFTER; this.lastChange = 0; this.cpuBound = false; this.reset(); }
  reset() { this.last = 0; this.elapsed = 0; this.deltas = []; this.busy = []; this.games = 0; this.settle = 2000; this.goodSince = 0; }
  configure(enabled, ceiling = 1, floor = .5) {
    const max = Number.isFinite(ceiling) ? Math.max(.5, Math.min(1.5, ceiling)) : 1;
    const min = Math.min(max, Number.isFinite(floor) ? Math.max(.5, floor) : .5);
    if (this.enabled === enabled && this.ceiling === max && this.floor === min) return;
    this.enabled = enabled; this.ceiling = max; this.floor = min; this.scale = max; this.fresh();
  }
  sample(now, visible = true, busy = -1, games = 1) {
    if (!this.enabled || !visible) { this.reset(); return this.scale; }
    if (!this.last) { this.last = now; return this.scale; }
    const delta = now - this.last; this.last = now;
    if (delta <= 0 || delta > LONGEST) { this.elapsed = 0; this.deltas = []; this.busy = []; this.games = 0; this.goodSince = 0; return this.scale; }
    if (this.settle > 0) { this.settle -= delta; return this.scale; }
    this.elapsed += delta; this.deltas.push(delta); if (busy >= 0) this.busy.push(Math.min(1, busy / delta)); this.games += games;
    if (this.elapsed < WINDOW || this.deltas.length < MIN_FRAMES && this.elapsed < 4 * WINDOW) return this.scale;
    const ms = middle(this.deltas), share = this.busy.length * 2 >= this.deltas.length ? middle(this.busy) : -1, perFrame = this.games / this.deltas.length;
    this.elapsed = 0; this.deltas = []; this.busy = []; this.games = 0;
    return this.judge(now, ms, share, perFrame);
  }
  judge(now, ms, share, perFrame) {
    const was = this.scale;
    if (this.tried) {
      const t = this.tried; t.seen.push(ms);
      if (t.seen.length < 2) return this.scale;
      this.tried = null;
      if ((t.seen[0] + t.seen[1]) / 2 > t.ms * GAIN) { this.scale = t.from; this.downs--; this.holdUntil = now + this.holdFor; this.holdFor = Math.min(this.holdFor * 2, HOLD_MAX); }
      else this.holdFor = HOLD;
    } else if (ms > SLOW) {
      this.goodSince = 0; this.slowRun++;
      this.cpuBound = share >= CPU_SHARE && perFrame <= 1.2;
      if (this.cpuBound) { this.cpuUntil = now + CPU_WAIT; this.slowRun = 0; }
      else if (this.slowRun >= SLOW_RUN && now >= this.holdUntil && now >= this.cpuUntil && this.downs < MAX_DOWNS) {
        const fit = this.scale * Math.sqrt(TARGET / ms), next = Math.max(this.floor, Math.floor(Math.min(fit, this.scale - .1) * 20 + 1e-9) / 20);
        if (next < this.scale) { if (this.upAt && now - this.upAt < 30000) this.upWait = Math.min(this.upWait * 2, HOLD_MAX); this.upAt = 0; this.tried = { from: this.scale, ms: Math.min(ms, this.lastSlow || ms), seen: [] }; this.scale = next; this.downs++; this.slowRun = 0; }
      }
    } else if (ms <= UP_FAST && this.scale < this.ceiling) {
      this.slowRun = 0;
      if (!this.goodSince) this.goodSince = now;
      if (now - this.goodSince >= this.upWait && now - this.lastChange >= this.upWait) {
        this.scale = Math.min(this.ceiling, Math.round((this.scale + UP_STEP) * 100) / 100); this.goodSince = 0; this.upAt = now;
      }
    } else { this.goodSince = 0; this.slowRun = 0; }
    if (ms > SLOW) this.lastSlow = ms;
    if (this.scale !== was) { this.settle = SETTLE; this.lastChange = now; this.changes++; }
    return this.scale;
  }
}
