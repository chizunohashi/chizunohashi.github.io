{
let N = Sim.N;   // 地図の一辺。段階によって変わる
const $ = s => document.querySelector(s), { B, NAMES, CAMP } = Sim, { iso, put } = Art;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const PACE = .5;   // 1倍速で1秒に進む日数（1年=12分）
const KEY = 'lokator-save-1', calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cv = $('#c'), ctx = cv.getContext('2d');
let S, speed = 0, last = 1, started = false, tool = null, ghost = null, touchGhost = false, sel = null, cat = '仕事場', df = 'normal', rout = 0, tab = innerWidth > 700 ? 'req' : null, rec = null, touch = false, shown = 0;
const cam = { x: 0, y: 0, z: 1 };

// ---- アイコン（自作の線画） ----
const ic = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICON = {
  coin: ic('<ellipse cx="12" cy="15" rx="9" ry="6" fill="#7f8b91"/><ellipse cx="12" cy="11" rx="9" ry="6" fill="#d5dde0"/><path d="M12 7.4v7.2M8.6 11h6.8" stroke="#7f8b91" stroke-width="1.6"/>'),
  pop: ic('<circle cx="12" cy="7" r="4" fill="#eac09a"/><path d="M4 22c0-7 3-10 8-10s8 3 8 10z" fill="#d8627a"/>'),
  food: ic('<path d="M3 13c0-6 4-8 9-8s9 2 9 8v4c0 2-1 2-2 2H5c-1 0-2 0-2-2z" fill="#d9a04c"/><path d="M8 8l2 5M12 7l2 5M16 8l2 4" stroke="#8a5a22" stroke-width="1.8" fill="none"/>'),
  logs: ic('<rect x="6" y="7" width="16" height="10" fill="#8a5f3a"/><ellipse cx="6" cy="12" rx="4" ry="5" fill="#e0b67a"/><ellipse cx="6" cy="12" rx="1.7" ry="2.3" fill="#a87443"/>'),
  stone: ic('<path d="M3 10l9-4 9 4v8l-9 4-9-4z" fill="#a5957a"/><path d="M3 10l9-4 9 4-9 4z" fill="#efe4cb"/><path d="M3 10l9 4v8l-9-4z" fill="#d9cbae"/>'),
  fire: ic('<path d="M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-4 3-5 4-8 1 2 2 2 3 3 1-3 0-5 0-8z" fill="#f0902f"/><path d="M12 12c2 3 4 3 4 6a4 4 0 0 1-8 0c0-3 3-3 4-6z" fill="#ffd75e"/>'),
};

// ---- 絵の用意 ----
const cache = {}; const spr = (k, f) => cache[k] || (cache[k] = f());
const gcv = document.createElement('canvas'); let gkey = '', gt = 0;
const snowy = () => [12, 1, 2].includes(Sim.month(S));
const inv = (a, b) => Art.flat ? [a / Art.C + N / 2, b / Art.C] : [(a / 32 + b / 16) / 2, (b / 16 - a / 32) / 2];
const bspr = (k, s = snowy(), lv = 4) => spr(`b${k}${s}${Sim.STAGE[k] || Sim.LEVELS[k] && k !== 'field' ? lv : ''}`, () => Art.building(k, s, lv));

function resize() { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; cam.d = d; }
function center(x, y, z) { const [a, b] = iso(x, y); cam.x = a; cam.y = b; if (z) cam.z = z; clampCam(); }
function clampCam() { cam.z = Math.max(.4, Math.min(2.4, cam.z)); if (Art.flat) { const H = N * Art.C; cam.y = Math.max(80, Math.min(H - 80, cam.y)); cam.x = Math.max(80 - H / 2, Math.min(H / 2 - 80, cam.x)); return; } const H = N * 32; cam.y = Math.max(120, Math.min(H - 60, cam.y)); const w = N * 32 * (1 - Math.abs(cam.y - H / 2) / (H / 2)) + 100; cam.x = Math.max(-w, Math.min(w, cam.x)); }
const toWorld = (sx, sy) => { const a = (sx - innerWidth / 2) / cam.z + cam.x, b = (sy - innerHeight / 2) / cam.z + cam.y; return inv(a, b); };
function setView(v) { const [x, y] = inv(cam.x, cam.y); Art.view(v); cam.z = Math.max(.4, Math.min(2.4, cam.z * (v ? 1.15 : 1 / 1.15))); center(x, y); try { localStorage.setItem('lokator-view', v ? 1 : 0); } catch {} if (old) old = null; ts = { z: 0, m: new Map() }; viewBtn(); }
const viewBtn = () => { const b = $('#viewb'); b.textContent = Art.flat ? '斜め' : '2D'; b.setAttribute('aria-label', Art.flat ? '斜めから見た絵に切り替える' : '真上から見た2Dに切り替える'); b.title = b.getAttribute('aria-label') + '（V）'; };

const flakes = Array.from({ length: 90 }, (_, i) => [Art.hash(i, 1), Art.hash(i, 2), .5 + Art.hash(i, 3)]);
// ---- 動かない物の絵を取っておく仕組み ----
// scene が町を見て「物」の一覧 st を作り、変わった物のある升だけ印をつける。tiles が升を描いて並べる
// 物：{ k 奥行き, x, y, w, h 範囲, f 描き方, s 絵, flat 人を隠さない, sig 見た目の印 }
let st = [], stm = new Map(), cellSig = [], grid = new Map(), live = { mills: [], smoke: [], burn: [], guards: new Set(), holy: new Set() }, scT = 0, scG = '', scX = '';
const GC = 96, TP = 512; let ts = { z: 0, m: new Map() }, old = null, zT = 0, zV = 0, bg = '#000';
const outline = (g, b, d) => { g.strokeStyle = '#f2cf55'; g.lineWidth = 2.5; g.beginPath(); for (const [i, q] of [[0, 0], [d.w, 0], [d.w, d.h], [0, d.h], [0, 0]].entries()) { const [u, v] = iso(b.x + q[0], b.y + q[1]); i ? g.lineTo(u, v) : g.moveTo(u, v); } g.stroke(); };
const spot = (k, s, a, b, x = {}) => ({ k, s, x: a - s.ox, y: b - s.oy, w: s.w, h: s.h, f: g => put(g, s, a, b), ...x });
function soil(a, b, w, h) { for (const T of [ts, old]) if (T) for (const q of T.m.values()) if (a < q.x + TP / T.z && a + w > q.x && b < q.y + TP / T.z && b + h > q.y) q.bad = 1; }
function scene(m, sn, now) {
  const k = `${Art.flat}|${S.nocamp ? 1 : 0}|${m}|${Object.keys(S.road).length}|${S.b.length}|${S.seed}|${N}`, G = `${Art.flat}|${m}|${S.seed}|${N}|${laying || drag ? 1 : 0}`, X = `${sel && sel.b}|${gkey === ''}`;
  if (G === scG && X === scX && k === gkey && now - scT < 120) return; scT = now;
  if (k !== gkey || S.dirty && now / 1000 - gt > 1.5) { gkey = k; gt = now / 1000; delete S.dirty; Art.ground(S, gcv, N > 48 ? .9 : 1.25); bg = sn ? '#8ba4a6' : Art.lerp(Art.GR[m], '#1c3a30', .72); soil(-1e9, -1e9, 2e9, 2e9); }
  if (G !== scG) { cellSig = []; stm.clear(); st = []; soil(-1e9, -1e9, 2e9, 2e9); } scG = G; scX = X;
  const fade = laying || drag, put1 = (id, sig, make) => { seen.add(id); const o = stm.get(id); if (o && o.sig === sig) return; const n = make(); n.sig = sig; stm.set(id, n); change = 1; if (o) soil(o.x, o.y, o.w, o.h); soil(n.x, n.y, n.w, n.h); }; let change = 0; const seen = new Set();
  const W = S.wall || {}, WP = S.wp || {}, WS = S.ws || {}, PL = S.plant || {}, on = i => W[i] || WP[i] ? 1 : 0;
  for (let i = 0; i < N * N; i++) {
    const T = S.T[i], w = W[i], p = WP[i] && T !== 2; let sig = 0;
    if (w || p) sig = 1000 + (w ? 1 : 0) + (WS[i] ? 2 : 0) + (WP[i] === 2 ? 4 : 0) + (Sim.isGate(S, i) ? 8 : 0) + 16 * (on(i - 1) + 2 * on(i + 1) + 4 * on(i - N) + 8 * on(i + N)) + 256 * (w ? Math.ceil(Math.min(1, w / (WS[i] ? Sim.STONE : Sim.WALL)) * 10) : 0);
    else if (PL[i]) sig = 9; else if (S.occ[i]) sig = 0; else if (T === 2) sig = S.mark[i] ? 3 : 2; else if (T === 4) sig = 4; else if (T === 3) sig = S.road[i] ? 0 : 5; else if (S.bush[i] !== undefined) sig = S.bush[i] > 4 ? 6 : 7;
    if (cellSig[i] === sig) continue; const o = stm.get(i); if (o) { soil(o.x, o.y, o.w, o.h); stm.delete(i); change = 1; } cellSig[i] = sig; if (!sig) continue; change = 1;
    const x = i % N, y = Math.floor(i / N), h = Art.hash(x, y), ox = x + .3 + h * .4, oy = y + .3 + Art.hash(y, x + 3) * .4, [a, b] = iso(ox, oy); let n;
    if (Art.flat) { const [u, v] = iso(x, y), C = Art.C, f = sig >= 1000 ? g => Art.wallTop(g, S, i, !w, sn) : g => { if (sig === 9) { g.globalAlpha = .5; Art.dotTop(g, 's', x + .5, y + .5, m); g.globalAlpha = 1; return; } if (fade && T === 2) g.globalAlpha = .35; Art.dotTop(g, T === 2 ? 't' : T === 4 ? 's' : T === 3 ? 'k' : 'u', ox, oy, m, h >= .5, sig === 6); g.globalAlpha = 1; if (sig === 3) { g.strokeStyle = '#f2cf55'; g.lineWidth = 3; g.beginPath(); g.moveTo(a - 6, b - 6); g.lineTo(a + 6, b + 6); g.moveTo(a + 6, b - 6); g.lineTo(a - 6, b + 6); g.stroke(); } }; n = { k: sig >= 1000 ? 5000 : 0, x: u - 12, y: v - 12, w: C + 24, h: C + 24, flat: 1, f }; }
    else if (sig >= 1000) { const pl = !w, [u, v] = iso(x, y); n = spot(x + y + 1, spr(`W${sig}|${sn}|${(x + y) % 5 ? 1 : 0}`, () => Art.sprite(72, 118, 36, 82, g => { g.translate(-u, -v); Art.wall(g, S, i, pl, sn); })), u, v); }
    else if (sig === 9) { const [u, v] = iso(x + .5, y + .5), s = spr('sap', () => Art.sapling(false)); n = spot(-800, s, u, v, { flat: 1, f: g => { g.globalAlpha = .5; put(g, s, u, v); g.globalAlpha = 1; } }); }
    else if (T === 2) { const kd = h < .5 ? 0 : h < .82 ? 1 : 2, v = Math.floor(h * 97) % 2, s = spr(`t${kd}${v}${m}`, () => Art.tree(kd, v, m)); n = spot(ox + oy, s, a, b, fade || sig === 3 ? { flat: fade ? 1 : 0, f: g => { if (fade) g.globalAlpha = .3; put(g, s, a, b); g.globalAlpha = 1; if (sig === 3) { g.strokeStyle = '#f2cf55'; g.lineWidth = 3; g.beginPath(); g.moveTo(a - 5, b - 17); g.lineTo(a + 5, b - 7); g.moveTo(a + 5, b - 17); g.lineTo(a - 5, b - 7); g.stroke(); } } } : {}); }
    else if (T === 4) n = spot(ox + oy, spr(`sap${sn}`, () => Art.sapling(sn)), a, b);
    else if (T === 3) n = spot(ox + oy - .4, spr(`s${sn}`, () => Art.stump(sn)), a, b, { flat: 1 });
    else n = spot(ox + oy, spr(`u${sig === 6}${sn}`, () => Art.bush(sig === 6, sn)), a, b);
    stm.set(i, n); soil(n.x, n.y, n.w, n.h);
  }
  const home = new Set(S.h.map(h => h.home)), busy = new Set(S.p.map(p => p.job)), day = Sim.date(S).d; live = { mills: [], smoke: [], burn: [], guards: new Set(), holy: new Set() };
  for (const b of S.b) {
    const d = B[b.k], on = sel && sel.b === b.id ? 1 : 0, id = `b${b.id}`, [a, c] = iso(b.x, b.y), flat = Art.flat ? { x: a - 4, y: c - 4, w: d.w * Art.C + 10, h: d.h * Art.C + 10, flat: 1 } : { x: a - d.h * 32 - 3, y: c - 14, w: (d.w + d.h) * 32 + 6, h: (d.w + d.h) * 16 + 20, flat: 1 };
    if (b.k === 'guard') live.guards.add(b.id); if (Sim.holy(b)) live.holy.add(b.id); if (b.k === 'castle') live.castle = b.id;
    if (b.k === 'field' && b.ok) {
      const s = b.st, f = Math.floor((s === 'sow' ? b.prog / Sim.SOW : s === 'ripe' ? b.prog / Sim.REAP : 0) * 12), turn = day > 12 && (b.crop === 'rye' ? m === 6 : m === 7), base = s === 'fallow' ? 'fallow' : s === 'sow' ? 'till' : s === 'grow' ? S.t - b.sown < 14 ? 'seed' : turn ? 'gold' : 'green' : s === 'ripe' ? 'gold' : s === 'done' ? 'stub' : 'till', don = s === 'sow' ? 'seed' : 'stub', n = s === 'sow' || s === 'ripe' ? Math.ceil((s === 'sow' ? b.prog / Sim.SOW : b.prog / Sim.REAP) * 12) : 0;
      put1(id, `${b.x},${b.y}${base}${n}${sn}${on}|${b.lv || 0}`, () => ({ k: -1000, ...flat, f: g => { for (let i = 0; i < 12; i++) Art.flat ? Art.bed(g, b.x + i % 4, b.y + Math.floor(i / 4), i < n ? don : base, sn) : put(g, Art.crop(i < n ? don : base, sn), ...iso(b.x + i % 4, b.y + Math.floor(i / 4))); if (Art.flat) { g.strokeStyle = ['rgba(60,40,20,.5)', '#6d4b30', '#cdbf9f'][b.lv || 0]; g.lineWidth = b.lv ? 3 : 1.5; g.strokeRect(a + 1, c + 1, d.w * Art.C - 2, d.h * Art.C - 2); } else if (b.lv) Art.plot(g, b.x, b.y, b.lv, sn); if (on) outline(g, b, d); } })); continue; }
    if (Art.flat) { const q = b.ok ? 16 : Math.floor(16 * b.prog / Sim.workOf(b)), lv = b.lv || 0;
      put1(id, `F${b.k}${b.x},${b.y}|${q}|${lv}${sn}${on}`, () => ({ k: b.k === 'bridge' ? -900 : 100, ...flat, f: g => {
        if (!b.ok && !(Sim.STAGE[b.k] && lv)) { Art.poly(g, sn ? '#a89c88' : '#a98c58', [b.x + .06, b.y + .06], [b.x + d.w - .06, b.y + .06], [b.x + d.w - .06, b.y + d.h - .06], [b.x + .06, b.y + d.h - .06]); g.globalAlpha = .3; }
        Art.roof(g, b.k, b.x, b.y, lv, sn, cam.z, b.ok || lv ? d.n : ''); g.globalAlpha = 1; if (!b.ok) { const W = d.w * Art.C - 12; g.fillStyle = '#20302a'; g.fillRect(a + 6, c + d.h * Art.C - 13, W, 7); g.fillStyle = '#f2cf55'; g.fillRect(a + 7, c + d.h * Art.C - 12, (W - 2) * q / 16, 5); } if (on) outline(g, b, d); } }));
      if (b.ok && b.burn) live.burn.push(b); continue; }
    if (b.k === 'bridge') { const q = b.ok ? 9 : Math.floor(8 * b.prog / d.work), s = bspr('bridge', sn); put1(id, `${b.x},${b.y}${q}${sn}${on}`, () => spot(-900, s, a, c, { flat: 1, f: g => { g.globalAlpha = b.ok ? 1 : .3 + q / 16; put(g, s, a, c); g.globalAlpha = 1; if (on) outline(g, b, d); } })); continue; }
    const STG = Sim.STAGE[b.k], lv = STG ? Math.max(1, b.lv || 0) : Sim.LEVELS[b.k] && b.k !== 'field' ? b.lv || 4 : 4, q = b.ok ? 99 : Math.floor(16 * b.prog / Sim.workOf(b));
    put1(id, `${b.k}${b.x},${b.y}|${q}|${lv}${b.lv || 0}${sn}${on}`, () => {
      const s = bspr(b.k, sn, lv), k = b.x + b.y + (d.w + d.h) / 2, n = spot(k, s, a, c); n.x -= 4; n.w += 8; n.h += 6; if (b.ok && !on) { n.x += 4; n.w -= 8; n.h -= 6; return n; } n.s = b.ok ? s : null; n.y -= STG ? 90 : 14; n.h += STG ? 90 : 14; const p = q / 16;
      n.f = g => { if (on) outline(g, b, d); if (b.ok) return put(g, s, a, c);
        if (STG && b.lv && !b.ok) {   // 工事中の大聖堂：できた所までと、足場と吊り上げ機
          const f = p, nx = bspr(b.k, sn, b.lv + 1), h = nx.h * f * .9, sc = nx.c.height / nx.h; put(g, s, a, c); if (f > .02) g.drawImage(nx.c, 0, (nx.h - h) * sc, nx.c.width, h * sc, a - nx.ox, c - nx.oy + nx.h - h, nx.w, h);
          const w = '#8a6037', H = 60 + f * 70, [u0, u1] = b.k === 'castle' ? b.lv === 1 ? [1.4, 3.3] : [1, 5] : b.lv === 1 ? [1.8, 4.6] : [4.4, 5.8], Y = b.k === 'castle' ? b.lv === 1 ? 3.1 : 5.6 : 3.7; for (let u = u0; u <= u1 + .01; u += .47) Art.line(g, w, 2, [b.x + u, b.y + Y, 0], [b.x + u, b.y + Y, H]); for (let z = 18; z < H; z += 18) Art.line(g, '#b98f5e', 2.4, [b.x + u0, b.y + Y, z], [b.x + u1, b.y + Y, z]);
          Art.line(g, w, 3.4, [b.x + u1 + .1, b.y + Y + .1, 0], [b.x + u1 + .1, b.y + Y + .1, H + 34]); Art.line(g, w, 3, [b.x + u1 + .1, b.y + Y + .1, H + 34], [b.x + u1 - 1.1, b.y + Y + .1, H + 46]); Art.line(g, '#3b2a1b', 1.1, [b.x + u1 - 1.1, b.y + Y + .1, H + 46], [b.x + u1 - 1.1, b.y + Y + .1, H * .5]); return; }
        Art.poly(g, sn ? '#a89c88' : '#a98c58', [b.x + .08, b.y + .08], [b.x + d.w - .08, b.y + .08], [b.x + d.w - .08, b.y + d.h - .08], [b.x + .08, b.y + d.h - .08]);
        for (const [u, v] of [[.1, .1], [d.w - .1, .1], [d.w - .1, d.h - .1], [.1, d.h - .1]]) Art.line(g, '#6d4b2d', 2.4, [b.x + u, b.y + v, 0], [b.x + u, b.y + v, 12]);
        const h = s.h * p * .88 + 10 * p, sc = s.c.height / s.h; if (p > 0) g.drawImage(s.c, 0, (s.h - h) * sc, s.c.width, h * sc, a - s.ox, c - s.oy + s.h - h, s.w, h); };
      n.sx = a - s.ox; n.sy = c - s.oy; return n;
    });
    if (!b.ok) continue; const up = (u, v, h) => live.smoke.push([...iso(b.x + u, b.y + v, h), b.id]);
    if (b.burn) live.burn.push(b); if (b.k === 'mill') live.mills.push(b); if ((b.k === 'brew' || b.k === 'smith') && busy.has(b.id)) up(...b.k === 'brew' ? [[.56, .65, 58], [.56, .6, 68], [.5, .5, 86]][b.lv || 0] : [[.56, .65, 58], [.56, .65, 62], [.56, .65, 80]][b.lv || 0]); if (b.k === 'bake' && S.stock.flour >= 1) up(...[[1.5, 1.05, 40], [1.4, 1.3, 26], [1.43, .43, 82]][Math.min(2, b.lv || 0)]);
    if (Sim.isHome(b) && !b.burn && home.has(b.id) && S.stock.fire > 0 && Sim.cold(S)) b.k === 'house' ? up(.72, 1.03, 54) : up(.59, .88, { town: 81, stoneh: 100, block: 116 }[b.k]);
  }
  // 野営地
  const cx = CAMP.x + .5, cy = CAMP.y + .5, w = spr(`w${sn}`, () => Art.wagon(sn)), obj = (id, x, y, s, e = 0) => put1(id, `${x},${y}${sn}`, () => spot(x + y + e, s, ...iso(x, y), Art.flat ? { flat: 1 } : {})); if (!S.nocamp) [[-1.5, -1.6], [.7, -2]].forEach(([x, y], i) => obj(`w${i}`, cx + x, cy + y, w));
  if (S.phase >= 3 && R(S.t) % 7 < 2 && !S.raid) for (const b of S.b) if (b.k === 'market' && b.ok) [[4.7, .8], [4.6, 2.3], ...(S.guild.trade || S.t < (S.fair || 0) ? [[-.7, 1.6]] : [])].forEach(([x, y], i) => obj(`m${b.id}${i}`, b.x + x, b.y + y, w));
  const homeless = S.h.filter(h => !h.home).length; if (S.nocamp) { if (homeless) Sim.pitches(S, Math.min(14, homeless)).forEach(([x, y], i) => obj(`n${i}`, x + .5, y + .5, spr(`n${i % 3}${sn}`, () => Art.tent(i % 3, sn)))); } else [[-2.1, .3], [2, -.4], [-1.7, 1.8], [1.9, 1.2], [.1, 2.3], [-2.3, -.9], [2.1, 2.3], [-3, 1.1], [3, .5], [-2.9, 2.7], [1, 3], [-1, 3], [3, 1.6], [-3.1, -.1]].slice(0, homeless).forEach(([x, y], i) => obj(`n${i}`, cx + x, cy + y, spr(`n${i % 3}${sn}`, () => Art.tent(i % 3, sn))));
  if (!S.nocamp) for (let i = 0; i < Math.min(6, Math.ceil(S.stock.logs / 25)); i++) put1(`l${i}`, 'l', () => { const [u, v] = iso(cx + .7 + i * .2, cy + .9, 3); return { k: cx + cy + .9 + i * .1, x: u - 8, y: v - 28, w: 48, h: 36, f: g => { Art.line(g, '#7b5535', 6, [cx + .7 + i * .2, cy - .2 + i * .02, 3], [cx + .7 + i * .2, cy + .9, 3]); Art.disc(g, '#dcb177', u, v, 3); } }; });
  for (const [id, o] of stm) if (typeof id === 'string' && !seen.has(id)) { soil(o.x, o.y, o.w, o.h); stm.delete(id); change = 1; }
  if (!change) return; st = [...stm.values()].sort((a, b) => a.k - b.k); grid = new Map();
  st.forEach((o, n) => { o.n = n; if (o.flat) return; for (let y = Math.floor(o.y / GC); y <= Math.floor((o.y + o.h) / GC); y++) for (let x = Math.floor(o.x / GC); x <= Math.floor((o.x + o.w) / GC); x++) { const k = x * 1000 + y, l = grid.get(k); l ? l.push(o) : grid.set(k, [o]); } });
}
// 升をひとつ描く
function bake(T, q) {
  const g = q.c.getContext('2d', { alpha: false }), z = T.z, e = TP / z; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, TP, TP); g.setTransform(z, 0, 0, z, -q.i * TP, -q.j * TP); g.lineCap = 'round';
  Art.flat ? g.drawImage(gcv, -N * Art.C / 2, 0, N * Art.C, N * Art.C) : g.drawImage(gcv, -N * 32, -4, N * 64, N * 32 + 40); for (const o of st) if (o.x < q.x + e && o.x + o.w > q.x && o.y < q.y + e && o.y + o.h > q.y) o.f(g); q.bad = 0;
}
const lay1 = (g, T, z, tx, ty) => { const e = TP / T.z * z, w = e === TP ? TP : e + .7; for (const q of T.m.values()) { const x = q.x * z + tx, y = q.y * z + ty; if (x < cv.width && y < cv.height && x + e > 0 && y + e > 0) g.drawImage(q.c, x, y, w, w); } };
function tiles(g, z, tx, ty, now) {
  if (z !== zV) { zV = z; zT = now; }
  if (z !== ts.z && (!ts.m.size || now - zT > 130)) { if (ts.m.size) old = ts; ts = { z, m: new Map() }; }   // 拡大縮小の途中は、前の絵を伸び縮みさせる
  const same = z === ts.z; if (!same || old) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
  if (same) {
    const i0 = Math.floor(-tx / TP), i1 = Math.floor((cv.width - tx - 1) / TP), j0 = Math.floor(-ty / TP), j1 = Math.floor((cv.height - ty - 1) / TP), t0 = performance.now(); let miss = 0; const todo = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = ts.m.get(`${i},${j}`); if (!q || q.bad) todo.push([q ? 1 : 0, Math.hypot(i - (i0 + i1) / 2, j - (j0 + j1) / 2), i, j, q]); }
    todo.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, , i, j, q0] of todo) { if (performance.now() - t0 > 9 && (q0 || old)) { if (!q0) miss = 1; continue; } let q = q0; if (!q) { let c; if (ts.m.size > (i1 - i0 + 3) * (j1 - j0 + 3)) { let r = null, D = 0; for (const [k, v] of ts.m) { const d = Math.max(i0 - v.i, v.i - i1, j0 - v.j, v.j - j1); if (d > D) { D = d; r = k; } } if (r) { c = ts.m.get(r).c; ts.m.delete(r); } } if (!c) { c = document.createElement('canvas'); c.width = c.height = TP; } q = { i, j, x: i * TP / z, y: j * TP / z, c }; ts.m.set(`${i},${j}`, q); } bake(ts, q); }
    if (old && !miss) { for (const q of old.m.values()) q.c.width = 0; old = null; }
  }
  if (old) lay1(g, old, z, tx, ty); lay1(g, ts, z, tx, ty);
}
// 絵のどこに色があるかの目の粗い表（0 なし、1 一部、2 全面）
const MC = 5; let probe = null;
function mask(s) {
  if (s.m) return s.m; const c = s.c, W = Math.ceil(s.w / MC), H = Math.ceil(s.h / MC), r = c.width / s.w * MC, m = new Uint8Array(W * H), p = probe || (probe = document.createElement('canvas')); p.width = c.width; p.height = c.height; const g = p.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0); const D = g.getImageData(0, 0, c.width, c.height).data;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { let some = 0, all = 1; for (let y = Math.floor(v * r); y < Math.min(c.height, Math.ceil((v + 1) * r)); y++) for (let x = Math.floor(u * r); x < Math.min(c.width, Math.ceil((u + 1) * r)); x++) { const a = D[(y * c.width + x) * 4 + 3]; if (a > 0) some = 1; if (a < 250) all = 0; } m[v * W + u] = some + (some && all); }
  s.mw = W; return s.m = m;
}
// 動く物の手前にある家や木のうち、実際に重なる所を調べる。すっかり隠れるなら null
const none = [];
function front(k, x, y, w, h) {
  let l; const X0 = Math.floor(x / GC), X1 = Math.floor((x + w) / GC), Y0 = Math.floor(y / GC), Y1 = Math.floor((y + h) / GC);
  if (X0 === X1 && Y0 === Y1) l = grid.get(X0 * 1000 + Y0) || none; else { const s = new Set(); for (let v = Y0; v <= Y1; v++) for (let u = X0; u <= X1; u++) for (const o of grid.get(u * 1000 + v) || none) s.add(o); l = [...s].sort((a, b) => a.n - b.n); }
  let out = none; for (const o of l) {
    if (o.k <= k || o.x >= x + w || o.x + o.w <= x || o.y >= y + h || o.y + o.h <= y) continue; const s = o.s; if (!s) { if (out === none) out = []; out.push([o]); continue; }
    const ox = o.sx === undefined ? o.x : o.sx, oy = o.sy === undefined ? o.y : o.sy, a = Math.max(x, ox), b = Math.max(y, oy), c = Math.min(x + w, ox + s.w), d = Math.min(y + h, oy + s.h); if (c <= a || d <= b) continue;
    const m = mask(s), W = s.mw, u0 = Math.floor((a - ox) / MC), u1 = Math.min(W - 1, Math.floor((c - ox - .01) / MC)), v0 = Math.floor((b - oy) / MC), v1 = Math.floor((d - oy - .01) / MC); let p0 = 1e9, p1 = -1, q0 = 1e9, q1 = -1, full = a === x && b === y && c === x + w && d === y + h;
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const e = m[v * W + u]; if (e < 2) full = false; if (e) { if (u < p0) p0 = u; if (u > p1) p1 = u; if (v < q0) q0 = v; q1 = v; } }
    if (full) return null; if (p1 < 0) continue; const A = Math.max(a, ox + p0 * MC), C = Math.min(c, ox + (p1 + 1) * MC), E = Math.max(b, oy + q0 * MC), F = Math.min(d, oy + (q1 + 1) * MC); if (out === none) out = []; out.push([o, s, ox, oy, A, E, C - A, F - E]);
  }
  return out;
}
function cover(g, l, x, y, w, h) {
  for (const [o, s, ox, oy, a, b, c, d] of l) { if (!s) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); o.f(g); g.restore(); continue; } const r = s.c.width / s.w, q = s.c.height / s.h; g.drawImage(s.c, (a - ox) * r, (b - oy) * q, c * r, d * q, a, b, c, d); }
}
function draw(t) {
  Sim.use(S); N = Sim.N;
  const m = Sim.month(S), sn = snowy(), g = ctx, z = cam.z * cam.d, now = performance.now();
  fresh = 0; scene(m, sn, now);
  // 取っておいた絵を並べる。升目がにじまないよう、位置は画素に合わせる
  const tx = Math.round(cv.width / 2 - cam.x * z), ty = Math.round(cv.height / 2 - cam.y * z); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; tiles(g, z, tx, ty, now);
  g.setTransform(z, 0, 0, z, tx, ty); g.lineCap = 'round';
  const x0 = cam.x - innerWidth / 2 / cam.z - 60, x1 = cam.x + innerWidth / 2 / cam.z + 60, y0 = cam.y - innerHeight / 2 / cam.z - 60, y1 = cam.y + innerHeight / 2 / cam.z + 110;
  const vis = (a, b) => a > x0 && a < x1 && b > y0 && b < y1;
  // 動く物。L の要素は [奥行き, 描き方, 左, 上, 幅, 高さ]
  const L = [], add = (k, f, x, y, w, h) => L.push([k, f, x, y, w, h]), far = cam.z < .62 && !S.raid;
  // 川のきらめき
  for (let i = 0; i < N * 1.25; i++) { const y = (i * .8 + (calm ? 0 : t * .5)) % N, r = Sim.riverX(y) + (Art.hash(i, 5) - .5) * 3, [a, b] = iso(r, y); if (!vis(a, b) || S.br && S.br[Sim.I(Math.floor(r), Math.floor(y))]) continue; const [c, d] = iso(r + .05, y + .5); add(r + y, () => { g.globalAlpha = .4 * Math.sin(Math.PI * y / N) + .08; g.strokeStyle = '#d9f0f2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.globalAlpha = 1; }, Math.min(a, c) - 1, Math.min(b, d) - 1, Math.abs(c - a) + 2, Math.abs(d - b) + 2); }
  if (!Art.flat) for (const b of live.mills) { const ea = Sim.east(b.x, b.y), [a, c] = ea ? iso(b.x + .02, b.y + 1.72, 10) : iso(b.x + 1.75, b.y + 1.05, 10); if (vis(a, c)) add(b.x + b.y + 2.01, () => Art.wheel(g, a, c, calm || m <= 2 ? .3 : t * .9), a - 24, c - 24, 48, 48); }
  if (!S.nocamp) { const [a, b] = iso(CAMP.x + .5, CAMP.y + .5); if (vis(a, b) && (S.stock.fire > 0 || !Sim.cold(S))) add(CAMP.x + CAMP.y + 1, () => Art.flame(g, a, b, calm ? 0 : t), a - 12, b - 24, 24, 30); }
  const guards = live.guards;
  for (const p of S.p) {
    const [a, b] = iso(p.x, p.y); if (!vis(a, b)) continue; const on = sel && sel.p === p.id, gd = guards.has(p.job), pr = live.holy.has(p.job), kn = live.castle && p.job === live.castle && p.rk !== 'x' || gd && p.rk === 'k', rl = kn || gd || p.rk === 'x'; if (p.inn && !on) continue;
    if (far && !on) { const s = spr(`o${p.a < 12 ? 1 : 0}${rl ? 'g' : pr ? 'h' : p.c}${p.s}`, () => Art.sprite(14, 25, 6, 22, g => Art.dot(g, p, 0, 0, rl ? 'guard' : pr ? 'priest' : ''))); add(p.x + p.y, () => put(g, s, a, b), a - 6, b - 21, 13, 23); continue; }
    const n = p.path[0], dx = n === undefined ? (p.id % 2 ? 1 : -1) : (n % N + .5 - p.x) - (Art.flat ? 0 : Math.floor(n / N) + .5 - p.y);
    add(p.x + p.y, () => { if (on) { g.strokeStyle = '#f2cf55'; g.lineWidth = 2; g.beginPath(); g.ellipse(a, b, 10, 5, 0, 0, 7); g.stroke(); } folk(g, p, a, b, calm ? 0 : t, dx < 0, pr ? 'priest' : kn ? 'knight' : p.rk ? p.rk === 'c' ? 'captain' : p.rk === 'x' ? 'bow' : 'soldier' : rl || S.raid && S.raid.khan && p.q && p.q.k === 'fight' ? 'guard' : ''); }, a - (kn ? 24 : 15), b - (kn ? 50 : 34), kn ? 48 : 30, kn ? 56 : 40);
  }
  for (const u of S.raid ? S.raid.u : []) { const [a, b] = iso(u.x, u.y), n = u.path[0], dx = n === undefined ? 1 : (n % N + .5 - u.x) - (Math.floor(n / N) + .5 - u.y); vis(a, b) && add(u.x + u.y, () => { Art.person(g, { ...u, path: u.fight || u.hit ? [] : u.path, carry: u.loot ? { k: u.loot.k === 'logs' ? 'logs' : 'grain' } : null }, a, b, calm ? 0 : t, dx < 0, S.raid.khan ? 'khan' : S.raid.lord ? 'lord' : 'foe'); }, a - 24, b - 50, 48, 56), vis(a, b) && add(998, () => { g.fillStyle = '#d8432f'; g.beginPath(); g.moveTo(a - 6, b - 41); g.lineTo(a + 6, b - 41); g.lineTo(a, b - 33); g.fill(); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(a - 9, b - 30, 18, 3); g.fillStyle = '#d8432f'; g.fillRect(a - 9, b - 30, 18 * Math.max(0, u.hp) / (S.raid.khan ? 115 : S.raid.lord ? 125 : 90), 3); }); }
  if (S.raid) for (const b of S.b) if (b.aim) { const u = S.raid.u.find(u => u.id === b.aim); if (!u) continue; const f = calm ? .5 : (t * 1.6 + b.id * .3) % 1, [a, c] = iso(b.x + .5, b.y + .5, 66 + (b.k === 'tower' ? (b.lv || 0) * 13 : 0)), [p, q] = iso(u.x, u.y, 12), x = a + (p - a) * f, y = c + (q - c) * f - Math.sin(f * Math.PI) * 16, l = Math.hypot(p - a, q - c) || 1; add(999, () => { g.strokeStyle = '#3b2a1b'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x - (p - a) / l * 12, y - (q - c) / l * 12 + (f - .5) * -6); g.stroke(); }); }
  for (const d of S.deer) { const [a, b] = iso(d.x, d.y); if (vis(a, b)) add(d.x + d.y, () => Art.deer(g, d, a, b, calm ? 0 : t), a - 18, b - 32, 36, 36); }
  L.sort((a, b) => a[0] - b[0]); for (const [k, f, x, y, w, h] of L) { if (!w) { f(); continue; } const l = front(k, x, y, w, h); if (l === null) continue; f(); if (l.length) cover(g, l, x, y, w, h); }
  // 煙と火は屋根より上なので、最後に描く
  for (const [x, y, id] of live.smoke) if (vis(x, y)) smoke(g, x, y, t + id, cam.z < .62 ? 2 : 4);
  for (const b of live.burn) { if (!vis(...iso(b.x, b.y))) continue; for (const [u, v, h] of [[.5, .8, 22], [1.1, 1.3, 14], [1.4, .7, 30], [.8, 1.6, 6]]) Art.flame(g, ...iso(b.x + u, b.y + v, h), calm ? 0 : t + u); smoke(g, ...iso(b.x + 1, b.y + 1, 50), t); smoke(g, ...iso(b.x + 1.3, b.y + .7, 40), t + 1.3); }
  // 要望のある人の吹き出し
  for (const r of started ? Sim.reqView(S) : []) { if (r.under) continue; const [a, b0] = iso(r.p.x, r.p.y); if (!vis(a, b0)) continue; const b = b0 - 25 - (calm ? 0 : Math.abs(Math.sin(t * 2.4)) * 3); g.fillStyle = '#fffdf4'; g.strokeStyle = '#1d3a34'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a - 3, b - 4); g.lineTo(a, b + 2); g.lineTo(a + 4, b - 4); g.roundRect(a - 9, b - 23, 18, 19, 6); g.stroke(); g.fill(); g.fillStyle = '#d8432f'; g.fillRect(a - 1.6, b - 20, 3.2, 8.5); Art.disc(g, '#d8432f', a, b - 8, 1.9); }
  if (rec && tool && B[tool]) { const d = B[tool], { x, y } = rec, q = [[0, 0], [d.w, 0], [d.w, d.h], [0, d.h]].map(([u, v]) => iso(x + u, y + v)); g.strokeStyle = '#fffdf4'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); q.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke(); g.setLineDash([]); if (!touchGhost) { const [a, b] = iso(x + d.w / 2, y + d.h / 2); g.font = "700 14px 'Zen Kaku Gothic New',sans-serif"; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#1d3a34'; g.strokeText('おすすめ', a, b + 5); g.fillStyle = '#fffdf4'; g.fillText('おすすめ', a, b + 5); } }
  drawLay(g);
  { const q = sel && sel.b && !tool && S.b.find(b => b.id === sel.b); if (q && Sim.kinOf(q.k)) { ring(g, q.k, q.x, q.y, Sim.rOf(q)); dryMark(g, Sim.kinOf(q.k)); } }
  // 建てる場所の下見
  if (ghost && tool && B[tool] && !laying) {
    const d = B[tool], { x, y } = ghost, bad = Sim.canPlace(S, tool, x, y), c = bad ? 'rgba(216,67,47,.5)' : 'rgba(156,207,106,.5)';
    if (d.r) ring(g, tool, x, y, d.r);
    if (Sim.kinOf(tool)) dryMark(g, Sim.kinOf(tool));
    Art.poly(g, c, [x, y], [x + d.w, y], [x + d.w, y + d.h], [x, y + d.h]); g.globalAlpha = .75; bput(g, tool, x, y); g.globalAlpha = 1;
  } else if (tool && lineMode()) drawLine(g);
  else if (ghost && tool) Art.poly(g, 'rgba(242,207,85,.55)', [ghost.x, ghost.y], [ghost.x + 1, ghost.y], [ghost.x + 1, ghost.y + 1], [ghost.x, ghost.y + 1]);
  if (sn && !calm) { g.setTransform(cam.d, 0, 0, cam.d, 0, 0); g.fillStyle = 'rgba(255,255,255,.85)'; for (const [a, b, s] of flakes) { const x = (a * innerWidth + Math.sin(t * .7 + b * 9) * 26 + innerWidth) % innerWidth, y = (b * innerHeight + t * 38 * s) % innerHeight; g.beginPath(); g.arc(x, y, 1.1 + s, 0, 7); g.fill(); } }
}
// 町の人：同じ服、姿勢、足の運びの絵を使い回す。大きな紙に並べて描き、1コマに描き足すのは8人まで（あふれた人は直接描く）
const figs = new Map(), sheets = [], POSE = { chop: 'chop', split: 'chop', build: 'chop', reap: 'chop', fish: 'fish', hunt: 'hunt' }; let fresh = 0;
const FW = 32, FH = 42, SW = 2, PER = 12 * 12;
function folk(g, p, x, y, t, flip, role) {
  if (p.fight || p.q && p.q.k === 'fight') return Art.person(g, p, x, y, t, flip, role);
  const mv = p.path.length > 0, w = p.q && !mv && p.q.k !== 'idle' && p.q.w > .3, sp = mv ? 11 : 7, v = mv || w ? Math.round(Math.sin(t * sp + p.id) * 2) / 2 : 0;
  const kid = p.a < 12, f = p.s === 'f', id = f || kid ? 1 : p.id % 3 ? 1 : 0, age = kid ? 6 : p.a > 55 && !f ? 60 : 30, ps = w ? POSE[p.q.k] || 'other' : mv ? 'walk' : '', cr = p.carry ? p.carry.k : '', k = `${p.c}${f}${age}${id}${ps}${v}${cr}${flip}${role}`; let q = figs.get(k);
  if (q === undefined) {
    if (fresh++ >= 8) return Art.person(g, p, x, y, t, flip, role); if (figs.size >= PER * 10) { figs.clear(); }
    q = figs.size; const s = Math.floor(q / PER), u = q % PER % 12 * FW * SW, h0 = Math.floor(q % PER / 12) * FH * SW; if (!sheets[s]) { const c = document.createElement('canvas'); c.width = 12 * FW * SW; c.height = 12 * FH * SW; sheets[s] = c; }
    const h = sheets[s].getContext('2d'); h.save(); h.setTransform(SW, 0, 0, SW, u, h0); h.beginPath(); h.rect(0, 0, FW, FH); h.clip(); h.clearRect(0, 0, FW, FH); h.translate(16, 36);
    Art.person(h, { a: age, c: p.c, s: p.s, id, path: mv ? [0] : [], q: w ? { k: ps, w: 1 } : null, carry: p.carry && { k: cr } }, 0, 0, (Math.asin(v) - id) / sp, flip, role); h.restore(); figs.set(k, q);
  }
  const z = kid ? (.62 + p.a * .015) / .71 : 1; g.drawImage(sheets[Math.floor(q / PER)], q % PER % 12 * FW * SW, Math.floor(q % PER / 12) * FH * SW, FW * SW, FH * SW, x - 16 * z, y - 36 * z, FW * z, FH * z);
}
const puff = () => spr('puff', () => Art.sprite(24, 24, 12, 12, g => Art.disc(g, '#f2f4f3', 0, 0, 10)));
function smoke(g, x, y, t, n = 4) { if (calm) t = 1; const s = puff(); for (let i = 0; i < n; i++) { const f = (t * .35 + i / n) % 1, r = (3 + f * 7) * 1.2; g.globalAlpha = .55 * (1 - f); g.drawImage(s.c, x + Math.sin(f * 4 + i) * 4 + f * 9 - r, y - f * 34 - r, r * 2, r * 2); } g.globalAlpha = 1; }

// ---- 画面の部品 ----
const htm = {}; let holding = false;
function set(el, h) { if (htm[el] === h) return; { const f = document.activeElement; if (f && f.dataset.keep && $(el).contains(f)) return; }   // 数字を打っている間は描き直さない
  htm[el] = h; const e = $(el), f = document.activeElement, k = e.contains(f) && f.dataset.a, st = e.scrollTop; e.innerHTML = h; e.scrollTop = st; if (k) e.querySelector(`[data-a="${k}"]`)?.focus({ preventScroll: true }); }
const btn = (a, t, x = '') => `<button type="button" data-a="${a}" ${x}>${t}</button>`;
const jobOf = p => { const b = p.job && S.b.find(b => b.id === p.job); return b ? Sim.holy(b) && p.s === 'f' ? '修道女' : p.rk && Sim.RANK[p.rk] ? Sim.RANK[p.rk].n : B[b.k].job : p.a < 12 ? '子ども' : '手伝い'; };
const R = Math.floor;

function ui() {
  if (holding) return; Sim.use(S); N = Sim.N;
  const d = Sim.date(S), w = Sim.winter(S);
  set('#sea', Sim.season(d.m)); set('#dt', `${d.y}年 ${d.m}月${d.d}日`); $('#yr i').style.width = Math.min(100, S.t % 360 / 3.6) + '%';
  const r = (i, l, v, low, x = '') => `<div class="${low ? 'low' : ''}" title="${l}">${ICON[i]}<span class="w">${l}</span><b>${v}</b>${x}</div>`;
  set('#res', r('pop', '人口', S.p.length) + r('food', '食料', R(w.food), w.foodDays < 30, `<span>${R(w.foodDays)}日分</span>`) + r('logs', '丸太', R(S.stock.logs), S.stock.logs < 5) + r('fire', '薪', R(S.stock.fire), w.fire < w.fireNeed * .2) + (S.phase >= 3 ? r('coin', '銀貨', R(S.money), S.money < 10) : '') + (S.phase >= 4 ? r('stone', '石', R(S.stock.stone)) : '')); $('#res').classList.toggle('five', S.phase >= 3);
  set('#spd', [['停止', 0], ['1倍', 1], ['2倍', 2], ['4倍', 4]].map(([t, v]) => btn(`speed:${v}`, t, `aria-pressed="${speed === v}"${v === 1 && started && !speed && S.t < 1 && S.b.length ? ' class="pulse"' : ''}`)).join(''));
  set('#tabs', [['req', '要望'], ['winter', S.phase >= 3 ? '町' : S.phase ? '村' : '冬支度'], ['fac', '施設'], ...(S.phase >= 3 ? [['mart', '市']] : []), ['jobs', '仕事'], ['folk', '住民'], ['log', '年代記']].map(([k, t]) => btn(`tab:${k}`, k === 'req' && Sim.reqView(S).some(r => !r.under) ? `${t}<sup>${Sim.reqView(S).filter(r => !r.under).length}</sup>` : k === 'winter' && S.full === 1 && tab !== k ? `${t}<sup>!</sup>` : t, `aria-pressed="${tab === k}"`)).join(''));
  if (tab === 'winter' && S.full === 1) S.full = 2;
  set('#pane', tab ? PANE[tab](w) : ''); guide();
  document.querySelectorAll('#bar [data-k]').forEach(b => { const k = b.dataset.k; b.setAttribute('aria-pressed', tool === k); b.classList.toggle('poor', !!B[k] && !!Sim.lack(S, k)); });
  // 選択中
  let h = '';
  if (sel && sel.camp && !tool && !S.nocamp) { const w = Sim.campWhy(S); h = `<h2>野営地</h2><p>はじめの春に天幕を張った所。家のない家族がここで暮らし、蓄えの運び先にもなる。</p>${S.phase >= 2 ? `<p>片づけると跡地に建物を建てられ、丸太10が戻る。荷は貯蔵庫へ運び、家のない家族は貯蔵庫のそばに天幕を張る。元には戻せない。</p><div class="acts">${btn('camp', '野営地を片づける', w ? 'disabled' : 'class="go"')}</div>` : ''}${w ? `<p class="warn">${w}</p>` : ''}${btn('close', '×', 'class="x" aria-label="閉じる"')}`; }
  else if (sel && !tool) {
    const p = sel.p && S.p.find(p => p.id === sel.p), b = sel.b && S.b.find(b => b.id === sel.b);
    if (p) { const f = S.h.find(h => h.id === p.hh); h = `<h2>${p.n}</h2><p>${p.a}歳、${jobOf(p)}。${f.n}の一家、${f.from}の出身。${f.home ? '' : 'まだ家がなく、天幕で暮らしている。'}</p><p>いま：${p.sick ? '赤痢で休んでいる' : esc(p.act)}</p>${S.trust ? `<p>${Sim.SIDES[f.side]}のひとり。</p>` : ''}${meter('体力', R(p.hp), 100, `${R(p.hp)}`)}${S.phase ? joyList(f, Sim.joyOf(S, p)) : ''}`; const q = Sim.reqView(S).find(r => r.p === p); if (q) h += `<p class="next"><b>${q.t}</b>「${q.say}」</p>${reqBtn(q)}`; }
    else if (b) { const d = B[b.k], ws = Sim.workers(S, b.id), fs = S.h.filter(h => h.home === b.id), f = fs[0];
      h = `<h2>${Sim.LEVELS[b.k] ? Sim.LEVELS[b.k][b.lv || 0].n : d.n}</h2>` + (!b.ok ? meter(Sim.STAGE[b.k] ? `工事中：${Sim.STAGE[b.k][b.lv || 0].n}` : b.mv ? '組み直し中' : '建築中', b.prog, Sim.workOf(b), `${R(b.prog / Sim.workOf(b) * 100)}%`) : Sim.isHome(b) ? (b.burn ? '<p class="bad">燃えている。もう助からない。</p>' : '') + dryHome(b) + (S.phase && f ? joyList(f, R(Sim.joyHome(S, f))) : '') + viewInfo(b) + `<p>${f ? fs.map(f => `${f.n}の一家が暮らす。${S.p.filter(p => p.hh === f.id).map(p => p.n).join('、')}`).join('<br>') : '空き家。家のない家族が来れば入る。'}</p>` + (b.k === 'block' ? tallUp(b) : '') : b.k === 'field' ? fieldInfo(b) : b.k === 'store' ? storeUp(b) + storeInfo() : Sim.WORK.includes(b.k) ? workUp(b) : b.k === 'tower' && b.ok ? towerUp(b) : b.k === 'guard' && b.ok ? guardUp(b) : b.k === 'hosp' && b.ok ? hospUp(b) : `<p>${d.d}。</p>${d.r ? `<p>${Sim.rangeInfo(S, b.k, b.x, b.y)}</p>` : ''}${b.k === 'well' && b.ok && Sim.outs(S, 'well').length ? `<p class="warn">水の届いていない家が${Sim.outs(S, 'well').length}軒ある。赤い印の家。</p><div class="acts">${btn('do:tool:well', 'もう1つ掘る', 'class="go"')}</div>` : ''}`);
      const mx = Sim.maxOf(S, b); if (b.ok && mx) h += `<div class="row"><span>${b.k === 'guard' ? '守り手' : d.job}<em>${b.k === 'guard' && ws.length ? ['m', 's', 'c', 'x', 'k'].map(k => [k === 'm' ? '民兵' : Sim.RANK[k].n, ws.filter(p => (p.rk || 'm') === k).length]).filter(q => q[1]).map(q => q.join('')).join('、') : ws.map(p => p.n).join('、') || '働き手がいない'}</em></span>${btn(`fire:${b.id}`, '−', 'aria-label="減らす"' + (ws.length ? '' : ' disabled'))}<b>${ws.length}/${mx}</b>${btn(`hire:${b.id}`, '＋', 'aria-label="増やす"' + (ws.length < mx ? '' : ' disabled'))}</div>`;
      if (b.k === 'hall' && b.ok) h += courtInfo();
      if (Sim.graveMax(b) && b.ok) h += meter('墓地', (b.gr || []).length, Sim.graveMax(b), `${(b.gr || []).length} / ${Sim.graveMax(b)}`).replace(/class="[gy]?"/, 'class="g"');
      if (Sim.holy(b) && mx) h += meter('町の聖職者', Sim.clergyN(S), Sim.clergyNeed(S), `${Sim.clergyN(S)} / ${Sim.clergyNeed(S)}`) + '<p class="sm">1人で150人の世話をする。足りているほど、どの家の信頼も上がり、夏の病が広がりにくい。空いた席は、町に要る数まで自動で埋まる。</p>';
      { const q = S.lay && S.lay.q.find(q => q.mv === b.id); if (q) h += `<p class="warn">移る予定：${q.w || (q.now || S.lay.go ? 'まもなく移る' : '配置図の工事を始めると移る')}</p><div class="acts">${btn(`layoff:${b.id}`, '移るのをやめる')}</div>`; else if (Sim.canMove(b)) h += '<p class="sm">この建物をつかんで引くと、別の場所へ移せる。</p>'; }
      if (b.k === 'castle' && b.hurt > 0) h += `<p class="warn">城門が${Math.ceil(b.hurt * 100)}％壊れている。${S.raid ? '敵が去ると、手の空いた人が直す。' : S.stock.stone < 1 ? '直すための石が足りない。' : !Sim.free(S).length ? '直す手が足りない。' : '手の空いた人が直している。'}</p>`;
      if (Sim.STAGE[b.k] && b.lv) h += domInfo(b) + (b.k === 'castle' ? knightInfo() : '');
      if (b.k === 'kontor' && b.ok) h += `<div class="acts">${btn('do:tab:mart', '隊商を送り出す', 'class="go"')}</div>`;
      const nx = Sim.NEXT[b.k]; if (nx && b.ok && !b.burn && S.phase >= B[nx].ph) h += `<div class="acts">${btn(`up:${b.id}`, `${B[nx].n}に建て替える（${costs(nx)}）`, Sim.canUp(S, nx) ? 'class="go"' : 'disabled')}</div>` + (S.au && S.au.on && S.au[nx] ? `<div class="acts">${btn(`nu:${b.id}`, b.nu ? '自動の建て替えに戻す' : 'この家は自動で建て替えない')}</div>` : '');
      if (!(Sim.STAGE[b.k] && b.lv)) h += `<div class="acts">${btn(`del:${b.id}`, b.ok || b.mv ? `取り壊す（丸太${R(d.logs / 2)}本${d.stone ? `、石${R(d.stone / 2)}個` : ''}が戻る）` : '建築をやめる')}</div>`; }
    else sel = null;
    if (h) h += btn('close', '×', 'class="x" aria-label="閉じる"');
  }
  set('#sel', h); $('#sel').hidden = !h;
  hint();
}
const meter = (l, v, max, t) => { const f = max ? Math.min(1, v / max) : 1; return `<div class="m"><p><span>${l}</span><b>${t}</b></p><i><i style="width:${R(f * 100)}%" class="${f >= 1 ? 'g' : f > .5 ? 'y' : ''}"></i></i></div>`; };
// 井戸と施療院の届く範囲の輪と、届かない家の印
function ring(g, k, x, y, r) { const d = B[k]; g.fillStyle = 'rgba(242,207,85,.13)'; g.strokeStyle = '#f2cf55'; g.lineWidth = 2; g.beginPath(); g.ellipse(...iso(x + d.w / 2, y + d.h / 2), Art.flat ? r * Art.C : r * 32 * 1.414, Art.flat ? r * Art.C : r * 16 * 1.414, 0, 0, 7); g.fill(); g.stroke(); }
function dryMark(g, k) { const q = Math.max(1, .8 / cam.z); for (const b of S.b) if (Sim.isHome(b) && !Sim.serve(S, k, b, 1)) { const [a, c0] = iso(b.x + B[b.k].w / 2, b.y + B[b.k].h / 2), c = c0 - (Art.flat ? 0 : 46); g.fillStyle = '#d8432f'; g.strokeStyle = '#fffdf4'; g.lineWidth = 2 * q; g.beginPath(); g.arc(a, c, 10 * q, 0, 7); g.fill(); g.stroke(); g.lineWidth = 2.6 * q; g.beginPath(); g.moveTo(a - 4 * q, c - 4 * q); g.lineTo(a + 4 * q, c + 4 * q); g.moveTo(a + 4 * q, c - 4 * q); g.lineTo(a - 4 * q, c + 4 * q); g.stroke(); } }
const has = k => S.b.some(b => Sim.KIN[k].includes(b.k) && b.ok);
const dryHome = b => (S.phase && has('well') && !Sim.serve(S, 'well', b) ? '<p class="warn">井戸の水が届かない。夏に赤痢にかかりやすい。近くに井戸を掘るとよい。</p>' : '') + (S.phase >= 4 && has('hosp') && !Sim.serve(S, 'hosp', b) ? '<p class="warn">施療院の手当てが届かない。施療院を大きくすると届くようになる。</p>' : '');
const careInfo = () => { if (!S.phase) return ''; const n = S.b.filter(Sim.isHome).length, row = (k, t, go) => { if (!has(k)) return ''; const o = Sim.outs(S, k).length; return meter(t, n - o, n, `${n - o} / ${n}軒`) + (o ? `<p class="warn">${o}軒に届いていない。</p><div class="acts cr">${go()}${btn(`dry:${k}`, '届かない家を見る')}</div>` : ''); };
  const h = row('well', '井戸の水が届く家', () => btn('do:tool:well', '井戸を掘る', 'class="go"')) + (S.phase >= 4 ? row('hosp', '施療院の手当てが届く家', () => { const b = S.b.filter(b => b.k === 'hosp' && b.ok).sort((a, b) => (a.lv || 0) - (b.lv || 0))[0]; return b.imp ? '' : Sim.HOSP[(b.lv || 0) + 1] ? btn(`seek:hosp:${b.lv || 0}`, '施療院を大きくする', 'class="go"') : btn('do:tool:hosp', '施療院を建てる', 'class="go"'); }) : ''); return joyInfo() + (h && `<h2>水と手当て</h2>${h}<br>`) + funInfo() + graveInfo(); };
// 幸福度と、楽しみの施設の届き方、墓地
const joyInfo = () => { const v = S.joy || 0; return `<h2>幸福度</h2>${meter('住民の平均', v, 100, `${v} / 100`)}<p class="sm">50がふつう。高いほど信頼が上がり、仕事が少し速くなる。家ごとの中身は、家か住民を選ぶと見られる。</p><br>`; };
const funInfo = () => { const hs = S.b.filter(Sim.isHome), n = hs.length; return [['park', '公園', 2], ['play', '劇場', 3], ['lib', '図書館', 4]].filter(q => S.phase >= q[2]).map(([k, t], i) => { const o = hs.filter(b => !Sim.serve(S, k, b)).length, K = Sim.KIN[k].filter(k => avail(k)); return (i ? '' : '<h2>楽しみ</h2>') + meter(`${t}が届く家`, n - o, n, `${n - o} / ${n}軒`) + (o ? `<div class="acts cr">${K.map(k => btn(`do:tool:${k}`, `${B[k].n}を建てる`)).join('')}${has(k) ? btn(`dry:${k}`, '届かない家を見る') : ''}</div>` : ''); }).join('') + '<br>'; };
const graveInfo = () => { const g = Sim.graves(S); return g.max ? `<h2>墓地</h2>${meter('葬った人', g.n, g.max, `${g.n} / ${g.max}`).replace(/class="[gy]?"/, `class="${g.n > g.max * .9 ? '' : 'g'}"`)}${g.wait ? `<p class="bad">葬れずに待つ人が${g.wait}人。幸福度が下がっている。</p>` : ''}<p class="sm">木造教会30、石造りの教会80、大聖堂は工期ごとに40。古い墓は8年で土に返り、また使える。</p><br>` : ''; };
const joyList = (h, v) => { const l = Sim.joyParts(S, h), no = l.filter(q => q[1] < q[2] * .99).sort((a, b) => (b[2] - b[1]) - (a[2] - a[1])).slice(0, 3); return meter('幸福度', v, 100, `${v} / 100`) + `<p class="sm">${l.map(q => `${q[0]} ${R(q[1] / q[2] * 100)}%`).join('、')}</p>` + (no.length ? `<p>上げるには：${no.map(q => q[3]).join('、')}</p>` : ''); };
const hospUp = b => { const F = Sim.HOSP, l = b.lv || 0, d = F[l + 1], w = d && Sim.fieldLack(S, b), o = Sim.outs(S, 'hosp').length; return `<p>手当ての届く範囲の病人を引き取る。範囲の中では病にかかる人が減り、寝込む日数は15日から${F[l].day}日になる。</p><p>半径${F[l].r}マス。${Sim.rangeInfo(S, 'hosp', b.x, b.y, l)}</p>${o ? `<p class="warn">届いていない家が${o}軒ある。赤い印の家。</p>` : ''}` + (b.imp ? meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`) : !d ? '<p class="sm">いちばん大きな段。</p>' : `<p class="next"><b>次の段：${d.n}</b>${d.d}。範囲が半径${F[l].r}→${d.r}マス、寝込む日数が${d.day}日になる。工事中も使える。</p><div class="acts">${btn(`fup:${b.id}`, `大きくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`); };
const viewInfo = b => { const v = Object.entries(Sim.sight(S, b)), no = v.filter(e => !e[1]).map(e => e[0]); return meter('窓からの眺め', v.length - no.length, 5, `${v.length - no.length} / 5`) + (no.length ? `<p>足りないもの：${no.join('、')}</p>` : '<p>どの窓からも、よい眺めが見える。</p>'); };
const costs = k => { const d = B[k]; return `丸太${d.logs}${d.stone ? `、石${d.stone}` : ''}${d.silver ? `、銀貨${d.silver}` : ''}`; };
const foeName = q => q.khan ? 'モンゴル軍' : q.lord ? '領主の兵' : '盗賊';
const place = () => S.phase >= 3 ? '町' : '村';
const courtInfo = () => { const pr = Object.entries(S.prec); return `<p class="next"><b>${S.mayor ? `市長：${Sim.SIDES[S.mayor.side]}の${S.mayor.n}` : '市長はまだ決まっていない'}</b>${S.mayor ? `${Sim.SEAT[S.mayor.side]}。` : ''}</p><br>${meter('法への信用', R(S.law), 100, R(S.law))}<p>${pr.length ? `先例：${pr.map(([c, w]) => `${c}は${Sim.WAY[w]}`).join('、')}。` : '先例はまだない。'}同じ種類の争いを同じ重さで裁くと信用が増し、変えると下がる。信用が高いほど、どの家の信頼も上がりやすい。</p>`; };
const domInfo = b => { const c = Sim.domCost(S, b.k), bad = Sim.domLack(S, b.k); return meter('工期', b.lv, 4, `${b.lv} / 4`) + `<p>${Sim.STAGE[b.k].map((d, i) => i < b.lv ? `<b class="good">${d.n}</b>` : d.n).join('、')}</p>` + (b.ok && b.lv < 4 ? `<div class="acts">${btn(`dom:${b.k}`, `「${c.n}」に取りかかる（丸太${c.logs}、石${c.stone}、銀貨${c.silver}）`, bad ? 'disabled' : 'class="go"')}</div>` + (bad ? `<p>${bad}</p>` : '') : ''); };
// 隊商：行き先を選ぶと荷が取り分けられ、そろった日に発つ
const tripInfo = () => { if (S.phase < 5) return ''; const ok = Sim.cnt(S, 'kontor', 1); let h = `<h2>隊商</h2>`; if (!ok) return h + `<p>商館を建てると、遠い町へ隊商を送れる。</p>${btn('do:tool:kontor', '商館を建てる', 'class="go"')}`;
  if (S.trip) { const r = Sim.ROADS[S.trip.to]; h += meter(`${r.n}への旅${S.trip.guard ? '（護衛つき）' : ''}`, S.t - S.trip.from, r.days, `あと${Math.max(1, Math.ceil(S.trip.t - S.t))}日`); }
  if (S.pack) { const r = Sim.ROADS[S.pack.to]; h += meter(`${r.n}行きの${NAMES[r.k]}を集めている`, S.stock[r.k], r.q, `${R(S.stock[r.k])} / ${r.q}`); }
  h += `<p class="sm">行き先を選ぶと荷を取り分け、そろった日に発つ。もう一度押すと取りやめる。成功${S.trips}回。</p>`;
  for (const [k, r] of Object.entries(Sim.ROADS)) h += `<div class="mk"><b>${r.n}</b><p class="sm">${r.d}。${NAMES[r.k]}${r.q}を運び、${r.days}日で銀貨${Math.round(r.pay * (S.league === 1 ? 1.2 : 1))}。</p><div class="df">${[0, 1].map(g => btn(`pack:${k}:${g}`, `${g ? '護衛つき' : '護衛なし'}<small>危険 ${Math.round(Sim.tripRisk(S, r, g) * 100)}%${g ? '、銀貨40' : ''}</small>`, `aria-pressed="${!!S.pack && S.pack.to === k && S.pack.guard === g}"`)).join('')}</div></div>`; return h; };
// 家の自動の建て替え
// 施設の一覧。種類ごとに、段ごとの数と、次の段へ上げるボタンを並べる
const AUTOS = { house: [['town', '町家へ'], ['stoneh', '石の家へ'], ['block', '三階建てへ'], ['tall', '四階・五階へ']] };
const autoBtn = (k, t, d) => S.phase >= d ? btn(`auk:${k}:${Sim.autoOn(S, k) ? 0 : 1}`, `${t}<small>いま：${Sim.autoOn(S, k) ? '進める' : '止めている'}</small>`, `aria-pressed="${Sim.autoOn(S, k)}"`) : '';
const facStep = r => { const t = r.nx && r.free ? `次：${r.nx.n}（${fcost(r.nx)}）${r.why ? `<br><u>${r.why}</u>` : ''}` : r.nx && r.c ? '工事が終わると、次へ進める' : r.top ? 'いちばん上の段' : '';
  return `<div class="row fs"><span>${r.n}${r.imp ? `<i>工事中${r.imp}</i>` : ''}${t ? `<em>${t}</em>` : ''}</span><b>${r.c}</b>${r.c ? btn(`seek:${r.k}:${r.lv}`, '見る', `aria-label="${r.n}を見る"`) : ''}</div>` + (r.nx && r.free && !r.why ? `<div class="acts fu">${btn(`fac:${r.k}:${r.lv}:1`, '1つ上げる', 'class="go"')}${r.can > 1 ? btn(`facall:${r.k}:${r.lv}`, `まとめて${r.can}つ上げる`) : ''}</div>` : ''); };
const facCard = k => { const st = Sim.stepsOf(k).map(([a, l]) => Sim.step1(S, a, l)), n = st.reduce((a, r) => a + r.c, 0), many = st.length > 1, a = S.phase >= 3 && S.au && S.au.on;
  if (!many) { const r = st[0], b = Sim.STAGE[k] && Sim.domOf(S, k); return facStep(b ? { ...r, n: `${r.n}（工期 ${b.lv || 0} / 4）` } : r); }
  const auto = !a ? '' : AUTOS[k] ? AUTOS[k].map(([q, t]) => autoBtn(q, t, B[q === 'tall' ? 'block' : q].ph)).join('') : Sim.UPA.includes(k) ? autoBtn(k, '自動で上げる', Sim.LEVELS[k][1].ph) : '';
  const on = facOpen === k, live = st.filter(r => r.c), up = live.some(r => r.can), run = live.reduce((a, r) => a + r.imp, 0), ats = a && (AUTOS[k] ? AUTOS[k].map(q => q[0]) : Sim.UPA.includes(k) ? [k] : []).some(q => Sim.autoOn(S, q));
  return `<div class="fac${on ? ' on' : ''}"><div class="row fs"><span><strong>${k === 'house' ? '家' : k === 'church' ? '教会' : B[k].n}</strong>${ats ? '<i>自動</i>' : ''}${run ? `<i>工事中${run}</i>` : ''}<em>${live.map(r => `${r.n}${r.c}`).join('、')}</em>${up && !on ? '<em class="good">上げられる</em>' : ''}</span><b>${n}</b>${btn(`facopen:${k}`, on ? '閉じる' : '開く', `aria-expanded="${on}"`)}</div>` + (!on ? '</div>' : `${auto ? `<div class="df">${auto}</div>` : ''}${live.map(r => facStep({ ...r, top: !r.nx })).join('')}</div>`); };
const upInfo = () => { if (S.phase < 3 || !S.au) return ''; const a = S.au, u = Sim.autoUp(S), k = Sim.KEEP[a.lv]; return `<h3 class="fh">自動の工事</h3>` + (a.on ? `<p class="next"><b>いま</b>${u.b ? `まもなく「${u.n}」に取りかかる` : u.why}</p><div class="row fs"><span>手元に残す量<em>${Sim.KEEP[a.lv].n}：丸太${k.logs}${S.phase >= 4 ? `、石${k.stone}` : ''}、銀貨${k.silver}</em></span>${btn('facopen:keep', facOpen === 'keep' ? '閉じる' : '変える', `aria-expanded="${facOpen === 'keep'}"`)}</div>${facOpen === 'keep' ? `<div class="df">${Sim.KEEP.map((q, i) => btn(`au:lv:${i}`, q.n, `aria-pressed="${a.lv === i}"`)).join('')}</div><p class="sm">住人が待っている大きな建物の分も取っておく。</p>` : ''}<p class="sm">種類ごとの自動は、上の「開く」で選べる。仕事場は、町に足りないときだけ大きくする。</p>` : '<p class="sm">上の「開く」から、1つずつでも、まとめてでも上げられる。</p>'); };
const FAC = { 暮らし: ['house', 'store', 'church', 'well', 'market', 'hall', 'hosp', 'dom', 'castle', 'bridge'], 仕事場: ['field', 'wood', 'split', 'fish', 'hunt', 'gather', 'hen', 'cow', 'mill', 'bake', 'fold', 'weave', 'brew', 'smith', 'quarry', 'kontor'], 守り: ['guard', 'tower'], 憩い: ['park', 'gpark', 'play', 'gplay', 'lib', 'glib', 'flower', 'linden', 'shrine'] };
const facInfo = () => { const has = k => Sim.stepsOf(k).some(([a]) => S.b.some(b => b.k === a)), no = Object.values(FAC).flat().filter(k => !has(k) && avail(k)); return `<h2>施設の一覧</h2><p class="sm">丸太${R(S.stock.logs)}${S.phase >= 4 ? `、石${R(S.stock.stone || 0)}` : ''}${S.phase >= 3 ? `、銀貨${R(S.money || 0)}` : ''}</p>${S.phase >= 3 && S.au ? `<div class="df">${btn('au:on:1', '工事は自動', `aria-pressed="${!!S.au.on}"`)}${btn('au:on:0', '手で決める', `aria-pressed="${!S.au.on}"`)}</div>` : ''}` + Object.entries(FAC).map(([c, ks]) => { const l = ks.filter(has); return l.length ? `<h3 class="fh">${c}</h3>${l.filter(k => Sim.stepsOf(k).length > 1).map(facCard).join('')}${l.filter(k => Sim.stepsOf(k).length < 2).map(facCard).join('')}` : ''; }).join('') + (no.length ? `<h3 class="fh">まだない施設</h3><p class="sm">${no.map(k => k === 'house' ? '家' : B[k].n).join('、')}</p>` : '') + upInfo(); };
const vilInfo = () => { if (S.phase < 5) return ''; const c = Sim.vilCost(S), full = S.vil >= Sim.vilMax(S); return `<h2>周辺の村</h2>${meter('結んだ村', S.vil, Sim.vilMax(S), `${S.vil} / ${Sim.vilMax(S)}`)}<p class="sm">1か所につき、毎年9月20日に穀物がおよそ${Sim.VIL_GRAIN}届く。${Sim.FEED}人ほどを養える。</p>${full ? '' : btn('vill', `村と結ぶ（銀貨${c}）`, S.money >= c ? 'class="go"' : 'disabled')}<br><br>`; };
const siegeCard = () => { if (S.phase !== 5 || !S.pk || S.pk.st !== 1 || S.raid) return ''; const n = Sim.mightOf(S), a = Sim.armed(S).length, e = Sim.siegeN(S); return `<div class="ask war"><h3>公の軍勢が来るまで あと約${Math.max(1, Math.ceil(S.pk.at - S.t))}日</h3>${meter('守り手', n + a, e, `${n + a} / ${e}`)}<p>敵はおよそ${e}人。${Sim.rankText(S)}、武器を取れる者${a}人、${Sim.knights(S).length ? `城の騎士${Sim.knights(S).length}騎と弩兵${Sim.bows(S).length}人、` : ''}見張り台${Sim.cnt(S, 'tower', 1)}、壁の内側の家${Sim.inwall(S)}％。</p>${btn('hireguard', '民兵を増やす', 'class="go"')}</div>`; };
// 襲来が近づいたら、備えを一枚の札にまとめる
const khanCard = () => { if (S.phase !== 4 || !S.mg || S.mg.done || S.raid || !Sim.diff(S).rent || S.t < S.mg.t - 400) return ''; const n = Sim.mightOf(S), a = Sim.armed(S).length, e = Sim.hordeN(S), w = Object.keys(S.ws || {}).length; return `<div class="ask war"><h3>モンゴル軍の襲来まで あと約${Math.max(1, Math.ceil(S.mg.t - S.t))}日</h3>${meter('守り手', n + a, e, `${n + a} / ${e}`)}<p>敵はおよそ${e}騎。${Sim.rankText(S)}、武器を取れる者${a}人、見張り台${Sim.cnt(S, 'tower', 1)}、石壁${w}マス。道具1つで、手伝いの男が1人武器を取れる（30人まで）。</p>${btn('hireguard', '民兵を増やす', 'class="go"')}</div>`; };
const raidCard = () => { if (S.raid) { const n = S.raid.u.length; return `<div class="ask war"><h3>${foeName(S.raid)}が${place()}にいる</h3><p>残り${n}${S.raid.khan ? '騎。木の家に火を放ち、蔵を狙っている' : S.raid.keep > 0 ? `人。城を狙っている。城門の残り${Math.ceil(S.raid.keep / (Sim.GATE * (Sim.keepAt(S) || { lv: 1 }).lv) * 100)}％` : S.raid.keep === 0 ? '人。城門を破り、銀貨を狙っている' : S.nocamp ? '人。蔵の蓄えを狙っている' : '人。蔵か野営地の蓄えを狙っている'}。</p>${btn('foe', '敵のいる場所を見る', 'class="go"')}</div>`; }
  if (S.raidAt) { const g = S.b.filter(b => b.k === 'guard' && b.ok), n = Sim.mightOf(S), l = Math.max(1, Math.ceil(S.raidAt.t - S.t)); return `<div class="ask war"><h3>${foeName(S.raidAt)}が${S.raidAt.n}人、あと約${l}日で来る</h3>${meter('守りの備え', n, S.raidAt.n, `${n} / ${S.raidAt.n}`)}<p>${S.raidAt.lord && Sim.keepAt(S) ? '城をまっすぐ狙ってくる。' : ''}${Sim.knights(S).length ? `ほかに、城の騎士${Sim.knights(S).length}騎と弩兵${Sim.bows(S).length}人が迎え撃つ。` : ''}見張り台と木柵があれば、少ない人数でも守りやすい。</p>${g.length ? btn('hireguard', '民兵を増やす', 'class="go"') : btn('do:tool:guard', '番小屋を建てる', 'class="go"')}</div>`; } return ''; };
const avail = k => { const d = B[k]; if (k === 'swall') return S.phase >= 4; if (k === 'gate') return S.phase >= 4 || Sim.warOn(S); if (k === 'town') return S.phase >= 5; return (!d || (d.ph || 0) <= (S.phase || 0)) && (k !== 'wall' && !(d && d.war) || Sim.warOn(S)); };
const CATS = { 暮らし: ['house', 'well', 'store', 'church', 'market', 'hall', 'hosp', 'town', 'dom', 'castle', 'road', 'raze', 'bridge'], 仕事場: ['wood', 'gather', 'fish', 'split', 'hunt', 'field', 'hen', 'cow', 'mill', 'bake', 'fold', 'weave', 'brew', 'smith', 'quarry', 'kontor', 'cut'], 憩い: ['park', 'gpark', 'play', 'gplay', 'lib', 'glib', 'flower', 'linden', 'shrine', 'plant', 'road'], 守り: ['guard', 'tower', 'wall', 'swall', 'gate', 'raze', 'castle'] };
const TOOLS = { pmove: ['移す', '今ある建物や計画をつかんで、新しい場所へ動かす。何もない所をなぞると地図が動く'], pdel: ['消す', '計画をなぞって消す。今ある建物は消えない'], cut: ['伐採', '木をなぞって印をつける。手伝いの人が切る'], road: ['道', '地面をなぞって道を敷く。歩くのが速くなる。木があれば伐ってから敷く'], plant: ['植樹', '空き地をなぞると、手伝いの人が苗木を植える'], wall: ['木柵', '地面をなぞる。1マスに丸太1本。敵の足を止める。木があれば伐ってから立てる'], swall: ['石壁', 'なぞって線を引く。1マスに石1個。道が通る所は門になる'], gate: ['門', '壁か柵の、門にする所を押す。もう一度押すと壁に戻る'], raze: ['撤去', 'なぞった所を取り除く。石壁は石1、木柵は丸太1が戻る'] };
// 道と壁の敷き方。line なら始点と終点を押して結ぶ（なぞる間も地図を動かせる）
let lineOn = false, lineA = null, lineB = null, lineL = null, lineK = '', laid = [], bankOn = true; const LINE = ['road', 'wall', 'swall'];
const lineMode = () => lineOn && LINE.includes(tool) || tool === 'gate';
const lineBtns = () => `${btn('line:0', 'なぞる', `aria-pressed="${!lineOn}"`)}${btn('line:1', '始点と終点', `aria-pressed="${lineOn}"`)}`;
const lineText = () => lineOn ? lineA === null ? '始点を押す。地図は引いて動かせる' : '終点を押す。まっすぐ結び、建物はよける' : TOOLS[tool][1];
const lineMore = () => (lineOn && lineA !== null ? btn('linex', '始点を選び直す') : '') + (laid.length ? btn('lineundo', '1つ戻す') : '');
function lineTap(c) {
  const i = Sim.I(c.x, c.y); if (!Sim.inside(c.x, c.y)) return;
  if (tool === 'gate') { let j = -1, m = 1.8; for (let y = c.y - 1; y <= c.y + 1; y++) for (let x = c.x - 1; x <= c.x + 1; x++) if (Sim.inside(x, y) && Sim.hasWall(S, Sim.I(x, y)) && Math.hypot(x - c.x, y - c.y) < m) { m = Math.hypot(x - c.x, y - c.y); j = Sim.I(x, y); } if (j < 0) return toast('壁か柵の線の上を押す。先に壁を引いておく', 'warn'); const r = Sim.setGate(S, j); Snd.play('place', .6); toast(r > 0 ? '門にした。ここを人が通る' : '門をふさぎ、壁に戻した', r > 0 ? 'good' : ''); return save(); }
  if (!Sim.canLay(S, tool, i)) { toast(!Sim.reach(S, c.x, c.y) ? S.T[i] === 1 ? 'ここは川' : '対岸へは、先に橋を架ける' : S.occ[i] ? '建物がある。となりのマスを選ぶ' : 'ここには敷けない', 'warn'); return; }
  if (lineA === null) { lineA = i; Snd.play('grab', .6); return; }
  const l = Sim.route(S, tool, lineA, i); if (!l) return toast('そこまで結べる道すじがない。建物や川でふさがっている', 'warn');
  const n = l.filter(j => Sim.layCell(S, tool, j)); if (n.length) { laid.push([tool, n]); if (laid.length > 20) laid.shift(); } const cut = n.filter(j => S.T[j] === 2).length; lineA = lineB = null; Snd.play('place', .8); toast(n.length ? `${TOOLS[tool][0]}を${n.length}マス${tool === 'road' ? '敷いた' : '引いた'}${cut ? `。木のある${cut}マスは、伐ったあとにできる` : ''}` : 'もう敷いてある', n.length ? 'good' : ''); save();
}
function drawLine(g) {
  const cell = (i, c, m = .06) => { const x = i % N, y = Math.floor(i / N); Art.poly(g, c, [x + m, y + m], [x + 1 - m, y + m], [x + 1 - m, y + 1 - m], [x + m, y + 1 - m]); }, c = ghost && Sim.inside(ghost.x, ghost.y) ? Sim.I(ghost.x, ghost.y) : -1;
  if (tool !== 'gate' && lineA !== null) { const k = `${tool}${lineA},${c}`; if (c >= 0 && k !== lineK) { lineK = k; lineL = Sim.route(S, tool, lineA, c); } if (c >= 0 && lineL) for (const i of lineL) cell(i, 'rgba(242,207,85,.6)', .12); cell(lineA, 'rgba(216,67,47,.8)'); }
  if (c >= 0) cell(c, 'rgba(242,207,85,.55)');
}
let razeOn = 'all'; const razeBtns = () => [['all', '道も壁も'], ['road', '道だけ'], ['wall', '壁だけ']].map(([k, n]) => btn(`raze:${k}`, n, `aria-pressed="${razeOn === k}"`)).join('');
const dfPick = () => `<div class="df" role="group" aria-label="難易度">${Object.entries(Sim.DIFF).map(([k, d]) => btn(`df:${k}`, `${d.n}<small>${d.c}</small>`, `aria-pressed="${df === k}"`)).join('')}</div><p class="dfd">${Sim.DIFF[df].d}。</p>`;
const STAGE = { sow: '種まき', grow: '育っている', ripe: '刈り入れ', done: '刈り入れが終わった', fallow: '休ませている', wait: '3月の種まきを待っている' };
// 食料の蔵：何がどれだけ入り、どれだけ傷むか
const n0 = n => n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
const storeInfo = () => { const q = Sim.larder(S), n = Sim.cnt(S, 'store', 1), l = Object.entries(q.L).filter(([, e]) => e.n >= 1), over = l.reduce((a, [, e]) => a + e.n - e.in, 0); return meter(`貯蔵庫${n}棟`, q.used, q.room || 1, `${R(q.used)} / ${q.room}`) + `<p class="next"><b>傷んで減る量：1日におよそ${n0(q.loss)}</b>${n ? `外に積んでおくと、1日におよそ${n0(q.bare)}` : '貯蔵庫に入れると、傷みが大きく減る'}${over >= 1 && n ? `<br>入りきらない食料が${R(over)}ある` : ''}</p><table class="st"><thead><tr><th>食料</th><th>量</th><th>蔵の中</th><th>外の量</th><th>1か月で傷む</th></tr></thead><tbody>${l.map(([k, e]) => `<tr><td>${NAMES[k]}</td><td>${R(e.n)}</td><td>${R(e.in)}</td><td>${R(e.n - e.in)}</td><td>${Math.round((1 - (1 - e.r) ** 30) * 100)}%</td></tr>`).join('') || '<tr><td colspan="5">まだ食料がない</td></tr>'}</tbody></table><p class="sm">傷みやすい物から先に入る。外に積んだ麦と粉は早く傷む。丸太、薪、石などは傷まないので、貯蔵庫は使わない。</p>`; };
const larderInfo = () => `<h2>食料の蔵</h2>${storeInfo()}${breadInfo()}${S.phase ? `<p class="sm">食卓の品数 ${Sim.dishes(S)}。麦と粉のほかに3品以上を食べていると、どの家の信頼も上がりやすい。</p>` : ''}<div class="acts">${btn('do:tool:store', '貯蔵庫を建てる')}</div><br>`;
let facOpen = '';   // 施設の一覧で開いている種類
let seekId = 0;   // 施設の一覧の「見る」で、最後に見た建物
const fcost = d => [['logs', '丸太'], ['stone', '石'], ['silver', '銀貨']].filter(([k]) => d[k]).map(([k, n]) => n + d[k]).join('、');
const storeUp = b => { const F = Sim.STORE, l = b.lv || 0, c = F[l], d = F[l + 1], pc = q => `${Math.round(q.keep * 100)}%`; let h = `<p>この蔵には${c.room}まで入る。中の食料の傷みは、外に置いたときの${pc(c)}で済む。</p>`; if (b.imp) return h + meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`); if (!d) return h + '<p class="sm">いちばん大きな蔵。</p>'; const w = Sim.fieldLack(S, b); return h + `<p class="next"><b>次の段：${d.n}</b>${d.d}。入る量は${d.room}、傷みは${pc(d)}になる。工事中も、今の蔵は使える。</p><div class="acts">${btn(`fup:${b.id}`, `大きくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`; };
const breadInfo = () => { const f = S.flow, m = Sim.meal(S), w = Sim.breadLack(S), n = Sim.cnt(S, 'bake', 1); if (!n) return ''; if (!f) return '<p class="sm">パンの出来高は、焼きはじめると出る。</p>'; return `${meter('パンの出来高（1日）', f.bread || 0, m, `${n0(f.bread || 0)} / ${n0(m)}`)}<p class="sm">右の数は、町が1日に食べる量。粉は1日に${n0(f.flour || 0)}ひけている。焼けたパンは麦の粥より先に食べるので、足りないうちは蔵に残らない。足りない分は麦を食べている。</p>${w ? `<p class="next"><b>${w === 'mill' ? '粉が足りない' : '焼くのが追いつかない'}</b>${w === 'mill' ? '水車小屋' : 'パン焼き窯'}を大きくするか、働く人を増やすとよい。${w === 'mill' && Sim.month(S) <= 2 ? '1月と2月は水車が凍って止まる。' : ''}</p>` : ''}`; };
const clothInfo = k => { const f = S.flow || {}, beer = k === 'brew', g = beer ? 'beer' : 'cloth', m = Sim.useOf(S, g), v = f[g], w = Sim.useOf(S, 'wool'); if (v === undefined) return `<p class="sm">出来高は、${beer ? 'ビールを仕込み' : '布を織り'}はじめると出る。</p>`;
  const low = beer ? v < m && S.stock.grain < Sim.beerGrain(S) + 10 ? ['麦が足りない', `食べる分の穀物${Sim.beerGrain(S)}を残し、余りで仕込む。麦が増えるまで休む。`] : v < m ? ['仕込みが追いつかない', '醸造所を大きくするか、働く人を増やすとよい。'] : 0 : v < m ? S.stock.wool < 12 ? ['羊毛が足りない', '羊小屋を大きくするか、羊飼いを増やすとよい。'] : ['織るのが追いつかない', '織物小屋を大きくするか、織工を増やすとよい。'] : 0;
  return `${meter(`${NAMES[g]}の出来高（1日）`, v, m, `${n0(v)} / ${n0(m)}`)}${beer ? '' : meter('羊毛の出来高（1日）', f.wool || 0, w, `${n0(f.wool || 0)} / ${n0(w)}`)}<p class="sm">右の数は、町の人がほしがる量。7日ごとの市でまとめて買っていく。ほしい人に行き渡った割合は、およそ${Math.round(S.want[g] * 100)}%。行き渡ると、${beer ? '作る' : '商う'}家の信頼が上がる。</p>${low ? `<p class="next"><b>${low[0]}</b>${low[1]}</p>` : ''}`; };
const MAKE = { smith: ['鉄と薪から道具をつくる。道具があると仕事が速くなり、畑の収穫も増える', x => `鉄${Math.round(2 * x)}と薪${Math.round(2 * x)}から道具${Math.round(2 * x)}`], quarry: ['石を切り出す。石造りの建物と市壁に使う', x => `石${Math.round(3 * x * (S.phase === 5 ? 2 : 1))}`], fish: ['川で魚を獲る。冬は獲れにくい', x => `魚${8 * x}`], hen: ['穀物を餌に卵を取る。5回に1回は肉になる。冬は卵が減る', x => `麦${Math.round(5 * x)}から卵${32 * x}`], cow: ['穀物を餌にミルクをしぼる。4回に1回は肉になる。畑の地力もよく戻る', x => `麦${8 * x}からミルク${Math.round(45 * x)}`], wood: ['周りの木を切って運ぶ', x => `丸太${5 * x}本`], split: ['丸太を割って薪にする', (x, d) => `丸太${Math.round(2 * x)}本から薪${Math.round(2 * x) * d.y}束`], mill: ['川辺で穀物を粉にひく。1月と2月は凍って止まる', x => `麦${Math.round(12 * x)}から粉${Math.round(13 * x)}`], bake: ['粉と薪からパンを焼く。麦のまま食べるより、食料が約1.5倍になる', x => `粉${Math.round(12 * x)}からパン${Math.round(17 * x)}`], fold: ['羊毛を刈る。休耕の畑に羊を放すので、地力もよく戻る', x => `羊毛${Math.round(5 * x)}`], weave: ['羊毛を織って布にする。市でいちばんの売り物', x => `羊毛${Math.round(4 * x)}から織物${Math.round(2 * x)}`], brew: ['穀物と薪からビールをつくる。作る家が喜ぶ', x => `穀物${Math.round(10 * x)}からビール${Math.round(9 * x)}`] };
const workUp = b => { const F = Sim.LEVELS[b.k], l = b.lv || 0, c = F[l], d = F[l + 1], [tx, q] = MAKE[b.k]; let h = `<p>${tx}。1回に${q(c.x, c)}を${b.k === 'wood' ? '' : b.k === 'fish' ? '獲って' : b.k === 'quarry' ? '切り出して' : '作って'}運ぶ。</p>${b.k === 'wood' ? `<p>${Sim.rangeInfo(S, 'wood', b.x, b.y, l)}。${l ? '切った跡に若木を植え、およそ8か月で木に育つ。範囲に木がなければ、いちばん近い森まで通う。' : '切った木は、自分ではほとんど生え直さない。'}</p>` : ''}`; const w = d && Sim.fieldLack(S, b);
  h += b.imp ? meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`) : !d ? '<p class="sm">いちばん大きな段。</p>' : `<p class="next"><b>次の段：${d.n}</b>${d.d}。1回に${q(d.x, d)}になる。${d.r ? `木を切りに行く範囲も、半径${Sim.rOf(b)}マスから${d.r}マスに広がる。` : ''}${d.w ? `働ける人は${d.w}人に増える。` : '働く人の数は同じ。'}工事中も使える。</p><div class="acts">${btn(`fup:${b.id}`, `大きくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`; return h + `<div style="margin-top:14px">${b.k === 'mill' || b.k === 'bake' ? breadInfo() : b.k === 'wood' || b.k === 'split' ? fuelInfo() : ['fish', 'hen', 'cow'].includes(b.k) ? powInfo(b.k) : b.k === 'smith' || b.k === 'quarry' ? capInfo(b) : clothInfo(b.k)}</div>`; };
const tallUp = b => { const F = Sim.TALL, l = b.lv || 0, d = F[l + 1], n = S.h.filter(h => h.home === b.id).length, w = d && Sim.fieldLack(S, b); return meter('暮らす家族', n, F[l].cap, `${n} / ${F[l].cap}`) + (b.imp ? meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`) : !d ? '<p class="sm">いちばん大きな家。</p>' : `<p class="next"><b>次の段：${d.n}</b>${d.d}。${d.cap}家族が暮らせる。工事中も住める。</p><div class="acts">${btn(`fup:${b.id}`, `大きくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`); };
const powInfo = k => { const v = Sim.powOf(S, k), n = Sim.needOf(S, k); return meter({ fish: '魚を獲る力', hen: '卵を取る力', cow: 'ミルクを取る力' }[k], v, n, `${v} / ${n}`) + '<p class="sm">右の数は、いまの人口に要る力。はじめの小屋1棟を1と数える。</p>'; };
const capInfo = b => { const t = b.k === 'smith', v = R(S.stock[t ? 'tools' : 'stone']), c = Sim.LEVELS[b.k][b.lv || 0].cap, fe = R(S.stock.iron || 0); return meter(t ? '蔵の道具' : '蔵の石', v, c, `${v} / ${c}`) + `<p class="sm">右の数までたまると、手を止める。${t ? `鉄はいま${fe}。` : ''}</p>` + (t && v < c && fe < 2 ? `<p class="next"><b>鉄が足りない</b>市で鉄を買うと打てる。「この量まで買う」を増やすと、まとめて打てる。</p>` : ''); };
const fuelInfo = () => { const w = Sim.winter(S); return meter('冬の薪', R(w.fire), Math.ceil(w.fireNeed), `${R(w.fire)} / ${Math.ceil(w.fireNeed)}`) + `<p class="sm">丸太は${R(S.stock.logs)}本。右の数は、冬の終わりまでに要る薪。</p>`; };
const towerUp = b => { const F = Sim.TOWER, l = b.lv || 0, d = F[l + 1], a = Sim.aimOf(S, b), w = d && Sim.fieldLack(S, b), q = Sim.XBOW; return `<p>近づく敵に矢を放つ。射程${a.r}マス、攻撃力${a.hit}${a.n ? `（弩兵${a.n}人の分を含む）` : ''}。${F[l].see ? `盗賊に、ふつうより${F[l].see}日早く気づく。` : ''}</p>` + (b.imp ? meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`) : !d ? '<p class="sm">いちばん大きな段。</p>' : `<p class="next"><b>次の段：${d.n}</b>${d.d}。射程${F[l].r}→${d.r}マス、攻撃力${F[l].hit}→${d.hit}、敵に気づくのが${d.see}日早くなる。工事中も使える。</p><div class="acts">${btn(`fup:${b.id}`, `大きくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`) + `<p class="sm">${Sim.keepUp(S) ? `弩兵は${q.n[l]}人まで${l < 2 ? `（石の見張り塔は${q.n[2]}人）` : ''}。台に着くと射程が${q.r}マス延び、1人につき攻撃力が${q.hit}増える。` : `城の「主塔」ができると、弩兵を${q.n[l]}人${l < 2 ? `（石の見張り塔は${q.n[2]}人）` : ''}置ける。`}</p>`; };
const crew = g => [g.m && `民兵${g.m}人`, g.s && `兵士${g.s}人`, g.c && `兵士長${g.c}人`, g.x && `弩兵${g.x}人`, Sim.keepUp(S) && `騎兵${g.k || 1}騎`].filter(Boolean).join('、');
const guardUp = b => { const F = Sim.GUARD, l = b.lv || 0, d = F[l + 1], w = d && Sim.fieldLack(S, b); return `<p>町を見回り、敵と戦う。定員は${crew(F[l])}。</p>` + (b.imp ? meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`) : !d ? '<p class="sm">いちばん大きな段。</p>' : `<p class="next"><b>次の段：${d.n}</b>${d.d}。定員が${crew(d)}になる。工事中も使える。</p><div class="acts">${btn(`fup:${b.id}`, `大きくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`) + `<p class="sm">強さは民兵1、兵士1.5、弩兵1.5、兵士長2、騎兵2.5。弩兵は離れた敵も射る。兵士長がいると、同じ小屋の皆が2割強くなる。</p><p class="sm">${Sim.keepUp(S) ? `騎兵の馬は1日に穀物${Sim.HAY}を食べる。` : '城の「主塔」ができると、城とは別に騎兵が加わる（石の兵舎は2騎、ほかは1騎）。'}空いた席は自動で埋まる。「−」で減らすと、「＋」を押すまで埋めない。</p>`; };
const knightInfo = () => { const n = Sim.knights(S).length, m = Sim.knMax(S), w = Sim.knLack(S), c = Sim.KN_COST, out = Sim.knights(S).filter(p => !p.inn).length, q = Sim.bows(S).length, qm = Sim.bowMax(S), qw = Sim.bowLack(S), qc = Sim.BW_COST; if (!m) return '<p class="sm">「主塔」ができると、騎士と弩兵を置ける。</p>'; return `<h3>騎士</h3>${meter('城の騎士', n, m, `${n} / ${m}騎`)}<p>番小屋の民兵や兵士から取り立てる。1騎の働きは民兵の2倍半で、敵が来ると城から駆けつける。${n ? `いま城に${n - out}騎、外に${out}騎。` : ''}</p><p class="sm">1騎につき銀貨${c.silver}、道具${c.tools}、穀物${c.grain}。馬の餌に、1騎で1日に穀物${Sim.HAY}を食べる。抜けた席には、手伝いの人がつく。取り立てられる人はいま${Sim.militia(S).length}人。</p><div class="acts">${btn('kn:1', '1人を騎士にする', w ? 'disabled' : 'class="go"')}${btn('kn:10', '10人まとめて', w ? 'disabled' : '')}${btn('kn:-1', '1人を番小屋に戻す', n ? '' : 'disabled')}</div>${w ? `<p class="warn">${w}</p>` : ''}<h3>弩兵</h3>${meter('城の弩兵', q, qm, `${q} / ${qm}人`)}<p>手伝いの人から取り立てる。城の塔に詰め、城に近づく敵を5人ずつで狙い撃つ。1人につき銀貨${qc.silver}、道具${qc.tools}。</p><div class="acts">${btn('bow:1', '1人を弩兵にする', qw ? 'disabled' : 'class="go"')}${btn('bow:10', '10人まとめて', qw ? 'disabled' : '')}${btn('bow:-1', '1人を手伝いに戻す', q ? '' : 'disabled')}</div>${qw ? `<p class="warn">${qw}</p>` : ''}`; };
const fieldUp = b => { const F = Sim.FIELD, l = b.lv || 0, d = F[l + 1]; if (b.imp) return meter(`「${F[b.imp.lv].n}」に工事中`, b.imp.prog, F[b.imp.lv].work, `${R(b.imp.prog / F[b.imp.lv].work * 100)}%`); if (!d) return `<p class="sm">いちばんよい畑。はじめの${F[l].x}倍実る。</p>`; const w = Sim.fieldLack(S, b); return `<p class="next"><b>次の段：${d.n}</b>${d.d}。実りは、はじめの${F[l].x}倍から${d.x}倍になる。育っている麦はそのまま。</p><div class="acts">${btn(`fup:${b.id}`, `よくする（${fcost(d)}）`, w ? 'disabled' : 'class="go"')}</div>${w ? `<p class="warn">${w}</p>` : ''}`; };
const fieldSum = () => { const v = Sim.fieldPow(S), n = Sim.fieldNeed(S), k = S.b.filter(b => b.k === 'field' && b.ok), c = Sim.FIELD.map((d, i) => [d, k.filter(b => (b.lv || 0) === i).length]).filter(([, n]) => n), low = Math.min(...k.map(b => Sim.FIELD[b.lv || 0].x)), ex = k.length ? Math.max(0, Math.floor((v - n) / low)) : 0; return `<h2>畑の実り</h2>${meter(`畑${k.length}枚`, v, n, `${v} / ${n}`)}<p class="sm">${c.map(([d, n]) => `${d.n}${n}枚（1枚で${d.x}）`).join('、')}。右の数は、いまの人口に要る実り。${ex ? `いちばん低い段の畑を${ex}枚減らしても足りる。` : ''}畑を選ぶと、よくする工事を頼める。</p><div class="acts">${btn('fup:', '次の畑をよくする')}</div><br>`; };
const fieldInfo = b => fieldUp(b) +  `<p>${b.st === 'fallow' || b.st === 'done' ? '' : Sim.CROP[b.crop] + '：'}${STAGE[b.st]}${b.st === 'sow' ? ` ${b.prog}/${Sim.SOW}` : b.st === 'ripe' ? ` ${b.prog}/${Sim.REAP}` : ''}。</p>${meter('地力', R(b.fert), 100, R(b.fert))}<p>麦を作ると地力が落ち、休ませると戻る。地力が低いほど収穫は減る。</p><div class="acts">${btn(`rot:${b.id}:0`, '三圃で回す', `aria-pressed="${!b.full}"`)}${btn(`rot:${b.id}:1`, '休ませず作る', `aria-pressed="${!!b.full}"`)}</div>`;
const promCard = q => { const v = Sim.cnt(S, q.k, 1), d = B[q.k], left = q.by - R(S.t); return `<div class="ask prom"><h3>約束：${d.n}${q.n > 1 ? `を${q.k === 'house' ? `合わせて${q.n}軒に` : `${q.n}枚`}` : 'を建てる'}</h3>${meter(`${Sim.SIDES[q.side]}との約束。あと${left}日`, v, q.n, `${v} / ${q.n}`)}${Sim.cnt(S, q.k) >= q.n ? '<p>建築が進んでいる。</p>' : btn(`do:tool:${q.k}`, `${d.n}を${q.k === 'field' ? '開く' : '建てる'}`, 'class="go"')}</div>`; };
const rentCard = () => { const m = Sim.month(S); if (!S.phase || !Sim.diff(S).rent || m < 7 || m > 11 || S.done[`c_rent${R(S.t / 360)}_`]) return ''; const r = Sim.rent(S); return `<div class="ask"><h3>地代の期日は11月11日</h3><p>穀物${r}、または丸太${Math.round(r * .4)}本を公に納める。</p>${meter('穀物の備え', S.stock.grain, r, `${R(S.stock.grain)} / ${r}`)}</div>`; };
const reqBtn = r => r.under ? '' : r.act[0] === 'fup' ? btn('fup:', r.act[2], 'class="go"') + btn('do:tool:field', '新しい畑を開く') : r.act[0] === 'wup' ? (b => b ? btn(`wup:${b.id}`, `${r.act[2]}（${fcost(Sim.LEVELS[b.k][(b.lv || 0) + 1])}）`, Sim.fieldLack(S, b) ? 'disabled' : 'class="go"') : '')(S.b.find(b => b.id === r.act[1] && !b.imp && Sim.LEVELS[b.k][(b.lv || 0) + 1])) : r.act[0] === 'sup' ? btn(`fup:${r.act[1]}`, r.act[2], 'class="go"') + btn('do:tool:store', '新しく建てる') : r.act[0] === 'vill' ? btn('vill', `${r.act[2]}（銀貨${Sim.vilCost(S)}）`, S.money >= Sim.vilCost(S) ? 'class="go"' : 'disabled') : r.act[0] === 'dom' ? btn(`dom:${r.act[1] || 'dom'}`, `${r.act[2]}（丸太${Sim.domCost(S, r.act[1] || 'dom').logs}、石${Sim.domCost(S, r.act[1] || 'dom').stone}、銀貨${Sim.domCost(S, r.act[1] || 'dom').silver}）`, Sim.domLack(S, r.act[1] || 'dom') ? 'disabled' : 'class="go"') : r.act[0] === 'up' ? btn(`up::${r.act[1] || 'town'}`, `${r.act[2]}（${costs(r.act[1] || 'town')}）`, Sim.canUp(S, r.act[1] || 'town') ? 'class="go"' : 'disabled') : btn(`do:${r.act[0]}:${r.act[1]}`, r.act[2], 'class="go"');
// ---- 案内 ----
// S.gd = { k 案内の名, i 何番目, s 始めた時の印 }。見終えた案内はこのブラウザに覚えておく
const GKEY = 'lokator-guide'; let seen = {}, how = false; try { seen = JSON.parse(localStorage.getItem(GKEY)) || {}; } catch { }
const USE = { logs: '家や小屋の材料', fire: '冬の暖とパン焼きに使う', grain: '粉、パン、ビールのもと', meat: 'そのまま食べられる', fish: 'そのまま食べられる', egg: 'そのまま食べられる', milk: 'そのまま食べられる。傷みやすい', wool: '織物小屋で織物になる', cloth: '高く売れる。町の人も買う', beer: '町の人も買う。作る家が喜ぶ', iron: '鍛冶屋で道具になる', tools: '仕事が速くなる', stone: '石造りの建物と市壁に使う' };
const built = (...k) => S.b.some(b => k.includes(b.k)), wide = () => innerWidth > 700, modes = () => Object.keys(S.trade || {}).map(k => k + S.trade[k].m).join();
// t 見出し, p 説明, b ボタン, hi 光らせる所, s 始めた時の印, ok 済んだか
const GUIDE = {
  start: [
    { t: '地図を動かしてみよう', p: () => wide() ? '地図を引くと動く。ホイールで近づいたり離れたりできる。' : '指でなぞると動く。2本の指で広げると近づく。', s: () => [cam.x, cam.y, cam.z], ok: s => Math.hypot(cam.x - s[0], cam.y - s[1]) > 60 || Math.abs(cam.z / s[2] - 1) > .12 },
    { t: '木こり小屋を建てよう', p: () => tool !== 'wood' ? '丸太がすべての始まり。時間は止まっているので、あわてなくてよい。' : wide() ? '点線の「おすすめ」を押すと建つ。好きな場所を選んでもよい。' : touchGhost ? '下の「ここに建てる」で決まる。' : '下の「おすすめの場所に建てる」を押す。地図を押して選んでもよい。', b: () => tool === 'wood' ? '' : btn('do:tool:wood', '木こり小屋を選ぶ', 'class="go"'), hi: '#bar [data-k=wood]', ok: () => built('wood') },
    { t: '時間を進めよう', p: () => `${wide() ? '右上' : '上'}の「1倍」で時間が動き、人が材料を運んで建てはじめる。困ったら「停止」。止めたままでも建物は選べる。`, hi: '[data-a="speed:1"]', ok: () => speed > 0 || S.b.some(b => b.ok) },
    { t: '食べ物の小屋を建てよう', p: () => '採集小屋は初夏から木の実を、漁師小屋は川で魚をとる。まず、どちらか1つ。', b: () => btn('do:tool:gather', '採集小屋') + btn('do:tool:fish', '漁師小屋'), ok: () => built('gather', 'fish') },
    { t: '家を3軒建てよう', p: () => `いま${Sim.cnt(S, 'house')}軒。1軒に一家族が住み、丸太を8使う。足りないときは、木こりが運んでくるのを待つ。11月の寒さまでに、${S.h.length}家族みんなの家がいる。`, b: () => tool === 'house' ? '' : btn('do:tool:house', '家を選ぶ', 'class="go"'), ok: () => Sim.cnt(S, 'house') >= 3 },
    { t: '薪割り場を建てよう', p: () => '丸太のままでは燃やせない。1本を割ると、薪が3束になる。薪が切れると、冬は越せない。', b: () => tool === 'split' ? '' : btn('do:tool:split', '薪割り場を選ぶ', 'class="go"'), ok: () => built('split') },
    { t: '働く人をかえてみよう', p: () => !S.b.some(b => b.ok && B[b.k].max) ? '建物ができるのを少し待とう。時間が止まっていたら「1倍」で進める。' : tab === 'jobs' ? '「＋」「−」で人数をかえられる。残った人は「手伝い」になり、建物を建てる。' : '建物ができると、働き手は自動でつく。人数は「仕事」でかえられる。', b: () => !S.b.some(b => b.ok && B[b.k].max) ? '' : tab === 'jobs' ? btn('gnext', 'わかった', 'class="go"') : btn('do:tab:jobs', '仕事を見る', 'class="go"'), hi: '[data-a="tab:jobs"]' },
    { t: '冬の用意を見てみよう', p: () => tab === 'winter' ? '食料と薪が、冬に要る分までたまれば安心。秋のうちに満たしておこう。' : '冬までに何がどれだけ要るかは「冬支度」でわかる。', b: () => tab === 'winter' ? btn('gnext', 'わかった', 'class="go"') : btn('do:tab:winter', '冬支度を見る', 'class="go"'), hi: '[data-a="tab:winter"]' },
    { t: 'あとは住人の声を聞こう', p: () => '次に何をすればよいかは、住人が「要望」で教えてくれる。上にあるものほど急ぎ。', b: () => btn('gnext', '案内を終える', 'class="go"'), hi: '[data-a="tab:req"]' },
  ],
  mart: [
    { t: '市場広場をつくろう', p: () => built('market') ? '広場ができるのを待とう。できると、7日ごとに商人が来る。' : '広場ができると、7日ごとに商人が来て、物を売り買いできる。', b: () => built('market') || tool === 'market' ? '' : btn('do:tool:market', '市場広場を選ぶ', 'class="go"'), ok: () => Sim.cnt(S, 'market', 1) > 0 },
    { t: '「市」を開こう', p: () => '売り買いは、すべて「市」の画面で決める。', b: () => btn('do:tab:mart', '市を開く', 'class="go"'), hi: '[data-a="tab:mart"]', ok: () => tab === 'mart' },
    { t: '余っている物を売ろう', p: () => '丸太や穀物が余っていたら「売る」を押す。「蔵に残す量」を超えた分だけが、市の日に売れる。黄色い字が、次の市の見込み。', b: () => btn('gnext', '次へ'), s: modes, ok: s => modes() !== s },
    { t: '足りない物を買おう', p: () => '「買う」を押して「この量まで買う」を決めると、足りない分だけ市の日に買う。たとえば鉄を買うと、鍛冶屋で道具が作れる。', b: () => btn('gnext', '次へ'), s: modes, ok: s => modes() !== s },
    { t: '市の日を待とう', p: () => `あと${7 - R(S.t) % 7}日で市が立つ。一度決めれば、毎回自動で売り買いする。結果は「前の市」に出る。`, b: () => btn('gnext', '案内を終える', 'class="go"') },
  ],
};
function guideGo(k, i = 0) { const g = GUIDE[k]; if (i >= g.length) { delete S.gd; seen[k] = 1; try { localStorage.setItem(GKEY, JSON.stringify(seen)); } catch { } } else S.gd = { k, i, ...(g[i].s ? { s: g[i].s() } : {}) }; save(); }
function guide() {
  if (started && S.au && S.au.work === undefined) { S.au.work = S.au.mill === undefined ? 1 : S.au.mill; delete S.au.mill; delete S.au.bake; if (S.au.store !== undefined) toast('水車小屋、窯、羊小屋、織物小屋、醸造所を大きくできる。作る量が足りないと自動で進む。「施設」の欄で変えられる。', 'good'); }
  if (started && S.au && S.au.store === undefined) { S.au.store = 1; if (S.au.field !== undefined) toast('貯蔵庫も、いっぱいに近づくと自動で大きくなる。「施設」の欄で変えられる。', 'good'); }
  if (started && S.au && S.au.field === undefined) { S.au.field = 1; toast('畑も自動でよくなるようになった。「施設」の欄で変えられる。', 'good'); }
  if (started && S.phase >= 3 && !S.au) { S.au = { on: 1, town: 1, stoneh: 1, block: 1, field: 1, store: 1, work: 1, lv: 1 }; toast('家、畑、貯蔵庫の工事が自動で進むようになった。「施設」の欄で変えられる。', 'good'); }
  if (started && !S.gd && S.phase >= 3 && !seen.mart && !S.ev) guideGo('mart');
  let g = started && S.gd; if (g) { let q = GUIDE[g.k][g.i]; while (q && q.ok && q.ok(g.s)) { guideGo(g.k, g.i + 1); g = S.gd; q = g && GUIDE[g.k][g.i]; } }
  const on = !!g && !S.ev && !laying && !S.raid && !asking, q = on && GUIDE[g.k][g.i]; $('#guide').hidden = !on; $('#toast').hidden = on && !wide() && !!tab; if (on) set('#guide', `<h3>${q.t}<small>${g.i + 1} / ${GUIDE[g.k].length}</small></h3><p>${q.p()}</p><div class="acts">${q.b ? q.b() : ''}${g.i < GUIDE[g.k].length - 1 ? btn('gend', '案内を閉じる') : ''}</div>`);
  const h = q && q.hi && document.querySelector(q.hi); document.querySelectorAll('.pulse').forEach(e => { if (e !== h && !e.matches('[data-a="speed:1"]')) e.classList.remove('pulse'); }); if (h) h.classList.add('pulse');
}
const PANE = {
  mart: () => { const ok = Sim.cnt(S, 'market', 1), next = 7 - R(S.t) % 7, { o, sum } = Sim.forecast(S), r0 = Math.round(sum), n1 = n => Math.abs(Math.round(n));
    const line = (k, r) => { const d = o[k], s = r.m === 'sell', q = R(S.stock[k]); return !ok ? ['', '市場広場ができると始まる'] : S.raid ? ['', '敵がいる間は、市が立たない'] : d.n ? ['on', `次の市で 約${Math.abs(d.n)}${s ? '売れて' : '買って'}、銀貨${s ? '+' : '−'}${n1(d.s)}${d.why === 'lot' ? `（1回の市では${d.lot}まで）` : d.why === 'poor' ? '（銀貨の分だけ）' : ''}`] : ['', d.why === 'keep' ? `まだ売らない。いま${q}で、残す量の${r.keep}を超えていない` : d.why === 'full' ? `まだ買わない。いま${q}で、${r.keep}に足りている` : '買いたいが、銀貨が足りない']; };
    return `<h2>${ok ? `次の市まで あと${next}日` : '市場広場がまだない'}</h2>` + (ok ? '' : `<p>広場ができると、7日ごとに市が立つ。</p>${btn('do:tool:market', '市場広場をつくる', 'class="go"')}`)
    + (how ? `<div class="how"><h3>売り買いのしくみ</h3><ol><li><b>決めておくと、市の日に自動で売り買いする。</b>7日ごとに商人が来る。押した時すぐには動かない。</li><li><b>「売る」</b>は、蔵に残す量を決める。それを超えた分だけ売る。<br>例：丸太が120、残す量が80なら、40が売り物。</li><li><b>「買う」</b>は、ほしい量を決める。足りない分だけ、銀貨で買う。</li></ol><p>売りつづけると値は下がり、休むと戻る。買う値には運び賃が3割乗る。もう一度押すと、やめられる。</p>${btn('how', '説明を閉じる')}</div>` : `<div class="acts">${btn('how', '売り買いのしくみを見る')}</div><br>`)
    + (S.mk ? `<p class="next"><b>前の市：銀貨 ${S.mk.net >= 0 ? '+' : '−'}${Math.abs(Math.round(S.mk.net))}</b>${S.mk.L.map(l => `${NAMES[l.k]}を${Math.abs(l.n)}${l.n < 0 ? '売った' : '買った'}`).concat(`市場税 ${Math.round(S.mk.tax)}`).join('、')}</p>` : '')
    + tripInfo() + `<h2>売り買い</h2>` + (ok && !S.raid && Object.values(o).some(d => d.n) ? `<p class="next"><b>次の市の見込み：銀貨 ${r0 >= 0 ? '+' : '−'}${Math.abs(r0)}</b>このほかに市場税が入る</p><br>` : '') + Sim.goodsOf(S).map(k => { const r = S.trade[k] || {}, p = o[k].p, q = S.price[k] || 1, f = r.m && line(k, r); return `<div class="mk"><div class="row"><span>${NAMES[k]} ${R(S.stock[k])}<em>${r.m === 'buy' ? `買値 ${(p * Sim.FEE).toFixed(1)}` : r.m === 'sell' ? `売値 ${p.toFixed(1)}` : `売値 ${p.toFixed(1)}・買値 ${(p * Sim.FEE).toFixed(1)}`}${q < .8 ? '（安い）' : q > 1.15 ? '（高い）' : ''}</em></span>${btn(`tr:${k}:sell`, '売る', `aria-pressed="${r.m === 'sell'}" aria-label="${NAMES[k]}を売る"`)}${btn(`tr:${k}:buy`, '買う', `aria-pressed="${r.m === 'buy'}" aria-label="${NAMES[k]}を買う"`)}</div>${r.m ? `<div class="row keep"><span>${r.m === 'sell' ? '蔵に残す量' : 'この量まで買う'}</span>${btn(`kp:${k}:-1`, '−', 'aria-label="減らす"')}<input type="number" inputmode="numeric" min="0" max="9999999" step="1" data-keep="${k}" value="${r.keep}" aria-label="${NAMES[k]}${r.m === 'sell' ? 'を蔵に残す量' : 'をこの量まで買う'}">${btn(`kp:${k}:1`, '＋', 'aria-label="増やす"')}</div><p class="fc ${f[0]}">${f[1]}</p>` : `<p class="use">${USE[k]}</p>`}</div>`; }).join('')
    + `<br><h2>市場税</h2><div class="df">${[[5, '軽い'], [10, 'ふつう'], [15, '重い']].map(([n, t]) => btn(`toll:${n}`, `${t}<small>100につき${n}</small>`, `aria-pressed="${S.toll === n}"`)).join('')}</div><p class="sm">軽いほど商人が多く来る。上げると商う家の信頼が下がる。</p>`; },
  req: () => { const l = Sim.reqView(S); return raidCard() + khanCard() + siegeCard() + layCard() + (S.prom || []).map(promCard).join('') + rentCard() + `<h2>住人の要望</h2>` + (l.length ? l.map(r => `<div class="ask"><h3>${r.t}</h3><p>「${r.say}」</p>${btn(`who:${r.p.id}`, `${r.p.n}（${r.p.a}歳）`, 'class="by"')}${r.under ? meter('建築中', r.v, r.n, r.n > 1 ? `${r.v} / ${r.n}` : 'もうすぐ') : (r.n > 1 ? meter('進み具合', r.v, r.n, `${r.v} / ${r.n}`) : '') + reqBtn(r) + (S.trust ? btn(`ref:${r.k}`, '断る', 'class="ref"') : '')}</div>`).join('') : `<p>${S.t >= Sim.YEAR && !S.phase ? '皆、春の光の中で一息ついている。' : `いまは要望がない。「${S.phase >= 3 ? '町' : S.phase ? '村' : '冬支度'}」で食料と薪の減り方を見守ろう。`}</p>`) + (S.stat.req ? `<p class="next">これまでに${S.stat.req}件の要望をかなえた</p>` : ''); },
  winter: w => { const before = S.t < w.start, left = R(Math.max(0, (before ? w.start : w.end) - S.t)); return (S.phase ? `<h2>${['', '', '市の特権', '都市法', '都市の印章', '献堂の日'][S.phase]}まで</h2>${Sim.goals(S).map(g => meter(g.t, g.v, g.n, `${g.v} / ${g.n}`)).join('')}${S.nocamp ? '' : `<h2>野営地</h2><p class="sm">片づけて、跡地に建物を建てられる。</p><div class="acts">${btn('seecamp', '野営地を見る')}</div><br>`}${careInfo()}${fieldSum()}${larderInfo()}${S.phase >= 3 ? `<h2>家と仕事場の工事</h2><p class="sm">施設の数と段、自動の工事は「施設」の欄で見られる。</p><div class="acts">${btn('do:tab:fac', '施設の一覧を開く')}</div><br>` : ''}${vilInfo()}${S.phase >= 4 ? `<h2>裁きと市長</h2>${courtInfo()}<br>` : ''}<h2>${place()}の信頼</h2>${Object.entries(Sim.SIDES).filter(([k]) => S.trust[k] !== undefined).map(([k, t]) => meter(t, R(S.trust[k]), 100, R(S.trust[k]))).join('')}${meter('景観', Sim.beauty(S), 100, Sim.beauty(S))}${Sim.diff(S).rent ? meter('公の覚え', S.duke, 100, S.duke) : ''}<p class="next">信頼が高い家ほどよく働き、入植者も増える。18を切ると、家族が村を去りはじめる。</p><br>` : '') + `<h2>${before ? `寒さまで あと${left}日` : left ? `春まで あと${left}日` : '冬を越えた'}</h2>${meter('食料（春までに必要な分）', w.food, w.foodNeed, `${R(w.food)} / ${Math.ceil(w.foodNeed)}`)}${meter('薪', w.fire, w.fireNeed, `${R(w.fire)} / ${Math.ceil(w.fireNeed)}`)}${meter('家のある家族', w.housed, w.hh, `${w.housed} / ${w.hh}`)}`; },
  fac: () => facInfo(),
  jobs: () => `<h2>仕事の割り当て</h2><div class="row"><span>手伝い<em>${S.phase ? '種まき、刈り入れ、' : ''}建築と、印をつけた木の伐採</em></span><b>${Sim.free(S).length}人</b></div>` + Object.entries(B).filter(([k, d]) => (d.max || k === 'tower' && Sim.keepUp(S)) && avail(k) || d.job === '聖職者' && S.b.some(b => b.k === k)).map(([k, d]) => { const bs = S.b.filter(b => b.k === k && b.ok), n = bs.reduce((a, b) => a + Sim.workers(S, b.id).length, 0), m = Sim.seats(S, k); return `<div class="row"><span>${d.job}${bs.length ? d.job === '聖職者' ? `<em>${d.n}</em>` : k === 'guard' && (Sim.keepUp(S) || bs.some(b => b.lv)) ? `<em>${Sim.rankText(S)}</em>` : '' : `<em>${d.n}がない</em>`}</span>${btn(`job:${k}:-1`, '−', `aria-label="${d.job}を減らす"` + (n ? '' : ' disabled'))}<b>${n}/${m}</b>${btn(`job:${k}:1`, '＋', `aria-label="${d.job}を増やす"` + (n < m && Sim.free(S).length ? '' : ' disabled'))}</div>`; }).join('') + (Sim.knMax(S) ? `<div class="row"><span>騎士<em>番小屋から取り立てる。城に詰める</em></span>${btn('kn:-1', '−', 'aria-label="騎士を減らす"' + (Sim.knights(S).length ? '' : ' disabled'))}<b>${Sim.knights(S).length}/${Sim.knMax(S)}</b>${btn('kn:1', '＋', 'aria-label="騎士を増やす"' + (Sim.knLack(S) ? ' disabled' : ''))}</div><div class="row"><span>城の弩兵<em>手伝いの人から取り立てる</em></span>${btn('bow:-1', '−', 'aria-label="城の弩兵を減らす"' + (Sim.bows(S).length ? '' : ' disabled'))}<b>${Sim.bows(S).length}/${Sim.bowMax(S)}</b>${btn('bow:1', '＋', 'aria-label="城の弩兵を増やす"' + (Sim.bowLack(S) ? ' disabled' : ''))}</div>` : '') + `<p class="next">食料の内訳：${['grain', 'flour', 'bread', 'berry', 'meat', 'fish', 'egg', 'milk'].filter(k => S.stock[k] >= 1 || k === 'grain').map(k => `${NAMES[k]} ${R(S.stock[k])}`).join('、')}</p>`,
  folk: () => { const C = S.phase && Sim.joyCtx(S); return `<h2>${S.h.length}家族、${S.p.length}人</h2>` + (C ? `<p class="sm">家ごとの数は幸福度。平均は${S.joy || 0}。</p>` : '') + S.h.map(h => `<div class="fam"><h3>${h.n}の一家${S.trust ? `・${Sim.SIDES[h.side]}` : ''}<small class="${h.home ? '' : 'no'}">${C ? `幸福度${R(Sim.joyHome(S, h, C))}　` : ''}${h.home ? '家あり' : '天幕暮らし'}</small></h3><div>${S.p.filter(p => p.hh === h.id).map(p => btn(`who:${p.id}`, `${p.n} ${p.a}`, p.sick || p.hp < 40 ? 'class="ill"' : '')).join('')}</div></div>`).join(''); },
  log: () => `<h2>年代記</h2><ul class="log">${S.log.slice().reverse().map(l => `<li class="${l.kind}"><small>${l.d}</small>${esc(l.s)}</li>`).join('')}</ul><h2>難易度：${Sim.diff(S).n}</h2><p>${Sim.diff(S).d}。途中でも変えられる。</p><div class="df">${Object.entries(Sim.DIFF).map(([k, d]) => btn(`redf:${k}`, d.n, `aria-pressed="${Sim.diff(S) === d}"`)).join('')}</div><h2>案内</h2><div class="acts">${S.phase ? '' : btn('gopen:start', '始め方の案内')}${S.phase >= 3 ? btn('gopen:mart', '市の案内') : ''}${S.phase === 1 || S.phase === 2 ? '<p>この段階では、住人の要望が道しるべになる。</p>' : ''}</div><br><p>${btn('restart', '新しい土地で始める')}</p>`,
};
function hint() {
  let h = '';
  if (laying) return set('#hint', layHint());
  if (tool) {
    if (B[tool] && !rec && !ghost) h = `<span class="warn">${B[tool].n}を建てられる空き地が近くにない。「伐採」で森を切り開こう</span>`;
    else if (B[tool]) { const bad = ghost && Sim.canPlace(S, tool, ghost.x, ghost.y), i = ghost && (Sim.isHome({ k: tool }) ? [['well', 1, '井戸が届かない'], ['hosp', 4, '施療院が届かない']].filter(([k, p]) => S.phase >= p && has(k) && !Sim.serve(S, k, { k: tool, x: ghost.x, y: ghost.y }, 1)).map(q => q[2]).join('、') : Sim.rangeInfo(S, tool, ghost.x, ghost.y));
      h = `<span class="${bad ? 'bad' : ''}">${bad || (ghost ? [B[tool].n, i, bushAt(tool, ghost.x, ghost.y)].filter(Boolean).join('：') : `${B[tool].n}（${costs(tool)}）：${B[tool].d}`)}</span>${touchGhost && ghost ? bad ? '' : btn('build', 'ここに建てる', 'class="go"') : rec && !Sim.canPlace(S, tool, rec.x, rec.y) ? btn('rec', 'おすすめの場所に建てる', 'class="go"') : ''}`; }
    else h = `<span>${LINE.includes(tool) ? lineText() : TOOLS[tool][1]}</span>` + (LINE.includes(tool) ? lineBtns() + lineMore() : '') + (tool === 'swall' || tool === 'wall' ? btn('ring', '町を囲む', 'class="go"') + btn('bank', `川岸も囲む：${bankOn ? 'はい' : 'いいえ'}`) + (Object.values(S.wp || {}).includes(tool === 'swall' ? 2 : 1) ? btn('unring', '予定を消す') : '') + btn('tool:gate', '門を置く') : tool === 'gate' ? btn(`tool:${avail('swall') ? 'swall' : 'wall'}`, '壁に戻る') : tool === 'raze' ? razeBtns() : '') + (['road', 'wall', 'swall'].includes(tool) ? btn('tool:raze', '撤去する') : '');
    if (B[tool] && tool !== 'bridge' && tool !== 'tower') h += btn(`layout:${tool}`, '並べて計画');
    h += btn('cancel', 'やめる');
  } else if (started && innerWidth <= 700 && !tab && !sel && (S.raid || S.raidAt)) h = `<span class="bad">${S.raid ? `${foeName(S.raid)}が${place()}にいる` : `${foeName(S.raidAt)}${S.raidAt.n}人があと約${Math.max(1, Math.ceil(S.raidAt.t - S.t))}日で来る`}</span>${S.raid ? btn('foe', '見に行く', 'class="go"') : btn('tab:req', '備える', 'class="go"')}`;
  else if (started && innerWidth <= 700 && !tab && !sel && !S.gd) { const r = Sim.reqView(S).find(r => !r.under); if (r) h = `<span><b>${r.p.n}</b>「${r.t}」${r.n > 1 ? ` ${r.v}/${r.n}` : ''}</span>${reqBtn(r)}`; }
  set('#hint', h);
}
let toasts = [];
function toast(s, kind = '', log) { if (kind === 'warn' && !log) Snd.play('no', .5); toasts.push([performance.now(), s, kind]); toasts = toasts.slice(-3); }
function toastUI() { const n = S.log[S.log.length - 1]; if (n && n.id > shown) { for (const l of S.log) if (l.id > shown) toast(l.s, l.kind, 1); shown = n.id; } toasts = toasts.filter(q => performance.now() - q[0] < 6500); set('#toast', toasts.map(q => `<p class="${q[2]}">${esc(q[1])}</p>`).join('')); }

// ---- 窓 ----
let mk = '', mId = '', mAt = 0, conf = null, evP = null;   // mAt 窓が出た時刻。conf 確かめる窓。evP 仮に選んだ答え
function modal() {
  const acc = cl.st === 'ready' ? '<p class="sm">Claudeのアカウントにも記録するので、ブラウザを終了しても続きから遊べる。</p>' : '';
  const sv = started ? [] : saves(), saved = sv.length > 0, seek = cl.st === 'wait' && !cl.slow && !saved;
  let k = !started ? 'start' : S.ev ? 'ev' + S.ev : S.over && !S.over.cont ? 'over' : ''; if (conf && started && !S.ev) k = 'conf'; if (asking) k = 'ask'; if (growing) k = 'grow' + growing.t; if (k === 'start' || k === 'ask') k += df + cl.st + cl.slow; if (evP && evP.e !== S.ev) evP = null; { const id = k + (evP ? 'p' + evP.i : ''); if (id !== mId) { mId = id; mAt = performance.now(); } } if (k === mk && !(k.startsWith('ev'))) return; mk = k;
  $('#modal').className = k.startsWith('start') ? 'start' : ''; $('#side').hidden = k.startsWith('start'); let h = '';
  if (growing) h = `<div class="card"><h2>${growing.city ? '町' : '村'}を育てている</h2><p>森をひらき、畑を耕し、教会を建てている。</p>${meter('進み具合', growing.t, 100, growing.t + '%')}</div>`;
  else if (k.startsWith('start')) h = `<div class="card"><h1>ロカトール</h1><p class="lead">1225年の春、シロンスク。<br>最初の冬を、何人で越せるか。</p><p>あなたは公から森の開拓を任された請負人。13家族と共に、村をひらく。</p><ul><li><b>切り開く</b>　森を伐り、丸太を得て小屋を建てる</li><li><b>たくわえる</b>　木の実、魚、鹿、そして薪</li><li><b>住まわせる</b>　11月の寒さまでに一家に一軒</li></ul>${dfPick()}${saved ? btn('resume', `続きから（${when(sv[0].s)}）`, 'class="go"') + acc + (sv[1] ? btn('resume:1', `もうひとつの記録から（${when(sv[1].s)}）`) : '') + btn('restart', '新しい土地で始める') + (sv[1] ? '<p class="sm">記録は2つある。片方を選ぶと、もう片方は上書きされて消える。</p>' : '') : btn('new', seek ? '前の記録を探している' : '開拓を始める', seek ? 'disabled' : 'class="go"')}${saved ? '' : acc}<p class="mid">途中の段階から始める</p><div class="df">${btn(saved ? 'askvil' : 'vil', '村', seek ? 'disabled' : '')}${btn(saved ? 'askmart' : 'mart', '市場町', seek ? 'disabled' : '')}${btn(saved ? 'askcity' : 'city', '自治都市', seek ? 'disabled' : '')}${btn(saved ? 'askprosper' : 'prosper', '繁栄都市', seek ? 'disabled' : '')}</div><small>試作版。「開拓地」「村」「市場町」「自治都市」「繁栄都市」の5段階。1年はおよそ12分（1倍速）。進み具合はこのブラウザに保存される。</small><a href="../index.html" style="display:inline-block;padding:12px 0;color:inherit">「地図の端」のトップへ戻る</a></div>`;
  else if (k === 'conf') h = `<div class="card" role="dialog" aria-label="確認"><h2>${conf.h}</h2><p>${conf.p}</p>${btn('yes', conf.y, 'class="go"')}${btn('no', 'やめておく')}</div>`;
  else if (S.ev && evP && !k.startsWith('ask')) { const e = Sim.event(S), o = e.opts[evP.i]; h = `<div class="card" role="dialog" aria-label="確認"><h2>これでよい？</h2><p>${e.title}</p><p class="next"><b>${o.s}</b>${o.eff}</p>${btn(`ev:${evP.i}`, 'これに決める', Sim.afford(S, o) ? 'class="go"' : 'disabled')}${btn('unpick', '選び直す')}</div>`; }
  else if (S.ev && !k.startsWith('ask')) { const e = Sim.event(S); h = `<div class="card" role="dialog" aria-label="${e.title}"><h2>${e.title}</h2><p>${e.text}</p>${(e.who || []).map(([n, s]) => `<blockquote>「${s}」<cite>${n}</cite></blockquote>`).join('')}${e.opts.map((o, i) => `<button class="opt" data-a="${e.opts.length > 1 ? 'pick' : 'ev'}:${i}" ${Sim.afford(S, o) ? '' : 'disabled'}>${o.s}<small>${o.eff}${Sim.afford(S, o) ? '' : `（${o.ok && !o.ok(S) ? o.no : '足りない'}）`}</small></button>`).join('')}</div>`; }
  else if (k === 'over') { const c = Object.entries(S.stat.causes).map(([a, n]) => `${a} ${n}人`).join('、'), win = S.over.win; if (S.over.stage || S.over.duke) { h = `<div class="card" role="dialog" aria-label="結果"><h2>${win ? { 2: '市の特権を得た', 3: '都市法を授かった', 4: '都市の印章を得た', 5: '大聖堂が献堂された' }[S.over.stage] : '任を解かれた'}</h2><p>${win ? S.over.stage === 4 ? `石の壁と鐘の塔が、かつて天幕の並んだ川辺に影を落とす。${{ fight: '騎馬の軍勢にも、門は最後まで開かなかった。', burnt: '門は破られ、家も焼けた。それでも町は消えなかった。', pay: '銀と麦で買った平和を、恥じる者も誇る者もいる。', hide: '焼け跡から建て直した町を、人々は二度目の故郷と呼ぶ。' }[S.mg && S.mg.how] || ''}` : S.over.stage === 5 ? `1225年の春、五十人が天幕で眠った川辺に、いま${S.p.length}人が暮らしている。${first5()}物語はここで一区切り。町は、このまま続けられる。` : S.over.stage === 3 ? '市庁舎の鐘はまだないけれど、裁きも税も、これからは町の者が決める。天幕の夜を覚えている者たちが、広場で静かに杯を上げた。' : '広場に市の旗が立った。森の天幕から始まった開拓地は、いま近隣の誰もが名を知る村になった。' : '地代は納められず、公の信用は尽きた。新しい請負人が、あなたの村へ向かっている。'}</p><div class="big"><div><b>${S.p.length}</b>暮らす人</div><div><b>${R(S.t / 360) + 1 + (S.yo || 0)}</b>年目</div><div><b>${S.stat.dead}</b>亡くなった人</div><div><b>${S.stat.req || 0}</b>かなえた要望</div></div>${win ? S.over.stage === 5 ? btn('cont', '都市を続ける', 'class="go"') : S.over.stage === 4 ? btn('prosper2', '繁栄都市へ進む', 'class="go"') : S.over.stage === 3 ? btn('city2', '自治都市へ進む', 'class="go"') : btn('town', '市場町へ進む', 'class="go"') : ''}${btn('new', '新しい土地で始める', win ? '' : 'class="go"')}</div>`; } else
    h = `<div class="card" role="dialog" aria-label="結果"><h2>${win ? S.stat.dead ? '雪がとけた' : '全員で春を迎えた' : '開拓地は森に還った'}</h2><p>${win ? S.stat.dead === 0 ? '一人も欠けずに冬を越えた。公のもとにも、この村の名が届くだろう。' : S.stat.dead < 6 ? '失った者を弔い、残った者は畑の支度を始める。' : '多くを失った。それでも生き延びた者たちが、村を続けていく。' : '働き手がいなくなり、開拓は終わった。'}</p><div class="big"><div><b>${S.p.length}</b>生きている人</div><div><b>${S.stat.dead}</b>亡くなった人</div><div><b>${S.stat.born}</b>生まれた子</div><div><b>${S.stat.req || 0}</b>かなえた要望</div></div><p>難易度：${Sim.diff(S).n}</p>${c ? `<p>死因：${c}</p>` : ''}${win ? btn(S.phase ? 'cont' : 'village', '村づくりへ進む', 'class="go"') : ''}${btn('new', '新しい土地で始める', win ? '' : 'class="go"')}</div>`; }
  else if (k.startsWith('ask')) h = `<div class="card" role="dialog" aria-label="確認"><h2>この開拓地を離れる？</h2><p>いまの進み具合は消え、新しい地形で始まる。</p>${dfPick()}${btn(asking, '新しく始める', 'class="go"')}${btn('stay', 'やめておく')}</div>`;
  const had = htm['#modal']; set('#modal', h); if (h && h !== had && !$('#modal').contains(document.activeElement)) $('#modal button:not(:disabled)')?.focus();
}
const first5 = () => { const l = Sim.first(S); return l.length ? `最初の春を知る人は${l.length}人。いちばん年上は${[...l].sort((a, b) => b.a - a.a)[0].n}。` : 'あの春を知る人は、もういない。'; };
let asking = false, growing = null;
// 村から先を少しずつ計算し、進み具合を見せる。自治都市より先は「普通」で育て、最後に選んだ難易度へ戻す
function grow(goal = 0) {   // 0 市場町、1 自治都市、2 繁栄都市
  asking = false; const lv = goal ? 'normal' : df, W = [[1], [.4, .6], [.18, .27, .55]][goal]; let stop, t1; const next = s => { t1 = s.t; stop = s.t + 360 * [2.4, 3, 4][s.phase - 2]; };
  const fresh = seed => { growing = { s: Sim.quick(seed, lv), t: 0, city: goal }; next(growing.s); }; fresh(Date.now() | 0);
  const judge = (e, ok) => e.id === 'k_court' ? Math.max(0, e.opts.findIndex(o => /信用 \+5/.test(o.eff))) : ok[0];
  const run = () => { let s = growing.s; const t0 = performance.now(); while (performance.now() - t0 < 50 && !s.over && s.t < stop) { Sim.step(s, .1); Sim.auto(s, s.phase === 4 ? judge : undefined); }
    const p = s.phase - 2; growing.t = Math.min(99, R((W.slice(0, p).reduce((a, b) => a + b, 0) + W[p] * Math.min(1, (s.t - t1) / (stop - t1))) * 100));
    if (s.over && !s.over.win) fresh(s.seed + 1);
    else if (s.over || s.t >= stop) { [Sim.startTown, Sim.startCity, Sim.startProsper][p](s); if (p < goal) { s.ev = null; next(s); } else { s.df = df; growing = null; begin(s); ui(); modal(); return; } }
    modal(); setTimeout(run, 0); }; run(); }

// ---- 保存 ----
// ブラウザの中（localStorage）に残す。Claude の中で開いたときは、埋め込みページの記録をブラウザが消してしまうことがあるので、
// 本人だけが読める Claude 側の置き場（db）にも残す。cl.st: none 使えない, wait 前の記録を探している, ready 書ける, held 別の記録があるので触らない, fail 書けない
const AT = 'lokator-at', cl = { st: window.claude?.use ? 'wait' : 'none', slow: 0, doc: null, s: null, at: 0, put: 0, busy: 0, due: 0 }; let warned = 0;
function save(now) { if (!started) return; const at = Date.now(); let ok = 1; try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(AT, at); } catch { ok = 0; }
  if (!ok && !warned && (cl.st === 'none' || cl.st === 'fail')) { warned = 1; toast('このブラウザでは進み具合を残せない。シークレットモードか、空き容量の不足かもしれない。', 'warn'); } push(now === true); }
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch { return null; } }
// 続きから選べる記録。新しい順。同じ町なら新しいほうだけ
function saves() { const l = load(); let at = 0; try { at = +localStorage.getItem(AT) || 0; } catch { } const a = [l && { s: l, at }, cl.s && { s: cl.s, at: cl.at }].filter(Boolean).sort((a, b) => b.at - a.at); return a.length > 1 && a[0].s.seed === a[1].s.seed ? [a[0]] : a; }
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const pack = async s => window.CompressionStream ? { z: b64(new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())) } : { j: s };
const unpack = async d => d.j || await new Response(new Blob([Uint8Array.from(atob(d.z), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
// 30秒に1度まで。画面を離れるときはすぐ書く
async function push(now) {
  if (cl.st !== 'ready') return; const left = cl.put + 30000 - Date.now(); if (cl.busy && now) { cl.again = 1; return; } if (cl.busy || !now && left > 0) { if (!cl.due) cl.due = setTimeout(() => { cl.due = 0; push(); }, Math.max(1000, left)); return; }
  const j = JSON.stringify(S); if (j === cl.last) return; cl.busy = 1; cl.put = Date.now(); try { await cl.doc.set({ at: Date.now(), ...await pack(j) }); cl.last = j; } catch (e) { if (e && e.code !== 'unavailable' && e.code !== 'resource_exhausted') { cl.st = 'fail'; toast('Claude側に進み具合を残せなかった。このブラウザの中にだけ残る。', 'warn'); } } cl.busy = 0; if (cl.again) { cl.again = 0; push(true); }   // 書いている間に画面を離れたら、続けて書く
}
async function cloud() {
  if (cl.st !== 'wait') return; setTimeout(() => { cl.slow = 1; }, 10000);
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = db && user && await user.id(); if (!id) { cl.st = 'none'; return; }
    cl.doc = db.doc(`data/users/${id}/save`); let q; for (let i = 0; ; i++) try { q = await cl.doc.get(); if (!q.metadata || !q.metadata.fromCache || i > 3) break; await new Promise(r => setTimeout(r, 1500)); } catch (e) { if (i > 3 || e.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 1500)); }
    if (!q.exists && q.metadata && q.metadata.fromCache) { cl.st = 'fail'; return; }   // まだ分からないうちは、上書きしない
    if (q.exists) { const d = q.data(), s = JSON.parse(await unpack(d)); if (s && s.v === 1) { cl.s = s; cl.at = d.at || 0; } }
    if ((started || growing) && cl.s && (growing || cl.s.seed !== S.seed)) { cl.st = 'held'; cl.tell = 1; } else { cl.st = 'ready'; if (started) push(); }
  } catch { cl.st = 'fail'; }
}
function tellHeld() { cl.tell = 0; toast('前に遊んだ別の町の記録が見つかった。ページを開き直すと、どちらを続けるか選べる。', 'warn'); }
const when = s => { const d = Sim.date(s); return `${d.y}年${d.m}月、${s.p.length}人`; };
function begin(s) { S = s; laying = false; if (S.over && S.over.cont && !S.phase && S.over.win) Sim.startVillage(S); else if (S.over && S.over.cont && S.phase === 2 && S.over.stage === 2) Sim.startTown(S); else if (S.over && S.over.cont && S.phase === 3 && S.over.stage === 3) Sim.startCity(S); else if (S.over && S.over.cont && S.phase === 4 && S.over.stage === 4) Sim.startProsper(S); bar(); Sim.requests(S); started = true; asking = false; sel = null; setTool(null); shown = Math.max(0, S.ids - 1); toasts = []; gkey = ''; speed = S.t < .1 || S.ev ? 0 : 1; if (S.t < .1) toast('住人の要望が届いている。まず木こり小屋を建てよう。', 'warn'); center(CAMP.x + 1, CAMP.y + 1, innerWidth < 700 ? .85 : 1.15); save(); }

// ---- 操作 ----
function setTool(k) { if (k === 'castle' && S.p.length < Sim.CASTLE_POP) { toast(`城は人口${Sim.CASTLE_POP}人から築ける（いま${S.p.length}人）`, 'warn'); k = null; } if (k !== tool) { lineA = lineB = null; laid = []; } tool = k; if (drag) layDrop(); if (k && k !== 'pmove' && k !== 'pdel' && !CATS[cat].includes(k)) { cat = Object.keys(CATS).find(c => CATS[c].includes(k)); bar(); } if (k) $(`#bar [data-k="${k}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); ghost = null; rec = null; touchGhost = false; cv.classList.toggle('tool', !!k); if (k) { sel = null; if (innerWidth <= 700) tab = null; if (B[k] && !laying) aim(); } }
// ---- 配置図：時間を止めて、材料を使わずに計画を並べる ----
let laying = false, laySp = 1, lane = 2, drag = null, undo = [];
function layout(k) { if (S.raid) return toast('敵がいる間は、配置図を開けない', 'warn'); laying = true; laySp = speed; speed = 0; undo = []; sel = null; if (innerWidth <= 700) tab = null; setTool(k || null); bar(); }
function unlay() { laying = false; setTool(null); bar(); speed = laySp; save(); }
const snap = () => undo.push(JSON.stringify(Sim.layOf(S).q));
const cellAt = e => { const [x, y] = toWorld(e.clientX, e.clientY); return { x: Math.floor(x), y: Math.floor(y) }; };
const planAt = (x, y) => S.lay && [...S.lay.q].reverse().find(p => x >= p.x && y >= p.y && x < p.x + B[p.k].w && y < p.y + B[p.k].h);
// いま下見している計画の一覧
function preview() {
  if (drag && drag.k) return [{ k: drag.k, x: drag.x, y: drag.y, ...(drag.mv ? { mv: drag.mv } : {}) }];
  if (!laying || !B[tool]) return []; { const a = drag || ghost && { x0: ghost.x, y0: ghost.y, x1: ghost.x, y1: ghost.y }; return a ? Sim.layGrid(S, tool, a.x0, a.y0, a.x1, a.y1, Sim.STAGE[tool] ? 0 : lane) : []; }
}
function layDown(e) {   // 押した所から始める。true なら地図は動かさない
  if (B[tool]) { const g = at(e); ghost = null; drag = { x0: g.x, y0: g.y, x1: g.x, y1: g.y }; return true; }
  const { x, y } = cellAt(e); if (tool === 'pdel') { snap(); layErase(x, y); return true; }
  const p = planAt(x, y), b = !p && bldAt(e); if (!p && !b) return false;
  if (b && !Sim.canMove(b)) { toast(`${B[b.k].n}は動かせない`, 'warn'); return true; }
  grab(e, p || b, p); return true;
}
const bldAt = e => { const { x, y } = cellAt(e), id = Sim.inside(x, y) && S.occ[Sim.I(x, y)], hit = !id && choosePick(e); return S.b.find(b => b.id === (id || hit && hit.b)); };
// 建物か計画をつかむ。行き先が決まっている建物なら、決め直しになる
function grab(e, o, p) { Snd.play('grab', .7); const w0 = toWorld(e.clientX, e.clientY), from = p || S.lay && S.lay.q.find(q => q.mv === o.id); drag = { k: o.k, x: o.x, y: o.y, w0, ox: o.x, oy: o.y, mv: p ? p.mv : o.id, from, e }; if (from) S.lay.q = S.lay.q.filter(q => q !== from); }
function layMove(e) { if (tool === 'pdel') { const c = cellAt(e); return layErase(c.x, c.y); } if (!drag) return; if (B[tool]) { const g = at(e); drag.x1 = g.x; drag.y1 = g.y; } else { const w = toWorld(e.clientX, e.clientY); drag.e = e; drag.x = drag.ox + Math.round(w[0] - drag.w0[0]); drag.y = drag.oy + Math.round(w[1] - drag.w0[1]); } }
function layErase(x, y) { const p = planAt(x, y); if (p) Sim.layDel(S, p.id); }
function layDrop() { const d = drag; if (d && d.from) { S.lay.q.push(d.from); } drag = null; }
function layUp() {
  const d = drag; if (!d) { if (tool === 'pdel') save(); return; }
  if (B[tool]) { const l = preview(), w = Sim.layCheck(S, l), why = l.map(p => w.get(p)).find(Boolean); drag = null; ghost = null; snap(); const n = Sim.layAdd(S, l); if (n) Snd.play('place', .7); if (!n) { undo.pop(); toast(why || 'ここには置けない', 'warn'); } else if (n < l.length) toast(`${l.length}のうち${n}を置いた。残りは${why}`, 'warn'); }
  else { const same = d.x === d.ox && d.y === d.oy; if (same) { if (d.from) S.lay.q.push(d.from); if (!laying) { sel = { b: d.mv }; if (innerWidth <= 700) tab = null; } else if (d.from) { const w = Sim.layCheck(S).get(d.from) || d.from.w; toast(`${B[d.k].n}：${w || '置ける'}`, w ? 'warn' : ''); } drag = null; return; }
    const p = { k: d.k, x: d.x, y: d.y, ...(d.mv ? { mv: d.mv } : {}) }, w = Sim.layCheck(S, [p]).get(p); if (d.from) S.lay.q.push(d.from); drag = null; if (w) return toast(w, 'warn'); Snd.play('place', .8); if (laying) snap(); if (d.from) Sim.layDel(S, d.from.id);
    const b = d.mv && S.b.find(b => b.id === d.mv); if (b && b.x === p.x && b.y === p.y) return save();
    if (laying) Sim.layAdd(S, [p]); else { Sim.layAdd(S, [{ ...p, now: 1 }]); Sim.layRun(S); const q = S.lay.q.find(q => q.mv === d.mv); toast(q ? `${B[d.k].n}の行き先を決めた。${q.w}` : `${B[d.k].n}を移した。人が組み直す`, q ? 'warn' : 'good'); } }
  save();
}
const layStop = () => !!(S.lay && S.lay.go && S.lay.q.length);
function layHint() {
  const c = Sim.layCost(S), n = c.n + c.mv, no = n ? [...Sim.layCheck(S).values()].filter(Boolean).length : 0, back = undo.length ? btn('layundo', '戻す') : '';
  if (tool === 'pmove' || tool === 'pdel') return `<span>${TOOLS[tool][1]}</span>${back}${btn('cancel', '終える')}`;
  if (tool === 'road' || tool === 'raze') return `<span>${tool === 'road' ? lineText() : TOOLS[tool][1]}</span>${tool === 'raze' ? razeBtns() : lineBtns() + lineMore() + btn('tool:raze', '撤去する')}${btn('cancel', '終える')}`;
  if (tool) return `<span><b>${B[tool].n}</b> 押すと1つ、なぞると並ぶ</span>${Sim.STAGE[tool] ? '' : btn('laylane', `通り：${['なし', '1列ごと', '2列ごと'][lane]}`)}${back}${btn('cancel', '終える')}`;
  const cost = [['logs', '丸太'], ['stone', '石'], ['silver', '銀貨']].filter(([k]) => c[k]).map(([k, t]) => `${t}${c[k]}`).join('、');
  return `<span><b>配置図</b> ${n ? `新築${c.n}、移築${c.mv}${cost ? `（${cost}）` : ''}${no ? `。<span class="bad">赤い${no}件は置けない</span>` : ''}` : '建物を選んで並べる。今ある建物はつかんで動かせる'}</span>${n ? layStop() ? btn('laystop', '工事を止める') : btn('laygo', 'この配置で工事を始める', 'class="go"') : ''}${back}${n ? btn('layclear', '全部消す') : ''}${btn('unlay', '閉じる')}`;
}
const layCard = () => { const q = (S.lay && S.lay.q || []).filter(p => !p.now); if (!q.length || laying) return ''; const w = {}; if (S.lay.go) for (const p of q) if (p.w) w[p.w] = (w[p.w] || 0) + 1; return `<div class="ask"><h3>配置図の工事 残り${q.length}</h3><p>${S.lay.go ? Object.entries(w).slice(0, 3).map(([k, n]) => `${k}（${n}）`).join('<br>') || 'まもなく始まる' : 'まだ工事を始めていない'}</p>${btn('layout', '配置図を開く')}</div>`; };
const bput = (g, k, x, y) => Art.flat ? Art.roof(g, k, x, y, Sim.STAGE[k] ? 4 : 0, snowy(), cam.z, B[k].n) : put(g, bspr(k), ...iso(x, y));
// 計画の絵。配置図を開いている間は升目と今ある建物の輪郭も示す
function drawLay(g) {
  const open = laying || !!(drag && drag.k), show = S.lay ? S.lay.q.filter(p => open || S.lay.go || p.now) : []; if (!open && !show.length) return; const line = (q, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); q.forEach((p, i) => i ? g.lineTo(...iso(...p)) : g.moveTo(...iso(...p))); g.closePath(); g.stroke(); g.setLineDash([]); }, box = (o, m = 0) => { const d = B[o.k]; return [[o.x + m, o.y + m], [o.x + d.w - m, o.y + m], [o.x + d.w - m, o.y + d.h - m], [o.x + m, o.y + d.h - m]]; };
  if (open) { g.strokeStyle = 'rgba(255,253,244,.2)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= N; i++) { g.moveTo(...iso(i, 0)); g.lineTo(...iso(i, N)); g.moveTo(...iso(0, i)); g.lineTo(...iso(N, i)); } g.stroke(); for (const b of S.b) if (b.k !== 'bridge') line(box(b, .06), 'rgba(255,253,244,.75)', 1.6); }
  const pv = preview(), ck = Sim.layCheck(S, pv), all = [...show, ...pv].sort((a, b) => a.x + a.y - b.x - b.y);
  for (const p of all) { const w = ck.get(p), c = w ? '216,67,47' : p.mv ? '111,168,200' : '156,207,106'; Art.poly(g, `rgba(${c},${open ? .5 : .28})`, ...box(p, .05)); if (open) { g.globalAlpha = pv.includes(p) ? .75 : .6; bput(g, p.k, p.x, p.y); g.globalAlpha = 1; } line(box(p, .05), `rgb(${c})`, 2.4, [7, 5]);
    if (p.mv && open) { const b = S.b.find(b => b.id === p.mv); if (b) { const d = B[p.k], [a, y] = iso(b.x + d.w / 2, b.y + d.h / 2), [u, v] = iso(p.x + d.w / 2, p.y + d.h / 2), l = Math.hypot(u - a, v - y); line(box(b, .06), '#6fa8c8', 3); if (l > 20) { const m = (u - a) / l, n = (v - y) / l; g.strokeStyle = '#d6ecf7'; g.lineWidth = 3; g.beginPath(); g.moveTo(a, y); g.lineTo(u, v); g.moveTo(u - m * 13 - n * 7, v - n * 13 + m * 7); g.lineTo(u, v); g.lineTo(u - m * 13 + n * 7, v - n * 13 - m * 7); g.stroke(); } } } }
}
// おすすめの場所を示す。タッチでは下見もそこに置く
function aim() { rec = Sim.neat(S, tool); if (!rec) return; if (touch) { ghost = { ...rec }; touchGhost = true; } const d = B[tool], [a, b] = iso(rec.x + d.w / 2, rec.y + d.h / 2), x = (a - cam.x) * cam.z + innerWidth / 2, y = (b - cam.y) * cam.z + innerHeight / 2, wide = innerWidth > 700; if (x < 60 || x > innerWidth - (wide ? 350 : 60) || y < 150 || y > innerHeight - 220) center(rec.x + d.w / 2 + (wide ? 2 : 1), rec.y + d.h / 2 + (wide ? -2 : 1)); }
const ACT = {
  speed: v => { if (laying) { if (!+v) return; laySp = +v; unlay(); } speed = +v; if (speed) last = speed; }, tab: k => { tab = tab === k ? null : k; if (tab && innerWidth <= 700) { sel = null; setTool(null); } },
  job: (k, n) => { for (const b of S.b) if (b.k === k) { if (+n < 0) b.nf = 1; else delete b.nf; } if (!Sim.jobAdd(S, k, +n)) toast('いま回せる人がいない', 'warn'); }, hire: id => { const b = S.b.find(b => b.id === +id); delete b.nf; if (!Sim.hire(S, b)) toast('いま回せる人がいない', 'warn'); }, fire: id => { const b = S.b.find(b => b.id === +id); if (Sim.fire(S, b) && (b.k === 'guard' || b.k === 'tower' || Sim.holy(b) || b.lv === 3)) b.nf = 1; },
  del: id => { const why = Sim.keepWhy(S, S.b.find(b => b.id === +id)); if (why) return toast(why, 'warn'); Sim.remove(S, +id); sel = null; }, close: () => { sel = null; }, cancel: () => setTool(null), build: () => build(), rec: () => { ghost = { ...rec }; build(); },
  do: (a, k) => { if (a === 'tool') setTool(k); else { sel = null; tab = k; } },
  who: id => { const p = S.p.find(p => p.id === +id); if (!p) return; setTool(null); sel = { p: p.id }; if (innerWidth <= 700) tab = null; center(p.x, p.y); },
  df: k => { df = k; }, redf: k => { S.df = k; if (!Sim.warOn(S)) { S.raid = S.raidAt = null; if (!avail(tool)) setTool(null); if (cat === '守り') cat = '仕事場'; } bar(); save(); }, cat: k => { cat = k; bar(); },
  ref: k => { const c = Sim.refuseCost(S, k); if (c) conf = { h: 'この要望を断る？', p: `「${c.t}」<br>${Sim.SIDES[c.side]}の信頼が${c.n}下がる。1年のあいだ、同じ要望は出ない。`, y: '断る', f: () => { Sim.refuse(S, k); save(); } }; }, yes: () => { const f = conf && conf.f; conf = null; if (f) f(); }, no: () => { conf = null; }, pick: i => { evP = { e: S.ev, i: +i }; }, unpick: () => { evP = null; },
  bow: n => { const k = Sim.bow(S, +n); toast(k ? +n > 0 ? `${k}人を城の弩兵にした` : `${k}人を手伝いに戻した` : Sim.bowLack(S) || 'いまはできない', k ? '' : 'warn'); save(); },
  kn: n => { const k = Sim.knight(S, +n); toast(k ? +n > 0 ? `${k}人を騎士に取り立てた` : `${k}人を番小屋に戻した` : Sim.knLack(S) || 'いまはできない', k ? '' : 'warn'); save(); }, wup: id => ACT.fup(id),
  foe: () => { const u = S.raid && S.raid.u[0]; if (u) center(u.x, u.y); if (innerWidth <= 700) tab = null; }, hireguard: () => { if (!Sim.jobAdd(S, 'guard', 1)) { if (S.b.filter(b => b.k === 'guard').every(b => Sim.workers(S, b.id).length >= Sim.maxOf(S, b))) setTool('guard'); else toast('いま回せる人がいない', 'warn'); } },
  new: () => { begin(Sim.create(undefined, df)); if (!seen.start) { toasts = []; guideGo('start'); } }, resume: i => begin(saves()[+i || 0].s), restart: () => { asking = 'new'; }, askvil: () => { asking = 'vil'; }, askmart: () => { asking = 'mart'; }, mart: () => grow(), city: () => grow(1), askcity: () => { asking = 'city'; },
  raze: k => { razeOn = k; }, line: v => { lineOn = v === '1'; lineA = null; }, linex: () => { lineA = null; }, lineundo: () => { const q = laid.pop(); if (!q) return; for (const i of q[1]) if (q[0] === 'road') Sim.raze(S, i, 'road'); else if (S.wp[i]) { delete S.wp[i]; delete S.mark[i]; if (S.gate && !S.wall?.[i]) delete S.gate[i]; } else Sim.raze(S, i, 'wall'); lineA = null; save(); }, bank: () => { bankOn = !bankOn; }, view: () => setView(!Art.flat),
  ring: () => { const w = tool === 'wall' ? 1 : 2, n = Sim.planRing(S, w, bankOn); toast(n ? `${w === 1 ? '木柵' : '石壁'}の線を${n}マス引いた。${w === 1 ? '丸太' : '石'}が${n}要る。「門を置く」で、出入りする所を選ぶ。` : '町はもう囲まれている。「門を置く」で、出入りする所を選ぶ。', n ? '' : 'good'); if (n) center(CAMP.x + 1, CAMP.y + 1, innerWidth > 700 ? .62 : .42); save(); }, unring: () => { Sim.unplan(S, tool === 'wall' ? 1 : 2); save(); },
  vill: () => { if (Sim.addVil(S)) save(); else toast('銀貨が足りない', 'warn'); }, dom: (k = 'dom') => { const w = Sim.domLack(S, k); if (w) return toast(w, 'warn'); const b = Sim.domOf(S, k); Sim.domNext(S, k); center(b.x + 3, b.y + 1); save(); }, pack: (k, g) => Sim.setPack(S, k, +g),
  prosper: () => grow(2), askprosper: () => { asking = 'prosper'; }, prosper2: () => { Sim.startProsper(S); bar(); speed = 1; tab = innerWidth > 700 ? 'req' : null; gkey = ''; save(); },
  layout: k => layout(k), unlay: () => unlay(), laylane: () => { lane = (lane + 2) % 3; }, layoff: id => { S.lay.q = S.lay.q.filter(q => q.mv !== +id); save(); }, layundo: () => { const q = undo.pop(); if (q) S.lay.q = JSON.parse(q); }, layclear: () => { snap(); S.lay.q = []; S.lay.go = 0; },
  laystop: () => { S.lay.go = 0; }, laygo: () => { S.lay.go = 1; laySp = laySp || last; Sim.layRun(S); unlay(); toast('材料と人手がそろった所から、工事が始まる。', 'good'); },
  snd: () => { const p = $('#sndp'); p.hidden = !p.hidden; sndUI(); }, sndon: () => { Snd.set('on', !Snd.conf.on); sndUI(); },
  camp: () => { if (!Sim.strike(S)) return toast(Sim.campWhy(S), 'warn'); sel = null; save(); }, seecamp: () => { setTool(null); sel = { camp: 1 }; if (innerWidth <= 700) tab = null; center(CAMP.x, CAMP.y); },
  fup: id => { const b = Sim.improve(S, +id || 0); if (!b) return toast('いまは工事できない。材料を確かめる', 'warn'); Sim.requests(S); toast(`「${Sim.LEVELS[b.k][b.imp.lv].n}」にする工事を始めた。`); if (!+id) center(b.x + 2, b.y + 1); save(); },
  facopen: k => { facOpen = facOpen === k ? '' : k; },
  auk: (k, v) => { Sim.setAuto(S, k, +v); save(); },
  fac: (k, l, n) => { const r = Sim.step1(S, k, +l), d = Sim.stepUp(S, k, +l, +n); if (!d) return toast(r.why || 'いまは工事できない', 'warn'); toast(`「${r.nx.n}」にする工事を${d > 1 ? `${d}か所で` : ''}始めた。`); save(); },
  facall: (k, l) => { const r = Sim.step1(S, k, +l); if (r.can) conf = { h: 'まとめて上げる？', p: `「${r.n}」${r.can}つを「${r.nx.n}」にする。<br>合わせて${fcost(Object.fromEntries(['logs', 'stone', 'silver'].map(c => [c, (r.nx[c] || 0) * r.can])))}を使う。`, y: '工事を始める', f: () => ACT.fac(k, l, r.can) }; },
  dry: k => { const q = Sim.outs(S, k); if (!q.length) return; const b = q[(q.findIndex(b => b.id === seekId) + 1) % q.length]; seekId = b.id; setTool(null); sel = { b: b.id }; if (innerWidth <= 700) tab = null; center(b.x + 1, b.y + 1); },
  seek: (k, l) => { const q = S.b.filter(b => b.k === k && (Sim.STAGE[k] || (b.lv || 0) === +l)); if (!q.length) return; const b = q[(q.findIndex(b => b.id === seekId) + 1) % q.length]; seekId = b.id; setTool(null); sel = { b: b.id }; if (innerWidth <= 700) tab = null; center(b.x + B[k].w / 2, b.y + B[k].h / 2); },
  au: (k, v) => { S.au[k] = +v; save(); }, nu: id => { const b = S.b.find(b => b.id === +id); if (b.nu) delete b.nu; else b.nu = 1; save(); },
  mus: () => { Snd.next(S); sndUI(); }, how: () => { how = !how; }, gnext: () => { if (S.gd) guideGo(S.gd.k, S.gd.i + 1); }, gend: () => { if (S.gd) guideGo(S.gd.k, 99); }, gopen: k => { seen[k] = 0; if (!wide()) tab = null; guideGo(k); },
  city2: () => { Sim.startCity(S); bar(); speed = 1; tab = innerWidth > 700 ? 'req' : null; gkey = ''; save(); },
  town: () => { Sim.startTown(S); bar(); speed = 1; tab = innerWidth > 700 ? 'req' : null; save(); }, up: (id, to) => { const b = Sim.rebuild(S, id ? +id : 0, to); if (!b) return toast('建て替えられる建物か、材料が足りない', 'warn'); Sim.requests(S); toast(`${B[b.k].n}に建て替えはじめた。`); center(b.x + 1, b.y + 1); },
  tr: (k, m) => Sim.setTrade(S, k, m), kp: (k, d) => Sim.setTrade(S, k, undefined, d * ({ logs: 20, fire: 50, grain: 100, meat: 20, fish: 20, egg: 20, milk: 20, stone: 25 }[k] || 5)), toll: n => Sim.setToll(S, +n), vil: () => begin(Sim.quick(Date.now() | 0, df)),
  village: () => { Sim.startVillage(S); bar(); speed = 1; tab = innerWidth > 700 ? 'req' : null; save(); }, rot: (id, v) => { S.b.find(b => b.id === +id).full = +v; }, stay: () => { asking = false; },
  ev: i => { const intro = ['c_intro', 'm_intro', 'k_intro', 'h_intro'].includes(S.ev); Sim.choose(S, +i); if (intro) speed = 1; save(); }, cont: () => { S.over.cont = 1; speed = 1; save(); }, tool: k => setTool(tool === k ? null : k),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [k, ...a] = b.dataset.a.split(':');
  if (started && b.closest('#modal') && performance.now() - mAt < 600) return;   // 急に出た窓を、地図のつもりで押してしまわないように
  if (b.closest('#hint') && !tool && ['fup', 'wup', 'up', 'vill', 'dom'].includes(k)) conf = { h: '工事を始める？', p: b.textContent, y: '始める', f: () => ACT[k](...a) }; else ACT[k](...a); holding = false; ui(); modal(); });
document.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; if (e.target.closest('button')) holding = true; }, true);
// 音は最初の操作で始まる
for (const n of ['pointerdown', 'pointerup', 'touchend', 'keydown']) document.addEventListener(n, () => Snd.start(), true);
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !['build', 'rec'].includes(b.dataset.a)) Snd.play('click', .6); }, true);
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => setTimeout(() => { holding = false; }, 30), true);

const bushAt = (k, x, y) => { let n = 0; for (let v = 0; v < B[k].h; v++) for (let u = 0; u < B[k].w; u++) if (Sim.inside(x + u, y + v) && S.bush[Sim.I(x + u, y + v)] !== undefined) n++; return n ? `木の実の茂み${n}か所が消える` : ''; };
function build() { if (!ghost) return; const bad = Sim.canPlace(S, tool, ghost.x, ghost.y); if (bad) return toast(bad, 'warn'); const k = tool; Sim.place(S, k, ghost.x, ghost.y); Snd.play('place', .8); Sim.requests(S); if (!speed && S.t < 1) toast('「1倍」を押すと時間が動き、建築が始まる。', 'warn'); if (!['house', 'field', 'tower'].includes(k) && !B[k].deco || S.stock.logs < B[k].logs) setTool(null); else { ghost = null; touchGhost = false; aim(); } }
const at = e => { const [x, y] = toWorld(e.clientX, e.clientY), d = B[tool]; if (tool === 'bridge') { const v = Math.max(0, Math.min(N - 1, Math.floor(y))); return { x: Sim.bridgeAt(v), y: v }; } return d ? { x: Math.floor(x - (d.w - 1) / 2), y: Math.floor(y - (d.h - 1) / 2) } : { x: Math.floor(x), y: Math.floor(y) }; };
let paintOn = null;
function paint(e, first) { const { x, y } = at(e), i = Sim.I(x, y); if (!Sim.reach(S, x, y)) { if (first && Sim.inside(x, y)) toast(S.T[i] === 1 ? 'ここは川' : '対岸へは、先に橋を架ける', 'warn'); return; }
  if (tool === 'raze') { if (Sim.raze(S, i, razeOn)) Snd.play('grab', .4); return; }   // 道や壁は、上からなぞり始めても消えない。消すのは「撤去」だけ
  if (tool === 'cut') { if (S.T[i] !== 2) return; if (first) paintOn = !S.mark[i]; if (paintOn !== false) S.mark[i] = 1; else { delete S.mark[i]; if (S.rp) delete S.rp[i]; } }
  else if (tool === 'plant') { const set = S.plant = S.plant || {}, was = set[i]; if (first) paintOn = !was; if (paintOn === false) delete set[i]; else if (!was && !S.occ[i] && S.T[i] !== 2 && S.T[i] !== 4 && S.bush[i] === undefined && !Sim.isCamp(S, x, y) && !S.road[i] && !(S.wall && S.wall[i])) set[i] = 1; }
  else Sim.layCell(S, tool, i); }
function choosePick(e) {
  const hit = (a, b, r, up) => { const [u, v] = iso(a, b), dx = (e.clientX - innerWidth / 2) / cam.z + cam.x - u, dy = (e.clientY - innerHeight / 2) / cam.z + cam.y - v; return Math.abs(dx) < r && dy < 5 && dy > -up; };
  const p = S.p.filter(p => hit(p.x, p.y, 11 / Math.min(1, cam.z), 24)).sort((a, b) => b.x + b.y - a.x - a.y)[0]; if (p) return { p: p.id };
  const b = !Art.flat && S.b.filter(b => { if (b.k === 'field' || b.k === 'bridge') return false; const d = B[b.k], [u, v] = iso(b.x + d.w / 2, b.y + d.h / 2), dx = (e.clientX - innerWidth / 2) / cam.z + cam.x - u, dy = (e.clientY - innerHeight / 2) / cam.z + cam.y - v; return Math.abs(dx) < (d.w + d.h) * 14 && dy < d.h * 16 && dy > -46; }).sort((a, b) => b.x + b.y - a.x - a.y)[0];
  if (b) return { b: b.id }; const [x, y] = toWorld(e.clientX, e.clientY).map(Math.floor), f = Sim.inside(x, y) && S.occ[Sim.I(x, y)]; return f ? { b: f } : Sim.inside(x, y) && Sim.isCamp(S, x, y) ? { camp: 1 } : null;
}
const pts = new Map(); let layHold = false, press = 0, moved = 0, pinch = 0, painting = false;
cv.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });   // 押した拍子に出たパネルのボタンまで、同じ一押しで押されるのを防ぐ
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); moved = pts.size > 1 ? 99 : 0; pinch = 0; painting = pts.size === 1 && e.button === 0 && !!TOOLS[tool]; clearTimeout(press); if (layHold && pts.size > 1) { layHold = false; layDrop(); } if (!laying && !tool && started && !mk && pts.size === 1 && e.button === 0) { const b = bldAt(e); if (b && Sim.canMove(b)) { if (sel && sel.b === b.id) { grab(e, b); layHold = true; } else press = setTimeout(() => { if (!pts.size || moved > 7) return; grab(e, b); layHold = true; ui(); }, 320); } }
  if (lineMode()) painting = false; else if (laying && tool !== 'road' && tool !== 'raze') { painting = false; layHold = pts.size === 1 && e.button === 0 && layDown(e); } if (painting) paint(e, true); });
cv.addEventListener('pointermove', e => {
  const o = pts.get(e.pointerId); if (tool && e.pointerType === 'mouse') { ghost = at(e); touchGhost = false; } if (!o) return;
  const dx = e.clientX - o.clientX, dy = e.clientY - o.clientY; pts.set(e.pointerId, e);
  if (pts.size === 2) { painting = false; if (layHold) { layHold = false; layDrop(); } const [a, b] = [...pts.values()], l = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) cam.z *= l / pinch; pinch = l; cam.x -= dx / 2 / cam.z; cam.y -= dy / 2 / cam.z; clampCam(); return; }
  if (layHold) return layMove(e);
  if (painting) return paint(e);
  moved += Math.abs(dx) + Math.abs(dy); if (moved > 7) { clearTimeout(press); cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); }
});
const end = e => { if (!pts.delete(e.pointerId)) return; pinch = 0; clearTimeout(press); if (layHold) { layHold = false; if (e.type === 'pointerup') layUp(); else layDrop(); return ui(); } if (painting) { painting = false; return; } if (moved > 7 || e.type !== 'pointerup' || !started) return;
  if (e.button === 2) return setTool(null);
  if (tool && lineMode()) { lineTap(cellAt(e)); return ui(); }
  if (laying) return;
  if (tool && B[tool]) { ghost = at(e); touchGhost = e.pointerType !== 'mouse'; if (!touchGhost) build(); } else { sel = choosePick(e); if (sel && innerWidth <= 700) tab = null; } ui(); };
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = toWorld(e.clientX, e.clientY); cam.z = Math.max(.4, Math.min(2.4, cam.z * Math.exp(-e.deltaY * .0014))); const [u, v] = toWorld(e.clientX, e.clientY), [a, b] = iso(x, y), [c, d] = iso(u, v); cam.x += a - c; cam.y += b - d; clampCam(); }, { passive: false });
const keys = {};
document.addEventListener('pointerdown', e => { const f = document.activeElement; if (f && f.dataset.keep && e.target !== f) f.blur(); }, true);   // iPhone ではボタンを押しても入力欄から離れない
document.addEventListener('focusin', e => { if (e.target.dataset.keep) e.target.select(); });
document.addEventListener('change', e => { const k = e.target.dataset.keep; if (k) { if (e.target.value.trim() !== '') Sim.setKeep(S, k, +e.target.value); else e.target.value = S.trade[k].keep; save(); } });
addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input')) { if (e.key === 'Enter') e.target.blur(); return; } if (!started || mk) return; const k = e.key; if (k === 'Escape') { if (laying && !tool) unlay(); else setTool(null); sel = null; } else if (k === ' ' && !e.target.closest('button') && !laying) { speed = speed ? 0 : last; e.preventDefault(); } else if ('124'.includes(k)) ACT.speed(k); else if (k === '+' || k === ';') { cam.z *= 1.15; clampCam(); } else if (k === '-') { cam.z /= 1.15; clampCam(); } else if (k === 'v' || k === 'V') setView(!Art.flat); else keys[k.toLowerCase()] = 1; });
addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
addEventListener('resize', resize); addEventListener('pagehide', () => save(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });

// 配置図まわりの絵
function layIcon(g, k) {
  g.translate(64, 12); g.scale(1.15, 1.15); const cell = (x, y, c) => Art.poly(g, c, ...[[x, y], [x + .9, y], [x + .9, y + .9], [x, y + .9]].map(([a, b]) => [a * .62, b * .62]));
  if (k === 'layout') { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) cell(x, y, y === 1 ? '#efe4cb' : ['#9ccf6a', '#f2cf55'][(x + y) % 2]); }
  else { cell(k === 'pmove' ? 0 : 1, 1, k === 'pmove' ? '#8fa79b' : '#9ccf6a'); if (k === 'pmove') cell(2, 1, '#6fa8c8'); g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = k === 'pmove' ? '#fffdf4' : '#d8432f'; g.beginPath(); if (k === 'pmove') { g.moveTo(-14, 18); g.lineTo(16, 34); g.moveTo(3, 36); g.lineTo(16, 34); g.lineTo(12, 22); } else { g.moveTo(-14, 16); g.lineTo(14, 44); g.moveTo(14, 16); g.lineTo(-14, 44); } g.stroke(); }
}
// 音の設定
const SPK = on => ic(`<path d="M3 9h4l6-5v16l-6-5H3z" fill="#f1f5ec"/>${on ? '<path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.5 0 13" stroke="#f2cf55" stroke-width="2" fill="none" stroke-linecap="round"/>' : '<path d="M16 9l6 6M22 9l-6 6" stroke="#ff8a75" stroke-width="2.4" stroke-linecap="round"/>'}`);
function sndUI() {
  const c = Snd.conf, p = $('#sndp'), b = $('#sndb'); b.innerHTML = SPK(c.on); b.setAttribute('aria-expanded', !p.hidden);
  if (!p.hidden) p.innerHTML = `<h2>音</h2>${[['mus', '音楽'], ['amb', '風や川、鳥'], ['fx', '町と知らせ']].map(([k, t]) => `<label>${t}<input type="range" min="0" max="100" step="5" value="${c[k] * 100}" data-v="${k}"${c.on ? '' : ' disabled'}></label>`).join('')}${started && c.on ? `<p class="now"><span>${Mus.title ? `「${Mus.title}」` : '静かな間'}</span>${btn('mus', '次の曲を聞く')}</p>` : ''}<div class="acts">${btn('sndon', c.on ? '音を消す' : '音を出す', c.on ? '' : 'class="go"')}${btn('snd', '閉じる')}</div>`;
}
$('#sndp').addEventListener('input', e => { const k = e.target.dataset.v; if (k) Snd.set(k, e.target.value / 100); });
$('#sndp').addEventListener('change', e => { if (e.target.dataset.v === 'fx') Snd.play('done', .55); });
// 建築バー
function bar() {
const cs = Object.keys(CATS).filter(c => CATS[c].some(k => avail(k) && k !== 'road' && k !== 'raze' && k !== 'castle')); if (!cs.includes(cat)) cat = '仕事場';
const fv = Art.flat; Art.view(0); $('#bar').innerHTML = `<div id="cats" role="group" aria-label="建築の種類">${cs.map(c => btn(`cat:${c}`, c, `aria-pressed="${c === cat}"`)).join('')}</div><div id="items">` + (laying ? ['pmove', 'pdel'] : [`<button type="button" data-a="layout" data-k="layout" title="時間を止めて、建物を並べて計画する"><canvas width="128" height="92"></canvas>配置図<small>並べて計画</small></button>`]).map(k => k[0] === '<' ? k : `<button type="button" data-a="tool:${k}" data-k="${k}" title="${TOOLS[k][1]}"><canvas width="128" height="92"></canvas>${TOOLS[k][0]}<small>つかむ</small></button>`.replace('つかむ', k === 'pdel' ? 'なぞる' : 'つかむ')).join('') + CATS[cat].filter(k => avail(k) && (!laying || k === 'road' || k === 'raze' || B[k] && k !== 'bridge')).map(k => `<button type="button" data-a="tool:${k}" data-k="${k}" title="${B[k] ? B[k].d : ''}"><canvas width="128" height="92"></canvas>${B[k] ? B[k].n : TOOLS[k][0]}<small>${B[k] ? B[k].stone ? `石 ${B[k].stone}` : `丸太 ${B[k].logs}` : k === 'gate' ? '押す' : 'なぞる'}</small></button>`).join('') + '</div>';
document.querySelectorAll('#bar canvas').forEach(c => { const k = c.parentNode.dataset.k, g = c.getContext('2d'); if (k === 'layout' || k === 'pmove' || k === 'pdel') return layIcon(g, k); if (B[k]) { const s = Art.building(k, false), f = Math.min(128 / s.w, 92 / (s.h - 34)) * (k === 'tower' ? 1 : k === 'field' || k === 'church' ? 1.2 : k === 'hall' ? 1.1 : Sim.STAGE[k] ? 1 : B[k].w === 1 && k !== 'well' ? 1.25 : 1.5); g.drawImage(s.c, 64 - s.w * f / 2, 104 - s.h * f, s.w * f, s.h * f); } else if (k === 'cut') { g.translate(50, 86); g.scale(.95, .95); put(g, Art.tree(0, 0, 7), 0, 0); g.translate(34, 0); put(g, Art.stump(false), 0, 0); } else if (k === 'plant') { g.translate(64, 84); g.scale(2.3, 2.3); put(g, Art.sapling(false), 0, 0); } else if (k === 'raze') { g.save(); g.translate(64, 30); g.scale(1.1, 1.1); const f = { wall: {}, ws: {}, road: {} }; for (let x = 0; x < 3; x++) { f.wall[Sim.I(x, 1)] = Sim.STONE; f.ws[Sim.I(x, 1)] = 1; } g.translate(0, -16); g.globalAlpha = .55; for (let x = 0; x < 3; x++) Art.wall(g, f, Sim.I(x, 1), false, false); g.restore(); g.strokeStyle = '#d8432f'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(44, 26); g.lineTo(84, 66); g.moveTo(84, 26); g.lineTo(44, 66); g.stroke(); } else if (k === 'wall' || k === 'swall' || k === 'gate') { g.translate(64, 30); g.scale(1.1, 1.1); const f = { wall: {}, ws: {}, road: {}, gate: k === 'gate' ? { [Sim.I(1, 1)]: 1 } : {} }; for (let x = 0; x < 3; x++) { f.wall[Sim.I(x, 1)] = k === 'wall' ? Sim.WALL : Sim.STONE; if (k !== 'wall') f.ws[Sim.I(x, 1)] = 1; } g.translate(0, -16); for (let x = 0; x < 3; x++) Art.wall(g, f, Sim.I(x, 1), false, false); } else { g.translate(64, 6); for (let i = 0; i < 4; i++) Art.disc(g, '#b39763', 38 - i * 25, 14 + i * 20, 25, 12); } });
Art.view(fv);
}

// ---- 進行 ----
let pt = performance.now(), ut = 0, sm = -1;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - pt) / 1000); pt = now;
  const v = 620 * dt / cam.z, mx = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0), my = (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0); if (mx || my) { cam.x += mx * v; cam.y += my * v; clampCam(); }
  if (layHold && drag && drag.k && drag.e) { const { clientX: x, clientY: y } = drag.e, w = 420 * dt / cam.z, a = x < 44 ? -1 : x > innerWidth - 44 ? 1 : 0, b = y < 110 ? -1 : y > innerHeight - 130 ? 1 : 0; if (a || b) { cam.x += a * w; cam.y += b * w; clampCam(); layMove(drag.e); } }   // 端まで運ぶと地図が動く
  if (started && speed && !mk && !(drag && drag.k)) { if (S.raid && rout !== S.raid.t) { rout = S.raid.t; speed = 1; ui(); } let a = dt * speed * PACE; while (a > 0) { Sim.step(S, Math.min(a, .1)); a -= .1; } }
  if (!growing) draw(now / 1000);
  if (now - ut > 200) { ut = now; ui(); if (started && cl.tell) tellHeld(); if (started) toastUI(); if (started) Snd.tick(S, cam, mk || drag && drag.k ? 0 : speed); { const q = $('#sndp .now span'), s = Mus.title ? `「${Mus.title}」` : '静かな間'; if (q && q.textContent !== s) q.textContent = s; } modal(); const m = Math.floor(S.t / 10); if (started && m !== sm) { sm = m; save(); } }
}
function boot(d) {
  sndUI();
  resize(); if (d && d.s && d.s.v === 1) { begin(d.s); speed = 0; if (d.cam) Object.assign(cam, d.cam, { d: cam.d }); }
  else { S = Sim.create(7); S.t = 40; center(CAMP.x - (innerWidth > 700 ? 5 : 0), CAMP.y + (innerWidth > 700 ? 5 : 0), 1.1); }
  if (!started) bar(); ui(); modal(); requestAnimationFrame(frame);
}
try { Art.view(localStorage.getItem('lokator-view') === '1'); } catch {} viewBtn();
cloud(); if (navigator.storage?.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => { });   // 空き容量が減っても消さないよう頼む（Firefox は確認の窓が出るので頼まない）
const hot = window.claude?.hot; hot?.snapshot?.(() => started ? { s: S, cam } : {});
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
window.__game = { get S() { return S; }, get lay() { return { laying, speed, tool, undo: undo.length }; }, set speed(v) { speed = v; }, cam, redraw() { gkey = scG = ''; ts.m.clear(); } };
}
