'use strict';
// 音。すべてその場で合成し、音声ファイルは使わない。ゲームの結果には影響しない（乱数は Math.random）
// F[名前](ctx, 出力先, 時刻, 設定) が1つの音。tick(S, cam, speed) が町の様子を見て鳴らす
const Snd = (() => {
  const KEY = 'lokator-snd', conf = { on: true, amb: .7, fx: .7, mus: .6 };
  try { Object.assign(conf, JSON.parse(localStorage.getItem(KEY))); } catch { }
  const R = Math.random, near = (a, b) => a + R() * (b - a);
  // ---- 部品 ----
  const bufs = new WeakMap();
  function noise(c) {   // 白い雑音と、低音の多い雑音。4秒を継ぎ目なく繰り返す
    if (bufs.has(c)) return bufs.get(c); const n = Math.floor(c.sampleRate * 4), w = c.createBuffer(1, n, c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), W = w.getChannelData(0), D = b.getChannelData(0); let v = 0;
    for (let i = 0; i < n; i++) { W[i] = R() * 2 - 1; v = (v + .02 * W[i]) / 1.02; D[i] = v * 3.5; }
    const k = Math.floor(n * .05); for (const A of [W, D]) for (let i = 0; i < k; i++) { const f = i / k; A[n - k + i] = A[n - k + i] * (1 - f) + A[Math.max(0, k - i - 1)] * f; }
    const o = { w, b }; bufs.set(c, o); return o;
  }
  const env = (c, out, t, a, d, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.gain.setValueAtTime(0, t + a + d + .01); g.connect(out); return g; };
  const filt = (c, out, type, f, q = .7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; };
  function tone(c, out, t, f0, f1, a, d, v, type = 'sine') { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d); o.connect(env(c, out, t, a, d, v)); o.start(t); o.stop(t + a + d + .02); }
  function hiss(c, out, t, type, f, q, a, d, v) { const s = c.createBufferSource(); s.buffer = noise(c).w; s.connect(filt(c, env(c, out, t, a, d, v), type, f, q)); s.start(t, R() * 3); s.stop(t + a + d + .02); }
  // 鐘：うなり、基音、短三度、五度、オクターブを重ねる
  function bell(c, out, t, f, len, v) { for (const [m, a, l] of [[.5, .5, 1], [1, .7, .75], [1.003, .35, .7], [1.19, .5, .55], [1.5, .22, .4], [2, .55, .35], [2.74, .2, .2], [3.76, .14, .12], [5.1, .08, .07]]) if (f * m < 9000) tone(c, out, t, f * m, f * m, .004, len * l, v * a * .3); hiss(c, out, t, 'bandpass', f * 4, 1.5, .001, .05, v * .12); }
  const F = {
    // 仕事
    chop: (c, o, t) => { const k = near(.9, 1.12); hiss(c, o, t, 'bandpass', 1300 * k, 1.2, .001, .06, .5); tone(c, o, t, 210 * k, 95 * k, .002, .11, .5); tone(c, o, t, 520 * k, 390 * k, .001, .05, .2, 'triangle'); },
    knock: (c, o, t) => { const k = near(.88, 1.16); tone(c, o, t, 640 * k, 560 * k, .001, .07, .42, 'triangle'); tone(c, o, t, 1510 * k, 1400 * k, .001, .03, .12); hiss(c, o, t, 'bandpass', 2400, 1, .001, .022, .25); },
    anvil: (c, o, t) => { const k = near(.96, 1.05); for (const [f, v, d] of [[1180, .2, .45], [2090, .16, .5], [3320, .1, .32], [4730, .05, .2]]) tone(c, o, t, f * k, f * k, .001, d, v); hiss(c, o, t, 'highpass', 5000, .7, .001, .02, .12); },
    stone: (c, o, t) => { const k = near(.9, 1.15); for (const [f, v, d] of [[1720, .2, .06], [2630, .13, .05], [3900, .07, .035]]) tone(c, o, t, f * k, f * k, .001, d, v, 'triangle'); hiss(c, o, t, 'bandpass', 3400 * k, .9, .001, .05, .35); },
    mill: (c, o, t) => { tone(c, o, t, 96, 70, .03, .24, .4); hiss(c, o, t, 'lowpass', 620, .7, .12, .5, .2); if (R() < .3) tone(c, o, t + .1, near(270, 330), near(230, 270), .09, .2, .045, 'triangle'); },
    clash: (c, o, t) => { const k = near(.85, 1.2); for (const [f, v] of [[1510, .13], [2380, .13], [3620, .09], [5230, .05]]) tone(c, o, t, f * k, f * k * .985, .001, near(.12, .3), v); hiss(c, o, t, 'highpass', 3500, .7, .001, .05, .25); },
    // 生き物
    bird: (c, o, t) => { const b = near(2500, 3900), n = 2 + Math.floor(R() * 4), up = R() < .5; for (let i = 0; i < n; i++) { const f = b * near(.93, 1.09), s = near(.09, .16); tone(c, o, t + i * s, f, f * (up ? near(1.1, 1.3) : near(.75, .92)), .015, near(.05, .1), .17); } },
    cuckoo: (c, o, t) => { tone(c, o, t, 690, 680, .03, .24, .2); tone(c, o, t + .42, 548, 540, .03, .36, .2); },
    insect: (c, o, t) => { const f = near(3900, 4500); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) tone(c, o, t + k * .42 + i * .045, f, f, .006, .026, .07); },
    // 知らせ
    bellS: (c, o, t) => bell(c, o, t, 830, 1.6, .55), bellM: (c, o, t) => bell(c, o, t, 415, 3.4, .7), bellL: (c, o, t) => bell(c, o, t, 164, 7, .95),
    horn: (c, o, t) => { const h = (t, f, d, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .09); g.gain.setValueAtTime(v, t + d - .16); g.gain.linearRampToValueAtTime(0, t + d); g.connect(o); const l = filt(c, g, 'lowpass', 500, 1); l.frequency.setValueAtTime(420, t); l.frequency.linearRampToValueAtTime(1500, t + .16); l.frequency.linearRampToValueAtTime(800, t + d); for (const m of [1, 1.004]) { const x = c.createOscillator(); x.type = 'sawtooth'; x.frequency.setValueAtTime(f * m * .96, t); x.frequency.linearRampToValueAtTime(f * m, t + .08); x.connect(l); x.start(t); x.stop(t + d + .02); } }; h(t, 196, .5, .26); h(t + .55, 294, 1.25, .28); },
    coin: (c, o, t) => { for (let i = 0; i < 5; i++) { const f = near(3000, 4700), s = t + i * near(.045, .085); tone(c, o, s, f, f, .001, .16, .13); tone(c, o, s, f * 1.52, f * 1.52, .001, .09, .06); } },
    done: (c, o, t) => { F.knock(c, o, t); F.knock(c, o, t + .13); for (const [i, f] of [392, 523, 659].entries()) { tone(c, o, t + .27 + i * .1, f, f, .004, .5, .2, 'triangle'); tone(c, o, t + .27 + i * .1, f * 4, f * 4, .002, .07, .035); } },
    ask: (c, o, t) => { bell(c, o, t, 1046, .8, .28); bell(c, o, t + .17, 1318, .9, .25); },
    // 操作
    click: (c, o, t) => { tone(c, o, t, 880, 760, .001, .028, .15, 'triangle'); hiss(c, o, t, 'bandpass', 2600, 1, .001, .012, .1); },
    grab: (c, o, t) => { tone(c, o, t, 330, 480, .005, .08, .28, 'triangle'); hiss(c, o, t, 'bandpass', 1500, 1, .003, .04, .1); },
    place: (c, o, t) => { tone(c, o, t, 175, 88, .002, .15, .6); tone(c, o, t, 430, 350, .001, .06, .22, 'triangle'); hiss(c, o, t, 'lowpass', 1100, .7, .001, .07, .35); },
    no: (c, o, t) => { tone(c, o, t, 196, 182, .004, .1, .3, 'triangle'); tone(c, o, t + .12, 165, 150, .004, .14, .3, 'triangle'); },
    brush: (c, o, t) => { hiss(c, o, t, 'bandpass', near(900, 1300), .8, .006, .05, .18); },
  };
  // ---- 鳴り続ける音：風、川、市のざわめき。戻り値の g で大きさを変える ----
  function loop(c, out, k) {
    const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; g.connect(p); p.connect(out); const src = (b, r = 1) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = r; s.start(0, R() * 3); return s; };
    const sway = (par, f, d) => { const l = c.createOscillator(), a = c.createGain(); l.frequency.value = f; a.gain.value = d; l.connect(a); a.connect(par); l.start(); }, n = noise(c);
    if (k === 'wind') { const v = c.createGain(); v.gain.value = .6; v.connect(g); const f = filt(c, v, 'bandpass', 420, .8); src(n.b).connect(f); sway(f.frequency, .07, 170); sway(v.gain, .11, .25); sway(v.gain, .043, .15); }
    if (k === 'river') { const f = filt(c, g, 'bandpass', 780, .5), h = c.createGain(); h.gain.value = .14; h.connect(g); src(n.b, 1.3).connect(f); const q = filt(c, h, 'bandpass', 2100, 1.6); src(n.w, .8).connect(q); sway(q.frequency, .9, 500); sway(h.gain, 1.7, .05); }
    if (k === 'crowd') for (const [f, r, a] of [[310, .23, .5], [480, .37, .42], [720, .51, .26]]) { const v = c.createGain(); v.gain.value = a; v.connect(g); src(n.b, near(.8, 1.2)).connect(filt(c, v, 'bandpass', f, 3)); sway(v.gain, r * 3.1, a * .5); sway(v.gain, r * 7.3, a * .3); }
    return { g, p };
  }
  // ---- 出力 ----
  let c = null, bus = null, loops = null, live = 0;
  function start() {   // 最初の操作で呼ぶ。ブラウザは操作の前に音を出させない
    if (!conf.on) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!c) { try { c = new A(); } catch { return; } const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.attack.value = .004; lim.release.value = .2; lim.connect(c.destination); bus = { amb: c.createGain(), fx: c.createGain(), mus: c.createGain() }; for (const k in bus) { bus[k].gain.value = 0; bus[k].connect(lim); } loops = {}; for (const k of ['wind', 'river', 'crowd']) loops[k] = loop(c, bus.amb, k); level(); }
    if (c.state !== 'running' && !document.hidden) c.resume().catch(() => { });
  }
  const level = () => { if (c) for (const k in bus) bus[k].gain.setTargetAtTime(conf.on ? conf[k] ** 1.6 : 0, c.currentTime, .05); };
  function set(k, v) { conf[k] = v; try { localStorage.setItem(KEY, JSON.stringify(conf)); } catch { } if (conf.on) start(); level(); }
  const WORK = new Set(['chop', 'knock', 'anvil', 'stone', 'mill', 'clash']);   // 混み合ったら鳴らさない音
  // v 大きさ、pan 左右、wait 遅らせる秒数
  function play(k, v = 1, pan = 0, wait = 0, to = 'fx') {
    if (!c || !conf.on || c.state !== 'running' || live > (WORK.has(k) ? 6 : 24) || v < .02) return; const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = v; p.pan.value = Math.max(-.8, Math.min(.8, pan)); g.connect(p); p.connect(bus[to]); live++;
    F[k](c, g, c.currentTime + .01 + wait); setTimeout(() => { live--; g.disconnect(); p.disconnect(); }, (wait + (k === 'bellL' ? 8 : k === 'bellM' ? 4.5 : WORK.has(k) || k === 'click' ? .9 : 2.6)) * 1000);
  }
  document.addEventListener('visibilitychange', () => { if (!c) return; if (document.hidden) c.suspend().catch(() => { }); else if (conf.on) c.resume().catch(() => { }); });

  // ---- 町の様子を見て鳴らす（0.2秒ごと） ----
  let was = null, last = {};
  const ok = (k, s) => { const n = performance.now(); if (n - (last[k] || -1e9) < s * 1000) return false; last[k] = n; return true; };
  // 町でいちばん大きな鐘
  const top = S => { const h = k => S.b.some(b => b.k === k && b.ok), d = S.b.find(b => b.k === 'dom'); return d && d.lv >= 3 ? 'bellL' : h('minster') || h('church') ? 'bellM' : 'bellS'; };
  const toll = (S, n = 1, v = 1) => { const k = top(S), gap = { bellL: 2.6, bellM: 1.5, bellS: .7 }[k]; for (let i = 0; i < n; i++) play(k, v, 0, i * gap); };
  function tick(S, cam, speed) {
    if (!c || !conf.on || c.state !== 'running') { was = null; return; } Mus.tick(c, bus.mus, S); const now = c.currentTime, W = innerWidth / 2, H = innerHeight / 2, m = Sim.month(S);
    // 画面の中央に近く、拡大しているほど大きい
    const hear = (x, y) => { const [a, b] = Art.iso(x, y), u = (a - cam.x) * cam.z / W, w = (b - cam.y) * cam.z / H, d = Math.hypot(u, w); return d > 1.25 ? null : { v: (1 - d / 1.25) ** .8 * Math.min(1, .3 + cam.z * .6), p: u * .7 }; };
    // 画面に映る川と木の割合
    let water = 0, wood = 0, pan = 0, N = Sim.N; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = cam.x + i * W / 3.5 / cam.z, b = cam.y + j * H / 3.5 / cam.z, x = Math.floor((a / 32 + b / 16) / 2), y = Math.floor((b / 16 - a / 32) / 2); if (x < 0 || y < 0 || x >= N || y >= N) continue; const T = S.T[y * N + x]; if (T === 1) { water++; pan += i / 3; } if (T === 2) wood++; }
    const cold = m === 12 || m <= 2, calm = speed ? 1 : .55, lv = (k, v, p = 0) => { loops[k].g.gain.setTargetAtTime(v, now, .5); loops[k].p.pan.setTargetAtTime(Math.max(-.6, Math.min(.6, p)), now, .5); };
    lv('wind', (cold ? .5 : .2 + (m >= 10 || m === 3 ? .1 : 0)) * calm); lv('river', Math.min(1, water / 9) * (cold ? .28 : .42) * calm * Math.min(1.2, .5 + cam.z * .5), water ? pan / water * .6 : 0);
    const mk = S.phase >= 3 && S.b.find(b => b.k === 'market' && b.ok), day = Math.floor(S.t) % 7 < 2, h = mk && speed && !S.raid ? hear(mk.x + 2, mk.y + 2) : null; lv('crowd', h ? h.v * (day ? .42 : .15) : 0, h ? h.p : 0);
    if (wood > 3 && !S.raid) { if (m >= 3 && m <= 8 && ok('bird', near(1.6, 5) * (speed ? 1 : 1.8))) play(m >= 4 && m <= 6 && R() < .14 ? 'cuckoo' : 'bird', near(.25, .6) * Math.min(1, wood / 14), near(-.8, .8), 0, 'amb'); if ((m === 8 || m === 9) && ok('insect', near(2.5, 5))) play('insect', near(.3, .6), near(-.7, .7), 0, 'amb'); }
    if (speed) {   // 映っている仕事の中から、少しずつ選んで鳴らす
      const L = []; for (const p of S.p) { const q = p.q; if (!q || p.path.length || !(q.w > 0)) continue; let k = { chop: 'chop', split: 'chop', build: 'knock', mill: 'mill' }[q.k]; if (q.k === 'make') { const b = S.b.find(b => b.id === q.b); k = b && { smith: 'anvil', quarry: 'stone', weave: 'knock' }[b.k]; } if (k === 'knock' && q.k === 'build') { const b = S.b.find(b => b.id === q.b); if (b && Sim.B[b.k].stone && R() < .5) k = 'stone'; } if (!k) continue; const e = hear(p.x, p.y); if (e) L.push([k, e]); }
      if (S.raid) for (const u of S.raid.u) if (u.fight) { const e = hear(u.x, u.y); if (e) L.push(['clash', e], ['clash', e]); }
      if (L.length && ok('work', near(.7, 2.4) / Math.min(1.7, 1 + L.length / 20) / (S.raid ? 2 : 1))) { const [k, e] = L[Math.floor(R() * L.length)], v = k === 'anvil' && !ok('anvil', 4) ? 0 : e.v * { clash: .75, anvil: .3 }[k] || e.v * .5; play(k, v * near(.7, 1), e.p); if (k === 'knock' || k === 'anvil') for (let i = 1; i < 1 + R() * 2; i++) play(k, v * near(.5, .8), e.p, i * near(.24, .3)); }
    }
    // 前に見た時との違いから、知らせの音を選ぶ
    const n = { S, ev: S.ev || 0, raid: S.raid ? 1 : 0, soon: S.raidAt ? 1 : 0, done: S.b.filter(b => b.ok).length + S.b.reduce((a, b) => a + (b.lv || 0), 0), money: S.money, ask: Object.values(S.rq).filter(v => v && v !== 2).length, over: S.over && !S.over.cont ? 1 : 0, m };
    if (was && was.S === S) {
      if (n.over && !was.over) S.over.win ? toll(S, 4) : play('bellL', .7);
      else if (n.raid && !was.raid) { play('horn', 1); play('horn', .8, 0, 2); } else if (n.soon && !was.soon && !n.raid) play('horn', .55);
      else if (was.raid && !n.raid) toll(S, 3, .8);
      else if (n.ev && n.ev !== was.ev) toll(S, 2, .7);
      else if (n.m !== was.m && speed && ok('month', 40)) { const b = S.b.find(b => ['dom', 'minster', 'church'].includes(b.k) && (b.ok || b.lv)), e = b && hear(b.x + 1, b.y + 1); if (b) toll(S, 1, e ? .25 + e.v * .3 : .16); }
      if (n.done > was.done && ok('done', 1.2)) play('done', .55); if (n.money >= was.money + 12 && ok('coin', 4)) play('coin', .5); if (n.ask > was.ask && ok('ask', 6)) play('ask', .5);
    }
    was = n;
  }
  return { F, noise, loop, conf, next: S => { start(); if (c && c.state === 'running') Mus.next(c, bus.mus, S); }, start, set, play, tick, get state() { return c ? c.state : 'none'; }, get live() { return live; } };
})();
