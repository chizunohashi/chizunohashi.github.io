'use strict';
// 音楽。旋律はこのゲームのための書き下ろし。音階の段（0が終止音、7が1オクターブ上）/長さ（八分音符いくつ分）で書く
// build(曲, 段階) が音の一覧を作り、note がひとつずつ鳴らす。町が育つと楽器が増える
const Mus = (() => {
  const DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10], AEO = [0, 2, 3, 5, 7, 8, 10];
  const TUNES = {
    spring: { n: '川辺の春', key: 62, sc: DOR, bar: 6, e: .235,
      A: '0/2 1/1 2/2 3/1 | 4/3 4/2 5/1 | 4/2 3/1 2/2 3/1 | 1/3 1/2 r/1 | 0/2 1/1 2/2 3/1 | 4/2 6/1 5/2 4/1 | 3/2 2/1 1/2 -1/1 | 0/5 r/1', a: [0, 0, 2, 4, 0, 4, -1, 0],
      B: '4/2 5/1 6/2 5/1 | 7/3 6/2 5/1 | 4/2 5/1 4/2 2/1 | 3/5 r/1 | 4/2 5/1 6/2 5/1 | 4/2 3/1 2/2 3/1 | 1/2 2/1 1/2 -1/1 | 0/5 r/1', b: [4, 3, 2, -1, 4, 2, -1, 0] },
    harvest: { n: '刈り入れの輪', key: 67, sc: MIX, bar: 6, e: .19, drum: 1,
      A: '0/1 0/1 0/1 2/2 1/1 | 4/2 3/1 2/3 | 3/1 3/1 3/1 2/2 1/1 | 1/2 2/1 1/3 | 0/1 0/1 0/1 2/2 1/1 | 4/2 5/1 4/3 | 3/2 2/1 1/2 -1/1 | 0/6', a: [0, 0, 3, 4, 0, 0, -1, 0],
      B: '4/2 4/1 5/2 4/1 | 6/2 5/1 4/3 | 3/2 3/1 4/2 3/1 | 5/2 4/1 3/3 | 4/2 4/1 5/2 4/1 | 2/2 3/1 4/3 | 3/2 2/1 1/2 -1/1 | 0/6', b: [0, -1, 3, 3, 0, 0, -1, 0] },
    winter: { n: '雪の夜', key: 62, sc: AEO, bar: 6, e: .36,
      A: '0/4 2/2 | 4/6 | 5/4 4/2 | 2/6 | 3/4 2/2 | 1/4 0/2 | -1/4 1/2 | 0/6', a: [0, 0, 3, 0, 3, 4, -1, 0],
      B: '4/4 5/2 | 7/6 | 6/4 5/2 | 4/6 | 3/4 4/2 | 2/4 1/2 | 1/4 -1/2 | 0/6', b: [0, 0, -1, 0, 3, 0, 4, 0] },
    town: { n: '市の立つ日', key: 67, sc: DOR, bar: 8, e: .2, drum: 1,
      A: '0/2 2/2 3/2 4/2 | 4/3 3/1 2/2 3/2 | 4/2 6/2 5/2 4/2 | 4/6 r/2 | 4/2 5/2 4/2 3/2 | 2/3 3/1 2/2 1/2 | 0/2 1/2 -1/2 1/2 | 0/6 r/2', a: [0, 0, 4, 0, 0, 2, 3, 0],
      B: '7/3 6/1 5/2 4/2 | 5/2 6/2 5/4 | 6/3 5/1 4/2 3/2 | 4/6 r/2 | 4/2 3/2 2/2 3/2 | 4/2 2/2 1/4 | -1/2 0/2 1/2 -1/2 | 0/6 r/2', b: [0, 3, -1, 0, 0, 0, -1, 0] },
    minster: { n: '石の天井', key: 62, sc: DOR, bar: 8, e: .3, organ: 1,
      A: '0/4 1/2 2/2 | 1/4 0/4 | 2/4 3/2 4/2 | 3/4 2/4 | 4/4 5/2 4/2 | 3/4 2/2 1/2 | 2/2 1/2 0/2 -1/2 | 0/8',
      B: '4/4 6/2 5/2 | 7/8 | 6/4 5/2 4/2 | 5/4 4/4 | 3/4 4/2 3/2 | 2/4 1/2 0/2 | 1/4 -1/4 | 0/8' },
  };
  const midi = (T, s) => T.key + 12 * Math.floor(s / 7) + T.sc[((s % 7) + 7) % 7], hz = m => 440 * 2 ** ((m - 69) / 12), R = Math.random;
  const parse = s => s.split('|').map(b => b.trim().split(/\s+/).map(x => { const [n, d] = x.split('/'); return [n === 'r' ? null : +n, +d]; }));
  function build(k, phase = 0) {
    const T = TUNES[k], ev = [], e = T.e, P = { A: parse(T.A), B: parse(T.B) }, put = (t, i, m, d, v, p = 0) => ev.push({ t: t * e, i, f: hz(m), d: d * e, v, p }); let t = 0;
    const back = (root, bar, v) => {   // 伴奏：低い根音と五度、オクターブを爪弾く
      const r = midi(T, root) - 24 + (midi(T, root) < 62 ? 12 : 0), q = T.bar === 6 ? [[0, 0, 1], [2, 7, .5], [3, 12, .65], [5, 7, .45]] : [[0, 0, 1], [2, 7, .5], [4, 12, .65], [6, 7, .5]];
      for (const [b, n, w] of q) if (e < .3 || b !== 5) put(bar + b, 'lute', r + n, 5, v * w, -.25); if (T.drum && phase >= 3) for (const [b, w] of T.bar === 6 ? [[0, 1], [3, .5], [5, .35]] : [[0, 1], [3, .35], [4, .6], [6, .3]]) put(bar + b, 'drum', 40, 1, .5 * w * v, .15);
    };
    if (T.organ) {   // 聖歌：五度下を並行して歌い、低い持続音が支える
      const seq = ['A', 'B', 'A']; put(0, 'pipe', T.key - 24, 8 * 8 * seq.length + 10, .3); put(0, 'pipe', T.key - 12, 8 * 8 * seq.length + 10, .16); t = 6;
      seq.forEach((s, n) => { for (const bar of P[s]) for (const [x, d] of bar) { if (x !== null) { put(t, 'pipe', midi(T, x), d * .97, .3, .1); if (n) put(t, 'pipe', midi(T, x) - 7, d * .97, .2, -.15); if (n === 2) put(t, 'pipe', midi(T, x) - 12, d * .97, .16); } t += d; } });
      return { n: T.n, ev, len: (t + 8) * e };
    }
    const seq = ['A', 'A', 'B', 'B', 'A']; for (let i = 0; i < 2; i++) { back(0, t, .55); t += T.bar; }
    if (phase >= 3) for (let b = 0; b < seq.length; b++) put(t + b * 8 * T.bar, 'drone', T.key - 12, 8 * T.bar + 1, .13);
    seq.forEach((s, n) => P[s].forEach((bar, i) => {
      back(T[s.toLowerCase()][i], t, .7); let u = t; const end = n === 4 && i === 7, flute = phase >= 1 && (n === 1 || n === 3 || n === 4);
      for (const [x, d] of bar) { if (x !== null) { const m = midi(T, x), j = (R() - .5) * .05, v = .8 + (u === t ? .14 : 0) + R() * .08;
        put(Math.max(0, u + j), 'lute', m, end ? 12 : d + 2, v * (flute ? .55 : .95), .2); if (flute) put(u, 'flute', m + (T.key < 65 ? 12 : 0), end ? 9 : d * .94, .3, .3);
        if (n && d >= 2 && !end && R() < .16) { put(u + d - 1, 'lute', midi(T, x + 1), 1, .4, .2); } } u += d; }
      if (end) for (const [q, m] of [[.4, 7], [.8, 12]]) put(t + q, 'lute', T.key - 12 + m, 12, .5, -.1); t += T.bar;
    }));
    return { n: T.n, ev, len: (t + 8) * e };
  }
  // ---- 楽器 ----
  const plucks = new WeakMap();
  function pluck(c, f) {   // 弦：短い雑音を輪にして、少しずつ丸めながら減衰させる
    let M = plucks.get(c); if (!M) plucks.set(c, M = {}); const sr = c.sampleRate, n = Math.round(sr / f + .5); if (M[n]) return M[n];
    const L = Math.floor(sr * 2.4), b = c.createBuffer(1, L, sr), D = b.getChannelData(0), z = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) { s += .45 * ((R() * 2 - 1) - s); z[i] = s; } let mean = 0; for (const x of z) mean += x / n; const pos = Math.floor(n * .18), y = z.map((x, i) => x - mean - .7 * (z[(i + n - pos) % n] - mean));
    const g = .001 ** (1 / (f * (f < 160 ? 3.4 : f < 330 ? 2.6 : 1.9))); let p = 0, pk = 0; for (let i = 0; i < L; i++) { const a = y[p], q = (p + 1) % n; D[i] = a; pk = Math.max(pk, Math.abs(a)); y[p] = g * (.5 * a + .5 * y[q]); p = q; }
    for (let i = 0; i < L; i++) D[i] *= Math.min(1, i / 40) * Math.min(1, (L - i) / 4000) / pk; return M[n] = { b, f: sr / (n - .5) };
  }
  const shape = (c, out, t, a, d, r, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, t + d - r)); g.gain.linearRampToValueAtTime(0, Math.max(t + a, t + d - r) + r); g.connect(out); return g; };
  const osc = (c, out, t, d, f, type, v) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .3); return o; };
  const pans = new WeakMap();   // 左右の位置ごとに1つを使い回す
  function note(c, out, t, n) {
    let M = pans.get(out); if (!M) pans.set(out, M = {}); let pan = M[n.p]; if (!pan) { pan = M[n.p] = c.createStereoPanner(); pan.pan.value = n.p; pan.connect(out); }
    if (n.i === 'lute') { const k = pluck(c, n.f), s = c.createBufferSource(), d = Math.min(2.3, n.d + .5); s.buffer = k.b; s.playbackRate.value = n.f / k.f; s.connect(shape(c, pan, t, .001, d, .3, n.v * .5)); s.start(t); s.stop(t + d + .05); }
    if (n.i === 'flute') { const g = shape(c, pan, t, Math.min(.07, n.d / 3), n.d, Math.min(.09, n.d / 3), n.v * .55), o = [osc(c, g, t, n.d, n.f, 'sine', 1), osc(c, g, t, n.d, n.f * 2, 'sine', .16), osc(c, g, t, n.d, n.f * 3, 'sine', .07)];
      const l = c.createOscillator(), a = c.createGain(); l.frequency.value = 5.1; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(n.d > .6 ? 9 : 0, t + Math.max(.3, n.d * .7)); l.connect(a); for (const x of o) a.connect(x.detune); l.start(t); l.stop(t + n.d + .3);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createGain(); s.buffer = Snd.noise(c).w; f.type = 'bandpass'; f.frequency.value = n.f * 2; f.Q.value = 1.4; h.gain.value = .035; s.connect(f); f.connect(h); h.connect(g); s.start(t, R() * 3); s.stop(t + n.d + .3); }
    if (n.i === 'pipe') { const g = shape(c, pan, t, Math.min(.16, n.d / 4), n.d, Math.min(.2, n.d / 4), n.v * .38); for (const [m, v] of [[1, 1], [2, .42], [3, .2], [4, .14], [6, .05]]) osc(c, g, t, n.d, n.f * m * (m > 1 ? 1.0008 : 1), 'sine', v); }
    if (n.i === 'drone') { const g = shape(c, pan, t, 1.2, n.d, 1.2, n.v), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; f.connect(g); osc(c, f, t, n.d, n.f, 'sawtooth', .5); osc(c, f, t, n.d, n.f * 1.003, 'sawtooth', .4); osc(c, f, t, n.d, n.f * 1.5, 'sawtooth', .25); }
    if (n.i === 'drum') { const g = shape(c, pan, t, .002, .26, .24, n.v), o = osc(c, g, t, .1, 118, 'sine', 1); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(74, t + .14); const s = c.createBufferSource(), f = c.createBiquadFilter(), h = shape(c, pan, t, .001, .06, .055, n.v * .3); s.buffer = Snd.noise(c).w; f.type = 'lowpass'; f.frequency.value = 1500; s.connect(f); f.connect(h); s.start(t, R() * 3); s.stop(t + .1); }
  }
  // 石造りの広間のような響き
  function hall(c, out) { const g = c.createGain(), w = c.createGain(), v = c.createConvolver(), L = Math.floor(c.sampleRate * 1.9), b = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const D = b.getChannelData(k); let s = 0; for (let i = 0; i < L; i++) { s += .4 * ((R() * 2 - 1) - s); D[i] = s * (1 - i / L) ** 3.2; } } v.buffer = b; w.gain.value = .32; g.connect(out); g.connect(v); v.connect(w); w.connect(out); return g; }
  // 襲撃：遠い太鼓と低い持続音
  function alarm() { const ev = []; for (let b = 0; b < 8; b++) { ev.push({ t: b * 2.4, i: 'drone', f: hz(38), d: 2.9, v: .2, p: 0 }); for (const [x, v] of [[0, 1], [.6, .45], [.9, .55], [1.2, .9], [1.8, .4], [2.1, .5]]) ev.push({ t: b * 2.4 + x, i: 'drum', f: 0, d: .2, v: v * .75, p: x > 1 ? .2 : -.2 }); } return { n: '襲来', ev, len: 8 * 2.4 }; }

  // ---- 進行：1曲鳴らしたら、しばらく静けさをおく ----
  let now = null, gain = null, room = null, wait = 6, prev = '', i = 0;
  const fits = S => { const m = Sim.month(S), l = [], d = S.b.find(b => b.k === 'dom'); if (m === 12 || m <= 2) l.push('winter'); else if (m >= 7 && m <= 10) l.push('harvest'); else l.push('spring'); if (S.phase >= 3) l.push('town'); if (S.b.some(b => b.k === 'minster' && b.ok) || d && d.lv >= 1) l.push('minster'); return l; };
  function begin(c, bus, tune, k) { stop(c, .1); gain = c.createGain(); gain.connect(room.has(c) ? room.get(c) : bus); now = { ...tune, k, at: c.currentTime + .25 }; now.ev.sort((a, b) => a.t - b.t); i = 0; }
  function stop(c, s = 1.5) { if (!now) return; const g = gain; g.gain.setTargetAtTime(0, c.currentTime, s / 4); setTimeout(() => g.disconnect(), s * 1000 + 400); now = null; }
  function tick(c, bus, S) {   // 0.2秒ごと。1秒先までの音を予約する
    if (!room) { room = new WeakMap(); room.set(c, hall(c, bus)); }
    if (S.raid && !(now && now.k === 'raid')) { if (now) stop(c); else if (!tick.r) tick.r = c.currentTime + 3.5; if (!tick.r) tick.r = c.currentTime + 3.5; if (c.currentTime > tick.r) begin(c, bus, alarm(), 'raid'); return; }
    if (!S.raid) { tick.r = 0; if (now && now.k === 'raid') { stop(c, 3); wait = c.currentTime + 25; } }
    if (now) { const t = c.currentTime - now.at; while (i < now.ev.length && now.ev[i].t < t + 1) { const e = now.ev[i++]; note(c, gain, Math.max(c.currentTime + .01, now.at + e.t), e); } if (t > now.len) { if (now.k === 'raid') { now.at += now.len; i = 0; } else { prev = now.k; now = null; wait = c.currentTime + 45 + R() * 55; } } }
    else if (c.currentTime > wait) { const l = fits(S), o = l.filter(k => k !== prev), k = (o.length ? o : l)[Math.floor(R() * (o.length || l.length))]; begin(c, bus, build(k, S.phase || 0), k); }
  }
  // 曲を順に聞く
  function next(c, bus, S) { if (S.raid) return; if (!room) { room = new WeakMap(); room.set(c, hall(c, bus)); } const l = Object.keys(TUNES), k = l[(l.indexOf(now ? now.k : prev) + 1) % l.length]; begin(c, bus, build(k, S.phase || 0), k); prev = k; }
  return { TUNES, build, alarm, note, hall, parse, midi, fits, tick, next, get title() { return now ? now.n : ''; } };
})();
