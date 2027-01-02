// ロカトール：ゲームのルール（描画なし）。状態 S はすべて JSON 化できる値だけで持つ。
const Sim = (() => {
  let N = 48;   // 地図の一辺。繁栄都市では72になる（S.n）
  const YEAR = 360, COLD_START = 210;   // t=0 は 1225年4月1日、1か月30日
  const CAMP = { x: 21, y: 25 };
  const TABLE = .12;   // 卵・ミルク・肉のそれぞれが、食卓に占める割合の上限
  const EAT = 0.16;            // 1人1日の食料
  const HEAT = 0.22;           // 1世帯1日の薪（寒さ1.0のとき）
  const COLD = { 11: .6, 12: 1, 1: 1.25, 2: 1, 3: .6 };
  // 難易度：遊びの中心を変える
  const DIFF = {
    easy:   { n: '簡単', c: '景観づくり', d: '飢えと病はほとんどなく、地代も襲撃もない。花や木で美しい村をつくる', eat: .6, heat: .55, ill: 0, spoil: .4, hurt: .3, rent: 0, raid: 0, wx: [.95, .25], loss: .5 },
    normal: { n: '普通', c: 'やりくり', d: '食料、薪、人手をやりくりして冬を越す。村になると、秋に盗賊団が来る。繁栄都市からは他領の兵も攻めてくる', eat: 1, heat: 1, ill: 1, spoil: 1, hurt: 1, rent: 1, raid: 1, wx: [.75, .45], loss: 1 },
    hard:   { n: '難しい', c: 'やりくりと防衛', d: '病も寒さも厳しく、地代は重い。盗賊が毎年襲い、隣の領主も兵を送ってくる', eat: 1.06, heat: 1.15, ill: 1.8, spoil: 1.3, hurt: 1.1, rent: 1.5, raid: 2, wx: [.65, .45], loss: 1.2 },
  };
  const D_ = S => DIFF[S.df] || DIFF.normal;
  const eat = S => EAT * D_(S).eat, heatOf = S => HEAT * D_(S).heat;
  const FOODS = ['milk', 'egg', 'berry', 'fish', 'bread', 'meat', 'grain', 'flour'];   // 傷みやすい順に食べる
  const SPOIL = { milk: .03, egg: .012, berry: .007, fish: .008, meat: .005, bread: .004, flour: .0015, grain: .0006 };
  const NAMES = { logs: '丸太', fire: '薪', grain: '穀物', berry: '木の実', meat: '肉', fish: '魚', flour: '粉', bread: 'パン', egg: '卵', milk: 'ミルク', wool: '羊毛', cloth: '織物', beer: 'ビール', iron: '鉄', tools: '道具', stone: '石' };
  const B = {
    house:  { n: '家', w: 2, h: 2, logs: 8, work: 22, d: '一家族が住む。寒さをしのぐ要' },
    wood:   { n: '木こり小屋', w: 2, h: 2, logs: 6, work: 14, max: 4, def: 3, r: 11, job: '木こり', d: '周りの木を切り、丸太を運ぶ' },
    split:  { n: '薪割り場', w: 2, h: 2, logs: 6, work: 12, max: 2, def: 1, job: '薪割り', d: '丸太1本を薪3束にする' },
    gather: { n: '採集小屋', w: 2, h: 2, logs: 6, work: 14, max: 4, def: 3, r: 13, job: '採集人', d: '初夏から秋に木の実を集める' },
    hunt:   { n: '狩人小屋', w: 2, h: 2, logs: 8, work: 16, max: 3, def: 2, r: 17, job: '狩人', d: '鹿を狩る。獲りすぎると減る' },
    fish:   { n: '漁師小屋', w: 2, h: 2, logs: 8, work: 16, max: 3, def: 2, job: '漁師', d: '川辺に建てる。冬は獲れにくい' },
    well:   { n: '井戸', w: 1, h: 1, logs: 5, work: 18, r: 8, d: '清い水で赤痢を防ぐ。水が届くのは8マスまで。離れた家には、もう1つ掘る' },
    store:  { n: '貯蔵庫', w: 3, h: 2, logs: 14, work: 30, d: '食料を4000まで入れられる。入れた分は傷みが大きく減る。3段階まで大きくできる。外に積んだ麦は早く傷む。運び先にもなる' },
    field:  { n: '畑', w: 4, h: 3, logs: 2, work: 16, ph: 2, d: '手伝いの人が種をまき、刈り入れる' },
    church: { n: '木造教会', job: '聖職者', w: 3, h: 3, logs: 45, work: 80, ph: 2, r: 16, d: '祈る家の信頼を支え、墓地に亡くなった人を葬る。収穫の十分の一を納める' },
    mill:   { n: '水車小屋', w: 2, h: 2, logs: 16, work: 34, max: 2, def: 1, job: '粉ひき', ph: 2, d: '川辺で穀物を粉にひく。1月と2月は凍って止まる' },
    bake:   { n: 'パン焼き窯', w: 2, h: 2, logs: 10, work: 24, max: 2, def: 1, job: 'パン焼き', ph: 2, d: '粉と薪からパンを焼く。食料が約1.5倍になる' },
    hen:    { n: '鶏小屋', w: 2, h: 2, logs: 8, work: 18, max: 2, def: 1, job: '鶏飼い', ph: 2, d: '穀物を餌に卵を取る。5回に1回は肉になる。1棟でおよそ120人分。冬は卵が減る' },
    cow:    { n: '牛小屋', w: 3, h: 2, logs: 16, work: 34, max: 3, def: 1, job: '牛飼い', ph: 2, d: '穀物を餌にミルクをしぼる。4回に1回は肉になる。1棟でおよそ200人分。畑の地力もよく戻り、牛で深く耕せる' },
    market: { n: '市場広場', w: 4, h: 3, logs: 30, work: 60, ph: 3, d: '7日ごとに市が立つ。売り買いは「市」の欄で決める' },
    fold:   { n: '羊小屋', w: 3, h: 2, logs: 12, work: 26, max: 2, def: 1, job: '羊飼い', ph: 3, d: '羊毛を刈る。休耕の畑に羊を放すので、地力もよく戻る' },
    weave:  { n: '織物小屋', w: 2, h: 2, logs: 14, work: 30, max: 3, def: 2, job: '織工', ph: 3, d: '羊毛4から織物2を織る。市でいちばんの売り物' },
    brew:   { n: '醸造所', w: 2, h: 2, logs: 14, work: 30, max: 2, def: 1, job: '醸造人', ph: 3, d: '穀物10と薪1からビール9をつくる。作る家が喜ぶ' },
    smith:  { n: '鍛冶屋', w: 2, h: 2, logs: 16, work: 34, max: 2, def: 1, job: '鍛冶', ph: 3, d: '市で買った鉄2と薪2から道具2をつくる。道具があると仕事が速くなり、畑の収穫も増える' },
    town:   { n: '町家', w: 2, h: 2, logs: 12, silver: 40, work: 40, ph: 3, up: 'house', d: '二家族が暮らせる木組みの家' },
    quarry: { n: '石切り場', w: 3, h: 2, logs: 12, work: 30, max: 4, def: 3, job: '石切り', ph: 4, d: '石を切り出す。石造りの建物と市壁に使う' },
    hall:   { n: '市庁舎', w: 4, h: 3, logs: 40, stone: 100, silver: 150, work: 120, ph: 4, d: '裁判と参事会を開く。市の日ごとに、町の税も集まる' },
    hosp:   { n: '施療院', w: 3, h: 2, logs: 20, stone: 60, work: 60, ph: 4, r: 18, d: '手当ての届く範囲の病人を引き取って癒やす。病にかかる人も、寝込む日数も減る' },
    stoneh: { n: '石の家', w: 2, h: 2, logs: 6, stone: 30, silver: 30, work: 60, ph: 4, up: 'town', d: '三家族が暮らせる。火に焼けず、冬の薪も半分で済む' },
    minster:{ n: '石造りの教会', job: '聖職者', w: 3, h: 3, logs: 20, stone: 120, silver: 80, work: 140, ph: 4, r: 26, up: 'church', d: '高い塔と色ガラスの窓を持つ教会。祈る家の信頼がさらに増す' },
    block:  { n: '三階建ての家', w: 2, h: 2, logs: 8, stone: 40, silver: 50, work: 70, ph: 5, up: 'stoneh', d: '五家族が暮らせる石造りの家。火に焼けず、冬の薪も半分で済む' },
    dom:    { n: '大聖堂', job: '聖職者', w: 6, h: 4, logs: 60, stone: 150, silver: 150, work: 150, ph: 5, d: '四つの工期に分けて建てる。工期が進むほど、祈る家の信頼と市の客が増える' },
    castle: { n: '城', w: 6, h: 6, logs: 80, stone: 250, silver: 200, work: 180, ph: 5, d: '人口1500人から築ける。四つの工期に分けて建てる。工期が進むほど、どの家の信頼も増し、来る家族も増える。主塔ができると、近づく敵に矢を放ち、騎士と弩兵を置ける', job: '騎士' },
    kontor: { n: '商館', w: 3, h: 2, logs: 30, stone: 60, silver: 100, work: 70, ph: 5, d: '遠い町へ隊商を送り出す' },
    bridge: { n: '橋', w: 7, h: 1, logs: 24, work: 50, d: '川の対岸へ渡れるようになる。対岸でも伐採、狩り、建築ができる' },
    park:   { n: '小公園', w: 2, h: 2, logs: 6, work: 18, ph: 2, r: 9, d: '木陰と腰かけのある広場。近くの家の幸福度が上がる' },
    gpark:  { n: '大公園', w: 4, h: 3, logs: 16, stone: 20, silver: 40, work: 50, ph: 4, r: 18, d: '池と並木のある大きな公園。小公園より遠くまで届き、幸福度もよく上がる' },
    play:   { n: '小劇場', w: 3, h: 2, logs: 24, silver: 30, work: 44, ph: 3, r: 14, d: '旅芸人が芝居を見せる木の舞台。近くの家の幸福度が上がる' },
    gplay:  { n: '大劇場', w: 4, h: 3, logs: 40, stone: 120, silver: 200, work: 120, ph: 5, r: 30, d: '石造りの客席を持つ劇場。遠くの家からも客が集まる' },
    lib:    { n: '図書館', w: 3, h: 2, logs: 16, stone: 40, silver: 80, work: 60, ph: 4, r: 16, d: '写本を集め、読み書きを教える。近くの家の幸福度が上がる' },
    glib:   { n: '大図書館', w: 4, h: 3, logs: 30, stone: 140, silver: 250, work: 130, ph: 5, r: 34, d: '遠い国の本まで集めた、町の誇り。広い範囲の家に届く' },
    flower: { n: '花壇', w: 1, h: 1, logs: 1, work: 3, deco: 1, d: '家の周りに彩りを添える' },
    linden: { n: '菩提樹', w: 1, h: 1, logs: 2, work: 6, deco: 1, d: '人が集まる木陰をつくる' },
    shrine: { n: '祈りの柱', w: 1, h: 1, logs: 5, work: 12, deco: 1, d: '道ばたの小さな祈りの場' },
    guard:  { n: '番小屋', w: 2, h: 2, logs: 10, work: 20, max: 4, def: 3, job: '民兵', war: 1, d: '民兵が村を見回り、敵と戦う。大きくすると兵士と兵士長が加わる' },
    tower:  { n: '見張り台', w: 1, h: 1, logs: 10, work: 18, r: 7, job: '弩兵', war: 1, d: '近づく敵に矢を放つ。大きくすると遠くまで見え、強い矢を放つ' },
  };
  const MEN = 'コンラート ハインリヒ ヘルマン ディートリヒ オットー ルドルフ ベルトルト ゴットフリート アルブレヒト エックハルト ヴェルナー フリードリヒ ジーフリート ウルリヒ ハルトマン ゲルハルト マルティン ペーター ヨハン ニコラウス ルートヴィヒ エーバーハルト'.split(' ');
  const WOMEN = 'アグネス ヘートヴィヒ ゲルトルート マティルデ クニグンデ アーデルハイト イルムガルト ユッタ ゾフィー エリーザベト ベルタ リヒェンツァ マルガレーテ カタリーナ クララ ヒルデガルト オーダ メヒティルト'.split(' ');
  const FROM = ['フランケン', 'テューリンゲン', 'ザクセン', 'フランドル', 'マイセン'];

  const rnd = S => { let a = S.r = (S.r + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];
  const I = (x, y) => y * N + x, X = i => i % N, Y = i => Math.floor(i / N);
  const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const riverX = y => 34 + 2.6 * Math.sin(y * .17 + .6) + 1.3 * Math.sin(y * .41);
  const RW = 2.2;
  const month = S => (Math.floor(S.t / 30) + 3) % 12 + 1;
  const date = S => ({ y: 1225 + (S.yo || 0) + Math.floor((Math.floor(S.t / 30) + 3) / 12), m: month(S), d: Math.floor(S.t % 30) + 1 });
  const season = m => m >= 3 && m <= 5 ? '春' : m <= 8 && m >= 6 ? '夏' : m >= 9 && m <= 11 ? '秋' : '冬';
  const cold = S => COLD[month(S)] || 0;
  const food = S => FOODS.reduce((a, k) => a + (S.stock[k] || 0), 0);
  const log = (S, s, kind = '') => { const d = date(S); S.log.push({ id: ++S.ids, d: `${d.y}年${d.m}月${d.d}日`, s, kind }); if (S.log.length > 120) S.log.shift(); };

  function noise(S) {
    const g = Array.from({ length: 14 * 14 }, () => rnd(S)), sm = t => t * t * (3 - 2 * t);
    return (x, y, f) => { x = x / f; y = y / f; const a = Math.floor(x), b = Math.floor(y), u = sm(x - a), v = sm(y - b), q = (i, j) => g[(j % 14) * 14 + i % 14];
      return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; };
  }

  // 地形 T: 0草地 1川 2木 3切り株
  function create(seed = Date.now() | 0, df = 'normal') {
    use({});
    const S = { v: 1, seed, df, r: seed | 0, t: 0, ids: 0, T: [], bush: {}, road: {}, mark: {}, occ: {}, b: [], p: [], h: [], deer: [],
      stock: { logs: 45, fire: 40, grain: 780, berry: 0, meat: 0, fish: 0, flour: 0, bread: 0, egg: 0, milk: 0 }, rel: 0, tip: 0, done: {}, ev: null, over: null, log: [], stat: { born: 0, dead: 0, joined: 0, causes: {} } };
    const f = noise(S), f2 = noise(S);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = I(x, y), dr = x + .5 - riverX(y + .5), dc = Math.hypot(x - CAMP.x, (y - CAMP.y) * 1.1);
      let t = 0;
      if (Math.abs(dr) < RW) t = 1;
      else {
        const edge = Math.max(0, 5 - Math.min(x, y, N - 1 - x, N - 1 - y)) * .07;
        const p = f(x, y, 7) * .65 + f2(x, y, 3) * .35 + edge + Math.min(.3, Math.max(-.6, (dc - 10) * .035)) + (dr > 0 ? .12 : 0) - (Math.abs(dr) < RW + 1.6 ? .25 : 0);
        if (p > .56 && dc > 5) t = 2;
      }
      S.T[i] = t;
    }
    // 森の縁に木の実の茂み
    let n = 0;
    for (let k = 0; k < 4000 && n < 62; k++) {
      const x = 2 + Math.floor(rnd(S) * (N - 4)), y = 2 + Math.floor(rnd(S) * (N - 4)), i = I(x, y);
      if (S.T[i] || S.bush[i] || !reach(S, x, y) || Math.hypot(x - CAMP.x, y - CAMP.y) < 6) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => S.T[I(x + a, y + b)] === 2)) { S.bush[i] = 0; n++; }
    }
    for (let k = 0; k < 24; k++) spawnDeer(S);
    // 13家族
    const kids = [2, 1, 3, 2, 0, 2, 1, 3, 1, 2, 2, 0, 2], elder = { 2: 1, 6: 1, 10: 1 };
    kids.forEach((c, k) => household(S, c, elder[k], MEN[k]));
    log(S, `${S.h.length}家族、${S.p.length}人が川のほとりに着いた。`);
    requests(S);
    return S;
  }
  // 岸の表：1西岸 2川 3東岸。地図の大きさが変わるたびに作り直す
  let bank = null, D = null, P = null;
  function use(S) { const n = S.n || 48; if (bank && n === N) return; N = n; D = new Float64Array(N * N); P = new Int32Array(N * N); bank = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = riverX(y + .5); bank[I(x, y)] = x + .5 < r - RW ? 1 : x + .5 > r + RW ? 3 : 2; } }
  const west = (x, y) => inside(x, y) ? bank[I(x, y)] === 1 : x + .5 < riverX(y + .5) - RW, east = (x, y) => inside(x, y) ? bank[I(x, y)] === 3 : x + .5 > riverX(y + .5) + RW;
  // 行ける所：西岸と、橋が架かっていれば橋の上と東岸
  const reach = (S, x, y) => { if (!inside(x, y)) return false; const i = I(x, y); return bank[i] === 1 || !!S.br && (!!S.br[i] || bank[i] === 3); };
  // y行目で川をまたぐ橋の左端
  const bridgeAt = y => { let x = 0; while (west(x, y)) x++; return x - 1; };
  const span = (b, f) => { for (let i = 0; i < B.bridge.w; i++) f(I(b.x + i, b.y)); };
  function spawnDeer(S) {
    for (let k = 0; k < 80; k++) { const x = Math.floor(rnd(S) * N), y = Math.floor(rnd(S) * N); if (reach(S, x, y) && S.T[I(x, y)] === 2 && Math.hypot(x - CAMP.x, y - CAMP.y) > 9) { S.deer.push({ id: ++S.ids, x: x + .5, y: y + .5, tx: x + .5, ty: y + .5, w: 0 }); return; } }
  }
  function person(S, hh, n, s, a) {
    const p = { id: ++S.ids, n, s, a, hh, job: 0, x: CAMP.x + .5 + (rnd(S) - .5) * 6, y: CAMP.y + .5 + (rnd(S) - .5) * 6, path: [], q: null, carry: null, hp: 80 + Math.floor(rnd(S) * 20), sick: 0, c: Math.floor(rnd(S) * 8), act: '休んでいる' };
    S.p.push(p); return p;
  }
  function household(S, kids, elder, head) {
    const h = { id: ++S.ids, home: 0, from: pick(S, FROM), n: head }; S.h.push(h);
    const wa = 21 + Math.floor(rnd(S) * 13), used = {};
    const nm = s => { let n; do n = pick(S, s === 'm' ? MEN : WOMEN); while (used[n]); used[n] = 1; return n; };
    used[head] = 1;
    person(S, h.id, head, 'm', wa + 2 + Math.floor(rnd(S) * 6)); person(S, h.id, nm('f'), 'f', wa);
    for (let i = 0; i < kids; i++) { const s = rnd(S) < .5 ? 'm' : 'f'; person(S, h.id, nm(s), s, Math.max(1, Math.floor(rnd(S) * Math.min(15, wa - 17)) + 1)); }
    if (elder) { const s = rnd(S) < .5 ? 'm' : 'f'; person(S, h.id, nm(s), s, 56 + Math.floor(rnd(S) * 8)); }
    return h;
  }

  // 経路探索（川は渡れない。道は速い）
  let foeMode = false;
  const cost = (S, i) => S.br && S.br[i] ? .7 : S.T[i] === 1 ? Infinity : S.wall && S.wall[i] ? foeMode ? S.ws && S.ws[i] ? 14 : 7 : isGate(S, i) ? .6 : 14 : S.occ[i] ? S.fl && S.fl[i] ? 1.2 : 5 : S.road[i] ? .55 : S.T[i] === 2 ? 1.6 : 1;
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
  function path(S, sx, sy, goal) {
    const st = I(Math.floor(sx), Math.floor(sy)); if (st === goal) return [];
    D.fill(Infinity); D[st] = 0; P[st] = -1;
    const hp = [[0, st]], gx = X(goal), gy = Y(goal);
    const push = e => { let i = hp.push(e) - 1; while (i) { const q = (i - 1) >> 1; if (hp[q][0] <= e[0]) break; hp[i] = hp[q]; i = q; } hp[i] = e; };
    const pop = () => { const r = hp[0], e = hp.pop(); if (hp.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hp.length) break; if (c + 1 < hp.length && hp[c + 1][0] < hp[c][0]) c++; if (hp[c][0] >= e[0]) break; hp[i] = hp[c]; i = c; } hp[i] = e; } return r; };
    while (hp.length) {
      const [, c] = pop(); if (c === goal) break;
      const cx = X(c), cy = Y(c);
      for (const [a, b, l] of NB) {
        const x = cx + a, y = cy + b; if (!reach(S, x, y)) continue;
        const j = I(x, y), d = D[c] + l * cost(S, j);
        if (d < D[j]) { D[j] = d; P[j] = c; push([d + .55 * Math.max(Math.abs(x - gx), Math.abs(y - gy)), j]); }
      }
    }
    if (D[goal] === Infinity) return null;
    const r = []; for (let c = goal; c !== st; c = P[c]) r.push(c); return r.reverse();
  }

  const isCamp = (S, x, y) => !S.nocamp && Math.abs(x - CAMP.x) <= 3 && Math.abs(y - CAMP.y) <= 3;
  // 大聖堂の工期。1期目の費用は建てるときに払う
  const DOM = [{ n: '基礎と内陣', logs: 60, stone: 150, silver: 150, work: 150 }, { n: '身廊', logs: 70, stone: 220, silver: 220, work: 180 }, { n: '二つの塔', logs: 60, stone: 260, silver: 260, work: 200 }, { n: '尖塔と色ガラス', logs: 60, stone: 150, silver: 360, work: 180 }];
  const CASTLE = [{ n: '堀と土台', logs: 80, stone: 250, silver: 200, work: 180 }, { n: '主塔', logs: 80, stone: 400, silver: 300, work: 240 }, { n: '城壁と四つの塔', logs: 60, stone: 450, silver: 350, work: 240 }, { n: '大広間と礼拝堂', logs: 100, stone: 300, silver: 500, work: 220 }];
  const STAGE = { dom: DOM, castle: CASTLE }, CASTLE_POP = 1500;
  const workOf = b => STAGE[b.k] ? STAGE[b.k][Math.min(3, b.lv || 0)].work : B[b.k].work;
  const domOf = (S, k = 'dom') => S.b.find(b => b.k === k);
  const domCost = (S, k = 'dom') => { const b = domOf(S, k), d = STAGE[k][Math.min(3, b && b.lv || 0)]; return { n: d.n, logs: d.logs, silver: d.silver, stone: Math.round(d.stone * (S.master || 1)) }; };
  const domLack = (S, k = 'dom') => { const b = domOf(S, k), d = domCost(S, k); if (!b || !b.ok || !d || b.lv > 3) return '今は進められない'; for (const [k, v, n] of [['logs', S.stock.logs, '丸太'], ['stone', S.stock.stone, '石'], ['silver', S.money, '銀貨']]) if (v < d[k]) return `${n}が足りない（あと${Math.ceil(d[k] - v)}）`; return ''; };
  function domNext(S, k = 'dom') { if (domLack(S, k)) return false; const b = domOf(S, k), d = domCost(S, k); S.stock.logs -= d.logs; S.stock.stone -= d.stone; S.money -= d.silver; b.ok = false; b.prog = 0; log(S, `${B[k].n}の「${d.n}」に取りかかった。`); requests(S); return true; }
  const lack = (S, k) => { const d = B[k], l = d.logs - S.stock.logs, t = (d.stone || 0) - (S.stock.stone || 0), m = (d.silver || 0) - (S.money || 0); return l > 0 ? `丸太が足りない（あと${Math.ceil(l)}本）` : t > 0 && d.stone ? `石が足りない（あと${Math.ceil(t)}個）` : m > 0 && d.silver ? `銀貨が足りない（あと${Math.ceil(m)}枚）` : ''; };
  const pay = (S, k) => { const d = B[k]; S.stock.logs -= d.logs; if (d.stone) S.stock.stone -= d.stone; if (d.silver) S.money -= d.silver; };
  function canPlace(S, k, x, y) {
    const d = B[k];
    return lack(S, k) || badSite(S, k, x, y, { bush: 1 });
  }
  // o.bush: 木の実の茂みは、上に建てると消える。おすすめの場所を探すときだけ避ける
  // o.free: 移る予定の建物（空き地とみなす）、o.trees: 木は切ってから建てるので数えない
  function badSite(S, k, x, y, o) {
    const d = B[k];
    if (STAGE[k] && domOf(S, k)) return `${B[k].n}はひとつだけ`;
    if (k === 'castle' && S.p.length < CASTLE_POP) return `人口${CASTLE_POP}人から築ける（いま${S.p.length}人）`;
    if (k === 'bridge') {
      if (!inside(x, y) || x !== bridgeAt(y)) return '川をまたぐ所に架ける';
      let r = ''; span({ x, y }, i => { if (S.occ[i]) r = 'ほかの建物がある'; else if (S.wall && S.wall[i] || S.wp && S.wp[i]) r = '木柵がある'; }); return r;
    }
    let w = false;
    for (let b = 0; b < d.h; b++) for (let a = 0; a < d.w; a++) {
      const u = x + a, v = y + b, i = I(u, v);
      if (!inside(u, v)) return 'ここは範囲の外';
      if (S.T[i] === 1) return '川の上には建てられない';
      if (!reach(S, u, v)) return '対岸へは、先に橋を架ける';
      if (S.T[i] === 2 && !(o && o.trees)) return '木がある。先に「伐採」で切り開く';
      if (S.T[i] === 4 && !(S.sap && S.sap[i] % 1)) return '苗木が育っている';
      if (S.wall && S.wall[i] || S.wp && S.wp[i] === 1) return S.ws && S.ws[i] ? '石壁がある' : '木柵がある';
      if (S.occ[i] && !(o && o.free && o.free.has(S.occ[i]))) return 'ほかの建物がある';
      if (isCamp(S, u, v)) return '野営地の上には建てられない';
      if (S.bush[i] !== undefined && !(o && o.bush)) return '木の実の茂みがある';
      if (west(u, v) ? riverX(v + .5) - RW - u < 2.6 : u - riverX(v + .5) - RW < 1.6) w = true;
    }
    if ((k === 'fish' || k === 'mill') && !w) return '川のすぐそばに建てる';
    return '';
  }
  function place(S, k, x, y) {
    if (canPlace(S, k, x, y)) return null;
    const d = B[k], b = { id: ++S.ids, k, x, y, prog: 0, ok: false };
    pay(S, k); if (S.phase >= 4) span(b, i => { if (S.wp) delete S.wp[i]; }); S.b.push(b);
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) { S.occ[I(x + i, y + j)] = b.id; delete S.road[I(x + i, y + j)]; delete S.bush[I(x + i, y + j)]; if (k === 'field') (S.fl = S.fl || {})[I(x + i, y + j)] = 1; }
    if (k === 'wood' && S.phase) woodState(S);
    return b;
  }
  // 橋は、渡った先に人や建物があるうちは壊せない
  // 野営地：村になったら片づけられる。片づけた後は、いちばん近い貯蔵庫が荷下ろしと集まりの場所になる
  const hub = S => { const b = S.nocamp && best(S.b.filter(b => b.k === 'store' && b.ok), b => Math.hypot(b.x - CAMP.x, b.y - CAMP.y)); return b ? door(S, b) : I(CAMP.x, CAMP.y + 1); };
  const campWhy = S => S.nocamp ? 'もう片づけた' : !(S.phase >= 2) ? '村になると片づけられる' : S.raid ? '敵がいる間は片づけられない' : cnt(S, 'store', 1) ? '' : '先に貯蔵庫が要る。ここにある蓄えを移すため';
  function strike(S) { if (campWhy(S)) return false; S.nocamp = 1; S.stock.logs += 10; S.dirty = 1; log(S, '野営地を片づけた。荷車は解かれ、跡地に家が建てられるようになった。', 'good'); return true; }
  // 家のない家族が天幕を張る所（野営地を片づけた後）
  function pitches(S, n) { const h = hub(S), hx = X(h), hy = Y(h), c = [], r = [];
    for (let y = hy - 9; y <= hy + 9; y++) for (let x = hx - 9; x <= hx + 9; x++) { if (!reach(S, x, y)) continue; const i = I(x, y); if ((S.T[i] === 0 || S.T[i] === 3) && !S.occ[i] && !S.road[i] && S.bush[i] === undefined && !(S.wall && S.wall[i]) && !(S.wp && S.wp[i]) && !(S.plant && S.plant[i])) c.push([x, y]); }
    c.sort((a, b) => Math.hypot(a[0] - hx, a[1] - hy) - Math.hypot(b[0] - hx, b[1] - hy)); for (const q of c) { if (r.length >= n) break; if (!r.some(o => Math.max(Math.abs(o[0] - q[0]), Math.abs(o[1] - q[1])) < 2)) r.push(q); } return r; }
  function keepWhy(S, b) { if (b && STAGE[b.k] && b.lv) return `建てはじめた${B[b.k].n}は壊せない`;
    if (b.k !== 'bridge' || !b.ok) return '';
    const on = i => S.occ[i] === b.id, at = p => I(Math.floor(p.x), Math.floor(p.y)), all = [...S.p, ...(S.raid ? S.raid.u : [])];
    if (all.some(p => on(at(p)))) return '橋の上に人がいる';
    if (cnt(S, 'bridge', 1) > 1) return '';
    if (S.b.some(c => c.k !== 'bridge' && !west(c.x, c.y))) return '対岸に建物がある。先に片づける';
    return all.some(p => !west(Math.floor(p.x), Math.floor(p.y))) ? '対岸に人がいる。戻るまで待つ' : '';
  }
  function remove(S, id) {
    const b = S.b.find(b => b.id === id); if (!b || keepWhy(S, b)) return;
    if (b.k === 'bridge' && b.ok) {
      span(b, i => { delete S.br[i]; }); if (!Object.keys(S.br).length) delete S.br;
      const lost = i => !reach(S, X(i), Y(i));
      for (const o of [S.mark, S.plant, S.wp, S.rp, S.rb, S.road, S.gate]) for (const i in o || {}) if (lost(+i)) delete o[i];
      S.deer = S.deer.filter(d => reach(S, Math.floor(d.x), Math.floor(d.y)));
      for (const p of S.p) if (p.path.some(lost)) drop(p);
      if (S.raid) for (const u of S.raid.u) if (u.path.some(lost)) u.path = [];
    }
    const was = b.ok || b.mv; S.stock.logs += was ? Math.floor(B[b.k].logs / 2) : B[b.k].logs; if (B[b.k].stone) S.stock.stone += was ? Math.floor(B[b.k].stone / 2) : B[b.k].stone; if (!was && B[b.k].silver && B[b.k].stone) S.money += B[b.k].silver;
    for (const i in S.occ) if (S.occ[i] === id) { delete S.occ[i]; if (S.fl) delete S.fl[i]; }
    S.b = S.b.filter(c => c !== b);
    for (const p of S.p) { if (p.job === id) { p.job = 0; drop(p); } if (p.q && p.q.b === id) drop(p); }
    for (const h of S.h) if (h.home === id) h.home = 0;
    settle(S);
  }
  const drop = p => { p.q = null; p.path = []; };
  const isHome = b => b.k === 'house' || b.k === 'town' || b.k === 'stoneh' || b.k === 'block', capOf = b => b.k === 'block' ? TALL[b.lv || 0].cap : b.k === 'stoneh' ? 3 : b.k === 'town' ? 2 : 1;
  const inStone = (S, h) => !!h.home && S.b.some(b => b.id === h.home && (b.k === 'stoneh' || b.k === 'block'));
  const homeCap = S => S.b.reduce((a, b) => a + (isHome(b) ? b.imp && b.k === 'block' ? TALL[b.imp.lv].cap : capOf(b) : 0), 0);
  // 建て替え：家→町家→石の家、木造教会→石造りの教会。住人はそのまま待つ
  const NEXT = { house: 'town', town: 'stoneh', stoneh: 'block', church: 'minster' };
  const canUp = (S, to = 'town') => S.phase >= B[to].ph && !lack(S, to);
  function rebuild(S, id, to = 'town') {
    const m = S.b.find(b => b.k === 'market') || CAMP, fit = b => b.k === B[to].up && b.ok && !b.burn;
    if (id) to = NEXT[(S.b.find(b => b.id === id) || {}).k]; if (!to) return null;
    const b = id ? S.b.find(b => b.id === id) : best(S.b.filter(fit), b => Math.hypot(b.x - m.x, b.y - m.y));
    if (!b || !fit(b) || !canUp(S, to)) return null;
    pay(S, to); b.k = to; b.ok = false; b.prog = 0; return b;
  }
  // 家の自動の建て替え。S.au = { on, town, stoneh, block（種類ごとの入切）, lv（手元に残す量） }。無ければ動かない
  const KEEP = [{ n: '少なめ', logs: 5, stone: 20, silver: 50 }, { n: 'ふつう', logs: 25, stone: 60, silver: 150 }, { n: '多め', logs: 120, stone: 200, silver: 500 }], UPS = ['town', 'stoneh', 'block'], UPA = [...UPS, 'field', 'store', 'mill', 'bake', 'fold', 'weave', 'brew', 'wood', 'split', 'fish', 'hen', 'cow', 'tall', 'guard', 'tower', 'smith', 'quarry', 'hosp'], UPN = { hosp: ['施療院', '棟'], smith: ['鍛冶屋', '棟'], quarry: ['石切り場', 'か所'], guard: ['番小屋', '棟'], tower: ['見張り台', '棟'], tall: ['家', '軒'], fish: ['漁師小屋', '棟'], hen: ['鶏小屋', '棟'], cow: ['牛小屋', '棟'], wood: ['木こり小屋', '棟'], split: ['薪割り場', '棟'], field: ['畑', '枚'], store: ['貯蔵庫', '棟'], mill: ['水車小屋', '棟'], bake: ['パン焼き窯', '棟'], fold: ['羊小屋', '棟'], weave: ['織物小屋', '棟'], brew: ['醸造所', '棟'] };
  function autoKeep(S) {   // 決めた量に、住人が待っている大きな建物の分を足して残す
    const r = { ...KEEP[S.au.lv], for: '' }; for (const q of S.req || []) { const d = REQ[q.k], [a, k] = typeof d.act === 'function' ? d.act(S) : d.act, [v, n] = d.goal(S); if (v >= n || d.way && d.way(S)) continue; const c = a === 'dom' ? domCost(S) : a === 'tool' && B[k] || a === 'up' && !UPS.includes(k) && B[k]; if (!c || !c.stone && !c.silver) continue; r.logs += c.logs; r.stone += c.stone || 0; r.silver += c.silver || 0; r.for = r.for || (a === 'dom' ? `大聖堂の「${c.n}」` : c.n); }
    if (S.phase === 3 && S.b.filter(b => b.k === 'town').length >= 10) { r.silver += 500; r.for = '都市法'; }   // 目標の10軒がそろったら、銀貨をためる
    return r;
  }
  // 種類ごとの自動の入切。S.au.ks に決めた分だけが入り、無ければ大きな分け方（work、war など）に従う
  const autoOn = (S, k) => { const a = S.au || {}, o = a.ks && a.ks[k]; return !!(o !== undefined ? o : a[WORK.includes(k) || k === 'hosp' ? 'work' : k === 'guard' || k === 'tower' ? 'war' : k === 'tall' ? 'block' : k]); };
  const setAuto = (S, k, v) => { if (S.au && UPA.includes(k)) (S.au.ks = S.au.ks || {})[k] = v ? 1 : 0; };
  // 施設一覧の1段分。k と lv の建物の数と、次の段。can は、いまの材料で上げられる数
  const stepsOf = k => k === 'house' ? [['house', 0], ['town', 0], ['stoneh', 0], ...TALL.map((_, i) => ['block', i])] : k === 'church' ? [['church', 0], ['minster', 0]] : LEVELS[k] ? LEVELS[k].map((_, i) => [k, i]) : [[k, 0]];
  const ready = (S, k, lv) => S.b.filter(b => b.k === k && (b.lv || 0) === lv && b.ok && !b.imp && !b.burn).sort((a, b) => Math.hypot(a.x - CAMP.x, a.y - CAMP.y) - Math.hypot(b.x - CAMP.x, b.y - CAMP.y));
  function step1(S, k, lv) {
    const F = LEVELS[k], nx = F ? F[lv + 1] : NEXT[k] && B[NEXT[k]], all = S.b.filter(b => b.k === k && (STAGE[k] || (b.lv || 0) === lv)), r = { k, lv, n: F ? F[lv].n : B[k].n, c: all.length, imp: all.filter(b => !b.ok || b.imp).length, nx: null };
    if (!nx) return r; const l = ready(S, k, lv), have = { logs: S.stock.logs, stone: S.stock.stone || 0, silver: S.money || 0 }, why = !l.length ? '' : F ? fieldLack(S, l[0]) : S.phase < nx.ph ? `${['', '', '村', '市場町', '自治都市', '繁栄都市'][nx.ph]}になるとできる` : lack(S, NEXT[k]);
    r.nx = nx; r.why = why; r.free = l.length; r.can = why ? 0 : Math.min(l.length, ...Object.keys(have).filter(c => nx[c]).map(c => Math.floor(have[c] / nx[c]))); return r;
  }
  function stepUp(S, k, lv, n = 1) { let d = 0; for (const b of ready(S, k, lv).slice(0, n)) if (LEVELS[k] ? improve(S, b.id) : rebuild(S, b.id)) d++; else break; if (d) requests(S); return d; }
  function autoUp(S) {
    if (!S.au || !S.au.on || S.phase < 3) return { why: '止めている' }; if (S.raid) return { why: '敵がいる間は休む' };
    const m = S.b.find(b => b.k === 'market') || CAMP, hs = S.b.filter(isHome), busy = hs.filter(b => !b.ok && b.k !== 'house').length, r = autoKeep(S); let why = '';
    const r0 = { ...r, logs: 0 }, i0 = UPA.indexOf(S.au.last) + 1;   // 同じ種類が続かないよう、順番に回す
    for (const k of [...UPA.slice(i0), ...UPA.slice(0, i0)]) {
      const K = k === 'tall' ? 'block' : k, fl = k === 'block' ? null : LEVELS[K];   // block は建て替え、tall は階を積む工事
      if (!autoOn(S, k) || !fl && S.phase < B[k].ph || k === 'tall' && (S.phase < 5 || S.h.length + 14 <= homeCap(S)) || k === 'store' && food(S) < roomOf(S, 1) * .8 || (WORK.includes(k) && !short(S, k)) || k === 'hosp' && !outs(S, k).length) continue; const b = fl ? nextUp(S, K, b => { const d = fl[(b.lv || 0) + 1]; return S.phase >= d.ph && (!d.needs.length || d.needs.some(k => cnt(S, k, 1))); }) : best(hs.filter(b => b.k === B[k].up && b.ok && !b.burn && !b.nu), b => Math.hypot(b.x - m.x, b.y - m.y)); if (!b) continue;
      const d = fl ? fl[(b.lv || 0) + 1] : B[k], q = k === 'wood' || k === 'split' ? r0 : k === 'tall' || PEOPLE[k] || k === 'field' && fieldPow(S, 1) < fieldNeed(S) * .9 ? { ...KEEP[S.au.lv] } : r, s = [['logs', S.stock.logs, '丸太'], ['stone', S.stock.stone || 0, '石'], ['silver', S.money || 0, '銀貨']].find(([c, v]) => d[c] && v < d[c] + q[c]);
      if (!s) { const n = fl ? S.b.filter(b => b.k === K && b.imp).length : busy; if (n < (k !== 'field' && k !== 'tall' && fl ? 1 : fl ? 2 : Math.min(3, 1 + Math.floor(hs.length / 40)))) return { b, k, n: d.n }; why = why || `${fl ? UPN[k][0] : '家'}の工事中 ${n}${fl ? UPN[k][1] : '軒'}。終わりしだい次へ進む`; continue; }
      why = why || `次の「${d.n}」は、${s[2]}が${Math.ceil(d[s[0]] + q[s[0]])}たまると始まる（いま${Math.floor(s[1])}）${r.for && q === r && r[s[0]] > KEEP[S.au.lv][s[0]] ? `。${r.for}の分も残している` : ''}`;
    }
    return { why: why || 'いま進められる工事はない' };
  }
  const door = (S, b) => {
    if (b.k === 'bridge') return I(b.x - 1, b.y);
    const d = B[b.k], c = [];
    for (let i = 0; i < d.w; i++) c.push([b.x + i, b.y + d.h]); for (let j = 0; j < d.h; j++) c.push([b.x + d.w, b.y + j]);
    for (let i = 0; i < d.w; i++) c.push([b.x + i, b.y - 1]); for (let j = 0; j < d.h; j++) c.push([b.x - 1, b.y + j]);
    const o = c.find(([x, y]) => reach(S, x, y) && !S.occ[I(x, y)]); return o ? I(...o) : I(b.x, b.y);
  };
  // 井戸と施療院の届く範囲。建物の中心どうしの距離で決める。plan は工事中の分も数える
  const mid = b => [b.x + B[b.k].w / 2, b.y + B[b.k].h / 2];
  // 同じ役目の建物の組。小さい順。大聖堂は、工事中でも一つ目の工期が済んでいれば数える
  const KIN = { well: ['well'], hosp: ['hosp'], park: ['park', 'gpark'], play: ['play', 'gplay'], lib: ['lib', 'glib'], pray: ['church', 'minster', 'dom'] }, kinOf = k => Object.keys(KIN).find(g => KIN[g].includes(k)), open_ = b => b.ok || b.k === 'dom' && b.lv;
  const serve = (S, k, b, plan) => { const [x, y] = mid(b), K = KIN[k]; let r = null; for (const c of S.b) if (K.includes(c.k) && (open_(c) || plan)) { const [u, v] = mid(c), R = plan && c.imp && LEVELS[c.k] ? LEVELS[c.k][c.imp.lv].r : rOf(c), q = K.indexOf(c.k) * 9 + (c.lv || 0); if (Math.hypot(u - x, v - y) <= R && (!r || q > K.indexOf(r.k) * 9 + (r.lv || 0))) r = c; } return r; };
  const outs = (S, k, plan) => S.b.some(b => KIN[k].includes(b.k) && (open_(b) || plan)) ? S.b.filter(b => isHome(b) && !serve(S, k, b, plan)) : [];
  // 届かない家が増えたら知らせる。S.rng[k] = [前に知らせた軒数, 日]
  function rangeWarn(S) {
    if (!S.phase) return; const w = S.rng = S.rng || {}, t = Math.floor(S.t);
    for (const [k, n, x] of [['well', '井戸の水', '近くに井戸を掘るとよい。'], ['hosp', '施療院の手当て', '施療院を大きくすると、遠くまで届く。']]) {
      if (k === 'hosp' && S.phase < 4) continue; const c = outs(S, k, 1).length, q = w[k] || [0, -99];
      if (c > q[0] && t - q[1] >= 20) { w[k] = [c, t]; log(S, `${n}が届かない家が${c}軒ある。${x}`, 'warn'); } else if (c < q[0]) w[k] = [c, q[1]];
    }
  }
  // 墓地：教会ごとに葬れる数が決まる。古い墓は8年で土に返り、また使える。b.gr 葬った日の並び、S.unb 葬れずに待っている人数
  const graveMax = b => b.k === 'church' ? 30 : b.k === 'minster' ? 80 : b.k === 'dom' ? 40 * (b.lv || 0) : 0, GRAVE = 8 * YEAR;
  const yards = S => S.b.filter(b => open_(b) && graveMax(b));
  const graves = S => { const l = yards(S); return { n: l.reduce((a, b) => a + (b.gr || []).length, 0), max: l.reduce((a, b) => a + graveMax(b), 0), wait: S.unb || 0 }; };
  const inter = S => { const b = yards(S).sort((a, b) => (b.gr || []).length / graveMax(b) < (a.gr || []).length / graveMax(a) ? 1 : -1).find(b => (b.gr || []).length < graveMax(b)); if (b) (b.gr = b.gr || []).push(Math.floor(S.t)); return !!b; };
  function bury(S, p) { if (!S.phase || !yards(S).length || inter(S)) return; S.unb = (S.unb || 0) + 1; log(S, `墓地がいっぱいで、${p.n}を葬る場所がない。`, 'warn'); }
  function graveDay(S) {
    const t = Math.floor(S.t); for (const b of S.b) if (b.gr && b.gr.length && t - b.gr[0] > GRAVE) b.gr = b.gr.filter(d => t - d <= GRAVE);
    let n = 0; while (S.unb > 0 && inter(S)) { S.unb--; n++; } if (n) log(S, `待っていた${n}人を、墓地に葬った。`);
    const g = graves(S); if (!g.max || g.n < g.max * .8) delete S.gw; else if (!S.gw && g.n >= g.max * .9) { S.gw = 1; log(S, `墓地の空きが残り${g.max - g.n}。教会を増やすか、大きくするとよい。`, 'warn'); }
  }
  // 幸福度：暮らしの中身を足し、その段階で望める一番上を100とする。S.joy 町の平均
  const joyCtx = S => { const o = { care: care(S), dish: dishes(S), hungry: food(S) < S.p.length * eat(S) }; for (const g in KIN) o[g] = S.b.filter(b => KIN[g].includes(b.k) && open_(b)).sort((a, b) => KIN[g].indexOf(b.k) - KIN[g].indexOf(a.k)); return o; };
  function joyParts(S, h, C = joyCtx(S)) {
    const b = h.home && S.b.find(b => b.id === h.home), ph = S.phase, m = b && mid(b), by = g => b && C[g].find(c => { const [u, v] = mid(c); return Math.hypot(u - m[0], v - m[1]) <= rOf(c); });
    const fun = (g, n, lo, hi, p1, p2, tip) => { const c = ph >= p1 && by(g); return ph < p1 ? null : [n, c ? c.k === KIN[g][1] ? hi : lo : 0, ph >= p2 ? hi : lo, tip]; }, v = b ? Object.values(sight(S, b)).filter(Boolean).length : 0, pr = by('pray');
    return [['住まい', b ? { house: 7, town: 9, stoneh: 11, block: 12 }[b.k] : 0, [7, 7, 7, 9, 11, 12][ph], b ? '家を建て替える' : '家を建てる'], ['食卓', C.hungry ? 0 : Math.min(5, C.dish) / 5 * 14, 14, '食べ物の種類を増やす'], ['水', by('well') ? 9 : 0, 9, '近くに井戸を掘る'], ['眺め', v / 5 * 14, 14, '花や木や道で飾る'],
      ['祈り', pr ? 12 * (.6 + .4 * C.care) : 0, 12, pr ? '聖職者を増やす' : '近くに教会を建てる'], fun('park', '公園', 9, 14, 2, 4, '近くに公園をつくる'), fun('play', '芝居', 8, 12, 3, 5, '近くに劇場を建てる'), fun('lib', '本', 7, 11, 4, 5, '近くに図書館を建てる'), ph >= 4 ? ['手当て', by('hosp') ? 8 : 0, 8, '施療院を大きくする'] : null].filter(Boolean);
  }
  const joyHome = (S, h, C) => { const l = joyParts(S, h, C); return Math.max(0, l.reduce((a, q) => a + Math.min(q[1], q[2]), 0) / l.reduce((a, q) => a + q[2], 0) * 100 - Math.min(12, 2 * (S.unb || 0))); };
  const joyOf = (S, p, v) => { if (v === undefined) v = joyHome(S, S.h.find(h => h.id === p.hh)); return Math.round(Math.max(0, v - (p.sick ? 15 : 0) - Math.max(0, 60 - p.hp) * .4)); };
  function joyDay(S) { const C = joyCtx(S), v = new Map(S.h.map(h => [h.id, joyHome(S, h, C)])); S.joy = S.p.length ? Math.round(S.p.reduce((a, p) => a + joyOf(S, p, v.get(p.hh)), 0) / S.p.length) : 0; }
  const rOf = b => b.k === 'wood' && WOOD[b.lv || 0].r || b.k === 'hosp' && HOSP[b.lv || 0].r || b.k === 'dom' && 20 + 10 * (b.lv || 1) || B[b.k].r, inRange = (b, x, y) => { const d = B[b.k]; return Math.hypot(x - b.x - d.w / 2, y - b.y - d.h / 2) <= rOf(b); };
  function rangeInfo(S, k, x, y, lv = 0) {
    const b = { k, x, y, lv }; let n = 0;
    if (k === 'wood') { for (let i = 0; i < N * N; i++) if (S.T[i] === 2 && reach(S, X(i), Y(i)) && inRange(b, X(i) + .5, Y(i) + .5)) n++; return `範囲内の木 ${n}本`; }
    if (k === 'gather') { for (const i in S.bush) if (inRange(b, X(+i) + .5, Y(+i) + .5)) n++; return `範囲内の茂み ${n}か所`; }
    if (kinOf(k)) { const g = kinOf(k), hs = S.b.filter(isHome), on = hs.filter(c => { const [u, v] = mid(c); return inRange(b, u, v); }); return `届く家 ${on.length}軒${S.b.some(c => c.x === x && c.y === y && c.k === k) ? '' : `（新しく届く家 ${on.filter(c => !serve(S, g, c, 1)).length}軒）`}`; }
    if (k === 'hunt') return `範囲内の鹿 ${S.deer.filter(d => inRange(b, d.x, d.y)).length}頭`;
    return '';
  }

  // おすすめの場所：野営地に近く、資源が多く、隣と1マス空く所
  function suggest(S, k) {
    const d = B[k], fun = ['park', 'play', 'lib'].includes(kinOf(k)), dry = k === 'well' || fun ? S.b.filter(b => { if (!isHome(b)) return false; const c = serve(S, kinOf(k), b, 1); return !c || fun && KIN[kinOf(k)].indexOf(c.k) < KIN[kinOf(k)].indexOf(k); }).map(mid) : []; let r = null, top = -Infinity;
    for (let y = 1; y < N - 3; y++) for (let x = 1; x < N - 3; x++) {
      const far = Math.hypot(x + d.w / 2 - CAMP.x - .5, y + d.h / 2 - CAMP.y - .5); if (far > (S.phase === 5 ? S.br ? 58 : 46 : S.br ? 34 : S.phase >= 3 ? 27 : 22) || badSite(S, k, x, y)) continue;
      let s = -far; const n = kinOf(k) ? 0 : +(rangeInfo(S, k, x, y).match(/\d+/) || [0])[0];
      s += k === 'dom' ? (west(x, y) ? 6 : 0) : k === 'wood' ? Math.min(n, 110) * .14 : k === 'gather' ? n * 1.1 : k === 'hunt' ? n * .5 : 0;
      for (let b = -1; b <= d.h; b++) for (let a = -1; a <= d.w; a++) { const i = I(x + a, y + b); if (S.occ[i]) s -= 1.2; if (S.wp && S.wp[i] === 2) s -= 3; }
      if (d.deco) s = -far * .15 + S.b.filter(b => isHome(b) && Math.hypot(b.x + .5 - x, b.y + .5 - y) < 4 && !S.b.some(c => c.k === k && Math.hypot(c.x - b.x - .5, c.y - b.y - .5) < 4.5)).length * 2;
      if (k === 'wood' && S.phase && n < 14) s -= 60;
      if (k === 'tower') s -= S.b.filter(b => b.k === k && Math.hypot(b.x - x, b.y - y) < 8).length * 12;
      if (k === 'well' && S.phase) s = dry.filter(([u, v]) => Math.hypot(u - x - .5, v - y - .5) <= B.well.r).length * 3 - far * .05;
      if (fun) s += dry.filter(([u, v]) => Math.hypot(u - x - d.w / 2, v - y - d.h / 2) <= d.r).length * 3 + far * .8;
      if (s > top) { top = s; r = { x, y }; }
    }
    return r;
  }

  // ===== 配置図：先に計画を並べ、材料がそろった順に建てる・移す =====
  // S.lay = { go, q: [{ id, k, x, y, mv? }] }  mv は動かす建物の番号
  const layOf = S => S.lay || (S.lay = { go: 0, q: [] });
  const cells = (k, x, y, f) => { const d = B[k]; for (let b = 0; b < d.h; b++) for (let a = 0; a < d.w; a++) if (inside(x + a, y + b)) f(I(x + a, y + b)); };
  const canMove = b => !!b && b.k !== 'bridge' && !STAGE[b.k];
  // すべての計画（と、下見中の計画）が置けるかどうか。置けないものには理由を返す
  function layCheck(S, more = []) {
    const q = [...(S.lay ? S.lay.q : []), ...more], free = new Set(q.map(p => p.mv).filter(Boolean)), own = {}, out = new Map(), one = {};
    for (const p of q) { let w = badSite(S, p.k, p.x, p.y, { free, trees: 1, bush: 1 }); if (STAGE[p.k] && one[p.k]) w = `${B[p.k].n}はひとつだけ`; one[p.k] = 1; cells(p.k, p.x, p.y, i => { if (own[i]) w = w || 'ほかの計画と重なる'; }); if (!w) cells(p.k, p.x, p.y, i => { own[i] = 1; }); out.set(p, w); }
    return out;
  }
  function layAdd(S, list) { const L = layOf(S), ok = layCheck(S, list), a = list.filter(p => !ok.get(p)); for (const p of a) L.q.push({ ...p, id: L.n = (L.n || 0) + 1 }); return a.length; }
  function layDel(S, id) { if (S.lay) S.lay.q = S.lay.q.filter(p => p.id !== id); }
  // なぞった範囲に整列させる。lane 列ごとに1マスの通りを空ける
  function layGrid(S, k, x0, y0, x1, y1, lane) {
    const d = B[k], sx = x1 < x0 ? -1 : 1, sy = y1 < y0 ? -1 : 1, L = []; const gap = j => j * d.h + (lane ? Math.floor(j / lane) : 0);
    for (let j = 0; gap(j) <= Math.abs(y1 - y0); j++) for (let i = 0; i * d.w <= Math.abs(x1 - x0); i++) if (L.length < 60) L.push({ k, x: x0 + sx * i * d.w, y: y0 + sy * gap(j) });
    return L;
  }
  function layCost(S) { const c = { logs: 0, stone: 0, silver: 0, n: 0, mv: 0 }; for (const p of S.lay ? S.lay.q : []) if (p.mv) c.mv++; else { c.n++; for (const k of ['logs', 'stone', 'silver']) c[k] += B[p.k][k] || 0; } return c; }
  // 動かせない間の理由
  function moveWait(S, b) { return S.raid ? '敵が去るのを待っている' : b.burn ? '火が消えるのを待っている' : b.k === 'field' && b.ok && ['sow', 'grow', 'ripe'].includes(b.st) ? '刈り入れが済むのを待っている' : ''; }
  // 毎日、置ける計画から工事を始める。置けない理由や待っている理由は p.w に残す
  function layRun(S) {
    const L = S.lay; if (!L || !L.go && !L.q.some(p => p.now)) return; const on = p => L.go || p.now;   // now: つかんで直に動かしたもの
    L.q = L.q.filter(p => !p.mv || S.b.some(b => b.id === p.mv && (b.x !== p.x || b.y !== p.y)));
    for (const p of L.q) if (p.mv) p.k = S.b.find(b => b.id === p.mv).k;
    const by = new Map(L.q.filter(p => p.mv && on(p)).map(p => [p.mv, p])), ck = layCheck(S), done = new Set(), short = { logs: 0, stone: 0, silver: 0 }; let slot = 4 - S.b.filter(b => b.lay && !b.ok).length;
    const trees = p => { let n = 0; cells(p.k, p.x, p.y, i => { if (S.T[i] === 2) { S.mark[i] = 1; n++; } }); return n; };
    for (const p of [...L.q]) {
      if (done.has(p) || !on(p)) continue; if (p.w = ck.get(p)) continue;
      if (trees(p)) { p.w = '木を切るのを待っている'; continue; }
      if (slot <= 0 && !p.now) { p.w = '順番を待っている'; continue; }
      if (p.mv) {   // 行き先にいる建物も一緒に動くなら、まとめて動かす
        const g = new Set([p]); let w = ''; for (const c of g) { const b = S.b.find(b => b.id === c.mv); w = w || ck.get(c) || (trees(c) ? '木を切るのを待っている' : '') || moveWait(S, b); cells(c.k, c.x, c.y, i => { const o = S.occ[i]; if (o && o !== c.mv) { if (by.has(o)) g.add(by.get(o)); else w = w || 'ほかの建物がある'; } }); }
        if (p.w = w) continue; const bs = [...g].map(c => [c, S.b.find(b => b.id === c.mv)]);
        for (const [, b] of bs) cells(b.k, b.x, b.y, i => { delete S.occ[i]; if (S.fl) delete S.fl[i]; });
        for (const [c, b] of bs) {
          for (const o of S.p) if (o.q && o.q.b === b.id) drop(o);
          if (b.ok) { b.mv = { crew: workers(S, b.id).map(o => o.id), fert: b.fert, full: b.full, rot: b.rot }; for (const o of workers(S, b.id)) { o.job = 0; if (!o.carry) drop(o); } b.ok = false; b.prog = Math.floor(B[b.k].work / 2); }
          b.x = c.x; b.y = c.y; b.lay = 1; delete b.aim; settleIn(S, b); done.add(c); slot--;
        }
        if (S.phase) woodState(S); continue;
      }
      const d = B[p.k], have = { logs: S.stock.logs, stone: S.stock.stone, silver: S.money }, miss = ['logs', 'stone', 'silver'].find(k => d[k] && have[k] - short[k] < d[k]);
      if (miss) { p.w = `${{ logs: '丸太', stone: '石', silver: '銀貨' }[miss]}がそろうのを待っている`; for (const k in short) short[k] += d[k] || 0; continue; }
      const b = place(S, p.k, p.x, p.y); if (!b) { p.w = canPlace(S, p.k, p.x, p.y) === 'ほかの建物がある' ? '前の建物が移るのを待っている' : canPlace(S, p.k, p.x, p.y); continue; }
      b.lay = 1; done.add(p); slot--;
    }
    L.q = L.q.filter(p => !done.has(p)); if (!L.q.length && L.go) { L.go = 0; log(S, '配置図のとおりに、すべての工事が始まった。', 'good'); }
  }
  function settleIn(S, b) { cells(b.k, b.x, b.y, i => { S.occ[i] = b.id; delete S.bush[i]; if (S.T[i] === 4) S.T[i] = 3; if (S.sap) delete S.sap[i]; delete S.road[i]; if (S.wp) delete S.wp[i]; if (S.plant) delete S.plant[i]; if (b.k === 'field') (S.fl = S.fl || {})[i] = 1; }); }
  // 遊ぶ人へのおすすめ：隣の建物とぴったり揃い、どの建物も一辺は通りに面する所
  function neat(S, k) {
    const r = suggest(S, k); if (!r || k === 'bridge' || STAGE[k] || k === 'tower' || k === 'well') return r;
    const d = B[k], tied = ['wood', 'gather', 'hunt', 'fish', 'mill'].includes(k), far = (x, y) => Math.hypot(x + d.w / 2 - CAMP.x - .5, y + d.h / 2 - CAMP.y - .5), f0 = far(r.x, r.y), num = (x, y) => +(rangeInfo(S, k, x, y).match(/\d+/) || [0])[0], n0 = num(r.x, r.y), plan = {};
    for (const p of S.lay ? S.lay.q : []) cells(p.k, p.x, p.y, i => { plan[i] = 1; });
    const at = (x, y) => inside(x, y) ? S.occ[I(x, y)] || 0 : 0, sides = b => { const e = B[b.k], v = [[], [], [], []]; for (let i = 0; i < e.w; i++) { v[0].push([b.x + i, b.y - 1]); v[1].push([b.x + i, b.y + e.h]); } for (let j = 0; j < e.h; j++) { v[2].push([b.x - 1, b.y + j]); v[3].push([b.x + e.w, b.y + j]); } return v; };
    const byId = new Map(S.b.map(b => [b.id, b])); let res = r, top = -Infinity;
    for (let y = 1; y < N - 3; y++) for (let x = 1; x < N - 3; x++) {
      const f = far(x, y); if (tied ? Math.abs(x - r.x) > 3 || Math.abs(y - r.y) > 3 : f > f0 + 5) continue; if (badSite(S, k, x, y)) continue;
      let no = 0; cells(k, x, y, i => { if (plan[i] || S.wp && S.wp[i] === 2) no = 1; }); if (no || tied && num(x, y) < n0 * .9) continue;
      const me = { k, x, y }, mine = (u, v) => u >= x && v >= y && u < x + d.w && v < y + d.h, ss = sides(me), nb = new Set(); let touch = 0; for (const s of ss) for (const [u, v] of s) { const o = at(u, v); if (o) { touch++; nb.add(o); } }
      if (!ss.some(s => s.every(([u, v]) => !at(u, v)))) continue; let line = 0, shut = 0;
      for (const id of nb) { const b = byId.get(id); if (!b) continue; if (b.x === x || b.y === y) line++; if (!sides(b).some(s => s.every(([u, v]) => !at(u, v) && !mine(u, v)))) shut = 1; if ((b.k === 'field') !== (k === 'field')) touch -= 1; }
      if (shut) continue; const s = touch / (d.w + d.h) * 4 + Math.min(2, line) * 2 - f * .5; if (s > top) { top = s; res = { x, y }; }
    }
    return res;
  }

  const adult = p => p.a >= 12;
  const free = S => S.p.filter(p => adult(p) && !p.job);
  // 見張り台と番小屋の段。r 射程、hit 1日あたりの攻撃力、see 敵に早く気づく日数。c 兵士長、s 兵士、m 民兵
  const TOWER = [{ n: '見張り台', r: 7, hit: 8, see: 0 }, { n: '高い見張り台', r: 10, hit: 16, see: 5, ph: 3, logs: 14, silver: 20, work: 24, needs: [], d: '足場を継ぎ足し、強い弓を備える' }, { n: '石の見張り塔', r: 13, hit: 28, see: 10, ph: 4, logs: 6, stone: 40, silver: 60, work: 42, needs: [], d: '石を積み上げ、森の縁の動きまで見張る' }], XBOW = { n: [2, 2, 4], r: 2, hit: 10 };
  const GUARD = [{ n: '番小屋', m: 4, s: 0, c: 0 }, { n: '兵士の詰所', m: 4, s: 2, c: 0, ph: 3, logs: 16, silver: 40, work: 30, needs: [], d: '二階を足し、鎖帷子を着た兵士を置く' }, { n: '石の兵舎', m: 0, s: 4, c: 1, x: 4, k: 2, ph: 4, logs: 12, stone: 40, silver: 90, work: 48, needs: [], d: '石造りの兵舎に、隊を率いる兵士長と弩兵を迎える' }];
  const RANK = { k: { n: '騎兵', x: 2.5, d: .45, v: 2 }, c: { n: '兵士長', x: 2, d: .6, v: 2 }, s: { n: '兵士', x: 1.5, d: .75, v: 1.5 }, x: { n: '弩兵', x: .8, d: 1, v: 1.5 } }, SHOT = { r: 5.5, hit: 12 };   // x 攻める力、d 受ける傷、v 守りの力の数え方（民兵は1）
  const keepUp = S => ((domOf(S, 'castle') || {}).lv || 0) > 1;   // 城の主塔がある
  // 聖職者。1人で150人の世話をする。足りているほど信頼が上がり、病が広がりにくい
  const CLERGY = { church: 2, minster: 4 }, holy = b => !!CLERGY[b.k] || b.k === 'dom', FLOCK = 150;
  const clergyN = S => { const h = new Set(S.b.filter(holy).map(b => b.id)); return h.size ? S.p.filter(p => h.has(p.job)).length : 0; }, clergyNeed = S => Math.ceil(S.p.length / FLOCK), care = S => Math.min(1, clergyN(S) / Math.max(1, clergyNeed(S)));
  const maxOf = (S, b) => { if (b.k === 'tower') return keepUp(S) ? XBOW.n[b.lv || 0] : 0; if (b.k === 'guard') { const g = GUARD[b.lv || 0]; return g.m + g.s + g.c + (g.x || 0) + (keepUp(S) ? g.k || 1 : 0); } if (b.k === 'dom') return (b.lv || 0) * 3; const d = LEVELS[b.k] && LEVELS[b.k][b.lv || 0]; return CLERGY[b.k] || d && d.w || B[b.k].max || 0; };
  const seats = (S, k) => S.b.reduce((a, b) => a + (b.k === k && b.ok ? maxOf(S, b) : 0), 0);
  function ranks(S, b) { if (b.k !== 'guard') return; const g = GUARD[b.lv || 0], r = [...(keepUp(S) ? 'k'.repeat(g.k || 1) : ''), ...'c'.repeat(g.c), ...'s'.repeat(g.s), ...'x'.repeat(g.x || 0)]; workers(S, b.id).forEach((p, i) => { if (r[i]) p.rk = r[i]; else delete p.rk; }); }
  const sightOf = S => S.b.reduce((a, b) => b.k === 'tower' && b.ok ? Math.max(a, TOWER[b.lv || 0].see) : a, 0);
  const aimOf = (S, b) => { const t = TOWER[b.lv || 0], n = keepUp(S) ? workers(S, b.id).filter(p => p.inn).length : 0; return { r: t.r + (n ? XBOW.r : 0), hit: t.hit + n * XBOW.hit, n }; };
  function garrison(S) {   // 空いた席を1日ごとに埋める。− で減らした所（b.nf）は埋めない
    for (const p of S.p) if (p.rk && !S.b.some(b => b.id === p.job && (b.k === 'guard' || b.k === 'castle' && p.rk === 'x'))) delete p.rk;
    for (const b of S.b) if (b.ok && (b.k === 'tower' || b.k === 'guard' || holy(b) || b.lv === 3 && (b.k === 'mill' || b.k === 'bake'))) { if (!S.raid && !b.nf && (b.k !== 'guard' || b.lv || keepUp(S)) && (!holy(b) || clergyN(S) < clergyNeed(S))) for (let n = maxOf(S, b) - workers(S, b.id).length; n > 0 && free(S).length > 5; n--) if (!hire(S, b)) break; ranks(S, b); }
  }
  const workers = (S, id) => S.p.filter(p => p.job === id);
  function hire(S, b) {
    if (!b.ok || workers(S, b.id).length >= maxOf(S, b)) return false;
    const c = free(S).filter(p => !p.sick).sort((p, q) => holy(b) && p.s !== q.s ? p.s === 'm' ? -1 : 1 : Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    if (!c) return false; c.job = b.id; ranks(S, b); if (!c.carry) drop(c); return true;
  }
  function fire(S, b) { const w = workers(S, b.id).pop(); if (!w) return false; w.job = 0; if (!w.carry) drop(w); ranks(S, b); return true; }
  function jobAdd(S, k, n) {
    const bs = S.b.filter(b => b.k === k && b.ok).sort((a, b) => (workers(S, a.id).length - workers(S, b.id).length) * n);
    return bs.some(b => n > 0 ? hire(S, b) : fire(S, b));
  }

  // 行動の決定
  const near = (p, i) => Math.hypot(X(i) + .5 - p.x, Y(i) + .5 - p.y);
  function go(S, p, i, q, act) { const r = path(S, p.x, p.y, i); if (!r) return false; p.path = r; p.q = q; p.act = act; return true; }
  function deposit(S, p) {
    let best = hub(S), bd = near(p, best);
    for (const b of S.b) if (b.k === 'store' && b.ok) { const i = door(S, b), d = near(p, i); if (d < bd) { bd = d; best = i; } }
    go(S, p, best, { k: 'dep', w: .2 }, `${NAMES[p.carry.k]}を運んでいる`);
  }
  const best = (list, f) => { let r = null, m = Infinity; for (const e of list) { const d = f(e); if (d < m) { m = d; r = e; } } return r; };
  function decide(S, p) {
    if (p.inn) delete p.inn; if (p.carry) return deposit(S, p);
    if (!adult(p) || p.sick) return wander(S, p, p.sick ? '病で休んでいる' : '遊んでいる');
    const b = p.job && S.b.find(b => b.id === p.job), taken = new Set(S.p.map(o => o.q && o !== p ? o.q.i : -1));
    // 市場町では、刈り入れのあいだ職人と木こりも畑に出る
    if (b && S.phase >= 3 && (b.k === 'wood' || RECIPE[b.k]) && reapJob(S, p, 'ripe')) return;
    if (b) {
      if (b.k === 'wood') { const c = []; for (let i = 0; i < N * N; i++) if (S.T[i] === 2 && !taken.has(i) && reach(S, X(i), Y(i)) && inRange(b, X(i) + .5, Y(i) + .5)) c.push(i);
        if (!c.length && b.lv) for (let i = 0; i < N * N; i++) if (S.T[i] === 2 && !taken.has(i) && reach(S, X(i), Y(i))) c.push(i);   // 範囲に木がなければ、いちばん近い森まで通う
        const t = best(c, i => near(p, i) + Math.hypot(X(i) - b.x, Y(i) - b.y) * .7 - (S.mark[i] ? 6 : 0)); if (t !== null && go(S, p, t, { k: 'chop', i: t, w: 3 }, '木を切っている')) return; }
      if (b.k === 'gather') { const c = Object.keys(S.bush).map(Number).filter(i => S.bush[i] >= 3 && !taken.has(i) && inRange(b, X(i) + .5, Y(i) + .5));
        const t = best(c, i => near(p, i)); if (t !== null && go(S, p, t, { k: 'pick', i: t, w: 2.5 }, '木の実を摘んでいる')) return; }
      if (b.k === 'hunt') { const c = S.deer.filter(d => !S.p.some(o => o !== p && o.q && o.q.d === d.id) && inRange(b, d.x, d.y));
        const t = best(c, d => Math.hypot(d.x - p.x, d.y - p.y)); if (t && go(S, p, I(Math.floor(t.x), Math.floor(t.y)), { k: 'hunt', d: t.id, w: 5 }, '鹿を追っている')) { if (p.path.length > 2) p.path.splice(-2); return; } }
      if (b.k === 'fish' && go(S, p, door(S, b), { k: 'fish', w: [12, 1, 2].includes(month(S)) ? 9 : 4 }, '魚を獲っている')) return;
      if (b.k === 'split' && S.stock.logs >= 12 && S.stock.fire < Math.max(700, winter(S).fireNeed * 1.1) && go(S, p, door(S, b), { k: 'split', w: 2.4 }, '薪を割っている')) return;
    }
    if (b && b.k === 'mill' && month(S) > 2 && S.stock.grain >= 24 && S.stock.flour < Math.max(150, S.p.length * eat(S) * 12) && go(S, p, door(S, b), { k: 'mill', w: 1.8 }, '粉をひいている')) return;
    if (b && b.k === 'bake' && S.stock.flour >= 12 && S.stock.fire >= 1 && S.stock.bread < S.p.length * eat(S) * 30 && go(S, p, door(S, b), { k: 'bake', w: 1.8 }, 'パンを焼いている')) return;
    if (b && holy(b)) {   // 聖職者：教会で祈り、家々を回る
      const hs = rnd(S) < .5 ? S.b.filter(c => isHome(c) && c.ok && !c.burn) : [], h = hs.length && hs[Math.floor(rnd(S) * hs.length)];
      if (h && Math.hypot(h.x - b.x, h.y - b.y) < 22 && go(S, p, door(S, h), { k: 'patrol', w: 3 }, '家々を回り、病人を見舞っている')) return;
      if (go(S, p, door(S, b), { k: 'patrol', w: 5 }, '祈りを捧げている')) return; }
    if (b && b.k === 'tower') { const i = door(S, b); if (near(p, i) < 1.5) { p.inn = 1; p.q = { k: 'idle', w: 8 }; p.act = '弩を構えて見張っている'; return; } if (go(S, p, i, { k: 'patrol', w: .1 }, '見張り台へ向かっている')) return; }
    if (b && b.k === 'castle' && (p.rk === 'x' || !(S.raid && p.hp > 25))) {   // 騎兵：4騎に1騎は町を見回り、ほかは城に詰める
      if (p.id % 4 === 0 && p.rk !== 'x') for (let k = 0; k < 5; k++) { const x = CAMP.x + Math.floor((rnd(S) - .5) * 36), y = CAMP.y + Math.floor((rnd(S) - .5) * 36); if (inside(x, y) && reach(S, x, y) && !S.occ[I(x, y)] && go(S, p, I(x, y), { k: 'patrol', w: 1 }, '馬で町を見回っている')) return; }
      const i = door(S, b); if (near(p, i) < 1.5) { p.inn = 1; p.q = { k: 'idle', w: 12 }; p.act = p.rk === 'x' ? '城の塔で弩を構えている' : '城に詰めている'; return; }
      if (go(S, p, i, { k: 'patrol', w: .1 }, '城へ戻っている')) return; }
    if (b && (b.k === 'guard' || b.k === 'castle') || S.raid && (S.raid.khan || S.raid.siege) && !b && armed(S).includes(p)) {
      const u = S.raid && p.hp > 25 && best(S.raid.u, u => Math.hypot(u.x - p.x, u.y - p.y));
      if (u && p.rk === 'x' && Math.hypot(u.x - p.x, u.y - p.y) < SHOT.r - .5) { p.q = { k: 'idle', w: .4 }; p.act = '弩で敵を狙っている'; return; }
      if (u && Math.hypot(u.x - p.x, u.y - p.y) < 1.3) { p.path = []; p.q = { k: 'fight', w: .25 }; p.act = '敵と切り結んでいる'; return; }   // 間合いに入ったら道を探さない
      if (u && go(S, p, I(Math.max(0, Math.min(N - 1, Math.floor(u.x))), Math.max(0, Math.min(N - 1, Math.floor(u.y)))), { k: 'fight', w: .15 }, `${S.raid.khan ? 'モンゴル軍' : S.raid.lord ? '領主の兵' : '盗賊'}と戦っている`)) { p.path = p.path.slice(0, Math.max(2, Math.floor(p.path.length * .45))); return; }   // 遠いうちは大またに進み、近づくほどこまめに狙い直す
      for (let k = 0; k < 5; k++) { const x = CAMP.x + Math.floor((rnd(S) - .5) * 20), y = CAMP.y + Math.floor((rnd(S) - .5) * 20); if (reach(S, x, y) && !S.occ[I(x, y)] && go(S, p, I(x, y), { k: 'patrol', w: 1 }, '村を見回っている')) return; }
    }
    if (b && RECIPE[b.k]) { const q = RECIPE[b.k]; if (S.stock[q.out] < (typeof q.cap === 'function' ? q.cap(S, b) : q.cap || 120) && Object.entries(q.in).every(([k, n]) => S.stock[k] >= n + (k === 'grain' && b.k === 'brew' ? beerGrain(S) : 0)) && go(S, p, door(S, b), { k: 'make', b: b.id, w: q.w }, q.act)) return; }
    // 敵に壊された所を直すのが、畑や建築より先
    if (!S.raid) {
      const c = keepAt(S); if (c && c.hurt > 0 && S.stock.stone >= 1 && S.p.reduce((n, o) => n + (o.q && o.q.k === 'gatefix' ? 1 : 0), 0) < 20 && go(S, p, door(S, c), { k: 'gatefix', w: 1 }, '城門を直している')) return;
      if (S.rb) { const i = best(Object.keys(S.rb).map(Number).filter(i => !taken.has(i) && (S.wall && S.wall[i] || S.wp && S.wp[i] && S.T[i] !== 2) && (S.rb[i] === 2 ? S.stock.stone : S.stock.logs) >= 1), i => near(p, i)); if (i !== null && go(S, p, i, { k: S.wall && S.wall[i] ? 'mend' : 'fence', i, w: 1.2 }, '敵に壊された壁を直している')) return; }
      const n = best(S.b.filter(b => b.fix && !b.ok && S.p.reduce((n, o) => n + (o.q && o.q.b === b.id ? 1 : 0), 0) < 5), b => Math.hypot(b.x - p.x, b.y - p.y)); if (n && go(S, p, door(S, n), { k: 'build', b: n.id, w: 1 }, `焼けた${B[n.k].n}を建て直している`)) return;
    }
    // 手の空いた人は畑、建築、伐採の順に働く
    if (S.phase && reapJob(S, p)) return;
    const crew = {}; for (const o of S.p) if (o.q && o.q.k === 'build') crew[o.q.b] = (crew[o.q.b] || 0) + 1;
    const sites = S.b.filter(c => (!c.ok || c.imp) && !(crew[c.id] >= 5));
    const s = best(sites, c => c.id * .5 + Math.hypot(c.x - p.x, c.y - p.y));
    if (s && go(S, p, door(S, s), { k: 'build', b: s.id, w: 1 }, s.ok ? `「${LEVELS[s.k][s.imp.lv].n}」の工事をしている` : `${B[s.k].n}を建てている`)) return;
    for (const [src, k, act] of [[S.wp, 'fence', '壁を築いている'], [S.plant, 'plant', '苗木を植えている']]) { if (!src) continue; const c = best(Object.keys(src).map(Number).filter(i => !taken.has(i) && (k !== 'fence' || (src[i] === 2 ? S.stock.stone >= 1 && S.T[i] !== 2 : S.stock.logs >= 1 && S.T[i] !== 2))), i => near(p, i)); if (c !== null && go(S, p, c, { k, i: c, w: 1.2 }, act)) return; }
    const m = best(Object.keys(S.mark).map(Number).filter(i => !taken.has(i)), i => near(p, i) - (S.rp && S.rp[i] || S.wp && S.wp[i] ? 30 : 0));   // 道や壁の予定にかかる木を先に
    if (m !== null && go(S, p, m, { k: 'chop', i: m, w: 3 }, '木を切っている')) return;
    wander(S, p, b ? '仕事がなく待っている' : '手が空いている');
  }
  function reapJob(S, p, only) {
    const open = S.b.filter(c => c.ok && (c.st === 'ripe' || !only && c.st === 'sow')); if (!open.length) return false;
    const busy = {}; for (const o of S.p) if (o !== p && o.q && o.q.b && o.q.k !== 'build') busy[o.q.b] = (busy[o.q.b] || 0) + 1;
    const on = c => busy[c.id] || 0, fs = S.b.filter(c => c.ok && (c.st === 'ripe' || !only && c.st === 'sow') && on(c) < Math.min(5, (c.st === 'ripe' ? REAP : SOW) - c.prog));
    const f = best(fs, c => Math.hypot(c.x - p.x, c.y - p.y) - (c.st === 'ripe' ? 30 : 0)); if (!f) return false;
    const j = (f.prog + on(f)) % 12, r = f.st === 'ripe'; return go(S, p, I(f.x + j % 4, f.y + Math.floor(j / 4)), { k: r ? 'reap' : 'sow', b: f.id, w: r ? S.sun ? .8 : 1.1 : 1 }, r ? '麦を刈っている' : '種をまいている');
  }
  function wander(S, p, act) {
    const h = S.h.find(h => h.id === p.hh), b = h && h.home && S.b.find(b => b.id === h.home);
    const mk = S.phase >= 3 && Math.floor(S.t) % 7 < 2 && !p.sick && p.id % 2 && S.b.find(b => b.k === 'market' && b.ok);
    const fs = S.phase && !mk && b && !p.sick && (p.id + Math.floor(S.t)) % 4 === 0 ? S.b.filter(c => c.ok && ['park', 'play', 'lib'].includes(kinOf(c.k)) && Math.hypot(c.x - b.x, c.y - b.y) <= B[c.k].r) : [], f = fs[(p.id + Math.floor(S.t / 4)) % fs.length];
    if (f && go(S, p, door(S, f), { k: 'idle', w: 3 }, { park: '公園でくつろいでいる', play: '芝居を見ている', lib: '本を読んでいる' }[kinOf(f.k)])) return;
    const c = mk ? [mk.x + 2, mk.y + 2.5] : b ? [b.x + .5, b.y + 2] : S.nocamp ? [X(hub(S)), Y(hub(S))] : [CAMP.x, CAMP.y];
    const x = Math.floor(c[0] + (rnd(S) - .5) * 5), y = Math.floor(c[1] + (rnd(S) - .5) * 5);
    if (!reach(S, x, y) || !go(S, p, I(x, y), { k: 'idle', w: 2 + rnd(S) * 4 }, act)) { p.q = { k: 'idle', w: 2 }; p.act = act; }
  }
  // 粉ひきとパン焼きの段と、1日の出来高。S.made 今日の分, S.flow 1日あたりの平均
  const pave = (S, i) => { if (S.rp) delete S.rp[i]; if (S.occ[i]) return; S.road[i] = 1; delete S.bush[i]; if (S.sap) delete S.sap[i]; if (S.plant) delete S.plant[i]; if (S.T[i] === 4) { S.T[i] = 0; S.dirty = 1; } };   // 木や苗木をどけて道にする
  const sapling = (S, i) => { S.T[i] = 4; (S.sap = S.sap || {})[i] = Math.floor(S.t) + .5; };   // .5 は森番の若木のしるし。上に建物を建てられる
  const lvX = (S, p) => { const b = S.b.find(b => b.id === p.job); return b && LEVELS[b.k] && LEVELS[b.k][b.lv || 0].x || 1; };
  const made = (S, k, n) => { const m = S.made = S.made || {}; m[k] = (m[k] || 0) + n; };
  const meal = S => S.p.length * eat(S);
  // いま足りないのはどちらか。'' なら足りている（卵・ミルク・肉の分はパンでなくてよい）
  function breadLack(S) { const f = S.flow; if (!f || !cnt(S, 'bake', 1) || (f.bread || 0) >= meal(S) * (1 - 2 * TABLE)) return ''; return S.stock.flour < meal(S) * 2 ? 'mill' : 'bake'; }
  // 町の人が1日に買う量。市の日（7日ごと）にまとめて売れる。羊毛は、その織物を織るのに要る分
  const PER = { beer: .5, cloth: .1 }, useOf = (S, k) => S.h.length / 7 * (k === 'wool' ? PER.cloth * 2 : PER[k]);
  function short(S, k) {   // この仕事場の出来高が、町の要る量に足りないか
    if (k === 'wood') return S.phase >= 3 && S.stock.logs < Math.max(120, S.h.length * .6); if (k === 'split') { const w = winter(S); return S.phase >= 3 && S.stock.fire < Math.max(300, w.fireNeed * .9); }
    if (k === 'smith') return S.phase >= 3 && S.stock.tools < Math.max(20, S.p.length * .03) && S.stock.iron >= 6;   // 鉄が無いなら、大きくしても打てない
    if (k === 'quarry') return S.phase >= 4 && S.stock.stone < Math.max(200, S.h.length);
    if (PEOPLE[k]) return S.phase >= 3 && powOf(S, k, 1) < needOf(S, k);
    if (k === 'mill' || k === 'bake') return breadLack(S) === k; const f = S.flow || {}; if (S.phase < 3 || !S.want) return false;
    if (k === 'brew') return f.beer !== undefined && f.beer < useOf(S, 'beer') && S.want.beer < .9; if (f.cloth === undefined || f.cloth >= useOf(S, 'cloth') || S.want.cloth >= .9) return false;
    const low = S.stock.wool < 12; return k === 'fold' ? low : k === 'weave' && !low;
  }
  const beerGrain = S => S.p.length * 5;   // 食べる分の麦を残し、余りでビールを仕込む
  function finish(S, p) {
    const q = p.q; p.q = null;
    const take = (k, n) => { p.carry = { k, n }; };
    const haul = (k, n) => { const b = S.b.find(b => b.id === p.job); if (b && b.lv === 3) S.stock[k] += n; else take(k, n); };   // 都市の段は牛車が運ぶので、働く人は持ち場を離れない
    if (q.k === 'dep') { if (p.carry) S.stock[p.carry.k] += p.carry.n; p.carry = null; }
    else if (q.k === 'chop') { if (S.T[q.i] === 2) { const x = lvX(S, p), own = !S.mark[q.i] && !(S.wp && S.wp[q.i]) && !(S.lay && S.lay.q.length); S.T[q.i] = 3; delete S.mark[q.i]; S.dirty = 1; if (S.rp && S.rp[q.i]) pave(S, q.i); take('logs', 5 * x); if (x > 1 && own) sapling(S, q.i); } }
    else if (q.k === 'pick') { const n = Math.min(12, Math.floor(S.bush[q.i])); if (n > 0) { S.bush[q.i] -= n; take('berry', Math.round(n * (S.tip ? 1.25 : 1))); } }
    else if (q.k === 'hunt') { const d = S.deer.find(d => d.id === q.d); if (d) { S.deer = S.deer.filter(e => e !== d); take('meat', 34); } }
    else if (q.k === 'fish') take('fish', 8 * lvX(S, p));
    else if (q.k === 'split') { if (S.stock.logs >= 2) { const b = S.b.find(b => b.id === p.job && b.k === 'split'), d = SPLIT[b && b.lv || 0], n = Math.min(Math.round(2 * d.x), Math.floor(S.stock.logs)); S.stock.logs -= n; take('fire', n * d.y); } }
    else if (q.k === 'make') { const b = S.b.find(b => b.id === q.b), c = b && RECIPE[b.k]; if (c && Object.entries(c.in).every(([k, n]) => S.stock[k] >= n)) { const x = LEVELS[b.k] ? Math.min(LEVELS[b.k][b.lv || 0].x, ...Object.entries(c.in).map(([k, n]) => S.stock[k] / n)) : 1; for (const [k, n] of Object.entries(c.in)) S.stock[k] -= x === 1 ? n : Math.min(S.stock[k], Math.round(n * x)); if (LEVELS[b.k] && !c.meat) { const n = Math.round(c.n * x * (S.phase === 5 && b.k === 'quarry' ? 2 : 1)); take(c.out, n); made(S, c.out, n); } else if (c.meat) { b.turn = (b.turn || 0) + 1; if (b.turn % c.meat[0] === 0) take('meat', Math.round(c.meat[1] * x)); else take(c.out, Math.round(c.n * x * ([12, 1, 2].includes(month(S)) ? .6 : 1))); } else take(c.out, c.n); } }
    else if (q.k === 'mend') { const k = S.ws && S.ws[q.i] ? 2 : 1, full = k === 2 ? STONE : WALL, h = S.wall && S.wall[q.i]; if (h && h < full) { const m = k === 2 ? 'stone' : 'logs', c = h < full / 2 ? 1 : 0; if (S.stock[m] >= c) { S.stock[m] -= c; S.wall[q.i] = full; if (S.rb) delete S.rb[q.i]; } } }
    else if (q.k === 'gatefix') { const c = keepAt(S); if (c && c.hurt > 0 && S.stock.stone >= 1) { S.stock.stone--; c.hurt -= .02; if (c.hurt <= .001) { delete c.hurt; log(S, '城門を直し終えた。', 'good'); } else p.q = { k: 'gatefix', w: 1 }; } }
    else if (q.k === 'fence' && S.wp && S.wp[q.i] === 2) { if (S.stock.stone >= 1 && !S.occ[q.i]) { S.stock.stone--; delete S.wp[q.i]; delete S.bush[q.i]; if (S.T[q.i] === 4) { S.T[q.i] = 0; if (S.sap) delete S.sap[q.i]; } (S.wall = S.wall || {})[q.i] = STONE; (S.ws = S.ws || {})[q.i] = 1; } }
    else if (q.k === 'fence') { if (S.wp && S.wp[q.i] && S.stock.logs >= 1) { S.stock.logs--; delete S.wp[q.i]; delete S.bush[q.i]; if (S.T[q.i] === 4) { S.T[q.i] = 0; if (S.sap) delete S.sap[q.i]; } (S.wall = S.wall || {})[q.i] = WALL; } }
    else if (q.k === 'plant') { if (S.plant && S.plant[q.i]) { delete S.plant[q.i]; if (S.T[q.i] !== 2 && !S.occ[q.i] && !S.road[q.i]) { S.T[q.i] = 4; (S.sap = S.sap || {})[q.i] = Math.floor(S.t); } } }
    else if (q.k === 'mill') { if (S.stock.grain >= 12) { const n = Math.min(Math.round(12 * lvX(S, p)), Math.floor(S.stock.grain)), g = Math.round(n * 13 / 12); S.stock.grain -= n; haul('flour', g); made(S, 'flour', g); } }
    else if (q.k === 'bake') { if (S.stock.flour >= 12) { const x = lvX(S, p), n = Math.min(Math.round(12 * x), Math.floor(S.stock.flour)), g = Math.round(n * 17 / 12); S.stock.flour -= n; S.stock.fire = Math.max(0, S.stock.fire - Math.round(n / 12 * (x > 3 ? .5 : x > 1 ? .8 : 1) * 10) / 10); haul('bread', g); made(S, 'bread', g); } }
    else if (q.k === 'sow') { const b = S.b.find(b => b.id === q.b); if (b && b.st === 'sow' && ++b.prog >= SOW) grow(S, b, 1); }
    else if (q.k === 'reap') { const b = S.b.find(b => b.id === q.b); if (b && b.st === 'ripe') { const n = Math.round(YIELD * fieldX(b) * b.fert / 100 * b.frac * (S.wx || 1) * (cnt(S, 'church', 1) ? .9 : 1) * (led(S, 'field') ? 1.12 : 1) * (S.phase >= 3 ? S.stock.tools >= 1 ? 1.65 : 1.35 : 1) / REAP); b.prog++; b.got += n; take('grain', n); if (b.prog >= REAP) reaped(S, b); } }
    else if (q.k === 'build') { const b = S.b.find(b => b.id === q.b); if (b && !b.ok) { b.prog += 1; if (b.prog >= workOf(b)) complete(S, b); else p.q = { k: 'build', b: b.id, w: 1 }; } else if (b && b.imp) { if (++b.imp.prog >= LEVELS[b.k][b.imp.lv].work) { b.lv = b.imp.lv; delete b.imp; log(S, `「${LEVELS[b.k][b.lv].n}」ができた。`, 'good'); if (b.k === 'guard') garrison(S); } else p.q = { k: 'build', b: b.id, w: 1 }; } }
  }
  function complete(S, b) {
    b.ok = true; const d = B[b.k];
    if (STAGE[b.k]) { b.lv = (b.lv || 0) + 1; b.prog = 0; for (const k in S.trust) trust(S, k, b.k === 'castle' ? 4 : k === 'faith' ? 6 : 2); log(S, `${d.n}の「${STAGE[b.k][b.lv - 1].n}」ができた。`, 'good'); return; }
    if (b.mv) {   // 移築が済んだ：働いていた人と畑の土は元のまま
      for (const id of b.mv.crew) { const p = S.p.find(p => p.id === id && !p.job); if (p) p.job = b.id; }
      if (b.k === 'field') { newField(S, b); b.fert = b.mv.fert; b.full = b.mv.full; b.rot = b.mv.rot; } delete b.mv; log(S, `${d.n}を移し終えた。`, 'good'); settle(S); if (b.k === 'wood' && S.phase) woodState(S); return;
    }
    if (d.max) for (let i = 0; i < d.def && free(S).length > 5; i++) hire(S, b);
    if (b.k === 'field') newField(S, b);
    if (b.k === 'bridge') {
      S.br = S.br || {}; span(b, i => { S.br[i] = 1; if (S.T[i] !== 1) S.T[i] = 0; for (const o of [S.bush, S.mark, S.plant, S.sap]) if (o) delete o[i]; });
      S.dirty = 1; if (S.phase) woodState(S);
    }
    if (isHome(b)) { if (b.k !== 'house') log(S, `${d.n}が完成した。`, 'good'); settle(S); } else log(S, `${d.n}が完成した。`);
  }
  function settle(S) {
    for (const b of S.b) if (isHome(b) && b.ok && !b.burn) for (let c = S.h.filter(h => h.home === b.id).length; c < capOf(b); c++) {
      const h = S.h.filter(h => !h.home && S.p.some(p => p.hh === h.id)).sort((a, c) => S.p.filter(p => p.hh === c.id).length - S.p.filter(p => p.hh === a.id).length)[0];
      if (h) { h.home = b.id; log(S, `${h.n}の一家が新しい家に入った。`); }
    }
  }

  function step(S, dt) {
    use(S); if (S.over && !S.over.cont || S.ev) return;
    const day = Math.floor(S.t), cid = (domOf(S, 'castle') || {}).id; S.t += dt;
    for (const p of S.p) {
      if (p.path.length) {
        let i = p.path[0], v = (p.a < 12 ? 1.6 : 2.7) * dt / (S.road[i] ? .6 : S.T[i] === 2 ? 1.4 : 1) * (p.q && p.q.k === 'idle' ? .5 : 1) * (cid && (p.job === cid || p.rk === 'k') ? 1.8 : 1);
        while (v > 0 && p.path.length) { i = p.path[0]; const dx = X(i) + .5 - p.x, dy = Y(i) + .5 - p.y, l = Math.hypot(dx, dy); if (l <= v) { p.x += dx; p.y += dy; v -= l; p.path.shift(); } else { p.x += dx / l * v; p.y += dy / l * v; v = 0; } }
      } else if (!p.q) decide(S, p);
      else if (p.q.w > 0) p.q.w -= dt * (.5 + p.hp / 200) * zeal(S, p) * (S.mayor && S.mayor.side === 'craft' && (p.q.k === 'build' || p.q.k === 'make') ? 1.25 : 1);
      else finish(S, p);
    }
    const hunted = new Set(S.p.map(p => p.q && p.q.d));
    for (const d of S.deer) {
      if (hunted.has(d.id)) continue;
      const dx = d.tx - d.x, dy = d.ty - d.y, l = Math.hypot(dx, dy);
      if (l > .1) { d.x += dx / l * Math.min(l, .9 * dt); d.y += dy / l * Math.min(l, .9 * dt); }
      else if ((d.w -= dt) < 0) { d.w = 2 + rnd(S) * 6; const x = Math.floor(d.x + (rnd(S) - .5) * 7), y = Math.floor(d.y + (rnd(S) - .5) * 7); if (reach(S, x, y) && !S.occ[I(x, y)] && Math.hypot(x - CAMP.x, y - CAMP.y) > 6) { d.tx = x + .5; d.ty = y + .5; } }
    }
    if (S.raid) raidStep(S, dt);
    if (Math.floor(S.t) > day) daily(S);
  }

  function daily(S) {
    if (S.lay) layRun(S); if (S.au) { const u = autoUp(S); if (u.b && (LEVELS[u.k] && u.k !== 'block' || u.k === 'tall' ? improve(S, u.b.id) : rebuild(S, u.b.id))) S.au.last = u.k; }
    requests(S);
    const m = month(S), c = cold(S), stored = S.b.some(b => b.k === 'store' && b.ok), well = S.b.some(b => b.k === 'well' && b.ok), t = Math.floor(S.t);
    { const q = larder(S).L; for (const k of FOODS) S.stock[k] *= 1 - q[k].r; } S.ate = S.ate || {}; 
    if (!(S.req || []).some(r => r.k === 'stores')) { const l = larder(S), n = cnt(S, 'store'); if (S.rq) delete S.rq.stores; S.stN = S.phase && n && food(S) > l.room * 1.25 && (n < 8 || nextUp(S, 'store', b => S.phase >= STORE[(b.lv || 0) + 1].ph)) ? l.room + STORE[0].room : 0; }
    // 貯蔵庫がすべていっぱいになったら一度だけ知らせる。1割あくまでは繰り返さない。full 1 まだ見ていない, 2 見た
    { const l = larder(S), n = cnt(S, 'store', 1); if (!n || l.used < l.room * .9) delete S.full; else if (!S.full && l.used >= l.room - 1) { S.full = 1; log(S, `${n > 1 ? `貯蔵庫が${n}棟ともいっぱいになった` : '貯蔵庫がいっぱいになった'}。入りきらない食料は外で傷んでいく。`, 'warn'); } }
    if (S.made) { const f = S.flow = S.flow || {}; for (const k in S.made) { if (f[k] === undefined) f[k] = S.made[k]; f[k] += (S.made[k] - f[k]) * .07; S.made[k] = 0; } }
    let need = S.p.length * eat(S); const want = need;
    // 村になってからは卵とミルクと肉を、市場町になってからは魚も、毎日少しずつ食べる（足りない日は次の行で全部食べる）
    if (S.phase) for (const k of S.phase >= 3 ? ['milk', 'egg', 'meat', 'fish'] : ['milk', 'egg', 'meat']) { const u = Math.min(want * TABLE, S.stock[k] || 0); S.stock[k] -= u; need -= u; if (u > .5) S.ate[k] = t; }
    for (const k of S.phase >= 3 ? ['berry', 'bread', 'grain', 'flour', 'fish', 'milk', 'egg', 'meat'] : S.phase ? ['berry', 'fish', 'bread', 'grain', 'flour', 'milk', 'egg', 'meat'] : FOODS) { const u = Math.min(need, S.stock[k] || 0); S.stock[k] -= u; need -= u; if (u > .5) S.ate[k] = t; }
    const hunger = want ? need / want : 0;
    const warm = {};
    if (c) for (const h of S.h) { const u = heatOf(S) * c * (h.home ? S.phase >= 4 && inStone(S, h) ? .5 : 1 : 1.3); if (S.stock.fire >= u) { S.stock.fire -= u; warm[h.id] = 1; } }
    if (m >= 5 && m <= 9) for (const i in S.bush) S.bush[i] = Math.min(24, S.bush[i] + (m === 5 ? .2 : .32));
    if (m === 12) for (const i in S.bush) S.bush[i] = 0;
    if (m >= 4 && m <= 9 && S.deer.length > 1 && S.deer.length < 30 && rnd(S) < S.deer.length * .007) spawnDeer(S);
    if (t % 5 === 0) rangeWarn(S);
    const dead = [], wd = new Map(), hz = new Map();   // 家ごとの、井戸と施療院の届き具合
    if (S.phase && m >= 6 && m <= 9) for (const h of S.h) { const b = h.home && S.b.find(b => b.id === h.home); if (!b) continue; wd.set(h.id, !well || !!serve(S, 'well', b)); if (S.phase >= 4) hz.set(h.id, serve(S, 'hosp', b)); }
    for (const p of S.p) {
      const h = S.h.find(h => h.id === p.hh), vul = p.a < 6 || p.a > 55 ? 1.4 : 1; let bad = 0, why = '';
      if (hunger > .02) { bad += hunger * 1.7; why = '飢え'; }
      const cd = c * (h.home ? warm[h.id] ? 0 : .5 : warm[h.id] ? .55 : 1.3);
      if (cd) { if (cd > bad) why = '寒さ'; bad += cd; }
      if (p.sick) { p.sick--; bad += 2; why = '赤痢'; }
      else if (m >= 6 && m <= 9 && rnd(S) < (well ? wd.get(p.hh) === false ? .001 : .0001 : .0013) * D_(S).ill * (S.phase >= 4 ? (hz.get(p.hh) ? .4 : 1) * (led(S, 'faith') ? .5 : 1) : 1) * (1 - .4 * care(S))) { p.sick = hz.get(p.hh) ? HOSP[hz.get(p.hh).lv || 0].day : 15; if (!p.carry) drop(p); if (!S.done.ill) { S.done.ill = 1; log(S, `${p.n}が赤痢で倒れた。${well ? '' : '川の水が原因らしい。井戸が要る。'}`, 'bad'); } }
      if (p.hp <= 0) why = '襲撃の傷';
      else p.hp = bad ? p.hp - bad * vul * D_(S).hurt : Math.min(100, p.hp + .7);
      if (p.hp <= 0) dead.push([p, why]);
    }
    for (const [p, why] of dead) { bury(S, p); S.p = S.p.filter(q => q !== p); S.stat.dead++; S.stat.causes[why] = (S.stat.causes[why] || 0) + 1; log(S, `${p.n}（${p.a}歳）が${why}で亡くなった。`, 'bad'); }
    if (dead.length) {
      S.h = S.h.filter(h => S.p.some(p => p.hh === h.id));
      for (const h of S.h) { const ps = S.p.filter(p => p.hh === h.id); if (!ps.some(p => p.n === h.n)) h.n = ps.sort((a, b) => b.a - a.a)[0].n; }
      settle(S);
    }
    if (hunger < .02 && S.p.length < (S.phase === 5 ? POP_MAX : 1000)) for (const h of S.h) if (h.home && rnd(S) < (S.phase ? .0014 : .0008)) { const w = S.p.find(p => p.hh === h.id && p.s === 'f' && p.a >= 18 && p.a <= 40); if (w) { const s = rnd(S) < .5 ? 'm' : 'f', kin = S.p.filter(p => p.hh === h.id).map(p => p.n), q = person(S, h.id, pick(S, (s === 'm' ? MEN : WOMEN).filter(n => !kin.includes(n))), s, 0); q.x = w.x; q.y = w.y; S.stat.born++; log(S, `${h.n}の家に${q.n}が生まれた。`, 'good'); } }
    if (hunger > .02 && S.done.hung !== m) { S.done.hung = m; log(S, '食料が尽きた。皆が飢えている。', 'bad'); }
    raidDay(S, m);
    for (const i in S.sap || {}) if (t - S.sap[i] > 240) { delete S.sap[i]; if (S.T[i] === 4) { S.T[i] = 2; S.dirty = 1; } }
    if (S.phase) village(S, dead);
    if (t === 150) log(S, '葉が色づきはじめた。木の実が実るのは9月まで。', 'warn');
    if (t === 180) log(S, 'あとひと月で寒さが来る。薪と家は足りているか。', 'warn');
    if (t === COLD_START) log(S, '初霜が降りた。薪の消費が始まる。', 'warn');
    if (t === 240) log(S, '雪が森をおおった。', 'warn');
    if (!S.phase) for (const e of EVENTS) if (t >= e.t && t < e.t + 30 && !S.done[e.id] && (!e.if || e.if(S))) { S.done[e.id] = 1; S.ev = e.id; break; }
    if ((!S.over || S.over.cont) && !S.p.some(adult)) S.over = { win: false };
    else if (!S.over && !S.phase && t >= YEAR) S.over = { win: true };
  }

  const EVENTS = [
    { id: 'elder', t: 62, title: '森の先住者', text: 'ブジェジナ村の長老が訪ねてきた。「この森は、祖父の代から我らも使ってきた。黙って切り倒されては困る」。',
      opts: [
        { s: '丸太20本を贈り、森の使い方を取り決める', eff: '木の実の採れ高が増える。村との関係が良くなる', need: { logs: 20 }, f: S => { S.rel = 1; S.tip = 1; log(S, 'ブジェジナ村と森の取り決めを結んだ。採集のこつも教わった。', 'good'); } },
        { s: '公の許可状を見せて、引き取ってもらう', eff: '費用はかからない。この先の助けは望めない', f: S => { S.rel = -1; log(S, '長老は黙って帰っていった。'); } }] },
    { id: 'trader', t: 160, title: '旅の商人', text: '塩漬け肉を積んだ荷車が通りかかった。ヴロツワフへ向かう途中で、荷車を直す材木を探している。',
      opts: [
        { s: '丸太30本と塩漬け肉160を交換する', eff: '丸太 −30、肉 +160', need: { logs: 30 }, f: S => { S.stock.meat += 160; log(S, '商人から塩漬け肉を手に入れた。', 'good'); } },
        { s: '見送る', eff: '丸太を冬支度に残す', f: S => log(S, '商人は東へ去った。') }] },
    { id: 'late', t: 200, title: '遅れてきた家族', text: '冬を前に、別の村を追われた一家がたどり着いた。「働きます。どうか置いてください」。',
      opts: [
        { s: '迎え入れる', eff: '働き手が増える。家と食料もその分必要になる', f: S => { const n = S.p.length, h = household(S, 2, 0, MEN[14 + Math.floor(rnd(S) * 6)]); S.stat.joined += S.p.length - n; log(S, `${h.n}の一家を迎え入れた。`, 'good'); settle(S); } },
        { s: '穀物30を持たせて送り出す', eff: '穀物 −30', need: { grain: 30 }, f: S => log(S, '一家は南の村へ向かった。') },
        { s: '断る', eff: '備えは減らない', f: S => log(S, '一家は雪雲の下を去っていった。') }] },
    { id: 'aid', t: 285, if: S => S.rel > 0 && food(S) < S.p.length * eat(S) * 60, title: '雪の中の足跡', text: 'ブジェジナ村の人々が、そりを引いて現れた。「取り決めを守った者を、飢えさせはしない」。',
      opts: [{ s: '感謝して受け取る', eff: '穀物 +200', f: S => { S.stock.grain += 200; log(S, 'ブジェジナ村から穀物が届いた。', 'good'); } }] },
  ];
  const val = (x, S) => typeof x === 'function' ? x(S) : x;
  const event = S => { const e = EVENTS.concat(COUNCIL).find(e => e.id === S.ev); return e && { ...e, title: val(e.title, S), text: val(e.text, S), who: val(e.who, S), opts: val(e.opts, S) }; };
  const afford = (S, o) => (!o.ok || o.ok(S)) && Object.entries(o.need || {}).every(([k, n]) => S.stock[k] >= n);
  function choose(S, k) { const e = event(S), o = e && e.opts[k]; if (!o || !afford(S, o)) return; for (const [r, n] of Object.entries(o.need || {})) S.stock[r] -= n; S.ev = null; o.f(S); }

  // 住人の要望。上にあるものほど先に出る
  const cnt = (S, k, ok) => S.b.filter(b => (b.k === k || k === 'house' && (b.k === 'town' || b.k === 'stoneh' || b.k === 'block') || k === 'church' && b.k === 'minster') && (!ok || b.ok || k === 'church' && b.k === 'minster')).length;
  const bld = (k, n = 1) => ({ goal: S => [Math.min(n, cnt(S, k, 1)), n], way: S => cnt(S, k) >= n, act: ['tool', k, `${B[k].n}を建てる`] });
  const JOBS = ['tab', 'jobs', '仕事を割り当てる'];
  // 都市では、新しい家の空き地より先に、いまある家を大きくする
  const homeAct = S => { if (S.phase === 5) { for (const k of ['block', 'stoneh', 'town']) if (S.b.some(b => b.k === B[k].up && b.ok && !b.burn)) return ['up', k, `${B[B[k].up].n}を${B[k].n}にする`]; const u = upAct(S, 'block'); if (u) return u; } return ['tool', 'house', '家を建てる']; };
  // 要望を断る。言い出した人の仲間の信頼が下がり、1年は同じ要望が出ない
  const refuseCost = (S, k) => { const r = (S.req || []).find(r => r.k === k), p = r && S.p.find(p => p.id === r.p); return S.trust && p ? { p, t: REQ[k].t, side: sideOf(S, p), n: Math.round((urg(S, k) ? 8 : 5) * D_(S).loss) } : null; };
  function refuse(S, k) {
    const c = refuseCost(S, k); if (!c) return false; trust(S, c.side, urg(S, k) ? -8 : -5); (S.rn = S.rn || {})[k] = Math.floor(S.t) + YEAR; S.req = S.req.filter(r => r.k !== k); delete S.rq[k];
    log(S, `${c.p.n}の要望「${c.t}」を断った。${SIDES[c.side]}の信頼が下がった。`, 'warn'); requests(S); return true;
  }
  const kidIn = (S, p, m) => S.p.some(c => c.hh === p.hh && c.a < m);
  const REQ = {
    wood: { ...bld('wood'), gone: S => S.phase && (S.wd === 'bridge' || S.wd === 'plant'), t: '木こり小屋がほしい', say: '斧は研いである。森の近くに小屋さえあれば、丸太はいくらでも運んでくる', if: () => true, who: (S, p) => p.s === 'm' && p.a > 20, ty: 'よし、明日から森へ入る' },
    water: { ...bld('well'), t: '井戸を掘ってほしい', say: '川の水を飲んで倒れた者がいる。清い水がなければ、次はうちの子かもしれない', if: S => S.p.some(p => p.sick), who: (S, p) => p.s === 'f' && kidIn(S, p, 12), ty: 'この水なら、安心して飲ませられる' },
    gather: { ...bld('gather'), t: '採集小屋がほしい', say: '森の縁に赤い実の茂みを見つけたよ。5月になれば実る。籠を置く小屋がほしいね', if: S => cnt(S, 'wood'), who: (S, p) => p.s === 'f' && p.a > 16, ty: '籠いっぱい摘んでくるよ' },
    fish: { ...bld('fish'), t: '漁師小屋がほしい', say: 'この川には魚が多い。岸に小屋があれば、冬でも少しは獲れる', if: S => cnt(S, 'wood'), who: (S, p) => p.a > 30, ty: '今夜は魚の汁物だ' },
    house: { ...bld('house', 3), t: '家を3軒建ててほしい', say: '天幕では子どもが夜中に震えている。小さい子のいる家から、屋根の下に入れてほしい', if: S => cnt(S, 'gather') && cnt(S, 'fish'), who: (S, p) => p.s === 'f' && kidIn(S, p, 7), ty: '久しぶりに、子どもがよく眠った' },
    well: { ...bld('well'), t: '井戸を掘ってほしい', say: '夏の川の水は腹をこわす。前の村でも、それで何人も亡くした', if: S => S.t > 25 && cnt(S, 'house') >= 3, who: (S, p) => p.a > 50, ty: 'これで夏を越せるだろう' },
    split: { ...bld('split'), t: '薪割り場がほしい', say: '丸太のままでは火にくべられない。割って乾かすには、秋までかかる', if: S => cnt(S, 'house') >= 3, who: (S, p) => p.s === 'm' && p.a > 16, ty: '割って割って、積み上げるぞ' },
    hunt: { ...bld('hunt'), t: '狩人小屋がほしい', say: '森で鹿の足跡を見た。弓なら少し使える', if: S => cnt(S, 'split'), who: (S, p) => p.s === 'm' && p.a > 16 && p.a < 40, ty: '獲りすぎないように気をつけるよ' },
    idle: { goal: S => [Math.min(JOB_N, S.p.filter(p => p.job).length), JOB_N], act: JOBS, t: '仕事を任せてほしい', say: '手の空いた者が大勢いる。森でも川でも、行けと言われれば行く', if: S => !S.phase && S.t > 40 && free(S).length > 12 && S.p.filter(p => p.job).length < JOB_N && S.b.reduce((a, b) => a + (b.ok && B[b.k].max || 0), 0) >= JOB_N, who: (S, p) => !p.job && p.a > 13, ty: '働けるのはありがたい' },
    homes: { goal: S => [S.h.filter(h => h.home).length, S.h.length], way: S => homeCap(S) >= S.h.length, act: S => homeAct(S), t: '全員に家がほしい', say: '雪が来る前に、どの家族も屋根の下に入れてほしい。天幕で冬は越せない', if: S => cnt(S, 'split') && cnt(S, 'house') >= 3, who: (S, p) => !S.h.find(h => h.id === p.hh).home, ty: 'これで皆、同じ冬を迎えられる' },
    store: { ...bld('store'), t: '貯蔵庫がほしい', say: '集めた肉や魚が、端から傷んでいく。風の通る高床の蔵があれば長くもつ', if: S => S.t > 90 && cnt(S, 'house') >= 8, who: (S, p) => p.s === 'f' && p.a > 25, ty: '棚がいっぱいになるのが楽しみだ' },
    fuel: { goal: S => { const w = winter(S); return [Math.floor(w.fire), Math.ceil(w.fireNeed)]; }, act: JOBS, t: '薪を冬の分までためてほしい', say: '夜の寒さが変わってきた。木こりと薪割りを増やして、春までの薪を積んでほしい', if: S => S.t % YEAR > 110 && cnt(S, 'split', 1), who: (S, p) => p.a > 45, ty: 'この山を見ると、冬が怖くなくなる' },
    eat: { goal: S => { const w = winter(S); return [Math.floor(w.food), Math.ceil(w.foodNeed)]; }, act: JOBS, t: '食料を冬の分までためてほしい', say: '冬は長い。人を回して、春までの分を蓄えてほしい', if: S => S.t % YEAR > 110, who: (S, p) => p.s === 'f' && kidIn(S, p, 12), ty: '子どもたちに、ひもじい思いをさせずに済む' },
    church: { ...bld('church'), ph: 2, t: '教会を建ててほしい', say: '子の洗礼も、死者の弔いも、隣の村まで歩いている。木造でいい、祈る場所がほしい', if: S => S.done.c_first && !(S.prom || []).some(q => q.k === 'church'), who: (S, p) => sideOf(S, p) === 'faith', ty: '鐘の音が、ようやくこの村にも響く' },
    fields: { goal: S => [fieldPow(S), fieldNeed(S)], way: S => fieldPow(S, 1) >= fieldNeed(S), act: S => nextUp(S, 'field', b => !fieldLack(S, b)) ? ['fup', '', '畑を一段よくする'] : S.phase === 5 && (S.vil || 0) < vilMax(S) ? ['vill', '', '周辺の村と結ぶ'] : ['tool', 'field', '畑を開く'], ph: 2, t: '麦の実りを増やしてほしい', say: '口が増えれば麦も要る。畑を開くか、今ある畑をよくしてほしい。三つに分けて、一つは休ませながら使うものだ', if: S => S.done.c_first, who: (S, p) => sideOf(S, p) === 'field', ty: 'いい土だ。きっとよく実る' },
    hen: { ...bld('hen'), ph: 2, t: '鶏を飼わせてほしい', say: '森の鹿も減って、このところ粥ばかりだ。鶏がいれば、毎朝卵が食べられる', if: S => cnt(S, 'field', 1) >= 3, who: (S, p) => p.s === 'f' && p.a > 14, ty: '今朝は六つも産んだよ' },
    cow: { ...bld('cow'), ph: 2, t: '牛を飼わせてほしい', say: '牛がいればミルクも肉も取れる。犂を引かせれば、同じ畑から麦が半分よけいに取れる', if: S => cnt(S, 'hen', 1) && cnt(S, 'mill'), who: (S, p) => sideOf(S, p) === 'field', ty: 'おとなしい、いい牛だ。よく乳を出す' },
    hens: { goal: S => [powOf(S, 'hen'), needOf(S, 'hen')], way: S => powOf(S, 'hen', 1) >= needOf(S, 'hen'), act: S => upAct(S, 'hen') || ['tool', 'hen', '鶏小屋を建てる'], ph: 3, t: '鶏小屋を増やしてほしい', say: '人が増えて、卵が皆に行き渡らない。もう一軒あれば、市にも出せる', if: S => S.p.length > 200 && cnt(S, 'hen', 1), who: (S, p) => p.s === 'f' && p.a > 14, ty: '朝がにぎやかになったよ' },
    cows: { goal: S => [powOf(S, 'cow'), needOf(S, 'cow')], way: S => powOf(S, 'cow', 1) >= needOf(S, 'cow'), act: S => upAct(S, 'cow') || ['tool', 'cow', '牛小屋を建てる'], ph: 3, t: '牛小屋を増やしてほしい', say: '肉もミルクも、ひと月に何度も口に入らない。牛をもう少し増やせないか', if: S => S.p.length > 280 && cnt(S, 'cow', 1), who: (S, p) => sideOf(S, p) === 'field', ty: '子牛も生まれた。来年が楽しみだ' },
    stores: { goal: S => [roomOf(S), S.stN || 0], way: S => roomOf(S, 1) >= S.stN, act: S => { const b = nextUp(S, 'store', b => !fieldLack(S, b)); return b ? ['sup', b.id, '貯蔵庫を大きくする'] : ['tool', 'store', '貯蔵庫を建てる']; }, ph: 2, t: '食料の蔵を広げてほしい', say: '蔵に入りきらない食べ物が、外で傷んでいく。今ある蔵を大きくするか、もう一棟建ててほしい', if: S => S.stN > 0, who: (S, p) => p.s === 'f' && p.a > 25, ty: 'これで、傷んだ物を捨てずに済む' },
    mill: { ...bld('mill'), ph: 2, t: '水車小屋がほしい', say: '石臼を手で回すのは一日仕事だ。川に水車をかければ、村じゅうの粉がひける', if: S => cnt(S, 'field', 1) >= 3, who: (S, p) => sideOf(S, p) === 'craft', ty: '水車が回る音は、いいものだな' },
    bake: { ...bld('bake'), ph: 2, t: 'パン焼き窯がほしい', say: '粥ばかりでは力が出ない。粉があるなら、パンを焼かせてほしい', if: S => cnt(S, 'mill'), who: (S, p) => p.s === 'f' && p.a > 20, ty: '焼きたてを、いちばんに持っていくよ' },
    guard: { ...bld('guard'), urgent: 1, t: '番小屋を建ててほしい', say: '森に見慣れない足跡があった。鍬しか持たない者ばかりでは、蔵を守れない', if: S => S.raidAt || S.raid, who: (S, p) => p.s === 'm' && p.a > 20 && p.a < 50, ty: '槍を磨いておく。夜も見回ろう' },
    tower: { ...bld('tower'), t: '見張り台がほしい', say: '高い所から見張れば、弓で先に追い払える', if: S => D_(S).raid === 2 && cnt(S, 'guard'), who: (S, p) => p.a > 16 && p.a < 40, ty: 'ここからなら、森の縁まで見える' },
    bloom: { goal: S => [beauty(S), 35], act: ['tool', 'flower', '花壇をつくる'], t: '村に花がほしい', say: '家は建ったけれど、泥と切り株ばかり。窓を開けたとき、花が見えたらいいのに', if: S => !D_(S).raid && cnt(S, 'house', 1) >= 5, who: (S, p) => p.s === 'f' && p.a > 12, ty: '朝が楽しみになった' },
    view: { goal: S => [beauty(S), 60], act: S => S.phase ? lacking(S) : ['tool', 'linden', '菩提樹を植える'], t: '美しい村にしてほしい', say: '木陰と道と祈りの柱。故郷の村には、足を止めたくなる場所があった', if: S => !D_(S).raid && S.rq.bloom === 2, who: (S, p) => p.a > 45, ty: 'ここが故郷だと、もう言える' },
    market: { ...bld('market'), ph: 3, urgent: 1, t: '市場広場をつくってほしい', say: '特権の羊皮紙だけでは、荷車は止まらない。店を並べる広場と、人の集まる場所が要る', if: () => true, who: (S, p) => sideOf(S, p) === 'trade', ty: '次の市の日が待ち遠しい' },
    sell: { goal: S => [Object.values(S.trade || {}).some(r => r.m === 'sell') ? 1 : 0, 1], act: ['tab', 'mart', '売る物を決める'], ph: 3, t: '余った物を市で売ってほしい', say: '丸太が山になって腐りかけている。よその町なら、銀貨を出してでも欲しがるのに', if: S => cnt(S, 'market', 1), who: (S, p) => sideOf(S, p) === 'trade', ty: '荷車がいっぱいになって帰っていったよ' },
    fold: { ...bld('fold'), ph: 3, t: '羊を飼わせてほしい', say: '切り株だらけの草地も、羊なら喜んで食べる。羊毛は銀貨になる', if: S => cnt(S, 'market', 1), who: (S, p) => sideOf(S, p) === 'field', ty: 'いい毛並みの羊が来た' },
    weave: { ...bld('weave'), ph: 3, t: '織物小屋がほしい', say: '羊毛のまま売るのは惜しい。織って売れば、値は何倍にもなる', if: S => cnt(S, 'fold'), who: (S, p) => p.s === 'f' && p.a > 16, ty: '最初の一反は、教会に納めようか' },
    town: { goal: S => [cnt(S, 'town', 1), 3], way: S => S.b.filter(b => b.k === 'town').length >= 3, act: ['up', '', '家を町家に建て替える'], ph: 3, t: '町家を建ててほしい', say: '市の客は、丸太小屋の並ぶ所を町とは呼ばない。通りに面した、二階のある家がほしい', if: S => cnt(S, 'market', 1) && S.money >= 20, who: (S, p) => sideOf(S, p) === 'trade', ty: '二階の窓から、市がよく見える' },
    brew: { ...bld('brew'), ph: 3, t: '醸造所がほしい', say: '市の日に喉を潤すものが井戸水だけでは、客も長居しない', if: S => cnt(S, 'market', 1), who: (S, p) => sideOf(S, p) === 'craft', ty: '最初の樽は、皆に一杯ずつだ' },
    smith: { ...bld('smith'), ph: 3, t: '鍛冶屋がほしい', say: '斧も鎌も、欠けたまま使っている。炉さえあれば、鉄は市で買える', if: S => cnt(S, 'weave', 1), who: (S, p) => sideOf(S, p) === 'craft', ty: '槌の音で朝が始まる' },
    iron: { goal: S => [(S.trade || {}).iron && S.trade.iron.m === 'buy' ? 1 : 0, 1], act: ['tab', 'mart', '鉄を買う'], ph: 3, t: '市で鉄を買ってほしい', say: '炉はできたが、打つ鉄がない。市の欄で「鉄を買う」と決めてくれ', if: S => cnt(S, 'smith', 1), who: (S, p) => sideOf(S, p) === 'craft', ty: 'よし、火を入れよう' },
    wells: { goal: S => [covered(S), 80], act: ['tool', 'well', '井戸を掘る'], ph: 3, t: '火事に備えて井戸を増やしてほしい', say: '家が込み合ってきた。火が出れば、水の遠い家から焼ける。どの家からも近い所に井戸がほしい', if: S => D_(S).rent && S.t - S.v3 > 40, who: (S, p) => p.a > 40, ty: '桶の列をつくる稽古もしておこう' },
    quarry: { ...bld('quarry'), ph: 4, urgent: 1, t: '石切り場を開いてほしい', say: '丸太の町は、火の粉ひとつで灰になる。川上に良い砂岩が出ている。切り出せば、百年もつ町になる', if: () => true, who: (S, p) => sideOf(S, p) === 'craft', ty: '槌と楔の音は、いいものだ' },
    hall: { ...bld('hall'), ph: 4, urgent: 1, t: '市庁舎を建ててほしい', say: 'みずから裁くと言っても、裁く場所がない。広場に、鐘と議場のある建物がほしい', if: S => cnt(S, 'quarry', 1), who: (S, p) => p.a > 35, ty: '鐘が鳴れば、皆が集まる' },
    stoneh: { goal: S => [cnt(S, 'stoneh', 1), 8], way: S => S.b.filter(b => b.k === 'stoneh').length >= 8, act: ['up', 'stoneh', '町家を石の家に建て替える'], ph: 4, t: '石の家を増やしてほしい', say: 'うちは三家族でも住めるだけの広さがいる。石で建てれば、火も冬の風も怖くない', if: S => cnt(S, 'hall') && cnt(S, 'town', 1), who: (S, p) => sideOf(S, p) === 'trade', ty: '壁の厚みを見てくれ。孫の孫まで住めるぞ' },
    minster: { goal: S => [S.b.some(b => b.k === 'minster' && b.ok) ? 1 : 0, 1], way: S => S.b.some(b => b.k === 'minster'), act: ['up', 'minster', '教会を石で建て直す'], ph: 4, t: '教会を石で建て直してほしい', say: '木の教会は、もう全員が入りきらない。冬至のミサを、雪の中で聞く者がいる', if: S => cnt(S, 'hall', 1) && S.b.some(b => b.k === 'church' && b.ok), who: (S, p) => sideOf(S, p) === 'faith', ty: '色ガラスの光が、床まで届いている' },
    hosp: { ...bld('hosp'), ph: 4, t: '施療院がほしい', say: '旅の者も、身寄りのない年寄りも、病めば道ばたに横たわる。引き取る場所がほしい', if: S => cnt(S, 'hall', 1), who: (S, p) => p.s === 'f' && p.a > 25, ty: '寝台は十二。どうか、いつも空いていますように' },
    muster: { goal: S => [mightOf(S), D_(S).raid === 2 ? 16 : 12], act: S => moreGuard(S), ph: 4, urgent: 1, t: '民兵を増やしてほしい', say: '東から来た商人が、口をそろえて言う。騎馬の軍勢が、町という町を焼いていると', if: S => D_(S).rent && S.mg && !S.mg.done && S.t > S.mg.t - 400, who: (S, p) => p.s === 'm' && p.a > 20 && p.a < 50, ty: '夜の見張りも、交代で立てるようになった' },
    towers: { goal: S => [cnt(S, 'tower', 1), 4], way: S => cnt(S, 'tower') >= 4, act: ['tool', 'tower', '見張り台を建てる'], ph: 4, t: '見張り台を4つにしてほしい', say: '騎馬は速い。どの方角から来ても、弓の届く所に見張りがほしい', if: S => D_(S).rent && S.mg && !S.mg.done && cnt(S, 'hall', 1), who: (S, p) => p.a > 16 && p.a < 40, ty: '四方が見える。もう、不意は打たれない' },
    buylogs: { goal: S => [(S.trade.logs || {}).m === 'buy' || S.stock.logs >= 90 ? 1 : 0, 1], act: ['tab', 'mart', '丸太を買う'], ph: 4, urgent: 1, t: '市で丸太を買ってほしい', say: '森が細って、薪も梁も足りない。川上の筏師なら、市でいくらでも売ってくれる', if: S => S.stock.logs < 15 && S.money > 60 && cnt(S, 'market', 1), who: (S, p) => sideOf(S, p) === 'trade', ty: '筏が着いた。これで冬の薪も割れる' },
    ring: { goal: S => [Math.min(60, Object.keys(S.ws || {}).length), 60], way: S => Object.keys(S.ws || {}).length + Object.values(S.wp || {}).filter(v => v === 2).length >= 60, act: ['tool', 'swall', '市壁の線を引く'], ph: 4, t: '石の市壁を築いてほしい', say: '木柵では、火矢を止められない。石の壁なら、門を閉じて持ちこたえられる', if: S => D_(S).rent && S.mg && !S.mg.done && cnt(S, 'hall', 1), who: (S, p) => p.a > 30, ty: '壁の上から、麦畑の向こうまで見えた' },
    dom: { goal: S => [(domOf(S) || {}).lv || 0, 4], way: S => { const b = domOf(S); return !!b && !b.ok; }, act: S => domOf(S) ? ['dom', '', `「${(domCost(S) || {}).n}」に取りかかる`] : ['tool', 'dom', '大聖堂の場所を決める'], ph: 5, urgent: 1, t: '大聖堂を建ててほしい', say: '司教座の町にふさわしい聖堂を。わたしの代で終わらなくてもいい、礎石だけでもこの目で見たい', if: () => true, who: (S, p) => sideOf(S, p) === 'faith' && p.a > 40, ty: '尖塔の先が、雲に触れている。……間に合ったよ' },
    castle: { goal: S => [(domOf(S, 'castle') || {}).lv || 0, 4], way: S => { const b = domOf(S, 'castle'); return !!b && !b.ok; }, act: S => domOf(S, 'castle') ? ['dom', 'castle', `「${domCost(S, 'castle').n}」に取りかかる`] : ['tool', 'castle', '城の場所を決める'], ph: 5, urgent: 1, t: '城を築いてほしい', say: '千五百もの人が暮らす町だ。いざという時に皆で立てこもれる城が要る。塔に旗が揚がれば、遠くの町も一目置く', if: S => S.p.length >= CASTLE_POP, who: (S, p) => p.s === 'm' && p.a > 30, ty: 'あの塔から見ると、畑の端まで、みんなわしらの町だ' },
    vill: { goal: S => [fieldPow(S), fieldNeed(S)], act: ['vill', '', '周辺の村と結ぶ'], ph: 5, urgent: 1, t: '周辺の村から麦を入れてほしい', say: '壁の中の口を、壁の中の畑だけで養うのはもう無理だ。まわりの村と結べば、秋ごとに麦が届く', if: S => (S.vil || 0) < vilMax(S) && cnt(S, 'field', 1) < fieldNeed(S), who: (S, p) => sideOf(S, p) === 'field', ty: '麦を積んだ荷車が、門の外まで並んでいる' },
    block: { goal: S => [S.b.filter(b => b.k === 'block' && b.ok).length, 8], way: S => S.b.filter(b => b.k === 'block').length >= 8, act: ['up', 'block', '石の家を三階建てにする'], ph: 5, t: '三階建ての家を増やしてほしい', say: '壁の内側には、もう空き地が少ない。横に広げられないなら、上へ積むしかないだろう', if: S => S.b.some(b => b.k === 'stoneh' && b.ok), who: (S, p) => sideOf(S, p) === 'craft', ty: '三階の窓から、川向こうまで見えるぞ' },
    kontor: { ...bld('kontor'), ph: 5, t: '商館を建ててほしい', say: '市で客を待つだけの商いは終わりだ。こちらから荷を組んで、遠い町まで売りに行きたい', if: S => cnt(S, 'market', 1), who: (S, p) => sideOf(S, p) === 'trade', ty: '帳場に、海の向こうの銀貨が並ぶ日も近い' },
    trip: { goal: S => [S.trips || 0, 3], way: S => !!S.trip || !!S.pack, act: ['tab', 'mart', '隊商を送り出す'], ph: 5, t: '遠い町へ隊商を送ってほしい', say: '布もビールも、ここではもう珍しくない。遠くへ運べば、値は三倍になる', if: S => cnt(S, 'kontor', 1), who: (S, p) => sideOf(S, p) === 'trade', ty: 'リューベックの商人が、この町の名を知っていた' },
    looms: { ...bld('weave', 2), ph: 5, t: '織り場をもうひとつ建ててほしい', say: '町の者が着る分だけで、布はみな消えてしまう。遠くへ売る布を織る場所がいる', if: S => cnt(S, 'weave', 1) && cnt(S, 'kontor', 1), who: (S, p) => p.s === 'f' && p.a > 16, ty: '朝から晩まで、杼の音が二つ重なって聞こえる' },
    folds: { ...bld('fold', 2), ph: 5, t: '羊小屋を増やしてほしい', say: '織り場は二つでも、羊の毛は一軒分だ。織り手が手を余らせている', if: S => cnt(S, 'weave', 1) >= 2, who: (S, p) => sideOf(S, p) === 'field', ty: '春には、毛刈りの手が足りなくなりそうだ' },
    ring5: { goal: S => [inwall(S), 70], act: ['tool', 'swall', '市壁の線を引く'], ph: 5, t: '市壁で町を囲みきってほしい', say: '壁の外で暮らす家が増えた。夜、門が閉まる音を外で聞くのは心細いものだ', if: S => D_(S).rent && cnt(S, 'hall', 1), who: (S, p) => p.s === 'f' && p.a > 25, ty: 'ようやく、鐘の音の内側で眠れます' },
    guard5: { goal: S => [mightOf(S) + knights(S).length * 2 + bows(S).length, Math.max(D_(S).raid === 2 ? 28 : 20, Math.round(siegeN(S) * .82))], act: S => moreGuard(S), ph: 5, urgent: 1, t: '公の軍に備えてほしい', say: '司教さまをさらった公が、次はこの町の銀を狙っているそうだ。門番だけでは足りない', if: S => S.pk && S.pk.st === 1 && S.pk.at, who: (S, p) => p.s === 'm' && p.a > 20 && p.a < 50, ty: '槍の数がそろった。もう門は揺るがない' },
    lovely: { goal: S => [beauty(S), 60], act: S => lacking(S), ph: 3, urgent: 1, t: '町になっても美しくあってほしい', say: '家が増えて、花も木陰もない通りができた。市に来た人が、足を止めたくなる町にしたい', if: S => !D_(S).raid && S.t - S.v3 > 20, who: (S, p) => p.s === 'f' && p.a > 12, ty: '旅の人が、この町の絵を描いていったよ' },
    parks: { goal: S => [S.b.some(b => KIN.park.includes(b.k) && b.ok) ? 1 : 0, 1], way: S => S.b.some(b => KIN.park.includes(b.k)), act: ['tool', 'park', '小公園をつくる'], ph: 3, t: '公園がほしい', say: '子どもらが荷車の間で遊んでいる。木陰と腰かけのある広場があれば、年寄りも外へ出られるのに', if: S => S.p.length > 150 && cnt(S, 'market', 1), who: (S, p) => p.a > 45 || p.s === 'f', ty: '夕方になると、皆があそこに集まるんだ' },
    plays: { goal: S => [S.b.some(b => KIN.play.includes(b.k) && b.ok) ? 1 : 0, 1], way: S => S.b.some(b => KIN.play.includes(b.k)), act: ['tool', 'play', '小劇場を建てる'], ph: 4, t: '芝居を見られる所がほしい', say: '旅芸人が来ても、広場の隅で荷車に乗って演じるしかない。舞台があれば、また来てくれる', if: S => cnt(S, 'hall', 1), who: (S, p) => p.a > 14 && p.a < 40, ty: '笑いすぎて、腹が痛いよ' },
    libs: { goal: S => [S.b.some(b => KIN.lib.includes(b.k) && b.ok) ? 1 : 0, 1], way: S => S.b.some(b => KIN.lib.includes(b.k)), act: ['tool', 'lib', '図書館を建てる'], ph: 5, t: '図書館を建ててほしい', say: '帳簿を読める者が足りない。本を集めて読み書きを教える場所があれば、うちの子も通わせたい', if: S => S.p.length > 450, who: (S, p) => sideOf(S, p) === 'trade', ty: 'うちの子が、自分の名前を書いたんだ' },
    graves: { goal: S => [S.unb ? 0 : 1, 1], way: S => S.b.some(b => !b.ok && ['church', 'minster'].includes(b.k)), act: S => S.phase >= 4 && S.b.some(b => b.k === 'church' && b.ok) ? ['up', 'minster', '教会を石で建て直す'] : ['tool', 'church', '教会をもう1つ建てる'], ph: 2, urgent: 1, t: '墓地を広げてほしい', say: '教会の庭は、もう墓でいっぱいだ。父を葬る場所がない', if: S => S.unb > 0, who: (S, p) => p.a > 30, ty: 'これで、静かに眠らせてやれる' },
    woods: { goal: S => [S.b.some(b => b.k === 'wood' && (b.lv || b.imp)) ? 1 : 0, 1], act: S => upAct(S, 'wood') || ['wup', 0, '木こり小屋を大きくする'], ph: 3, urgent: 1, t: '森を育てながら切りたい', say: '切るばかりでは、森はいつか尽きる。木こり小屋を大きくしてくれれば、遠くまで通って、切った跡に若木を植える', if: S => S.stock.logs < 60 && S.b.some(b => b.k === 'wood' && b.ok), who: (S, p) => p.s === 'm' && p.a > 16, ty: '孫の代まで切れる森にしてみせる' },
    timber: { gone: S => treesLeft(S) < 20, goal: S => S.stock.logs >= 90 ? [1, 1] : [Math.min(20, Object.keys(S.mark).length), 20], way: S => Object.keys(S.mark).length >= 20, act: ['tool', 'cut', '切る木を選ぶ'], ph: 2, urgent: 1, t: '遠くの木も切らせてほしい', say: '小屋のまわりは切り株ばかりだ。「木を切る」で森をなぞってくれれば、手の空いた者が遠くまで行く', if: S => S.stock.logs < 15, who: (S, p) => p.s === 'm' && p.a > 16, ty: 'これで斧を遊ばせずに済む' },
    fish2: { gone: S => S.phase >= 3 && !upAct(S, 'fish') && !suggest(S, 'fish'), goal: S => [powOf(S, 'fish'), needOf(S, 'fish')], way: S => powOf(S, 'fish', 1) >= needOf(S, 'fish'), act: S => upAct(S, 'fish') || ['tool', 'fish', '漁師小屋を建てる'], ph: 2, t: '漁師小屋を増やしてほしい', say: '人が増えたのに、網を打つ者は前と同じ数だ。川にはまだ余裕がある', if: S => S.p.length > 90 && powOf(S, 'fish', 1) < needOf(S, 'fish'), who: (S, p) => p.a > 25, ty: '魚籠の数が倍になった' },
    bridge: { ...bld('bridge'), ph: 2, urgent: 1, t: '対岸へ橋を架けてほしい', say: 'こちら岸の森は、もう切り株しか残っていない。向こう岸には手つかずの森がある。橋さえあれば渡れる', if: S => S.wd === 'bridge', who: (S, p) => p.s === 'm' && p.a > 16, ty: '向こう岸の木は太いぞ' },
    regrow: { goal: S => [Math.min(40, treesLeft(S) + Object.keys(S.sap || {}).length + Object.keys(S.plant || {}).length), 40], act: ['tool', 'plant', '苗木を植える'], ph: 2, urgent: 1, t: '苗木を植えてほしい', say: '切れる木が、もうどこにも残っていない。いま植えれば、来年にはまた森になる', if: S => S.wd === 'plant', who: (S, p) => p.a > 40, ty: '孫の代まで、森と付き合っていこう' },
    trees: { urgent: 1, gone: S => S.wd === 'bridge' || S.wd === 'plant', goal: S => [S.wd === 'hut' ? 0 : 1, 1], act: ['tool', 'wood', '木こり小屋を建てる'], ph: 2, t: '森の近くに木こり小屋がほしい', say: '小屋の周りは切り株だらけだ。森のそばに新しい小屋がほしい', if: S => S.wd === 'hut', who: (S, p) => p.s === 'm' && p.a > 16, ty: 'これでまた丸太を運べる' },
  };
  const treesLeft = S => { let n = 0; for (let i = 0; i < N * N; i++) if (S.T[i] === 2 && reach(S, X(i), Y(i))) n++; return n; };
  // 木こりの次の一手。hut:森のそばに新しい小屋 / bridge:対岸へ橋 / plant:苗木を植える
  function woodState(S) {
    const n = b => +rangeInfo(S, 'wood', b.x, b.y, b.lv).match(/\d+/)[0]; S.wd = '';
    if (!S.b.filter(b => b.k === 'wood').every(b => n(b) < 14)) return;
    const s = suggest(S, 'wood'); if (s && n(s) >= 14) { S.wd = 'hut'; return; }
    if (S.b.some(b => b.k === 'bridge' && !b.ok)) return;
    let far = 0; if (!S.br) for (let i = 0; i < N * N; i++) if (S.T[i] === 2 && east(X(i), Y(i))) far++;
    S.wd = far >= 30 && S.stock.logs >= B.bridge.logs ? 'bridge' : 'plant';
  }
  const JOB_N = 12;
  // 難しさに影響しないよう、乱数は使わない
  function requests(S) {
    for (const k of ['flour', 'bread', 'egg', 'milk']) S.stock[k] = S.stock[k] || 0;
    S.req = S.req || []; S.rq = S.rq || {}; S.stat.req = S.stat.req || 0;
    if (S.t >= YEAR && !S.phase || !S.p.some(adult)) { S.req = []; return; }
    const met = k => { const [v, n] = REQ[k].goal(S); return v >= n; };
    const ask = k => { const used = S.req.map(r => r.p), c = S.p.filter(p => adult(p) && !used.includes(p.id)); const f = c.filter(p => REQ[k].who(S, p)); const l = f.length ? f : c; return l.length ? l[k.charCodeAt(0) % l.length].id : S.p.find(adult).id; };
    if (S.phase && S.wd === undefined) woodState(S);
    S.req = S.req.filter(r => {
      if (REQ[r.k].gone && REQ[r.k].gone(S)) { delete S.rq[r.k]; return false; }   // かなえようのない要望は取り下げる
      let p = S.p.find(p => p.id === r.p); if (!p) { r.p = ask(r.k); p = S.p.find(p => p.id === r.p); }
      if (!met(r.k)) return true;
      S.rq[r.k] = 2; S.stat.req++; if (S.phase) trust(S, sideOf(S, p), 3); log(S, `${p.n}「${REQ[r.k].ty}」（要望をかなえた：${REQ[r.k].t}）`, 'good'); return false;
    });
    for (const k in S.rq) if (S.rq[k] === 1 && !S.req.some(r => r.k === k)) delete S.rq[k];   // 段階の変わり目で消えた要望は出し直す
    const under = r => REQ[r.k].way && REQ[r.k].way(S);
    for (const k in REQ) {
      if (!urg(S, k) && S.req.filter(r => !under(r)).length >= 3) continue;
      if ((REQ[k].ph || 0) > (S.phase || 0) || S.rq[k] || met(k) || !REQ[k].if(S) || REQ[k].gone && REQ[k].gone(S)) continue;
      if (S.rn && S.rn[k] > S.t) continue;   // 断った要望は、1年たつまで出ない
      if ((k === 'well' || k === 'water') && (S.rq.well || S.rq.water)) continue;
      S.rq[k] = 1; if (!S.req.some(r => r.k === k)) S.req.push({ k, p: ask(k) });
    }
  }
  // 自治都市では、畑が大きく足りないときも後回しにしない
  // 貯蔵庫：傷みやすい物から順に入る。n 今の量, in 貯蔵庫の中, r 1日に傷む割合, bare 貯蔵庫がないときの割合
  const OUT = 3;   // OUT：村になってから、蔵の外に積んだ麦と粉は湿気とねずみで早く傷む
  // 貯蔵庫の段。room 1棟に入る量, keep 中の食料の傷み方（外を1とする）
  const STORE = [{ n: '貯蔵庫', room: 4000, keep: .25 }, { n: '二階建ての貯蔵庫', room: 8000, keep: .2, ph: 2, logs: 24, work: 30, needs: [], d: '床を高くして二階を足す' }, { n: '石の穀物蔵', room: 16000, keep: .12, ph: 4, logs: 12, stone: 40, silver: 60, work: 46, needs: [], d: '厚い石壁で湿気とねずみを防ぐ' }, { n: '大穀倉', room: 28000, keep: .06, ph: 5, logs: 20, stone: 90, silver: 140, work: 80, needs: [], d: '石壁を高く積み、屋根の窓から風を通す' }];
  const roomOf = (S, plan) => S.b.reduce((a, b) => a + (b.k !== 'store' || !plan && !b.ok ? 0 : STORE[plan && b.imp ? b.imp.lv : b.lv || 0].room), 0);
  function larder(S) {   // よく保つ蔵から順に、傷みやすい物を入れる
    const bins = S.b.filter(b => b.k === 'store' && b.ok).map(b => ({ left: STORE[b.lv || 0].room, keep: STORE[b.lv || 0].keep })).sort((a, b) => a.keep - b.keep), room = bins.reduce((a, q) => a + q.left, 0), c = cold(S) ? .5 : 1, L = {}; let used = 0;
    for (const k of Object.keys(SPOIL).sort((a, b) => SPOIL[b] - SPOIL[a])) {
      const n = S.stock[k] || 0, x = S.phase && (k === 'grain' || k === 'flour') ? OUT : 1, base = SPOIL[k] * D_(S).spoil * c; let rest = n, sum = 0, one = 0;
      for (const q of bins) { const i = Math.min(rest, q.left); if (!i) continue; q.left -= i; rest -= i; sum += i * q.keep; if (i === n) one = q.keep; }
      used += n - rest; L[k] = { n, in: n - rest, bare: base * x, r: base * (one || (n ? (sum + rest * x) / n : x)) };
    }
    return { room, used, L, loss: Object.values(L).reduce((a, q) => a + q.n * q.r, 0), bare: Object.values(L).reduce((a, q) => a + q.n * q.bare, 0) };
  }
  // 食卓の品数：この10日に食べた、麦と粉のほかの物
  const dishes = S => FOODS.filter(k => k !== 'grain' && k !== 'flour' && S.ate && S.t - S.ate[k] < 10).length;
  const urg = (S, k) => REQ[k].urgent || (S.phase >= 4 && k === 'fields' && fieldPow(S, 1) < fieldNeed(S) * .85 ? 2 : 0);
  const reqView = S => (S.req || []).map(r => { const q = REQ[r.k], [v, n] = q.goal(S); return { k: r.k, p: S.p.find(p => p.id === r.p), t: q.t, say: q.say, act: typeof q.act === 'function' ? q.act(S) : q.act, v, n, under: !!(q.way && q.way(S)), urgent: urg(S, r.k) }; }).filter(r => r.p).sort((a, b) => a.under - b.under || b.urgent - a.urgent);

  // ===== 景観 =====
  function sight(S, b) {   // 家から見える5つのもの
    const x = b.x + 1, y = b.y + 1, nearB = (ks, r) => S.b.some(c => ks.includes(c.k) && c.ok && Math.hypot(c.x + B[c.k].w / 2 - x, c.y + B[c.k].h / 2 - y) < r); let tree = 0, road = 0;
    for (let v = b.y - 4; v < b.y + 6; v++) for (let u = b.x - 4; u < b.x + 6; u++) { if (!inside(u, v)) continue; const i = I(u, v), l = Math.hypot(u + .5 - x, v + .5 - y); if (l < 5 && (S.T[i] === 2 || S.T[i] === 4)) tree++; if (l < 3 && S.road[i]) road++; }
    return { 花: nearB(['flower'], 4.5), 木立: tree >= 2, 道: road > 0, 憩いの場: nearB(['linden', 'shrine'], 5.5), 水辺か教会: nearB(['well', 'church', 'minster', 'hall', 'dom'], 7) || Math.abs(riverX(y) - x) - RW < 6 };
  }
  // 景観でいちばん多くの家に足りないもの
  function lacking(S) {
    const c = {}; for (const b of S.b) if (isHome(b) && b.ok) for (const [k, v] of Object.entries(sight(S, b))) c[k] = (c[k] || 0) + !v;
    return { 花: ['tool', 'flower', '花壇をつくる'], 憩いの場: ['tool', 'linden', '菩提樹を植える'], 水辺か教会: ['tool', 'well', '井戸を掘る'], 道: ['tool', 'road', '道を引く'], 木立: ['tool', 'plant', '木を植える'] }[Object.keys(c).sort((a, b) => c[b] - c[a])[0] || '花'];
  }
  function beauty(S) { const hs = S.b.filter(b => isHome(b) && b.ok); return hs.length ? Math.round(hs.reduce((a, b) => a + Object.values(sight(S, b)).filter(Boolean).length * 20, 0) / hs.length) : 0; }

  // ===== 襲撃 =====
  const WALL = 160, STONE = 600;
  const warOn = S => D_(S).raid === 2 || D_(S).raid === 1 && !!S.phase;
  const foePath = (S, u, goal) => { foeMode = true; const c = v => Math.max(0, Math.min(N - 1, Math.floor(v))), r = path(S, c(u.x), c(u.y), goal); foeMode = false; return r || []; };
  const warn = (S, days, n, lord) => { days += sightOf(S); S.raidAt = { t: Math.floor(S.t) + days, n, lord: lord ? 1 : 0 }; log(S, lord ? `隣の領主が兵を集めている。${days}日ほどで来るだろう。` : `森で見慣れない足跡が見つかった。盗賊が${days}日ほどで来るだろう。`, 'bad'); };
  // 攻めてくる人数。n0 は年ごとの基本の数。市場町からは、人口 per 人につき1人の割合まで増える
  const band = (S, n0, per) => mob(S, n0, per) + Math.round(big(S) * (D_(S).raid === 2 ? .035 : .028));   // 盗賊は大きな町ほど群れて来る
  const mob = (S, n0, per) => Math.max(n0, S.phase >= 3 ? Math.min(90, Math.round(S.p.length / per)) : 0);
  const big = S => S.phase === 5 ? Math.max(0, S.p.length - 1500) : 0, host = S => !keepAt(S) ? 0 : Math.min(400, Math.round((100 + big(S) * .1) * (D_(S).raid === 2 ? 1.3 : 1)));   // 城を狙う軍勢は最低100人。1500人を超えた分だけ増える
  const lordN = S => Math.max(host(S), mob(S, Math.min(10, 3 + 2 * Math.floor(S.t / YEAR)), D_(S).raid === 2 ? 38 : 55)), lordYear = (S, y) => S.phase === 5 && y % 2 === 1;   // 繁栄都市では1年おきに、秋の盗賊に代わって他領の兵が来る
  const keepAt = S => { const c = domOf(S, 'castle'); return c && c.lv ? c : null; }, GATE = 1500;
  function raidDay(S, m) {
    const t = Math.floor(S.t), d = t % 30 + 1, y = Math.floor(t / YEAR), r = D_(S).raid;
    if (!r) { S.raid = S.raidAt = null; return; }
    if (!S.raid && !S.raidAt && !(S.mg && !S.mg.done && t > S.mg.t - 75) && !(S.pk && S.pk.st === 1)) {
      if (r === 2 && !S.phase && (t === 125 || t === 275)) warn(S, 28, 3);
      if (r === 2 && S.phase && d === 12 && (m === 4 && y > 1 || m === 9)) { const l = m === 9 && lordYear(S, y); warn(S, 28, l ? lordN(S) : band(S, Math.min(12, 2 + 2 * y), 45), l); }
      if (r === 1 && S.phase && d === 1 && m === 10) { const l = lordYear(S, y); warn(S, 24, l ? lordN(S) : band(S, Math.min(4, 1 + y), 80), l); }
    }
    if (S.raidAt && t >= S.raidAt.t && !S.ev && !S.raid) {
      // 地図のいちばん端から来る。壁も建物もないマスを先に選び、端がすべて壁なら、壁の外（地図の外）に現れて壁を破りにかかる
      let E = []; for (let i = 1; i < N - 1; i++) for (const [x, v] of [[0, i], [i, 0], [i, N - 1], [N - 1, i]]) if (reach(S, x, v) && S.T[I(x, v)] !== 1) E.push([x, v]);
      const walled = ([x, v]) => S.wall && S.wall[I(x, v)], op = E.filter(e => !walled(e) && !S.occ[I(...e)]), gap = op.length ? op : E.filter(e => !walled(e)); if (gap.length) E = gap;
      const [ex, ey] = E[Math.floor(rnd(S) * E.length)], out = walled([ex, ey]) ? [ex ? ex === N - 1 ? .9 : 0 : -.9, ey ? ey === N - 1 ? .9 : 0 : -.9] : [0, 0], q = S.raidAt; S.raidAt = null;
      S.raid = { t, n: q.n, lord: q.lord, ...(q.khan ? { khan: 1 } : {}), ...(q.siege ? { siege: 1 } : {}), home: I(ex, ey), lost: {}, down: 0, u: [] };
      const goals = [hub(S), ...S.b.filter(b => b.k === 'store' && b.ok).map(b => door(S, b))], kp = (q.lord || q.siege) && keepAt(S), g = kp ? door(S, kp) : best(goals, i => Math.hypot(X(i) - ex, Y(i) - ey)); if (kp) S.raid.keep = Math.max(1, GATE * kp.lv * (1 - (kp.hurt || 0)));   // 領主の兵は、城があれば城門を目指す
      for (let i = 0; i < q.n; i++) { const u = { id: ++S.ids, x: ex + .2 + rnd(S) * .6 + out[0], y: ey + .2 + rnd(S) * .6 + out[1], hp: q.khan ? 115 : q.lord ? 125 : 90, st: 'go', w: kp ? Math.floor(i / 25) * .8 + i % 25 * .03 : q.khan || q.siege || q.n <= 12 ? i * .5 : Math.floor(i / 12) * .8 + i % 12 * .06, c: i, path: [], s: 'm', a: 30 }; u.path = foePath(S, u, g); if (out[0] || out[1]) u.path.unshift(I(ex, ey)); S.raid.u.push(u); }
      const post = new Set(S.b.filter(b => b.k === 'guard' || b.k === 'castle').map(b => b.id)), cas = (domOf(S, 'castle') || {}).id; for (const p of S.p) if (post.has(p.job) && !p.carry && !(p.job === cas && p.rk === 'x')) { drop(p); if (p.inn) p.q = { k: 'idle', w: p.id % 16 * .1 }; }   // 騎兵は順に城を出る
      if (q.khan || q.siege) for (const p of S.p) if (!p.job && !p.carry) drop(p);
      log(S, q.khan ? `モンゴルの騎兵${q.n}騎が現れた！` : q.lord ? `${S.phase === 5 && S.pk && S.pk.st === 2 ? 'レグニツァ公の軍勢' : '隣の領主の兵'}${q.n}人が攻めてきた！${S.raid.keep ? '城へ向かっている。' : ''}` : `盗賊${q.n}人が森から現れた！`, 'bad');
    }
  }
  // 敵に壊された所：S.rb[マス] = 1木柵 2石壁。崩れた所は元の壁を予定に戻し、傷んだ所は手当てする。手の空いた人がほかの仕事より先に直す
  const hurtWalls = S => { let n = 0; for (const i in S.wall || {}) if (S.wall[i] < (S.ws && S.ws[i] ? STONE : WALL)) n++; return n; };
  function mendPlan(S, tell) {
    let gone = 0, hurt = 0; const rb = S.rb = S.rb || {};
    for (const i in rb) if (!(S.wall && S.wall[i])) { if (S.occ[i] || S.T[i] === 1) { delete rb[i]; continue; } if (tell) (S.wp = S.wp || {})[i] = rb[i]; if (!(S.wp && S.wp[i])) { delete rb[i]; continue; } if (S.T[i] === 2) S.mark[i] = 1; gone++; }
    for (const i in S.wall || {}) { const k = S.ws && S.ws[i] ? 2 : 1; if (S.wall[i] < (k === 2 ? STONE : WALL)) { rb[i] = k; hurt++; } else delete rb[i]; }
    const c = domOf(S, 'castle'), g = c && c.hurt > 0;
    if (tell && (gone || hurt || g)) { const L = [gone && `崩れた壁${gone}マス`, hurt && `傷んだ壁${hurt}マス`, g && '城門'].filter(Boolean).join('、'), ns = Object.values(rb).some(k => k === 2) && S.stock.stone < 1, nl = Object.values(rb).some(k => k === 1) && S.stock.logs < 1; log(S, `${L}を、手の空いた人が先に直す。${ns ? '石が足りない。' : ''}${nl ? '丸太が足りない。' : ''}`, ns || nl ? 'warn' : ''); S.rbN = 1; }
    else if (S.rbN && !gone && !hurt && !g) { delete S.rbN; log(S, '敵に壊された所を直し終えた。', 'good'); }
    if (!gone && !hurt) delete S.rb;
  }
  const near2 = (list, x, y, r) => { const L = []; for (let v = Math.floor(y) - r; v <= Math.floor(y) + r; v++) for (let u = Math.floor(x) - r; u <= Math.floor(x) + r; u++) { const c = list.get(v * 1000 + u); if (c) L.push(...c); } return L; }, bucket = l => { const m = new Map(); l.forEach((p, n) => { const k = Math.floor(p.y) * 1000 + Math.floor(p.x), c = m.get(k); if (c) c.push([n, p]); else m.set(k, [[n, p]]); }); return m; };   // 近くの人だけを調べるための升目
  function raidStep(S, dt) {
    const R = S.raid, cid = (domOf(S, 'castle') || {}).id, post = new Set(S.b.filter(b => b.k === 'guard' || b.k === 'castle').map(b => b.id)), gs = S.p.filter(p => post.has(p.job) && p.hp > 25 && !(p.job === cid && p.rk === 'x')), gone = [], rk = p => RANK[cid && p.job === cid ? 'k' : p.rk], back = u => { if (!u.loot) return; if (u.loot.k === 'silver') S.money += u.loot.n; else S.stock[u.loot.k] += u.loot.n; u.loot = null; }, busy = {}, led = new Set(gs.filter(p => p.rk === 'c').map(p => p.job)), town = R.khan || R.siege ? armed(S) : [];
    gs.push(...town); const armsAt = bucket(gs), folkAt = bucket(S.p.filter(p => !p.inn)), tset = new Set(town);
    for (const b of S.b) if (b.k === 'tower' && b.ok || b.k === 'castle' && b.lv > 1) { const c = b.k === 'castle', T = c ? { r: 15, hit: 26 } : aimOf(S, b), o = c ? 3 : .5, far = u => Math.hypot(u.x - b.x - o, u.y - b.y - o), u = best(R.u, far); b.aim = u && far(u) < T.r ? u.id : 0; if (b.aim) u.hp -= T.hit * dt;
      if (c) { const n = bows(S).filter(p => p.inn).length; if (n) R.u.map(u => [far(u), u]).filter(q => q[0] < T.r + XBOW.r).sort((a, b) => a[0] - b[0]).slice(0, Math.ceil(n / 5)).forEach((q, i) => { q[1].hp -= Math.min(5, n - i * 5) * 6 * dt; }); } }   // 城の弩兵は5人ずつ、近い敵から狙う
    for (const p of gs) if (p.rk === 'x' && !p.inn && p.job !== cid) { const u = best(R.u, u => Math.hypot(u.x - p.x, u.y - p.y)); if (u && Math.hypot(u.x - p.x, u.y - p.y) < SHOT.r) u.hp -= SHOT.hit * dt * (led.has(p.job) ? 1.2 : 1); }
    for (const u of R.u) {
      const foes = near2(armsAt, u.x, u.y, 2).filter(q => Math.hypot(q[1].x - u.x, q[1].y - u.y) < 1.7).sort((a, b) => a[0] - b[0]).map(q => q[1]); u.fight = foes.length ? 1 : 0;
      for (const p of foes) if (R.keep === undefined || (busy[p.id] = (busy[p.id] || 0) + 1) <= 3) u.hp -= 13 * dt * (.4 + p.hp / 160) * (tset.has(p) ? .6 : (rk(p) || { x: 1 }).x * (led.has(p.job) ? 1.2 : 1));
      if (foes.length) foes[0].hp -= (R.lord ? 8 : 6) * dt * (rk(foes[0]) || { d: 1 }).d;
      else if (u.st !== 'flee') for (const [, p] of near2(folkAt, u.x, u.y, 1)) if (Math.hypot(p.x - u.x, p.y - u.y) < .8) p.hp -= (R.keep === undefined ? 5 : 2) * dt;
      if (u.hp <= 0) { back(u); R.down++; gone.push(u); continue; }
      if (u.hp < 28 && u.st !== 'flee') { u.st = 'flee'; u.hit = 0; back(u); u.path = foePath(S, u, R.home); }
      if (u.fight && u.st !== 'flee') continue;
      if (u.w > 0) { u.w -= dt; continue; }
      if (u.path.length) {
        const i = u.path[0];
        if (S.wall && S.wall[i]) { S.wall[i] -= 26 * dt; u.hit = 1; if (S.wall[i] <= 0) { (S.rb = S.rb || {})[i] = S.ws && S.ws[i] ? 2 : 1; delete S.wall[i]; if (S.ws) delete S.ws[i]; } continue; }
        u.hit = 0; let v = (R.khan ? 3.4 : 2.3) * dt / (S.T[i] === 2 ? 1.4 : 1); const dx = X(i) + .5 - u.x, dy = Y(i) + .5 - u.y, l = Math.hypot(dx, dy); if (l <= v) { u.x += dx; u.y += dy; u.path.shift(); } else { u.x += dx / l * v; u.y += dy / l * v; }
      } else if (u.st === 'go' && R.keep > 0) { u.hit = 1; R.keep -= 26 * dt; if (R.keep <= 0) { R.keep = 0; log(S, '城門が破られた。敵が城へなだれ込む。', 'bad'); } }
      else if (u.st === 'go') { u.st = 'loot'; u.w = 2.5; u.hit = 0; }
      else if (u.st === 'loot') { if (R.khan) { const h = best(S.b.filter(b => isHome(b) && b.k !== 'stoneh' && b.k !== 'block' && b.ok && !b.burn && Math.hypot(b.x + 1 - u.x, b.y + 1 - u.y) < 7), b => Math.hypot(b.x + 1 - u.x, b.y + 1 - u.y)); if (h) { h.burn = Math.floor(S.t) + 6; h.foe = 1; R.fire = (R.fire || 0) + 1; } }
        if (R.keep === 0 && S.money >= 1) { const n = Math.min(25, Math.floor(S.money)); S.money -= n; u.loot = { k: 'silver', n }; u.st = 'flee'; u.path = foePath(S, u, R.home); continue; }
        const k = best(['grain', 'meat', 'fish', 'bread', 'logs'], k => -S.stock[k]), n = Math.min(R.khan ? 60 : R.lord ? 45 : 32, Math.floor(S.stock[k])); if (n > 0) { S.stock[k] -= n; u.loot = { k, n }; } u.st = 'flee'; u.path = foePath(S, u, R.home); }
      else { if (u.loot) R.lost[u.loot.k] = (R.lost[u.loot.k] || 0) + u.loot.n; gone.push(u); }
    }
    R.u = R.u.filter(u => !gone.includes(u));
    if (!R.u.length || S.t - R.t > 70) {
      for (const u of R.u) if (u.loot) R.lost[u.loot.k] = (R.lost[u.loot.k] || 0) + u.loot.n;
      const l = Object.entries(R.lost).map(([k, n]) => `${k === 'silver' ? '銀貨' : NAMES[k]}${n}`).join('、'), who = R.khan ? 'モンゴル軍' : R.lord ? '領主の兵' : '盗賊';
      if (l) { log(S, `${who}に${l}を奪われた。`, 'bad'); for (const k in S.trust || {}) trust(S, k, -3); }
      else { S.stat.beat = (S.stat.beat || 0) + 1; log(S, `${who}を追い払った。何も奪われなかった。`, 'good'); for (const k in S.trust || {}) trust(S, k, 3); }
      if (R.keep !== undefined && keepAt(S)) { const c = keepAt(S), x = 1 - R.keep / (GATE * c.lv); if (x > .005) c.hurt = Math.min(1, x); else delete c.hurt; }
      S.raid = null; mendPlan(S, 1); for (const b of S.b) delete b.aim; if (R.khan) khanOver(S, R); if (S.pk && S.pk.st === 2 && R.siege) { S.pk.st = 3; S.pk.how = l ? 'lost' : 'won'; log(S, l ? '公の軍勢は蔵を荒らして引き上げ、司教も身代金と引き換えに戻った。' : '公の軍勢は壁の前で崩れ、司教は町へ戻った。', l ? 'warn' : 'good'); }
    }
  }
  // モンゴル軍が来たときだけ、手伝いの男たちが道具の数だけ武器を取る
  const armed = S => S.p.filter(p => !p.job && p.s === 'm' && p.a >= 15 && p.a < 58 && p.hp > 45 && !p.sick).slice(0, Math.min(30, Math.floor(S.stock.tools)));
  // 城の騎兵。民兵から取り立て、抜けた民兵の席には手の空いた人がつく
  const KN = [0, 0, 40, 70, 100], KN_COST = { silver: 12, tools: 1, grain: 30 }, HAY = .25, BW = [0, 0, 20, 35, 50], BW_COST = { silver: 6, tools: 1 };
  const knMax = S => KN[(domOf(S, 'castle') || {}).lv || 0], knights = S => { const c = domOf(S, 'castle'); return c ? workers(S, c.id).filter(p => p.rk !== 'x') : []; };
  const bowMax = S => BW[(domOf(S, 'castle') || {}).lv || 0], bows = S => { const c = domOf(S, 'castle'); return c ? workers(S, c.id).filter(p => p.rk === 'x') : []; };
  const bowLack = S => { const m = bowMax(S); return !m ? '城の「主塔」ができると置ける' : bows(S).length >= m ? m < 50 ? '城の工期が進むと、もっと置ける' : 'これ以上は置けない' : S.raid ? '敵がいる間は取り立てられない' : free(S).length <= 5 ? '手伝いの人が足りない' : S.money < BW_COST.silver ? '銀貨が足りない' : S.stock.tools < BW_COST.tools ? '道具が足りない。鍛冶屋で作る' : ''; };
  function bow(S, n) {   // n>0 手伝いの人を城の弩兵に、n<0 手伝いに戻す。動いた人数を返す
    const c = domOf(S, 'castle'); let k = 0; if (!c) return 0;
    if (n < 0) for (const p of bows(S).slice(n)) { p.job = 0; delete p.rk; delete p.inn; if (!p.carry) drop(p); k++; }
    else for (; k < n && !bowLack(S); k++) { const p = best(free(S), p => -p.hp); S.money -= BW_COST.silver; S.stock.tools -= BW_COST.tools; p.job = c.id; p.rk = 'x'; if (!p.carry) drop(p); }
    if (k) { log(S, n > 0 ? `${k}人が弩兵として城に入った。いま${bows(S).length}人。` : `城の弩兵${k}人が手伝いに戻った。`, n > 0 ? 'good' : ''); requests(S); } return k;
  }
  const militia = S => { const g = new Set(S.b.filter(b => b.k === 'guard' && b.ok).map(b => b.id)); return S.p.filter(p => g.has(p.job) && p.rk !== 'k' && p.rk !== 'c' && !p.sick && p.hp > 45); };
  const knLack = S => { const m = knMax(S); return !m ? '城の「主塔」ができると置ける' : knights(S).length >= m ? m < 100 ? '城の工期が進むと、もっと置ける' : 'これ以上は置けない' : S.raid ? '敵がいる間は取り立てられない' : !militia(S).length ? '番小屋に、取り立てられる元気な人がいない' : S.money < KN_COST.silver ? '銀貨が足りない' : S.stock.tools < KN_COST.tools ? '道具が足りない。鍛冶屋で作る' : S.stock.grain < KN_COST.grain ? '穀物が足りない' : ''; };
  function knight(S, n) {   // n>0 民兵を騎兵に、n<0 騎兵を民兵に戻す。動いた人数を返す
    const c = domOf(S, 'castle'); let k = 0; if (!c) return 0;
    if (n < 0) { for (const p of knights(S).slice(n)) { const g = S.b.find(b => b.k === 'guard' && b.ok && workers(S, b.id).length < maxOf(S, b)); p.job = g ? g.id : 0; if (g) ranks(S, g); delete p.inn; if (!p.carry) drop(p); k++; } }
    else for (const p of militia(S).sort((a, b) => !!a.rk - !!b.rk || b.hp - a.hp).slice(0, n)) { if (knLack(S)) break; const g = S.b.find(b => b.id === p.job); S.money -= KN_COST.silver; S.stock.tools -= KN_COST.tools; S.stock.grain -= KN_COST.grain; p.job = c.id; delete p.rk; if (!p.carry) drop(p); k++; hire(S, g); }
    if (k) { log(S, n > 0 ? `${k}人が騎士に取り立てられ、城に入った。いま${knights(S).length}騎。` : `騎士${k}人が馬を降りた。`, n > 0 ? 'good' : ''); requests(S); } return k;
  }
  const mightOf = S => Math.round(S.b.filter(b => b.k === 'guard' && b.ok).reduce((a, b) => a + workers(S, b.id).reduce((a, p) => a + (RANK[p.rk] || { v: 1 }).v, 0), 0));
  const rankText = S => { const n = { m: 0, s: 0, c: 0, x: 0, k: 0 }; for (const b of S.b) if (b.k === 'guard' && b.ok) for (const p of workers(S, b.id)) n[p.rk || 'm']++; return [(n.m || !n.s) && `民兵${n.m}人`, n.s && `兵士${n.s}人`, n.c && `兵士長${n.c}人`, n.x && `弩兵${n.x}人`, n.k && `番小屋の騎兵${n.k}騎`].filter(Boolean).join('、'); };
  const moreGuard = S => guardsOf(S) >= seats(S, 'guard') ? upAct(S, 'guard') || ['tool', 'guard', '番小屋を建てる'] : ['tab', 'jobs', '民兵を増やす'];
  const guardsOf = S => S.b.filter(b => b.k === 'guard' && b.ok).reduce((a, b) => a + workers(S, b.id).length, 0);

  // ===== 第2章「村」 =====
  const SOW = 10, REAP = 12, YIELD = 660, SIDES = { faith: '祈る家', field: '耕す家', craft: '作る家', trade: '商う家' }, CROP = { rye: 'ライ麦', barley: '大麦', fallow: '休耕' };
  const MORE = 'アルノルト ブルーノ エーリヒ フランツ グンター ヘニング イーヴォ ヤーコプ クレメンス ランベルト ミヒャエル ノルベルト オスヴァルト フィリップ ラインハルト ジギスムント トーマス ウド フォルカー ヴァルター ヴォルフラム ツァハリアス アーダルベルト ブルクハルト エンゲルベルト フロリアン ギーゼルヘル ヒルデブラント ヨアヒム コルネリウス'.split(' ');
  const sideOf = (S, p) => (S.h.find(h => h.id === p.hh) || {}).side || 'field';
  const trust = (S, k, d) => { if (S.trust && S.trust[k] !== undefined) S.trust[k] = Math.max(0, Math.min(100, S.trust[k] + (d < 0 ? d * D_(S).loss : d))); };
  const mean = S => { const v = Object.values(S.trust); return v.reduce((a, b) => a + b, 0) / v.length; };
  const led = (S, k) => !!S.mayor && S.mayor.side === k;
  const zeal = (S, p) => S.trust ? .8 + .004 * S.trust[sideOf(S, p)] + (S.stock.tools >= 1 ? .12 : 0) + ((S.joy === undefined ? 50 : S.joy) - 50) * .002 : 1;     // 信頼50でふつう
  const FEED = 60;   // 村ひとつが支える人数
  const fieldNeed = S => S.vil ? fieldFor(Math.max(120, S.p.length - S.vil * FEED)) : fieldFor(S.p.length);
  const fieldFor = n => Math.max(3, Math.ceil(Math.min(n, 130) / 11) + Math.max(0, Math.ceil((n - 130) / 8)));
  // 畑の段。x は1枚の実り。needs は先に要る建物
  const FIELD = [{ n: '畑', x: 1 }, { n: '牛で耕す畑', x: 1.5, ph: 2, logs: 10, work: 16, needs: ['cow'], d: '牛に重い犂を引かせ、土を深く返す' }, { n: '堆肥を入れた畑', x: 2, ph: 3, logs: 4, silver: 30, work: 18, needs: ['cow', 'fold'], d: '牛や羊の堆肥をすき込み、生け垣で囲う' }, { n: '水路を引いた畑', x: 2.6, ph: 4, logs: 6, stone: 20, silver: 40, work: 26, needs: [], d: '川の水を引き、日照りの年も実らせる' }, { n: '鉄の犂で耕す畑', x: 4, ph: 5, logs: 6, stone: 20, silver: 80, work: 32, needs: [], d: '馬に引かせた鉄の犂で深く耕し、豆を間に植えて地力を補う' }];
  // 水車小屋と窯の段。x は1回に作る量の倍率。荷車で運ぶので、歩く手間は変わらない
  const MILL = [{ n: '水車小屋', x: 1 }, { n: '大きな水車小屋', x: 2.5, ph: 3, logs: 22, silver: 20, work: 30, needs: [], d: '石臼を二組に増やし、粉は手押し車で運ぶ' }, { n: '石造りの水車場', x: 6, ph: 4, logs: 12, stone: 40, silver: 60, work: 46, needs: [], d: '水路で水を集めて大きな石臼を回し、粉は荷車で運ぶ' }, { n: '都市の大水車', x: 12, w: 4, ph: 5, logs: 20, stone: 70, silver: 140, work: 64, needs: [], d: '水車を並べて石臼をいくつも回す。粉は牛車が運ぶので、働く人は休まずひける' }];
  const BAKE = [{ n: 'パン焼き窯', x: 1 }, { n: '二つ窯のパン焼き場', x: 2.5, ph: 3, logs: 14, silver: 20, work: 26, needs: [], d: '窯を二つ並べ、火を絶やさず焼く。薪が2割減る' }, { n: '町のパン工房', x: 6, ph: 4, logs: 10, stone: 30, silver: 50, work: 40, needs: [], d: '石造りの大窯でまとめて焼き、荷車で運ぶ。薪が半分で済む' }, { n: '都市の大パン工房', x: 12, w: 4, ph: 5, logs: 16, stone: 60, silver: 120, work: 58, needs: [], d: '大窯を並べて昼も夜も焼く。パンは牛車が運ぶ。薪は半分で済む' }];
  const FOLD = [{ n: '羊小屋', x: 1 }, { n: '大きな羊小屋', x: 2.5, ph: 3, logs: 16, silver: 20, work: 28, needs: [], d: '小屋を広げて群れを増やし、羊毛は手押し車で運ぶ' }, { n: '町の羊牧場', x: 6, ph: 4, logs: 12, stone: 24, silver: 50, work: 42, needs: [], d: '石造りの羊舎で大きな群れを飼い、羊毛は荷車で運ぶ' }];
  const WEAVE = [{ n: '織物小屋', x: 1 }, { n: '織物工房', x: 2.5, ph: 3, logs: 18, silver: 25, work: 30, needs: [], d: '幅の広い織機を並べ、二人一組で織る' }, { n: '織物会館', x: 6, ph: 4, logs: 12, stone: 36, silver: 70, work: 46, needs: [], d: '石造りの館に織機と染め場を集め、荷車で運ぶ' }];
  const BREW = [{ n: '醸造所', x: 1 }, { n: '大きな醸造所', x: 2.5, ph: 3, logs: 18, silver: 25, work: 30, needs: [], d: '大桶を並べ、一度にたくさん仕込む' }, { n: '石蔵の醸造所', x: 6, ph: 4, logs: 12, stone: 36, silver: 60, work: 46, needs: [], d: '涼しい石の地下蔵で寝かせ、樽は荷車で運ぶ' }];
  // 木こり小屋の段。r は木を切りに行く範囲。1段目から上は、切った跡に若木を植えるので森が尽きない
  const WOOD = [{ n: '木こり小屋', x: 1 }, { n: '森番の小屋', x: 2, r: 17, ph: 3, logs: 6, silver: 25, work: 24, needs: [], d: '手押し車で遠くの森まで通い、切った跡に若木を植えて森を絶やさない' }, { n: '町の林場', x: 4, r: 26, ph: 4, logs: 6, stone: 20, silver: 60, work: 38, needs: [], d: '馬に引かせた荷車で、さらに遠くの森からまとめて運ぶ' }];
  // 薪割り場の段。y は丸太1本から取れる薪
  const SPLIT = [{ n: '薪割り場', x: 1, y: 3 }, { n: '大きな薪割り場', x: 2.5, y: 4, ph: 3, logs: 8, silver: 20, work: 22, needs: [], d: '屋根の下でよく乾かし、同じ丸太から多くの薪を取る' }, { n: '町の薪蔵', x: 6, y: 5, ph: 4, logs: 8, stone: 20, silver: 50, work: 36, needs: [], d: '石の蔵で一年乾かした薪は、火持ちがいちばんよい' }];
  // 漁師小屋、鶏小屋、牛小屋の段。建てる場所に限りがあるので、大きくして人口に追いつかせる
  const FISH = [{ n: '漁師小屋', x: 1 }, { n: '舟のある漁師小屋', x: 2.5, ph: 3, logs: 14, silver: 25, work: 26, needs: [], d: '川へ舟を出し、長い網を引く' }, { n: '町の漁場', x: 5, ph: 4, logs: 12, stone: 24, silver: 60, work: 40, needs: [], d: '川に簗をかけて魚を集め、石の小屋で塩をして樽に詰める' }];
  const HEN = [{ n: '鶏小屋', x: 1 }, { n: '大きな鶏小屋', x: 2.5, ph: 3, logs: 12, silver: 20, work: 24, needs: [], d: '小屋を広げ、止まり木を増やす' }, { n: '町の養鶏場', x: 5, ph: 4, logs: 10, stone: 24, silver: 50, work: 38, needs: [], d: '石造りの鶏舎で大きな群れを飼い、卵は荷車で運ぶ' }];
  const COW = [{ n: '牛小屋', x: 1 }, { n: '大きな牛小屋', x: 2.5, ph: 3, logs: 18, silver: 30, work: 32, needs: [], d: '干し草置き場を足し、乳牛を増やす' }, { n: '町の牧場', x: 5, ph: 4, logs: 14, stone: 30, silver: 70, work: 46, needs: [], d: '石造りの牛舎で大きな群れを飼い、ミルクは荷車で運ぶ' }];
  // 三階建ての家の段。cap は暮らせる家族の数。工事中も住める
  const TALL = [{ n: '三階建ての家', cap: 5 }, { n: '四階建ての家', cap: 8, ph: 5, logs: 10, stone: 60, silver: 70, work: 60, needs: [], d: '石を積み増して、もう一階のせる' }, { n: '五階建ての館', cap: 12, ph: 5, logs: 12, stone: 90, silver: 110, work: 84, needs: [], d: '屋根裏まで部屋を並べ、大勢の家族が暮らす' }];
  // 1棟で支えられる人数。大きくした小屋は x 倍に数える
  const PEOPLE = { fish: 55, hen: 150, cow: 250 }, needOf = (S, k) => Math.ceil(S.p.length / PEOPLE[k]), powOf = (S, k, plan) => Math.round(S.b.reduce((a, b) => a + (b.k !== k || !plan && !b.ok ? 0 : LEVELS[k][plan && b.imp ? b.imp.lv : b.lv || 0].x), 0) * 10) / 10;
  const upAct = (S, k) => { const ph = b => S.phase >= LEVELS[k][(b.lv || 0) + 1].ph, b = nextUp(S, k, b => !fieldLack(S, b)) || nextUp(S, k, ph); return b ? ['wup', b.id, `「${LEVELS[k][(b.lv || 0) + 1].n}」にする`] : null; };
  // 鍛冶屋と石切り場の段。cap は蔵にこれだけたまると手を止める量
  const SMITH = [{ n: '鍛冶屋', x: 1, cap: 60 }, { n: '大きな鍛冶場', x: 2.5, cap: 120, ph: 3, logs: 14, silver: 30, work: 30, needs: [], d: '炉を二つに増やし、大きなふいごで火を強める' }, { n: '町の武具工房', x: 6, cap: 240, ph: 4, logs: 12, stone: 40, silver: 80, work: 46, needs: [], d: '石造りの工房に水車の槌を備え、職人が組になって打つ' }];
  const QUARRY = [{ n: '石切り場', x: 1, cap: 900 }, { n: '大きな石切り場', x: 2.5, cap: 1800, ph: 4, logs: 20, silver: 40, work: 34, needs: [], d: '足場と吊り上げ機を増やし、そりで石を下ろす' }, { n: '町の採石場', x: 6, cap: 3600, ph: 5, logs: 24, stone: 40, silver: 100, work: 52, needs: [], d: '踏み車の吊り上げ機で大きな石を上げ、牛車の列で町へ運ぶ' }];
  // 施療院の段。r は手当ての届く広さ、day は寝込む日数
  const HOSP = [{ n: '施療院', r: 18, day: 7 }, { n: '大きな施療院', r: 32, day: 6, ph: 4, logs: 16, stone: 50, silver: 80, work: 44, needs: [], d: '二階を足して寝台を増やし、薬草園の薬を持って家々を回る' }, { n: '聖霊施療院', r: 56, day: 5, ph: 5, logs: 20, stone: 90, silver: 160, work: 66, needs: [], d: '医者と薬師を迎え、町の端まで荷車で病人を迎えに行く' }];
  const WORK = ['mill', 'bake', 'fold', 'weave', 'brew', 'wood', 'split', 'fish', 'hen', 'cow', 'smith', 'quarry'], LEVELS = { hosp: HOSP, smith: SMITH, quarry: QUARRY, fish: FISH, hen: HEN, cow: COW, block: TALL, guard: GUARD, tower: TOWER, wood: WOOD, split: SPLIT, field: FIELD, store: STORE, mill: MILL, bake: BAKE, fold: FOLD, weave: WEAVE, brew: BREW };
  const fieldX = b => FIELD[b.lv || 0].x;
  const fieldPow = (S, plan) => Math.round(S.b.reduce((a, b) => a + (b.k !== 'field' || !plan && !b.ok ? 0 : FIELD[plan && b.imp ? b.imp.lv : b.lv || 0].x), 0) * 10) / 10;
  function fieldLack(S, b) {   // 次の段に進めない理由。'' なら進める
    const d = LEVELS[b.k][(b.lv || 0) + 1]; if (!d) return 'これ以上はよくできない'; if (!b.ok || b.imp) return '工事中'; if (S.phase < d.ph) return `${['', '', '村', '市場町', '自治都市', '繁栄都市'][d.ph]}になるとできる`;
    if (d.needs.length && !d.needs.some(k => cnt(S, k, 1))) return `${d.needs.map(k => B[k].n).join('か')}が要る`;
    for (const [c, v, n] of [['logs', S.stock.logs, '丸太'], ['stone', S.stock.stone || 0, '石'], ['silver', S.money || 0, '銀貨']]) if (d[c] && v < d[c]) return `${n}が足りない（あと${Math.ceil(d[c] - v)}）`; return '';
  }
  const nextUp = (S, k, ok = () => true) => best(S.b.filter(b => b.k === k && b.ok && !b.imp && !b.nu && LEVELS[k][(b.lv || 0) + 1] && ok(b)), b => (b.lv || 0) * 1000 + Math.hypot(b.x - CAMP.x, b.y - CAMP.y));
  function improve(S, id, k = 'field') { const b = id ? S.b.find(b => b.id === id) : nextUp(S, k, b => !fieldLack(S, b)); if (!b || !LEVELS[b.k] || fieldLack(S, b)) return null; const d = LEVELS[b.k][(b.lv || 0) + 1]; S.stock.logs -= d.logs || 0; if (d.stone) S.stock.stone -= d.stone; if (d.silver) S.money -= d.silver; b.imp = { lv: (b.lv || 0) + 1, prog: 0 }; return b; }
  const cropYear = S => Math.floor((Math.floor(S.t) - 150) / YEAR);           // 9月1日で切り替わる
  const setCrop = (b, c, st) => { b.crop = c; b.st = st; b.prog = 0; b.got = 0; b.frac = 0; };
  function grow(S, b, f) { b.st = 'grow'; b.frac = f; b.sown = S.t; b.prog = 0; }
  function plan(S, b) { b.cy = cropYear(S); b.rot = (b.rot + 1) % 3; if (b.full && b.rot === 2) b.rot = 0;
    // 市場町では、休む畑が3分の1を超えないように順番をずらす
    if (S.phase >= 3 && b.rot === 2) { const f = S.b.filter(c => c.k === 'field'); if (f.filter(c => c !== b && c.cy === b.cy && c.crop === 'fallow').length >= Math.ceil(f.length / 3)) b.rot = b.fert >= 60 ? 0 : 1; }
    const c = ['rye', 'barley', 'fallow'][b.rot]; setCrop(b, c, c === 'rye' ? 'sow' : c === 'barley' ? 'wait' : 'fallow'); }
  function newField(S, b) {
    const m = month(S); b.fert = 100; b.full = 0; b.rot = cnt(S, 'field', 1) % 3; b.cy = cropYear(S);
    if (m >= 3 && m <= 5) setCrop(b, 'barley', 'sow'); else if (m >= 9 && m <= 10) { b.rot = 2; plan(S, b); } else if (m >= 6 && m <= 8) setCrop(b, 'fallow', 'done'); else setCrop(b, 'barley', 'wait');
  }
  function reaped(S, b) { log(S, `${CROP[b.crop]}を刈り終えた。穀物${b.got}。`, 'good'); S.harv = (S.harv || 0) + b.got; b.fert = Math.max(30, b.fert - (b.crop === 'rye' ? 30 : 20)); b.st = 'done'; b.prog = 0; }
  function fieldsDay(S, m, d) {
    for (const b of S.b) if (b.k === 'field' && b.ok) {
      if (b.st === 'ripe') { if (b.crop === 'rye' ? m >= 9 && m < 12 && b.cy !== cropYear(S) && d > 10 : m >= 10 && d > 15 || m > 10) { log(S, `刈り手が足りず、${CROP[b.crop]}の一部が畑で腐った。`, 'bad'); reaped(S, b); } else continue; }
      if (b.cy !== cropYear(S)) { if (b.st === 'fallow') b.fert = Math.min(100, b.fert + (cnt(S, 'fold', 1) || cnt(S, 'cow', 1) ? 80 : 50)); plan(S, b); continue; }
      if (b.st === 'wait' && m >= 3 && m <= 5) { b.st = 'sow'; b.prog = 0; }
      else if (b.st === 'sow' && b.crop === 'rye' && (m === 11 && d > 10 || m === 12)) b.prog > 0 ? grow(S, b, b.prog / SOW) : setCrop(b, 'barley', 'wait');
      else if (b.st === 'sow' && b.crop === 'barley' && m === 6) b.prog > 0 ? grow(S, b, b.prog / SOW) : setCrop(b, 'fallow', 'fallow');
      else if (b.st === 'grow' && (b.crop === 'rye' ? m === 7 || m === 8 : m === 8 && S.t - b.sown > 60)) { b.st = 'ripe'; b.prog = 0; b.got = 0; if (S.done.ripe !== `${cropYear(S)}${b.crop}`) { S.done.ripe = `${cropYear(S)}${b.crop}`; log(S, `${CROP[b.crop]}が実った。手伝いの人が刈り入れに出る。`, 'warn'); } }
    }
  }
  function startVillage(S) {
    S.phase = 2; S.v2 = Math.floor(S.t); S.over = null; S.duke = 50; S.paid = 0; S.debt = 0; S.prom = []; S.wx = 1; S.lastEv = S.v2;
    const base = 48 + Math.min(8, S.stat.req || 0); S.trust = { faith: base, field: base, craft: base };
    S.h.forEach((h, i) => { h.side = ['field', 'faith', 'craft'][i % 3]; });
    S.stock.grain += Math.max(250, Math.round(750 - food(S))); S.rq = { ...S.rq }; for (const k of ['fuel', 'eat', 'homes', 'idle']) delete S.rq[k]; S.req = [];
    S.ev = 'c_intro'; log(S, '開拓地は「村」と呼ばれるようになった。', 'good'); requests(S);
  }
  const rent = S => Math.round(S.h.length * 10 * D_(S).rent * (S.paid + S.debt ? 1 : .5) * (1 + .5 * S.debt));
  function goals(S) {
    if (S.phase === 5) return prosperGoals(S);
    if (S.phase === 4) return cityGoals(S);
    if (S.phase === 3) { const L = [['人口', S.p.length, 200], ['町家', S.b.filter(b => b.k === 'town' && b.ok).length, 10], ['認めた組合', Object.keys(S.guild).length, 2], ['都市法のための銀貨', Math.floor(S.money), 500], ['いちばん低い信頼', Math.floor(Math.min(...Object.values(S.trust))), 50]]; if (!D_(S).rent) L.push(['景観', beauty(S), 60]); return L.map(([t, v, n]) => ({ t, v, n })); }
    const L = [['人口', S.p.length, 120], ['教会', cnt(S, 'church', 1), 1], D_(S).rent ? ['地代を納めた回数', S.paid, 2] : ['景観', beauty(S), 60], ['いちばん低い信頼', Math.floor(Math.min(...Object.values(S.trust))), 45]]; if (D_(S).raid === 2) L.push(['退けた襲撃', S.stat.beat || 0, 2]); return L.map(([t, v, n]) => ({ t, v, n })); }
  function leave(S, h) { for (const p of S.p) if (p.hh === h.id && p.carry) S.stock[p.carry.k] += p.carry.n; S.p = S.p.filter(p => p.hh !== h.id); S.h = S.h.filter(g => g !== h); settle(S); }
  const POP_MAX = 3000;
  // 大きな町では、親元の若者どうしが空いた家で所帯を持つ。家が空いていなければ起こらない
  function wed(S) {
    let n = Math.min(vacant(S) - S.h.filter(h => !h.home).length, Math.ceil(S.h.length / 120)); if (n < 1) return;
    const by = new Map(S.h.map(h => [h.id, []])); for (const p of S.p) if (by.has(p.hh)) by.get(p.hh).push(p);
    const c = { m: [], f: [] }; for (const ps of by.values()) { const old = Math.max(...ps.map(p => p.a)); for (const p of ps) if (p.a >= 18 && p.a <= 34 && old - p.a >= 16 && ps.filter(q => q.a >= 18).length > 2) c[p.s].push(p); }
    const used = new Set();
    for (const a of c.m) { if (n < 1) break; if (used.has(a.hh)) continue; const b = c.f.find(b => b.hh !== a.hh && !used.has(b.hh) && Math.abs(a.a - b.a) < 9); if (!b) continue; used.add(a.hh); used.add(b.hh); const o = S.h.find(h => h.id === a.hh), h = { id: ++S.ids, home: 0, from: o.from, n: a.n, side: o.side }; S.h.push(h); a.hh = b.hh = h.id; n--; log(S, `${a.n}と${b.n}が所帯を持った。`, 'good'); }
    if (used.size) settle(S);
  }
  function arrive(S, n, slav) {
    const names = slav ? ['ボレスワフ', 'ミロスワフ', 'スタニスワフ'] : MORE.concat(MEN), before = S.p.length;
    for (let i = 0; i < n; i++) { const f = names.filter(m => !S.h.some(h => h.n === m)), h = household(S, Math.floor(rnd(S) * 4), 0, f.length ? pick(S, f) : pick(S, names)); h.side = slav ? 'field' : pick(S, Object.keys(S.trust)); if (slav) h.from = 'ブジェジナ村'; S.stock.grain += 35; }
    S.stat.joined += S.p.length - before; delete S.rq.homes; if (S.rq.fields === 2) delete S.rq.fields; settle(S);
  }
  function village(S, dead) {
    const t = Math.floor(S.t), { m, d } = date(S), T = S.trust, hungry = food(S) < S.p.length * eat(S), less = S.h.filter(h => !h.home).length / Math.max(1, S.h.length);
    fieldsDay(S, m, d); graveDay(S); if (S.joy === undefined || t % 5 === 0) joyDay(S);
    // 信頼は暮らしぶりに応じてゆっくり動く
    const base = (D_(S).rent ? 50 : 58) - (hungry ? 35 : 0) - less * (cold(S) ? 40 : 14), aim = { faith: base + (cnt(S, 'church', 1) ? 20 : t - S.v2 > 180 ? -12 : 0), field: base + (fieldPow(S) >= fieldNeed(S) ? 14 : -5), craft: base + (cnt(S, 'mill', 1) ? 9 : 0) + (cnt(S, 'bake', 1) ? 9 : 0) };
    { const v = Math.max(0, dishes(S) - 2) * 2; for (const k in aim) aim[k] += v + (S.joy - 50) * .1; }   // 幸福度50でふつう
    if (S.phase >= 3) { aim.craft += 9 * S.want.beer - 6 + (S.guild.craft ? 5 : 0); aim.trade = base + (cnt(S, 'market', 1) ? 9 : -8) + { 5: 8, 10: 0, 15: -14 }[S.toll] + 6 * S.want.cloth + (S.guild.trade ? 5 : 0) - (S.guild.craft === 1 ? 5 : 0); if (t % 7 === 0) marketDay(S, m); if (S.loan && m === 11) { const n = Math.min(S.loan, Math.round(S.stock.grain * .7)); S.stock.grain -= n; S.loan = 0; log(S, `借りていた穀物${n}を返した。`); } for (const b of S.b.filter(b => b.burn && t >= b.burn)) { b.ok = false; b.prog = 0; const l = S.stock.logs; remove(S, b.id); S.stock.logs = l; if (b.foe) { const n = { id: ++S.ids, k: b.k, x: b.x, y: b.y, ok: false, prog: 0, fix: 1 }; S.stock.logs = Math.max(0, l - Math.floor(B[b.k].logs / 2)); S.b.push(n); cells(b.k, b.x, b.y, i => { S.occ[i] = n.id; }); log(S, `焼け落ちた${B[b.k].n}を建て直す。`); } } }
    if (S.phase >= 4) { for (const k in aim) aim[k] += (S.law - 50) * .12; if (S.b.some(b => b.k === 'minster' && b.ok)) aim.faith += 8; } { const q = care(S); if (q) for (const k in aim) aim[k] += (k === 'faith' ? 8 : 3) * q; }
    if (S.phase === 5 && S.p.length >= CASTLE_POP && !S.done.castle) { S.done.castle = 1; log(S, `人口が${CASTLE_POP}人を超えた。「暮らし」の欄から、城を築ける。`, 'good'); }
    if (S.phase === 5) { prosperDay(S, m, d, aim); if (t % 5 === 0) wed(S); }
    for (const k in T) T[k] += (Math.max(0, aim[k]) - T[k]) * .006;
    for (const [p] of dead) for (const k in T) trust(S, k, cnt(S, 'church', 1) ? -.5 : -1.2);
    S.prom = S.prom.filter(q => {
      if (cnt(S, q.k, 1) >= q.n) { trust(S, q.side, 9); log(S, `約束を守った。${SIDES[q.side]}の信頼が増した。`, 'good'); return false; }
      if (t > q.by) { trust(S, q.side, -14); log(S, `約束の期日を過ぎた。${SIDES[q.side]}が失望している。`, 'bad'); return false; } return true;
    });
    if (m === 6 && d === 1) { S.wx = D_(S).wx[0] + rnd(S) * D_(S).wx[1]; log(S, S.wx < .88 ? '長雨が続く。今年の麦は実りが悪そうだ。' : S.wx > 1.08 ? '日差しと雨に恵まれた。今年は豊作になりそうだ。' : '麦は例年なみに育っている。', S.wx < .88 ? 'warn' : ''); }
    if (m === 9 && d === 30) S.sun = 0;
    if (D_(S).rent && food(S) < 1 && t % 2 === 0 && S.h.length > 6) { const h = S.h[S.h.length - 1]; log(S, `${h.n}の一家が、食べ物を求めて村を去った。`, 'bad'); leave(S, h); S.stat.left = (S.stat.left || 0) + 1; }
    if (d === 1) { if (m === 4) { for (const p of S.p) p.a++; for (const k of ['fuel', 'eat', 'homes', 'water', 'fields', 'trees', 'fish2', 'timber', 'buylogs']) if (S.rq[k] === 2) delete S.rq[k]; }
      for (const k in T) if (T[k] < 18) { const h = S.h.find(h => h.side === k); if (h && S.h.length > 4) { log(S, `${h.n}の一家が村を去った。`, 'bad'); leave(S, h); break; } } }
    if (d % 10 === 1) { if (!D_(S).raid && beauty(S) < 60) for (const k of ['view', 'lovely']) if (S.rq[k] === 2 && (k === 'lovely') === (S.phase >= 3)) delete S.rq[k];
      woodState(S); for (const [w, k] of [['hut', 'trees'], ['bridge', 'bridge'], ['plant', 'regrow']]) if (S.wd === w && S.rq[k] === 2) delete S.rq[k]; }
    for (const p of S.p) if (p.a > 61 && rnd(S) < .0004) { bury(S, p); S.p = S.p.filter(q => q !== p); S.stat.dead++; S.stat.causes['老い'] = (S.stat.causes['老い'] || 0) + 1; log(S, `${p.n}（${p.a}歳）が静かに息を引き取った。`); break; }
    S.h = S.h.filter(h => S.p.some(p => p.hh === h.id));
    if (m >= 3 && m <= 9) for (let k = 0; k < 24; k++) { const i = Math.floor(rnd(S) * N * N); if (S.T[i] === 3 && !S.occ[i] && !S.road[i] && !S.b.some(b => Math.hypot(b.x + 1 - X(i), b.y + 1 - Y(i)) < 4) && rnd(S) < .1) { S.T[i] = 2; S.dirty = 1; } }
    // 森番は、古い切り株にも若木を植えていく。森が地図の2割に戻るまで
    { let k = 0; for (const b of S.b) if (b.k === 'wood' && b.ok && b.lv) k += workers(S, b.id).length * b.lv * 2;
      if (k) { let w = 0; for (let i = 0; i < N * N; i++) if (S.T[i] === 2 || S.T[i] === 4) w++; if (w < N * N * .2) for (k = Math.min(k, 60); k > 0; k--) { const i = Math.floor(rnd(S) * N * N), x = X(i), y = Y(i);
        if (S.T[i] === 3 && rnd(S) < .25 && reach(S, x, y) && !S.occ[i] && !S.road[i] && !(S.wall && S.wall[i]) && !(S.wp && S.wp[i]) && !(S.plant && S.plant[i]) && !S.b.some(c => x > c.x - 4 && x < c.x + B[c.k].w + 3 && y > c.y - 4 && y < c.y + B[c.k].h + 3)) sapling(S, i); } } }
    if (!S.raid) mendPlan(S); garrison(S); for (const i in S.rp || {}) if (S.T[i] !== 2) pave(S, +i); else if (!S.mark[i]) S.mark[i] = 1;
    { const c = domOf(S, 'castle'), n = c ? knights(S).length + S.p.filter(p => p.rk === 'k').length : 0; if (n) S.stock.grain = Math.max(0, S.stock.grain - n * HAY); }
    if (S.duke <= 0 && !S.over) { S.over = { win: false, duke: 1 }; return; }
    if (S.ev) return;
    const el = t - S.v2, y = Math.floor(t / YEAR);
    for (const e of COUNCIL) { const key = e.id + (e.rep ? '_' + t : e.yearly ? `${y}_${e.yearly === 2 ? m : ''}` : ''); if (S.done[key] || (e.ph || 2) > S.phase || !e.when || !(e.now || t - S.lastEv >= 6) || !e.when(S, { m, d, el, y })) continue; S.done[key] = 1; S.ev = e.id; S.lastEv = t; return; }
  }
  const eldest = (S, k, n = 0) => { const p = S.p.filter(p => p.a >= 18 && sideOf(S, p) === k).sort((a, b) => b.a - a.a)[n] || S.p.find(adult); return `${p.n}（${p.a}歳・${SIDES[k]}）`; };
  const voices = (S, a, b) => [[eldest(S, a[0]), a[1]], [eldest(S, b[0]), b[1]]];
  const tr2 = (...l) => S => { for (const [k, d] of l) trust(S, k, d); };
  const promise = (S, k, n, days, side) => S.prom.push({ k, n, by: Math.floor(S.t) + days, side });
  const until = (S, days) => { const a = date({ t: Math.floor(S.t) + days }); return `${a.m}月${a.d}日`; };
  const COUNCIL = [
    { id: 'c_intro', title: '村のはじまり', text: '冬を越えた開拓地に、公から祝いの穀物が届いた。これからは「村」だ。家々は、祈る家、耕す家、作る家に分かれ、望むものも違いはじめている。次に目指すのは、市を開く特権。人口120、教会、皆の信頼などが要る。必要なものは「村」の欄で確かめられる。', opts: [{ s: '村づくりを始める', eff: '畑、教会、水車小屋、パン焼き窯が建てられる', f: S => {} }] },
    { id: 'c_first', when: (S, c) => c.el >= 3, title: '寄り合い：教会が先か、畑が先か', text: '最初の寄り合いは、夜まで続いた。人手も丸太も、一度に両方へは回せない。',
      who: S => voices(S, ['faith', '冬に亡くなる者があっても、弔う場所すらない。まず教会を。神の家のない村に、祝福はない'], ['field', '大麦をまけるのは5月までだ。畑を逃せば、来年の冬に弔う者が増えるだけだ']),
      opts: S => [
        { s: '教会を先に建てると約束する', eff: `祈る家 +8、耕す家 −8。教会を${until(S, 150)}までに`, f: S => { tr2(['faith', 8], ['field', -8])(S); promise(S, 'church', 1, 150, 'faith'); log(S, '寄り合いで、教会を先に建てると決めた。'); } },
        { s: '畑を先に開くと約束する', eff: `耕す家 +8、祈る家 −8。畑3枚を${until(S, 45)}までに`, f: S => { tr2(['faith', -8], ['field', 8])(S); promise(S, 'field', 3, 45, 'field'); log(S, '寄り合いで、畑を先に開くと決めた。'); } },
        { s: '両方とも約束する', eff: 'その場は収まる。守れなければ、どちらの信頼も大きく失う', f: S => { tr2(['faith', 3], ['field', 3])(S); promise(S, 'church', 1, 150, 'faith'); promise(S, 'field', 3, 45, 'field'); log(S, '寄り合いで、教会も畑も約束した。'); } }] },
    { id: 'c_rent', yearly: 1, now: 1, when: (S, c) => D_(S).rent && c.m === 11 && c.d >= 11, title: '聖マルティン祭の地代', text: S => `公の代官が馬で乗りつけた。「約束の地代を受け取りに来た」。${S.paid + S.debt ? '' : '免税が明けて初めての年なので、額は半分だ。'}${S.debt ? '滞納の分が上乗せされている。' : ''}`,
      opts: S => { const r = rent(S), l = Math.round(r * .4); return [
        { s: `穀物${r}で納める`, eff: '公の覚えが良くなる', need: { grain: r }, f: S => { S.paid++; S.debt = 0; S.duke = Math.min(100, S.duke + 10); log(S, `地代として穀物${r}を納めた。`); } },
        { s: `丸太${l}本で納める`, eff: '公の覚えは変わらない。冬の薪が心配になる', need: { logs: l }, f: S => { S.paid++; S.debt = 0; log(S, `地代として丸太${l}本を納めた。`); } },
        ...(S.phase >= 3 ? [{ s: `銀貨${Math.round(r * .8)}で納める`, eff: '公の覚えが少し良くなる。蔵は減らない', ok: S => S.money >= Math.round(r * .8), no: '銀貨が足りない', f: S => { S.money -= Math.round(r * .8); S.paid++; S.debt = 0; S.duke = Math.min(100, S.duke + 6); log(S, '地代を銀貨で納めた。'); } }] : []),
        { s: '待ってもらう', eff: `公の覚え −20（いま${S.duke}）。尽きれば任を解かれる。来年は5割増し`, f: S => { S.debt++; S.duke -= 20; log(S, '地代を待ってもらった。代官は不機嫌に帰った。', 'bad'); } }]; } },
    { id: 'c_new', yearly: 2, when: (S, c) => (c.m === 5 || c.m === 9 || S.phase === 5 && (c.m === 3 || c.m === 7)) && c.d >= 8 && c.el > 25 && mean(S) >= 30 && S.p.length < (S.phase === 5 ? POP_MAX - 60 : S.phase === 4 ? 340 : S.phase === 3 ? 230 : 180), title: '新しい入植者', text: S => `村の評判を聞いて、${come(S)}家族が荷車を引いてやって来た。いま空いている家は${vacant(S)}軒。食料は${Math.floor(food(S) / S.p.length / eat(S))}日分、畑は${cnt(S, 'field', 1)}枚（いまの人口なら${fieldNeed(S)}枚が目安）。${month(S) === 5 && food(S) / S.p.length / eat(S) < 75 ? '麦が実る7月まで、いまの蓄えでは足りない。' : ''}`,
      opts: S => { const n = come(S), h = Math.ceil(n / 2); return [
        { s: `${n}家族とも迎える`, eff: `家があと${Math.max(0, n - vacant(S))}軒要る。1家族につき穀物35を持参`, f: S => { arrive(S, n); log(S, `${n}家族を村に迎えた。`, 'good'); } },
        ...(n > 1 ? [{ s: `${h}家族だけ迎える`, eff: `家があと${Math.max(0, h - vacant(S))}軒要る`, f: S => { arrive(S, h); log(S, `${h}家族を村に迎えた。`, 'good'); } }] : []),
        { s: '今は迎えられない', eff: '備えは減らない。人も増えない', f: S => log(S, '入植者は別の村へ向かった。') }]; } },
    { id: 'c_mill', when: (S, c) => c.el > 75 && cnt(S, 'field', 1) >= 2 && !cnt(S, 'mill'), title: '寄り合い：水車か、新しい家か', text: '丸太の使い道で、寄り合いがまた割れた。',
      who: S => voices(S, ['craft', '収穫が来てから慌てても遅い。水車がなければ、女たちは秋じゅう石臼にかかりきりだ'], ['field', '村には人が要る。新しい家族が来ても、天幕で冬を越せとは言えまい']),
      opts: S => { const n = cnt(S, 'house', 1) + 3; return [
        { s: '水車小屋を約束する', eff: `作る家 +7、耕す家 −6。${until(S, 80)}までに`, f: S => { tr2(['craft', 7], ['field', -6])(S); promise(S, 'mill', 1, 80, 'craft'); log(S, '水車小屋を先に建てると決めた。'); } },
        { s: '家を3軒増やすと約束する', eff: `耕す家 +7、作る家 −6。${until(S, 80)}までに`, f: S => { tr2(['craft', -6], ['field', 7])(S); promise(S, 'house', n, 80, 'field'); log(S, '家を先に増やすと決めた。'); } }]; } },
    { id: 'c_sun', yearly: 1, when: (S, c) => c.m >= 7 && c.m <= 8 && S.b.filter(b => b.st === 'ripe').length >= 2, title: '寄り合い：日曜に麦を刈るか', text: '空の端に、黒い雲が見える。',
      who: S => voices(S, ['field', '雨が来れば穂が倒れる。日曜だろうと刈らせてくれ'], ['faith', '安息日に鎌を握れば、雨より重い罰がくだる']),
      opts: S => [
        { s: '日曜も刈る', eff: '刈り入れが速くなる。耕す家 +6、祈る家 −9', f: S => { S.sun = 1; tr2(['field', 6], ['faith', -9])(S); log(S, '日曜も鎌の音が響いた。'); } },
        { s: '日曜は休む', eff: '祈る家 +6、耕す家 −6', f: S => { tr2(['field', -6], ['faith', 6])(S); log(S, '日曜は鎌を置き、皆で祈った。'); } },
        { s: '司祭に許しを願う', eff: '教会へ穀物30を納める。刈り入れが速くなる。両方 +2', need: { grain: 30 }, ok: S => cnt(S, 'church', 1) > 0, no: '教会が要る', f: S => { S.sun = 1; tr2(['field', 2], ['faith', 2])(S); log(S, '司祭の許しを得て、日曜も刈った。'); } }] },
    { id: 'c_feast', yearly: 1, when: (S, c) => c.m === 10 && c.d >= 5 && S.harv > 0, title: '寄り合い：収穫をどうする', text: S => `今年の収穫が終わった。刈り取った穀物は、これまでに合わせて${Math.round(S.harv)}。`,
      who: S => voices(S, ['craft', '春から働きづめだ。一晩くらい、皆で腹いっぱい食べて踊りたい'], ['field', '冬は長い。浮かれて食べた分を、二月に悔やむことになる']),
      opts: S => { const n = Math.round(S.p.length * 1.5); return [
        { s: '収穫祭を開く', eff: `穀物 −${n}。作る家 +9、祈る家 +5`, need: { grain: n }, f: S => { tr2(['craft', 9], ['faith', 5])(S); log(S, '広場で収穫祭が開かれた。夜ふけまで笛が鳴っていた。', 'good'); } },
        { s: '冬のために蓄える', eff: '耕す家 +5、作る家 −6', f: S => { tr2(['field', 5], ['craft', -6])(S); log(S, '収穫はすべて冬の蓄えに回した。'); } }]; } },
    { id: 'c_theft', when: (S, c) => c.m === 1 && c.d >= 8, title: '裁き：消えた穀物', text: S => { const h = thief(S); return `蔵の穀物が減っていた。${h.n}が夜中に運び出したと認めた。「子どもが、腹を空かせて眠れなかった」。あなたが裁かなければならない。`; },
      who: S => voices(S, ['faith', '飢えた者が食べ物を取るのは、罪とは言えません'], ['field', '見逃せば、明日は蔵が空になる。村の決まりを示すべきだ']),
      opts: S => [
        { s: '春まで村の仕事で償わせる', eff: '皆が納得しやすい。どの家も +1', f: S => { tr2(['faith', 1], ['field', 1], ['craft', 1])(S); log(S, `${thief(S).n}は村の仕事で償うことになった。`); } },
        { s: '許し、穀物20を与える', eff: '祈る家 +8、耕す家 −7', need: { grain: 20 }, f: S => { tr2(['faith', 8], ['field', -7])(S); log(S, `${thief(S).n}を許し、穀物を分けた。`); } },
        { s: '一家を村から追放する', eff: '一家が去る。耕す家 +6、祈る家 −12', f: S => { const h = thief(S); tr2(['faith', -12], ['field', 6])(S); log(S, `${h.n}の一家を、雪の中へ追放した。`, 'bad'); leave(S, h); } }] },
    { id: 'c_slav', when: (S, c) => c.el > 330 && c.m >= 3 && c.m <= 6 && S.rel >= 0, title: 'ブジェジナ村からの三家族', text: 'ブジェジナ村の若い三家族が、この村で暮らしたいと申し出た。言葉も祭りも少し違うが、この土地のことは誰よりよく知っている。',
      who: S => voices(S, ['faith', '暦も祈りの言葉も違う者たちです。子どもたちが迷います'], ['craft', '腕のいい者に、生まれは関係ない。森の道も川の癖も、教わることばかりだ']),
      opts: S => [
        { s: '習わしごと迎え入れる', eff: '3家族が加わる。作る家 +5、祈る家 −6。採集と漁のこつを教わる', f: S => { arrive(S, 3, true); S.rel = 2; S.tip = 1; tr2(['craft', 5], ['faith', -6])(S); log(S, 'ブジェジナ村の三家族を迎え入れた。', 'good'); } },
        { s: '村の習わしに従うなら迎える', eff: '1家族だけが加わる。祈る家 +3', f: S => { arrive(S, 1, true); trust(S, 'faith', 3); log(S, 'ブジェジナ村の一家族が加わった。'); } },
        { s: '断る', eff: '作る家 −5。隣村との仲が冷える', f: S => { S.rel = -1; trust(S, 'craft', -5); log(S, 'ブジェジナ村の若者たちは帰っていった。'); } }] },
    { id: 'c_wood', when: (S, c) => c.el > 330 && c.m >= 3 && c.m <= 6 && S.rel < 0, title: '森の境', text: 'ブジェジナ村の人々が、伐採地の縁に杭を打っていた。「ここから先は、我らの森だ」。',
      opts: S => [
        { s: '丸太40本を贈り、境を取り決める', eff: '隣村と和解する。どの家も +2', need: { logs: 40 }, f: S => { S.rel = 1; tr2(['faith', 2], ['field', 2], ['craft', 2])(S); log(S, 'ブジェジナ村と和解し、森の境を定めた。', 'good'); } },
        { s: '杭を抜かせる', eff: '作る家 +4、祈る家 −6。公の覚え −5', f: S => { tr2(['craft', 4], ['faith', -6])(S); S.duke -= 5; log(S, '森の境の杭を抜いた。争いの火種が残った。'); } }] },
    { id: 'c_lord', yearly: 1, when: (S, c) => (D_(S).raid === 2 || D_(S).raid === 1 && S.phase === 5) && c.m === 6 && c.d >= 5 && c.el > 60 && !S.raid && !S.raidAt, title: '隣の領主の使い', text: S => `鎧の男が馬上から告げた。「この森はわが主の狩り場だ。穀物${toll(S)}を差し出せ。さもなくば兵を送る」。`,
      opts: S => [
        { s: `穀物${toll(S)}を渡す`, eff: '今年は攻めてこない。耕す家 −5', need: { grain: toll(S) }, f: S => { trust(S, 'field', -5); log(S, '隣の領主に穀物を渡した。'); } },
        { s: '公に訴え出る', eff: `公の覚え −15（いま${S.duke}）。争いは公が収める`, ok: S => S.duke >= 50, no: '公の覚えが50要る', f: S => { S.duke -= 15; log(S, '公の仲裁で、隣の領主は手を引いた。', 'good'); } },
        { s: '断る', eff: `25日ほどで兵およそ${lordN(S)}人が攻めてくる。どの家も +3`, f: S => { tr2(['faith', 3], ['field', 3], ['craft', 3])(S); warn(S, 25, lordN(S), true); } }] },
    { id: 'c_charter', now: 1, when: S => S.phase === 2 && !S.over && goals(S).every(g => g.v >= g.n), title: '市の特権', text: '公の使者が、封蝋のついた羊皮紙を広げた。「この村に、毎週の市を開くことを許す」。広場がどよめいた。', opts: [{ s: '羊皮紙を受け取る', eff: '「村」の段階を達成', f: S => { S.over = { win: true, stage: 2 }; log(S, '公から市を開く特権を得た。村は市場町への一歩を踏み出した。', 'good'); } }] },
  ];
  // ===== 第3章「市場町」 =====
  COUNCIL.push(
    { id: 'm_intro', ph: 3, title: '市場町のはじまり', text: '羊皮紙の知らせは川を下り、商人の耳に届いた。これからは銀貨が町を動かす。新しく「商う家」が力を持ち、組合をつくりたいという声も上がるだろう。目指すのは都市法。人口200、町家10軒、組合2つ、銀貨500、そして皆の信頼が要る。', opts: [{ s: '市場町づくりを始める', eff: '市場広場、羊小屋、織物小屋、醸造所、鍛冶屋が建てられる', f: S => {} }] },
    { id: 'm_toll', ph: 3, when: (S, c) => cnt(S, 'market', 1), title: '寄り合い：市場税をいくらにするか', text: '初めての市を前に、税の高さで声が割れた。後から「市」の欄でも変えられる。',
      who: S => voices(S, ['trade', '税が軽ければ、荷車は遠くからでも来る。まず客を呼ぶことだ'], ['field', '広場をつくったのは皆の丸太だ。よそ者から取らずに、誰から取る']),
      opts: S => [[5, '軽く', '商人が多く来る。商う家 +6、耕す家 −4', ['trade', 6], ['field', -4]], [10, 'ほどほどに', '釣り合いを取る', ['trade', 1], ['field', 1]], [15, '重く', '税収は多いが商人は減る。耕す家 +6、商う家 −8', ['field', 6], ['trade', -8]]].map(([n, s, eff, ...l]) => ({ s: `${s}（${n}分の一割合い）`.replace(/（.*）/, `（100につき${n}）`), eff, f: S => { S.toll = n; tr2(...l)(S); log(S, `市場税を100につき${n}と決めた。`); } })) },
    { id: 'm_craft', ph: 3, yearly: 1, when: (S, c) => !S.guild.craft && (cnt(S, 'weave', 1) || cnt(S, 'smith', 1)) && cnt(S, 'market', 1), title: '組合の願い：職人たち', text: '職人たちが、組合の印を押した文書を持ってきた。認めれば、町で品物を作れるのは組合の者だけになる。',
      who: S => voices(S, ['craft', '腕の悪い者が安物を売れば、町の名が落ちる。親方が品を確かめ、弟子を育てる'], ['trade', '値を吊り上げるための集まりだ。安く良い物を作る者が、締め出される']),
      opts: S => [
        { s: '組合を認める', eff: '職人の品が2割高く売れる。作る家 +9、商う家 −8', f: S => { S.guild.craft = 1; tr2(['craft', 9], ['trade', -8])(S); log(S, '職人組合を認めた。', 'good'); } },
        { s: 'よそ者の弟子入りも許すなら認める', eff: '1割高く売れる。銀貨40で親方の家を整える。作る家 +3', ok: S => S.money >= 40, no: '銀貨40が要る', f: S => { S.money -= 40; S.guild.craft = 2; tr2(['craft', 3], ['trade', 1])(S); log(S, '弟子を広く受け入れる職人組合を認めた。', 'good'); } },
        { s: '認めない', eff: '商う家 +6、作る家 −9。来年また願い出る', f: S => { tr2(['craft', -9], ['trade', 6])(S); log(S, '職人組合の願いを退けた。'); } }] },
    { id: 'm_trade', ph: 3, yearly: 1, when: (S, c) => !S.guild.trade && S.sold > 250, title: '組合の願い：商人たち', text: '商人たちは、荷を運ぶ道の安全と、市での優先を求めている。',
      who: S => voices(S, ['trade', '仲間で護衛を雇えば、遠くの大市にも行ける。町に来る荷は倍になる'], ['field', '麦の値まで、あの連中に決められてはたまらない']),
      opts: S => [
        { s: '組合を認める', eff: '市の取引が3割増える。商う家 +8、耕す家 −7', f: S => { S.guild.trade = 1; tr2(['trade', 8], ['field', -7])(S); log(S, '商人組合を認めた。', 'good'); } },
        { s: '麦の値には口を出さないなら認める', eff: '取引が2割増える。商う家 +2、耕す家 +1。銀貨40を護衛に出す', ok: S => S.money >= 40, no: '銀貨40が要る', f: S => { S.money -= 40; S.guild.trade = 2; tr2(['trade', 2], ['field', 1])(S); log(S, '麦の値を除いて、商人組合を認めた。', 'good'); } },
        { s: '認めない', eff: '耕す家 +5、商う家 −9。来年また願い出る', f: S => { tr2(['field', 5], ['trade', -9])(S); log(S, '商人組合の願いを退けた。'); } }] },
    { id: 'm_scale', ph: 3, when: (S, c) => S.t - S.v3 > 120 && S.sold > 80, title: '裁き：軽い分銅', text: '市で、分銅の底が削られているのが見つかった。売り手はこの町の商人だった。「どこの町でもやっていることだ」と、悪びれない。',
      who: S => voices(S, ['faith', '偽りの秤は、神の忌まれるものです'], ['trade', '町の恥を広場でさらせば、客が逃げる。内々に済ませてくれ']),
      opts: S => [
        { s: '広場でさらし、罰金を取る', eff: '銀貨 +40。祈る家 +5、商う家 −7', f: S => { S.money += 40; tr2(['faith', 5], ['trade', -7])(S); log(S, '偽の分銅を使った商人を広場で裁いた。'); } },
        { s: '町の正しい秤を広場に置く', eff: '銀貨 −35。どの家も +2', ok: S => S.money >= 35, no: '銀貨35が要る', f: S => { S.money -= 35; for (const k in S.trust) trust(S, k, 2); log(S, '誰でも使える町の秤を広場に置いた。', 'good'); } },
        { s: '内々に済ませる', eff: '商う家 +3、祈る家 −6、耕す家 −4', f: S => { tr2(['trade', 3], ['faith', -6], ['field', -4])(S); log(S, '分銅の件は内々に済ませた。'); } }] },
    { id: 'm_fair', ph: 3, yearly: 1, when: (S, c) => c.m === 6 && c.d >= 14 && cnt(S, 'market', 1), title: '聖ヨハネ祭の大市', text: '夏至の祭りに合わせて大市を開けば、遠くの商人も集まる。ただし、宿も酒も町が用意しなければならない。',
      opts: S => [
        { s: '大市を開く', eff: '銀貨 −30、ビール −20。3回の市で取引が倍になる。商う家と作る家 +5', need: { beer: 20 }, ok: S => S.money >= 30, no: '銀貨30が要る', f: S => { S.money -= 30; S.fair = Math.floor(S.t) + 21; tr2(['trade', 5], ['craft', 5])(S); log(S, '聖ヨハネ祭の大市が始まった。', 'good'); } },
        { s: '静かに祈って過ごす', eff: '祈る家 +5、商う家 −4', f: S => { tr2(['faith', 5], ['trade', -4])(S); log(S, '夏至の夜、皆で静かに祈った。'); } }] },
    { id: 'm_fire', ph: 3, yearly: 1, when: (S, c) => D_(S).rent && S.t - S.v3 > 70 && (c.m === 12 || c.m <= 2) && c.d >= 14 && !S.raid && origin(S), title: '火事だ！', text: S => `夜中に鐘が鳴った。かまどの火が藁屋根に燃え移っている。${wet(S, origin(S)) ? 'さいわい、近くに井戸がある。' : 'いちばん近い井戸まで、だいぶ離れている。'}`,
      opts: S => [
        { s: '桶の列をつくって消す', eff: wet(S, origin(S)) ? '井戸が近い。家を失わずに消せる' : '井戸が遠い。家を3軒失う', f: S => { const o = origin(S); if (wet(S, o)) { for (const k in S.trust) trust(S, k, 2); log(S, '井戸の水で、火は燃え広がる前に消えた。', 'good'); } else burn(S, o, 3); } },
        { s: '隣の家を壊して食い止める', eff: '確実に止まる。家を2軒失う', f: S => burn(S, origin(S), 2) }] },
    { id: 'm_grain', ph: 3, yearly: 1, when: (S, c) => cnt(S, 'market', 1) && S.t - S.v3 > 30 && food(S) < S.p.length * eat(S) * 35 && (c.m >= 1 && c.m <= 7), title: '蔵の底が見えた', text: S => `いまの食料は、あと${Math.floor(food(S) / S.p.length / eat(S))}日分しかない。川下の穀物商が、船を出してもよいと言っている。`,
      who: S => voices(S, ['trade', '借りてでも買うべきだ。飢えた町に客は来ない'], ['field', '秋に返す麦は、来年の冬の麦だ。それを忘れるな']),
      opts: S => { const n = Math.round(S.p.length * eat(S) * 60), c = Math.round(n * .25); return [
        { s: `銀貨${c}で穀物${n}を買う`, eff: '60日分。どの家も +2', ok: S => S.money >= c, no: '銀貨が足りない', f: S => { S.money -= c; S.stock.grain += n; for (const k in S.trust) trust(S, k, 2); log(S, `船で穀物${n}が届いた。`, 'good'); } },
        { s: `穀物${n}を借りる`, eff: `11月に${Math.round(n * 1.2)}を返す。耕す家 −4`, f: S => { S.stock.grain += n; S.loan = Math.round(n * 1.2); trust(S, 'field', -4); log(S, `穀物${n}を借りた。11月に${S.loan}を返す。`, 'warn'); } },
        { s: '蔵の分だけで耐える', eff: '祈る家 +3。尽きれば家族が去っていく', f: S => { trust(S, 'faith', 3); log(S, '借りずに、蔵の分だけで耐えることにした。', 'warn'); } }]; } },
    { id: 'm_bread', ph: 3, yearly: 1, when: (S, c) => S.t - S.v3 > 150 && c.m === 3 && c.d >= 5 && cnt(S, 'bake', 1), title: '寄り合い：パンの値段', text: '春先の蔵が軽くなり、パン焼きたちが値上げを申し出た。',
      who: S => voices(S, ['craft', '薪も粉も高くなった。今の値では、焼くほど損をする'], ['faith', '貧しい者の口に入る物です。値を上げれば、まず子どもが飢えます']),
      opts: S => [
        { s: '値上げを許す', eff: '銀貨 +25。作る家 +5、祈る家 −6', f: S => { S.money += 25; tr2(['craft', 5], ['faith', -6])(S); log(S, 'パンの値上げを許した。'); } },
        { s: '値を決めて守らせる', eff: '祈る家 +5、作る家 −6', f: S => { tr2(['craft', -6], ['faith', 5])(S); log(S, 'パンの値と重さを、町の決まりにした。'); } },
        { s: '町の銀貨で差額を払う', eff: '銀貨 −50。両方 +3', ok: S => S.money >= 50, no: '銀貨50が要る', f: S => { S.money -= 50; tr2(['craft', 3], ['faith', 3])(S); log(S, 'パンの差額を町が払った。'); } }] },
    { id: 'm_city', ph: 3, now: 1, when: S => S.phase === 3 && !S.over && goals(S).every(g => g.v >= g.n), title: '都市法', text: '公の前で、銀貨500が数えられた。書記が読み上げる。「この町の者は、マクデブルクの法により、みずからを裁き、みずからを治める」。', opts: [{ s: '都市法を受け取る', eff: '銀貨 −500。「市場町」の段階を達成', f: S => { S.money -= 500; S.over = { win: true, stage: 3 }; log(S, '都市法を授かった。町は、みずからを治める。', 'good'); } }] },
  );
  // 作る物：in を使って out を n 個
  const RECIPE = {
    quarry: { in: {}, out: 'stone', n: 3, w: 4, cap: (S, b) => QUARRY[b.lv || 0].cap, act: '石を切っている' },
    fold: { in: { grain: 1 }, out: 'wool', n: 5, w: 5, cap: S => Math.max(120, S.h.length * .8), act: '羊の世話をしている' }, weave: { in: { wool: 4 }, out: 'cloth', n: 2, w: 3.5, act: '布を織っている' },
    hen: { in: { grain: 5 }, out: 'egg', n: 32, w: 4, cap: S => Math.max(150, S.p.length * 3), meat: [5, 30], act: '鶏の世話をしている' }, cow: { in: { grain: 8 }, out: 'milk', n: 45, w: 5, cap: S => Math.max(150, S.p.length * 3), meat: [4, 75], act: '牛の世話をしている' },
    brew: { in: { grain: 10, fire: 1 }, out: 'beer', n: 9, w: 3.5, cap: S => Math.max(120, S.h.length * 1.5), act: 'ビールを仕込んでいる' }, smith: { in: { iron: 2, fire: 2 }, out: 'tools', n: 2, w: 4, cap: (S, b) => SMITH[b.lv || 0].cap, act: '鉄を打っている' },
  };
  // 売り買いできる物：[基準の値, 1回の市で動く量]
  const GOODS = { logs: [1.6, 20], fire: [.6, 30], grain: [1, 70], meat: [1.3, 15], fish: [1.1, 25], egg: [1.2, 20], milk: [.9, 20], wool: [3, 15], cloth: [9, 8], beer: [2.4, 20], iron: [8, 8], tools: [15, 5], stone: [2.5, 25] };
  const goodsOf = S => Object.keys(GOODS).filter(k => k !== 'stone' || S.phase >= 4);
  const near7 = (S, b) => !!serve(S, 'well', b);
  const wet = (S, b) => !!b && near7(S, b);
  function covered(S) { const h = S.b.filter(isHome); return h.length ? Math.round(h.filter(b => near7(S, b)).length / h.length * 100) : 0; }
  const origin = S => { const h = S.b.filter(b => isHome(b) && b.k !== 'stoneh' && b.k !== 'block' && b.ok && !b.burn); return h[(Math.floor(S.t / YEAR) * 7 + S.p.length) % Math.max(1, h.length)]; };
  function burn(S, o, n) { const l = S.b.filter(b => isHome(b) && b.k !== 'stoneh' && b.k !== 'block' && b.ok && !b.burn).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)).slice(0, n); for (const b of l) b.burn = Math.floor(S.t) + 6; delete S.rq.homes; log(S, `火事で家を${l.length}軒失う。`, 'bad'); }
  const visit = S => { const m = month(S); return { 5: 1.25, 10: 1, 15: .72 }[S.toll] * (S.guild.trade ? S.guild.trade === 1 ? 1.3 : 1.2 : 1) * (S.t < (S.fair || 0) ? 2 : 1) * (m === 12 || m <= 2 ? .6 : 1) * (.75 + S.trust.trade / 200) * (led(S, 'trade') ? 1.2 : 1) * (S.phase === 5 ? 1.15 + .08 * ((domOf(S) || {}).lv || 0) : 1); };
  const priceOf = (S, k) => GOODS[k][0] * (S.price[k] || 1) * (['cloth', 'tools', 'beer'].includes(k) && S.guild.craft ? S.guild.craft === 1 ? 1.2 : 1.1 : 1);
  const LARDER_SELL = ['grain', 'meat', 'fish', 'egg', 'milk'];
  const FEE = 1.3;   // 買うときは、商人の運び賃が乗る
  // 次の市で動く数。+ は買う、− は売る。why は動かない理由
  function deal(S, k, v, money) {
    let lot = Math.max(1, Math.round(GOODS[k][1] * v)); const r = S.trade[k] || {}, p = priceOf(S, k), out = (n, s, why) => ({ n, s, why, lot, p });   // 人口が多いほど一度に多く動く。余った食べ物は、余りの4分ほどをまとめて売る
    if (r.m === 'sell') { const keep = Math.max(r.keep, held(S, k)), ex = S.stock[k] - keep; lot = Math.round(lot * Math.max(1, S.p.length / 400)); if (LARDER_SELL.includes(k)) lot = Math.max(lot, Math.round(ex * .04 * Math.min(1.5, v))); const n = Math.min(lot, Math.floor(S.stock[k] - keep)); return n > 0 ? out(-n, n * p, n === lot ? 'lot' : '') : out(0, 0, 'keep'); }
    if (r.m === 'buy') { lot = Math.round(lot * Math.max(1, S.p.length / 400)); const a = Math.min(lot, Math.ceil(r.keep - S.stock[k])), n = Math.min(a, Math.floor(money / (p * FEE))); return n > 0 ? out(n, -n * p * FEE, n < a ? 'poor' : n === lot ? 'lot' : '') : out(0, 0, a > 0 ? 'poor' : 'full'); }
    return out(0, 0, '');
  }
  function forecast(S) { const v = visit(S), o = {}; let m = S.money, sum = 0; for (const k of goodsOf(S)) { const d = o[k] = deal(S, k, v, m); m += d.s; sum += d.s; } return { o, sum }; }
  function marketDay(S, m) {
    if (!cnt(S, 'market', 1) || S.raid) return;
    const v = visit(S), L = [], start = S.money;
    for (const k of goodsOf(S)) {
      const { n: q, lot, p } = deal(S, k, v, S.money), n = Math.abs(q);
      if (q < 0) { S.stock[k] -= n; S.money += n * p; S.sold += n * p; S.price[k] = (S.price[k] || 1) * (1 - .1 * n / lot); L.push({ k, n: -n, s: n * p }); }
      if (q > 0) { S.stock[k] += n; S.money -= n * p * FEE; S.sold += n * p * .5; S.price[k] = (S.price[k] || 1) * (1 + .06 * n / lot); L.push({ k, n, s: -n * p * FEE }); }
      S.price[k] = Math.max(.4, Math.min(1.7, (S.price[k] || 1) + (1 - (S.price[k] || 1)) * .1 + (rnd(S) - .5) * .08));
    }
    // 町の人が買う分と、市場税
    for (const [k, per] of Object.entries(PER)) { const need = S.h.length * per, n = Math.min(need, Math.max(0, S.stock[k] - held(S, k))); S.stock[k] -= n; S.money += n * priceOf(S, k) * .5; S.want[k] += ((need ? n / need : 0) - S.want[k]) * .3; }
    S.stock.tools = Math.max(Math.min(S.stock.tools, held(S, 'tools')), S.stock.tools - S.p.length * (S.phase === 5 ? .004 : .008));
    const tax = S.p.length * .05 * S.toll / 10 * v + (cnt(S, 'hall', 1) ? S.p.length * .07 : 0); S.money += tax;
    S.mk = { t: Math.floor(S.t), L, tax, net: S.money - start };
  }
  const KEEP_MAX = 9999999;   // 売り買いの欄に入れられる量
  function setTrade(S, k, m, d = 0) { const r = S.trade[k] = S.trade[k] || { m: '', keep: { logs: 80, fire: 400, grain: 600, meat: 100, fish: 100, egg: 60, milk: 60, iron: 12, cloth: 6, beer: 30, wool: 20, tools: 10, stone: 150 }[k] }; if (m !== undefined) r.m = r.m === m ? '' : m; r.keep = Math.max(0, Math.min(KEEP_MAX, r.keep + d)); requests(S); }
  function setKeep(S, k, n) { if (!S.trade[k] || !Number.isFinite(n)) return; S.trade[k].keep = Math.max(0, Math.min(KEEP_MAX, Math.round(n))); requests(S); }
  function setToll(S, n) { if (n === S.toll) return; trust(S, 'trade', n > S.toll ? -6 : 3); trust(S, 'field', n > S.toll ? 3 : -3); S.toll = n; log(S, `市場税を100につき${n}に変えた。`); }
  function fixTown(S) { for (const k of ['wool', 'cloth', 'beer', 'iron', 'tools', 'stone']) S.stock[k] = S.stock[k] || 0; }
  function startTown(S) {
    S.phase = 3; S.over = null; S.v3 = S.lastEv = Math.floor(S.t); S.money = 120; S.trade = {}; S.price = {}; S.sold = 0; S.toll = 10; S.guild = {}; S.want = { beer: .5, cloth: .5 }; fixTown(S);
    S.trust.trade = 50; S.h.forEach((h, i) => { if (i % 5 === 2) h.side = 'trade'; }); S.prom = []; S.raid = null; for (const b of S.b) delete b.aim; if (S.rq.fields === 2) delete S.rq.fields;
    S.ev = 'm_intro'; log(S, '村は市を開く「市場町」になった。', 'good'); requests(S);
  }
  // ===== 第4章「自治都市」 =====
  // 町を囲む市壁の線。家と町の建物を囲み、途中の建物や畑は内側に入れる
  function ring(S, bankToo) {
    const M = N + 4, K = (x, y) => (y + 2) * M + x + 2, A = new Uint8Array(M * M), inn = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1;   // 地図の端のマスは、壁の線のために空けておく
    const fill = (b, r) => { const d = B[b.k]; for (let y = b.y - r; y < b.y + d.h + r; y++) for (let x = b.x - r; x < b.x + d.w + r; x++) if (inn(x, y) || inside(x, y) && x >= b.x && y >= b.y && x < b.x + d.w && y < b.y + d.h) A[K(x, y)] = 1; };
    const KEY = ['market', 'hall', 'church', 'minster', 'store', 'hosp', 'dom', 'kontor'], far = S.phase === 5 ? 24 : 15;
    for (const b of S.b) if (west(b.x, b.y) && (isHome(b) ? Math.hypot(b.x - CAMP.x, b.y - CAMP.y) < far : KEY.includes(b.k))) fill(b, 2);
    // 対岸：家の集まりのまんなかから測る。家も町の建物もなければ、畑のほかの建物を囲む
    const ea = S.br ? S.b.filter(b => b.k !== 'bridge' && b.k !== 'field' && east(b.x, b.y)) : [], eh = ea.filter(isHome), mid = k => eh.map(b => b[k]).sort((a, b) => a - b)[eh.length >> 1];
    const el = ea.filter(b => isHome(b) ? Math.hypot(b.x - mid('x'), b.y - mid('y')) < far : KEY.includes(b.k)); for (const b of el.length ? el : ea) fill(b, 2);
    let smooth = () => false;
    if (bankToo) {   // 町を丸ごと囲む：家や町の建物から8マスまでの建物をつぎつぎに加え、線のくぼみや小さな輪をならす
      const all = S.b.filter(b => b.k !== 'bridge' && b.k !== 'field'), near = (a, b) => Math.max(a.x - b.x - B[b.k].w, b.x - a.x - B[a.k].w, a.y - b.y - B[b.k].h, b.y - a.y - B[a.k].h) < 8, q = all.filter(b => isHome(b) || A[K(b.x, b.y)]), has = new Set(q);
      while (q.length) { const a = q.pop(); for (const b of all) if (!has.has(b) && west(a.x, a.y) === west(b.x, b.y) && near(a, b)) { has.add(b); q.push(b); } } for (const b of has) fill(b, 2);
      const R = 3, go = (src, hit) => { const o = new Uint8Array(M * M), h = new Uint8Array(M * M); for (const [f, e, s] of [[src, h, 1], [h, o, M]]) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let v = 0; for (let d = -R; d <= R; d++) { const c = s === 1 ? x + d : y + d; if (c >= 0 && c < M && f[y * M + x + d * s] === hit) { v = 1; break; } } e[y * M + x] = v ? hit : 1 - hit; } return o; };
      smooth = () => { const big = go(go(A, 1), 0); let n = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (big[K(x, y)] && inn(x, y) && !A[K(x, y)]) { A[K(x, y)] = 1; n++; } return n > 0; }; smooth();
    }
    if (!S.nocamp) for (let y = -4; y < 5; y++) for (let x = -4; x < 5; x++) A[K(CAMP.x + x, CAMP.y + y)] = 1;
    for (let pass = 0; pass < 60; pass++) {
      const out = new Uint8Array(M * M), q = [0]; out[0] = 1; while (q.length) { const c = q.pop(), x = c % M, y = Math.floor(c / M); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = y + b, j = v * M + u; if (u >= 0 && v >= 0 && u < M && v < M && !A[j] && !out[j]) { out[j] = 1; q.push(j); } } }
      const L = [], hit = new Set();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (out[K(x, y)] && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => !out[K(x + a, y + b)])) { const i = I(x, y); if (!west(x, y) && !(ea.length && east(x, y))) continue; const o = S.occ[i]; if (o) { const b = S.b.find(b => b.id === o); if (b && b.k !== 'bridge') hit.add(b); } else L.push(i); }
      if (!hit.size && pass < 50 && smooth()) continue;
      if (!hit.size || pass === 59) {
        // 川岸も閉じる：囲みの内側で、川か橋に触れる陸のマス。橋のたもとは門にする
        if (bankToo) { const has = new Set(L), wet = (u, v) => inside(u, v) && (S.T[I(u, v)] === 1 || S.br && S.br[I(u, v)]); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = I(x, y); if (out[K(x, y)] || wet(x, y) || S.occ[i] || has.has(i) || isCamp(S, x, y) || !west(x, y) && !(ea.length && east(x, y))) continue; if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => wet(x + a, y + b))) L.push(i); } }
        return L;
      }
      for (const b of hit) fill(b, 0);
    }
  }
// kind 2 石壁、1 木柵。bankToo なら川岸にも引く
  function planRing(S, kind = 2, bankToo) {
    let n = 0; S.wp = S.wp || {};
    const L = ring(S, bankToo);
    // 橋の両端には門をひとつずつ。正面が建物なら、その脇のマスにする
    if (bankToo) for (const b of S.b) if (b.k === 'bridge' && b.ok) for (const [u, v] of [[b.x - 1, b.x], [b.x + B.bridge.w, b.x + B.bridge.w - 1]]) { const c = best(L.filter(i => Math.abs(X(i) - v) < 2 && Math.abs(Y(i) - b.y) < 2), i => Math.abs(X(i) - u) + Math.abs(Y(i) - b.y) * 1.5); if (c !== null) (S.gate = S.gate || {})[c] = 1; }
    for (const i of L) {
      if (kind === 2 ? S.ws && S.ws[i] || S.wp[i] === 2 : hasWall(S, i)) continue; S.wp[i] = kind; if (S.T[i] === 2) S.mark[i] = 1; n++;
    }
    requests(S); return n;
  }
  // 門：壁か柵（予定でもよい）の1マスを、人が通れる門にする。もう一度選ぶと、ただの壁に戻る。道が通る所もひとりでに門になる
  const isGate = (S, i) => !!(S.road[i] || S.gate && S.gate[i]), hasWall = (S, i) => !!(S.wall && S.wall[i] || S.wp && S.wp[i]);
  function setGate(S, i) { if (!hasWall(S, i)) return 0; if (isGate(S, i)) { if (S.gate) delete S.gate[i]; delete S.road[i]; return -1; } (S.gate = S.gate || {})[i] = 1; return 1; }
  // 道と壁を1マス敷けるか。0 敷けない、1 敷ける、2 もう敷いてある（通り抜けはできる）
  function canLay(S, k, i) {
    const x = X(i), y = Y(i); if (!reach(S, x, y)) return 0; if (k === 'road' && (S.br && S.br[i] || S.road[i] || S.rp && S.rp[i])) return 2;
    if (k === 'swall' && (S.ws && S.ws[i] || S.wp && S.wp[i] === 2) || k === 'wall' && hasWall(S, i)) return 2;
    if (S.occ[i] || S.T[i] === 1 || isCamp(S, x, y)) return 0; return 1;   // 木は印をつけて伐り、苗木は抜く
  }
  function layCell(S, k, i) {
    if (canLay(S, k, i) !== 1) return false; if (k === 'road') { if (S.T[i] === 2) { (S.rp = S.rp || {})[i] = 1; S.mark[i] = 1; } else pave(S, i); return true; }
    (S.wp = S.wp || {})[i] = k === 'swall' ? 2 : 1; if (S.T[i] === 2) S.mark[i] = 1; return true;
  }
  // 始点から終点まで、縦と横だけで結ぶ。建物などはよけ、曲がる回数を少なくする
  function route(S, k, a, b) {
    if (!canLay(S, k, a) || !canLay(S, k, b)) return null; if (a === b) return [a];
    const V = [[1, 0], [-1, 0], [0, 1], [0, -1]], d = new Float64Array(N * N * 4).fill(Infinity), p = new Int32Array(N * N * 4).fill(-1), Q = [], put = (c, s) => { (Q[c] = Q[c] || []).push(s); };
    for (let v = 0; v < 4; v++) { d[a * 4 + v] = 0; put(0, a * 4 + v); }
    for (let c = 0; c < Q.length; c++) for (let n = 0; n < (Q[c] || []).length; n++) {
      const s = Q[c][n], i = s >> 2, v = s & 3; if (d[s] < c) continue;
      if (i === b) { const r = []; for (let q = s; q >= 0; q = p[q]) if (r[r.length - 1] !== q >> 2) r.push(q >> 2); return r.reverse(); }
      for (let w = 0; w < 4; w++) { const x = X(i) + V[w][0], y = Y(i) + V[w][1]; if (!inside(x, y)) continue; const j = I(x, y); if (!canLay(S, k, j)) continue; const e = c + 2 + (w !== v && i !== a ? 5 : 0) + (k !== 'swall' && S.T[j] === 2 ? 1 : 0), q = j * 4 + w; if (e < d[q]) { d[q] = e; p[q] = s; put(e, q); } }
    }
    return null;
  }
  // 道、木柵、石壁と、その予定を取り除く。what: all, road, wall。石壁は石1、木柵は丸太1が戻る
  function raze(S, i, what = 'all') {
    let n = 0; if (what !== 'road' && S.rb) delete S.rb[i]; if (what !== 'wall' && S.road[i]) { delete S.road[i]; n = 1; } if (what !== 'wall' && S.rp && S.rp[i]) { delete S.rp[i]; if (!(S.wp && S.wp[i])) delete S.mark[i]; n = 1; }
    if (what !== 'road') { if (S.gate) delete S.gate[i]; if (S.wall && S.wall[i]) { if (S.ws && S.ws[i]) { delete S.ws[i]; S.stock.stone = (S.stock.stone || 0) + 1; } else S.stock.logs++; delete S.wall[i]; n = 1; } if (S.wp && S.wp[i]) { if (S.mark && !(S.rp && S.rp[i])) delete S.mark[i]; delete S.wp[i]; n = 1; } }
    return n;
  }
  function unplan(S, kind = 2) { for (const i in S.wp || {}) if (S.wp[i] === kind) { delete S.wp[i]; if (S.gate && !(S.wall && S.wall[i])) delete S.gate[i]; } requests(S); }

  // 裁判：同じ種類の争いを、前と同じ重さで裁くほど「法への信用」が増す
  const WAY = { hard: '厳罰', pay: '償い', mild: '赦し' };
  const CASES = [
    { c: '盗み', t: 'パンを盗んだ徒弟', x: 'パン焼き窯から丸パンを三つ盗んだ少年が、引き立てられてきた。親方に三日食事を抜かれていたという。', a: ['craft', '理由があれば盗んでよいなら、窯に錠前が要る'], b: ['faith', '飢えた子に石を投げるのですか。裁かれるべきは親方です'], hard: ['町から追い出す', [['craft', 4], ['faith', -5]]], pay: ['働いて返させる', [['craft', 1]]], mild: ['赦し、親方を叱る', [['faith', 5], ['craft', -5]]] },
    { c: '争い', t: '居酒屋の刃傷', x: '市の夜、織工と荷運びが口論になり、荷運びが短刀で腕を刺された。二人とも、したたかに酔っていた。', a: ['trade', '市の日の刃物は重罪だ。客が怖がれば、荷車は来なくなる'], b: ['craft', '先に殴ったのは荷運びのほうだ。何人も見ている'], hard: ['手枷をはめて広場にさらす', [['trade', 4], ['craft', -5]]], pay: ['治療代と休んだ分を払わせる', [['trade', 1], ['craft', -1]]], mild: ['握手をさせて帰す', [['craft', 4], ['trade', -5]]] },
    { c: '商い', t: '水で薄めたビール', x: '醸造人の樽を参事たちが味見した。三樽のうち二樽が、川の水で薄められていた。', a: ['field', '麦を納めたのは俺たちだ。その麦を水で売られてたまるか'], b: ['craft', '今年は麦が高い。薄めなければ、値を倍にするしかなかった'], hard: ['樽を割り、店を閉じさせる', [['field', 4], ['craft', -6]]], pay: ['罰金を取り、量り直させる', [['craft', -1]], 30], mild: ['一度だけ見逃す', [['craft', 4], ['field', -5]]] },
    { c: 'よそ者', t: '逃げてきた農奴', x: '隣の領地から逃げた若者が、町に来て一年と一日になる。領主の使いが、引き渡しを求めている。', a: ['trade', '「都市の空気は自由にする」。その決まりを守れない町に、誰が来る'], b: ['field', '領主を怒らせれば、畑を焼かれるのはわしらだ'], hard: ['領主に引き渡す', [['field', 4], ['trade', -5], ['faith', -2]]], pay: ['身代金を分割で払わせる', [['trade', 1]]], mild: ['町の者と認める', [['trade', 5], ['field', -4]]] },
    { c: '盗み', t: '夜の畑荒らし', x: '刈り入れ前の畑から、麦が一うね消えた。足跡は、子だくさんの寡婦の家へ続いていた。', a: ['field', '一うねで一家がひと月食う。盗まれた家も、同じ冬を越すんだ'], b: ['faith', '落ち穂は寡婦と孤児のもの、と書かれています'], hard: ['鞭打ちとする', [['field', 4], ['faith', -6]]], pay: ['来年の刈り入れで返させる', [['field', 1]]], mild: ['施しとして赦す', [['faith', 5], ['field', -5]]] },
    { c: '争い', t: '境の石', x: '隣り合う二軒が、畑の境をめぐって殴り合った。夜のうちに、境の石が三歩動かされていた。', a: ['field', '境の石を動かすのは、盗みより悪い。昔なら首まで埋めたものだ'], b: ['faith', '兄弟のように暮らした二軒です。憎しみを残さないでください'], hard: ['動かした側の畑を取り上げる', [['field', 3], ['faith', -4]]], pay: ['石を戻し、歯の代わりに羊を渡させる', [['field', 1]]], mild: ['教会で和解させる', [['faith', 5], ['field', -4]]] },
    { c: '商い', t: '短い物差し', x: '織物商の物差しが、町の物差しより指二本短かった。遠くの客が、半年ぶんの布を持って訴え出た。', a: ['craft', '町の印を押した布だ。印が嘘になれば、織工みんなが飢える'], b: ['trade', '物差しは父の代からのものだ。だますつもりなどなかった'], hard: ['組合から除名する', [['craft', 4], ['trade', -6]]], pay: ['足りない分を銀貨で返させる', [['trade', -1], ['craft', 1]], 20], mild: ['物差しを替えさせて終える', [['trade', 4], ['craft', -4]]] },
    { c: 'よそ者', t: 'フランドルの織工', x: '新しい織機を持つよその織工が、組合に入らず布を売っていた。安くて、しかも良い布だった。', a: ['craft', '決まりを守る者が損をするなら、組合など要らない'], b: ['trade', '良い布が安く手に入る。町のためになるのは、どちらだ'], hard: ['織機を取り上げ、追い出す', [['craft', 5], ['trade', -6]]], pay: ['入会金を払わせて組合に入れる', [['craft', 1], ['trade', 1]], 20], mild: ['そのまま商わせる', [['trade', 5], ['craft', -6]]] },
    { c: '盗み', t: '教会の銀の皿', x: '銀の皿が消え、質屋の棚から見つかった。売ったのは、病の妻を抱える鐘つき男だった。', a: ['faith', '神から盗んだのです。ほかの盗みと同じには扱えません'], b: ['craft', '十年、夜明け前に鐘をついてきた男だ。薬代の相談も、誰にもできずに'], hard: ['右手を失わせる', [['faith', 3], ['craft', -5]]], pay: ['皿を買い戻し、十年かけて返させる', [['faith', 1]]], mild: ['赦し、施療の費用を町が持つ', [['craft', 4], ['faith', -5]]] },
    { c: '争い', t: '婚礼の夜の喧嘩', x: '婚礼の宴で、花婿の叔父が隣の席の男を階段から突き落とした。男は足を折り、秋まで働けない。', a: ['trade', '身内の祝いなら、何をしてもよいのか'], b: ['field', '酒の席のことだ。婚礼を牢屋で終わらせるのか'], hard: ['冬まで牢に入れる', [['trade', 3], ['field', -5]]], pay: ['秋までの稼ぎを払わせる', [['trade', 1]]], mild: ['祝いの日に免じて赦す', [['field', 4], ['trade', -4]]] },
  ];
  const courtOf = S => CASES[S.court.i % CASES.length];
  function judge(S, w) {
    const c = courtOf(S), was = S.prec[c.c], [s, l, m] = c[w]; S.court.i++; S.court.n++; S.court.t = Math.floor(S.t); S.prec[c.c] = w; if (m) S.money += m; tr2(...l)(S);
    S.law = Math.max(0, Math.min(100, S.law + (!was ? 3 : was === w ? 5 : -10)));
    log(S, `裁き「${c.t}」：${s}。${was && was !== w ? '前の裁きと違うと、不満の声が上がった。' : was ? '前の裁きと同じ重さだと、皆がうなずいた。' : ''}`, was && was !== w ? 'warn' : 'good');
  }
  const candidate = (S, k) => S.p.filter(p => p.a >= 25 && p.a < 65 && sideOf(S, p) === k).sort((a, b) => b.a - a.a)[0];
  const SEAT = { faith: '病にかかる人が半分に減る', field: '麦の収穫が1割増える', craft: '建築と職人の仕事が速くなる', trade: '市の取引が2割増える' };

  // 1241年。モンゴル軍がシロンスクへ来た年。すでに過ぎているときは、二度目の侵攻（1259年の冬）を使う
  const COMING = [[1241, 4, 9], [1259, 12, 12]];
  function startCity(S) {
    use(S);
    const t = Math.floor(S.t); S.phase = 4; S.over = null; S.v4 = S.lastEv = t; fixTown(S); S.stock.stone += 60; S.law = 40; S.prec = {}; S.court = { i: 0, n: 0, t }; S.mayor = null; S.prom = []; S.raid = S.raidAt = null; for (const b of S.b) delete b.aim;
    for (const [y, m, d] of COMING) { const at = ((y - 1225) * 12 + m - 4) * 30 + d - 1 - (S.yo || 0) * YEAR; if (at - t < 720) continue; const k = Math.floor((at - t - 720) / YEAR); S.yo = (S.yo || 0) + k; S.mg = { t: at - k * YEAR, y, m, d, skip: k }; break; }
    const k = S.mg ? S.mg.skip : 0; for (const p of S.p) p.a = Math.max(p.a, Math.min(60, p.a + k));
    for (const k of ['fields', 'homes']) if (S.rq[k] === 2) delete S.rq[k];
    // 飛ばした年月のあいだに、切り株の森がよみがえる
    // 市庁舎などの用地を先に取っておく。空き地がなければ、いちばん近い林を開く
    const plots = []; for (const k of ['hall', 'quarry', 'hosp']) { let s = suggest(S, k); const d = B[k];
      if (!s) { let top = 1e9; for (let y = 1; y < N - 3; y++) for (let x = 1; x < N - 4; x++) { const l = Math.hypot(x + d.w / 2 - CAMP.x, y + d.h / 2 - CAMP.y); let ok = l < top; for (let b = 0; ok && b < d.h; b++) for (let a = 0; ok && a < d.w; a++) { const i = I(x + a, y + b); ok = inside(x + a, y + b) && west(x + a, y + b) && S.T[i] !== 1 && !S.occ[i] && !S.road[i] && S.bush[i] === undefined && !isCamp(S, x + a, y + b) && !(S.wall && S.wall[i]); } if (ok) { top = l; s = { x, y }; } } }
      if (s) for (let b = 0; b < d.h; b++) for (let a = 0; a < d.w; a++) { const i = I(s.x + a, s.y + b); if (S.T[i] === 2 || S.T[i] === 4) { S.T[i] = 3; S.dirty = 1; } if (S.sap) delete S.sap[i]; delete S.mark[i]; S.occ[i] = -1; plots.push(i); } }
    if (k > 1) { let j = 0; for (let i = 0; i < N * N; i++) if ((S.T[i] === 3 || S.T[i] === 4) && !S.occ[i] && !S.road[i] && !(S.wall && S.wall[i]) && !(S.wp && S.wp[i]) && !S.b.some(b => Math.hypot(b.x + 1 - X(i), b.y + 1 - Y(i)) < 3.5) && ++j % 10 < Math.min(8, k + 2)) S.T[i] = 2; S.sap = {}; S.dirty = 1; woodState(S); }
    for (const i of plots) S.occ[i] = 0;
    S.ev = 'k_intro'; log(S, '町は、みずからを治める「自治都市」になった。', 'good'); requests(S);
  }
  function cityGoals(S) {
    const L = [['人口', S.p.length, 300], ['市庁舎', cnt(S, 'hall', 1), 1], ['石の家', cnt(S, 'stoneh', 1), 8], ['石造りの教会', S.b.filter(b => b.k === 'minster' && b.ok).length, 1], ['法への信用', Math.floor(S.law), 70], ['いちばん低い信頼', Math.floor(Math.min(...Object.values(S.trust))), 50]];
    if (!D_(S).rent) L.push(['景観', beauty(S), 60]); else if (S.mg) L.push([`${S.mg.y}年の襲来を越える`, S.mg.done ? 1 : 0, 1]);
    return L.map(([t, v, n]) => ({ t, v, n }));
  }
  const hordeN = S => Math.round((D_(S).raid === 2 ? mob(S, 26, 20) : mob(S, 16, 30)) * (S.mg.men ? .7 : 1));
  function khanOver(S, R) {
    S.mg.done = 1; S.mg.how = R.fire || Object.keys(R.lost).length ? 'burnt' : 'fight'; let back = 0;
    if (S.mg.men) { for (const p of S.mg.men.slice(0, 3)) if (S.h.some(h => h.id === p.hh)) { p.path = []; p.q = null; S.p.push(p); back++; } S.mg.men = null; }
    log(S, `モンゴル軍は南へ去った。${R.down}騎を討ち${R.fire ? `、家${R.fire}軒が焼かれた` : '、家は一軒も焼かれなかった'}。${back ? `公の軍に送った6人のうち、${back}人が帰ってきた。` : ''}`, 'good');
  }
  COUNCIL.push(
    { id: 'k_intro', ph: 4, title: '自治都市のはじまり', text: S => `${S.mg && S.mg.skip ? `それから${S.mg.skip}年。天幕の夜を知る者も減り、子どもたちは大人になった。` : ''}この町は、もう誰の代官も置かない。みずから裁き、みずから守る。石で建て、法を育て、人口300の都市を目指そう。${D_(S).rent ? `商人たちは、東の草原の軍勢のうわさを運んできている。` : ''}`, opts: [{ s: '都市づくりを始める', eff: '石切り場、市庁舎、施療院、石の家、石造りの教会、石の市壁がつくれる', f: S => {} }] },
    { id: 'k_mayor', ph: 4, yearly: 1, when: (S, c) => cnt(S, 'hall', 1) && (!S.mayor || c.m === 2 && c.d >= 5), title: '参事会：市長を選ぶ', text: '市庁舎の鐘が鳴り、参事たちが席についた。これから一年、町の先頭に立つ者を選ぶ。どの家から出すかで、町の向かう先が変わる。',
      opts: S => Object.keys(S.trust).filter(k => candidate(S, k)).map(k => { const p = candidate(S, k); return { s: `${SIDES[k]}の${p.n}（${p.a}歳）`, eff: `${SEAT[k]}。${SIDES[k]} +6、ほかの家 −2`, f: S => { S.mayor = { side: k, n: p.n }; for (const j in S.trust) trust(S, j, j === k ? 6 : -2); log(S, `${SIDES[k]}の${p.n}が市長になった。`, 'good'); } }; }) },
    { id: 'k_court', ph: 4, rep: 1, when: S => cnt(S, 'hall', 1) && S.mayor && !S.raid && S.t - S.court.t > 26 && !(S.mg && !S.mg.done && S.t > S.mg.t - 6), title: S => `裁判：${courtOf(S).t}`, text: S => { const c = courtOf(S), w = S.prec[c.c]; return `${c.x}${w ? `<br><b>先例</b>　「${c.c}」は、前に${WAY[w]}で裁いた。` : `<br>「${c.c}」を裁くのは初めて。今日の裁きが先例になる。`}`; },
      who: S => { const c = courtOf(S); return voices(S, c.a, c.b); },
      opts: S => { const c = courtOf(S), was = S.prec[c.c]; return ['hard', 'pay', 'mild'].map(w => ({ s: `${WAY[w]}：${c[w][0]}`, eff: `${c[w][2] ? `銀貨 +${c[w][2]}。` : ''}${c[w][1].map(([k, d]) => `${SIDES[k]} ${d > 0 ? '+' : '−'}${Math.abs(d)}`).join('、')}。法への信用 ${!was ? '+3' : was === w ? '+5' : '−10'}`, f: S => judge(S, w) })); } },
    { id: 'k_bribe', ph: 4, yearly: 1, when: S => S.court && S.court.n >= 3 && S.mayor, title: '机の上の革袋', text: '夜の市庁舎に、裕福な商人が訪ねてきた。机に置かれた革袋が、重い音を立てる。「来月の裁きのことで、少しばかりご相談が」。', opts: [
      { s: '袋を突き返し、参事会で明かす', eff: '法への信用 +6、商う家 −4', f: S => { S.law = Math.min(100, S.law + 6); trust(S, 'trade', -4); log(S, '賄賂を断り、参事会で明かした。', 'good'); } },
      { s: '町の金庫に入れてしまう', eff: '銀貨 +90。法への信用 −12', f: S => { S.money += 90; S.law = Math.max(0, S.law - 12); log(S, '革袋の銀貨は、町の金庫に消えた。', 'warn'); } }] },
    { id: 'k_news', ph: 4, now: 1, when: S => S.mg && !S.mg.done && S.t >= S.mg.t - 120, title: S => S.mg.y === 1241 ? 'キーウが焼けた' : 'サンドミェシュが焼けた', text: S => `${S.mg.y === 1241 ? '雪の中を来た修道士が、震える声で告げた。冬至の前、ルーシの都キーウがモンゴル軍に落とされ、教会ごと焼かれたという。' : '二十年近い時を経て、モンゴル軍がふたたび西へ動いた。サンドミェシュの町は、教会ごと焼かれたという。'}${D_(S).rent ? '春には、この地に来る。' : 'けれど、軍勢の道はこの町から遠い。逃れてくる人々のほうが、先に着くだろう。'}`,
      opts: S => D_(S).rent ? [
        { s: '銀貨120で武器を買い集める', eff: '道具 +20。戦のとき、手伝いの男たちが道具の数だけ武器を取る（30人まで）', ok: S => S.money >= 120, no: '銀貨120が要る', f: S => { S.money -= 120; S.stock.tools += 20; log(S, '槍の穂先と斧を買い集めた。'); } },
        { s: '公の軍に若者6人を送る', eff: '来る軍勢が3割減る。公の覚え +12。帰れるのは半分ほど', ok: S => S.p.filter(p => !p.job && p.s === 'm' && p.a >= 15 && p.a < 45).length >= 6, no: '手の空いた若者が6人要る', f: S => { const l = S.p.filter(p => !p.job && p.s === 'm' && p.a >= 15 && p.a < 45).slice(0, 6); for (const p of l) if (p.carry) { S.stock[p.carry.k] += p.carry.n; p.carry = null; } S.p = S.p.filter(p => !l.includes(p)); S.mg.men = l; S.duke = Math.min(100, S.duke + 12); log(S, `${l.map(p => p.n).join('、')}が、公の軍へ向かった。`); } },
        { s: '町の備えに力を注ぐ', eff: 'いまの人手のまま、壁と見張り台と民兵を整える', f: S => log(S, '町の守りを固めることにした。') }] : [{ s: '逃れてくる人を迎える支度をする', eff: '施しのパンを焼く。祈る家 +4', f: S => { S.mg.done = 1; trust(S, 'faith', 4); log(S, '東から逃れてくる人々のために、寝床とパンを用意した。', 'good'); } }] },
    { id: 'k_flee', ph: 4, now: 1, when: S => S.mg && !S.mg.done && S.t >= S.mg.t - 16, title: S => S.mg.y === 1241 ? 'クラクフの煙' : '東から逃れて', text: S => `${S.mg.y === 1241 ? 'クラクフが焼け落ちた。' : '街道の町が、次々に焼け落ちた。'}煤だらけの家族が4組、門の前に立っている。「追っ手はもう、すぐ後ろまで来ています」。`,
      who: S => voices(S, ['faith', '門を閉ざした町のことを、神はお忘れになりません'], ['field', '籠もるなら、麦は一粒でも多いほうがいい。口を増やしてどうする']),
      opts: S => [
        { s: '門を開けて迎え入れる', eff: '4家族が加わる。祈る家 +6、耕す家 −3', f: S => { arrive(S, 4); tr2(['faith', 6], ['field', -3])(S); log(S, '逃れてきた4家族を迎え入れた。', 'good'); } },
        { s: '穀物60を持たせて西へ逃がす', eff: '穀物 −60。祈る家 +1', need: { grain: 60 }, f: S => { trust(S, 'faith', 1); log(S, '一行は、振り返りながら西へ去った。'); } },
        { s: '門を閉ざす', eff: '祈る家 −8、耕す家 +2', f: S => { tr2(['faith', -8], ['field', 2])(S); log(S, '門は開かなかった。', 'warn'); } }] },
    { id: 'k_siege', ph: 4, now: 1, when: S => S.mg && !S.mg.done && !S.mg.on && S.t >= S.mg.t, title: S => `${S.mg.y}年${S.mg.m}月、土煙`, text: S => `${S.mg.y === 1241 ? 'レグニツァの野で公の軍が敗れ、ハインリヒ公も討たれたという。' : ''}森の縁に、騎馬の列が見えた。およそ${hordeN(S)}騎の先遣隊だ。${rankText(S)}、武器を取れる者${armed(S).length}人、見張り台${cnt(S, 'tower', 1)}、石壁${Object.keys(S.ws || {}).length}マス。どうする。`,
      opts: S => { const h = D_(S).raid === 2, c = h ? 350 : 250, g = h ? 900 : 600; return [
        { s: '門を閉じて戦う', eff: '勝てばどの家も +3。破られれば、木の家が焼かれ、蔵が奪われる', f: S => { S.mg.on = 1; S.raidAt = { t: Math.floor(S.t), n: hordeN(S), lord: 0, khan: 1 }; log(S, '門が閉じられ、鐘が鳴り続けた。', 'warn'); } },
        { s: `貢ぎ物を差し出す（銀貨${c}、穀物${g}）`, eff: '軍勢は去る。どの家も −4、公の覚え −12', need: { grain: g }, ok: S => S.money >= c, no: `銀貨${c}が要る`, f: S => { S.money -= c; for (const k in S.trust) trust(S, k, -4); S.duke = Math.max(1, S.duke - 12); S.mg.done = 1; S.mg.how = 'pay'; S.mg.men = null; log(S, '銀と麦を積んだ荷車と引き換えに、軍勢は去った。', 'warn'); } },
        { s: '町を捨て、森へ隠れる', eff: '死者は出ない。木の家が最大6軒焼かれ、食料の4割を失う。どの家も −3', f: S => { for (const k of FOODS) S.stock[k] *= .6; const o = origin(S); if (o) burn(S, o, 6); for (const k in S.trust) trust(S, k, -3); S.mg.done = 1; S.mg.how = 'hide'; S.mg.men = null; log(S, '三日のあいだ、皆は森の奥で息をひそめた。', 'warn'); } }]; } },
    { id: 'k_after', ph: 4, when: S => S.mg && S.mg.done && S.mg.how && S.t > S.mg.t + 25 && !S.raid, title: '焼け残った町々', text: S => `${S.mg.y === 1241 ? 'モンゴル軍は、大ハンの死の知らせとともに東へ帰っていった。' : 'モンゴル軍は東へ帰っていった。'}シロンスクのあちこちに、主のない畑と焼けた教会が残された。隣の町から、助けを求める手紙が届いている。`,
      opts: [
        { s: '石工と麦を送る', eff: '穀物 −150、石 −30。どの家も +3、法への信用 +4', need: { grain: 150, stone: 30 }, f: S => { for (const k in S.trust) trust(S, k, 3); S.law = Math.min(100, S.law + 4); log(S, '隣の町の再建を助けた。', 'good'); } },
        { s: '職人たちをこの町へ誘う', eff: '3家族が加わる。祈る家 −3', f: S => { arrive(S, 3); trust(S, 'faith', -3); log(S, '隣の町から3家族が移ってきた。', 'good'); } },
        { s: '自分たちの町を立て直す', eff: '何も失わない', f: S => log(S, 'まずは、自分たちの屋根を直すことにした。') }] },
    { id: 'k_free', ph: 4, now: 1, when: S => S.phase === 4 && !S.over && goals(S).every(g => g.v >= g.n), title: '都市の印章', text: '参事会の机に、できあがったばかりの印章が置かれた。壁と門、そして一本の菩提樹。羊皮紙に押されたその印は、もう誰の許しも要らない。', opts: [{ s: '最初の証書に印を押す', eff: '「自治都市」の段階を達成', f: S => { S.over = { win: true, stage: 4 }; log(S, '都市の印章が、初めて押された。', 'good'); } }] },
  );
  // ===== 第5章「繁栄都市」 =====
  const FAR = 72;
  // 南と東へ土地を広げる。座標は変わらず、マス番号だけを付け替える
  function expand(S) {
    const o = N, T = S.T; if (S.n === FAR) return; S.n = FAR; use(S);
    const at = i => I(i % o, Math.floor(i / o)), f = noise(S), f2 = noise(S);
    S.T = new Array(N * N).fill(0); for (let i = 0; i < T.length; i++) S.T[at(i)] = T[i];
    for (const k of ['bush', 'road', 'mark', 'occ', 'wall', 'wp', 'ws', 'plant', 'sap', 'br', 'fl', 'rp', 'rb']) if (S[k]) { const m = {}; for (const i in S[k]) m[at(+i)] = S[k][i]; S[k] = m; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (x < o && y < o) continue; const i = I(x, y), dr = Math.abs(x + .5 - riverX(y + .5)); S.T[i] = dr < RW ? 1 : f(x, y, 8) * .65 + f2(x, y, 3) * .35 - (dr < RW + 1.6 ? .25 : 0) > .47 ? 2 : 0; }
    for (const p of S.p) { p.path = []; p.q = null; } S.raid = S.raidAt = null; for (const b of S.b) delete b.aim; S.dirty = 1;
    for (let k = 0; k < 10; k++) spawnDeer(S);
  }
  function startProsper(S) {
    use(S); const t = Math.floor(S.t), y0 = date(S).y, k = Math.max(0, 1254 - y0); S.phase = 5; S.over = null; S.v5 = S.lastEv = t; S.yo = (S.yo || 0) + k; fixTown(S); S.vil = 0; S.trips = 0; S.trip = null; S.master = 1; S.prom = []; S.done.k_after = 1; if (S.mg) S.mg.done = 1;
    // 過ぎた年月のあいだに、年老いた人は世を去る
    if (k > 5) { const old = S.p.filter(p => p.a + k > 68 && S.p.some(q => q.hh === p.hh && q !== p && q.a >= 16 && q.a + k <= 68)); for (const p of old) if (p.carry) S.stock[p.carry.k] += p.carry.n; S.p = S.p.filter(p => !old.includes(p)); for (const h of S.h) { const ps = S.p.filter(p => p.hh === h.id); if (!ps.some(p => p.n === h.n)) h.n = [...ps].sort((a, b) => b.a - a.a)[0].n; } S.stat.gone = old.length; if (old.length) log(S, `この${k}年で、${old.length}人が天寿をまっとうした。`); }
    for (const p of S.p) p.a = Math.max(p.a, Math.min(60, p.a + k)); S.skip5 = k; expand(S);
    // 蓄えが薄いまま始めると、秋の返済と地代で蔵が空になる。次の刈り入れまでの分は持たせる
    { const g = S.p.length * 30, m = 400; if (S.stock.grain < g || S.money < m) log(S, '参事会の積み立てから、蔵と金庫が補われた。', 'good'); S.stock.grain = Math.max(S.stock.grain, g); S.money = Math.max(S.money, m); }
    for (const q of ['fields', 'homes', 'hosp', 'wells']) if (S.rq[q] === 2) delete S.rq[q];
    // 司教トマスが公にさらわれたのは1256年10月
    const at = ((1256 - 1225 - S.yo) * 12 + 6) * 30 + 3; S.pk = { st: 0, t: at > t + 300 ? at : t + 700, real: at > t + 300 };
    S.ev = 'h_intro'; log(S, '市壁の外へも家が広がり、町は「繁栄都市」への道を歩みはじめた。', 'good'); requests(S);
  }
  // 壁と川に守られた家の割合。地図の端から歩いて入れる家は、壁の外とみなす
  let iw = { k: '', v: 0 };
  function inwall(S) {
    const ws = S.ws || {}, hs = S.b.filter(b => isHome(b) && b.ok), key = `${S.seed}|${Math.floor(S.t)}|${Object.keys(ws).length}|${hs.length}`; if (iw.k === key) return iw.v;
    const solid = new Uint8Array(N * N); for (const b of S.b) if (b.ok && b.k !== 'field' && b.k !== 'bridge') { const d = B[b.k]; for (let y = b.y; y < b.y + d.h; y++) for (let x = b.x; x < b.x + d.w; x++) solid[I(x, y)] = 1; }
    const O = new Uint8Array(N * N), q = []; const add = (x, y) => { if (!inside(x, y)) return; const i = I(x, y); if (O[i] || ws[i] || solid[i] || S.T[i] === 1) return; O[i] = 1; q.push(i); };
    const rim = (x, y) => { if (!S.occ[I(x, y)]) add(x, y); }; for (let i = 0; i < N; i++) { rim(i, 0); rim(0, i); rim(i, N - 1); rim(N - 1, i); }
    while (q.length) { const i = q.pop(), x = X(i), y = Y(i); add(x + 1, y); add(x - 1, y); add(x, y + 1); add(x, y - 1); }
    let a = 0, b = 0; for (const h of hs) { const n = capOf(h); b += n; let out = 0; for (let v = -1; v < 3; v++) for (let u = -1; u < 3; u++) if (inside(h.x + u, h.y + v) && O[I(h.x + u, h.y + v)]) out = 1; if (!out) a += n; } iw = { k: key, v: b ? Math.round(a / b * 100) : 0 }; return iw.v;
  }
  // 周辺の村：毎年9月20日に麦が届く
  const vilCost = S => 120 + 40 * Math.min(8, S.vil || 0), vilMax = S => 8 + Math.min(32, Math.max(0, Math.ceil((S.p.length - 960) / 45))), VIL_GRAIN = 3300;
  function addVil(S) { if (S.vil >= vilMax(S) || S.money < vilCost(S)) return false; S.money -= vilCost(S); S.vil++; S.stock.grain += 500; delete S.rq.vill; log(S, `周辺の村と結んだ（${S.vil}か所目）。手付けに穀物500が届き、毎年9月に麦が来る。`, 'good'); requests(S); return true; }
  // 隊商：行き先を決めると荷を取り分け、そろった日に発つ。数十日後に銀貨で帰る
  const ROADS = {
    krakow: { n: 'クラクフ', k: 'tools', q: 10, days: 40, pay: 280, risk: .12, d: '焼け跡から立ち直りつつある王の町。槌も鋸も足りていない' },
    praha: { n: 'プラハ', k: 'beer', q: 60, days: 60, pay: 360, risk: .22, d: '山道の先の大きな市。シロンスクのビールは評判がいい' },
    lubeck: { n: 'リューベック', k: 'cloth', q: 30, days: 100, pay: 760, risk: .35, d: '北の海の港町。遠いほど、もうけも危険も大きい' },
  };
  const held = (S, k) => S.pack && ROADS[S.pack.to].k === k ? ROADS[S.pack.to].q : 0;
  function setPack(S, to, guard) { S.pack = S.pack && S.pack.to === to && S.pack.guard === guard ? null : { to, guard: guard ? 1 : 0 }; if (S.pack) tryTrip(S); requests(S); }
  function tryTrip(S) { const q = S.pack; if (!q || S.trip || S.raid || !cnt(S, 'kontor', 1)) return; const r = ROADS[q.to], c = q.guard ? 40 : 0; if (S.stock[r.k] < r.q || S.money < c) return; S.stock[r.k] -= r.q; S.money -= c; S.trip = { to: q.to, guard: q.guard, from: Math.floor(S.t), t: Math.floor(S.t) + r.days }; S.pack = null; log(S, `${r.n}へ、${NAMES[r.k]}${r.q}を積んだ隊商が発った。`); }
  const tripRisk = (S, r, g) => r.risk * (g ? .3 : 1) * (S.league === 1 ? .6 : 1);
  function tripBack(S) { const q = S.trip, r = ROADS[q.to]; S.trip = null; if (rnd(S) < tripRisk(S, r, q.guard)) { const m = Math.round(r.pay * .25); S.money += m; trust(S, 'trade', -3); log(S, `${r.n}からの隊商が道中で襲われ、銀貨${m}だけを持って戻った。`, 'bad'); return; } const m = Math.round(r.pay * (S.league === 1 ? 1.2 : 1) * (led(S, 'trade') ? 1.1 : 1)); S.money += m; S.trips++; trust(S, 'trade', 4); log(S, `${r.n}から隊商が帰った。銀貨${m}を持ち帰った。`, 'good'); }
  function prosperDay(S, m, d, aim) {
    const l = (domOf(S) || {}).lv || 0; aim.faith += 3 * l; aim.craft += l; aim.trade += Math.min(6, 2 * S.trips); if (S.seat) aim.craft += 5;
    if (m === 9 && d === 20 && S.vil) { const n = Math.round(VIL_GRAIN * S.vil * (.8 + .2 * (S.wx || 1)) * (S.burnt ? .6 : 1)); S.burnt = 0; S.stock.grain += n; log(S, `周辺の${S.vil}つの村から、穀物${n}が届いた。`, 'good'); }
    if (S.trip && S.t >= S.trip.t) tripBack(S); tryTrip(S);
    if (S.pk.st === 1 && S.pk.at && S.t >= S.pk.at && !S.raid && !S.raidAt) { S.pk.st = 2; S.raidAt = { t: Math.floor(S.t), n: siegeN(S), lord: 1, siege: 1 }; }
  }
  const siegeN = S => Math.max(host(S), D_(S).raid === 2 ? mob(S, 34, 32) : mob(S, 22, 55));
  function prosperGoals(S) {
    const L = [['人口', S.p.length, 700], ['大聖堂の工期', (domOf(S) || {}).lv || 0, 4], ['隊商の成功', S.trips, 3], ['法への信用', Math.floor(S.law), 70], ['いちばん低い信頼', Math.floor(Math.min(...Object.values(S.trust))), 55]];
    if (D_(S).rent) L.push(['壁の内側の家（％）', inwall(S), 70], ['司教の争いを収める', S.pk.st === 3 ? 1 : 0, 1]); else L.push(['景観', beauty(S), 60]);
    return L.map(([t, v, n]) => ({ t, v, n }));
  }
  // 1225年の春、最初に着いた人たち。人の番号は着いた順に付く
  const first = S => S.p.filter(p => p.id <= 90);
  const sickN = (S, n) => { for (const p of S.p.filter(p => !p.sick).sort((a, b) => (a.id * 7919) % 997 - (b.id * 7919) % 997).slice(0, n)) { p.sick = 12; if (!p.carry) drop(p); } };
  CASES.push(
    { c: '商い', t: '鐘の銅', x: '新しい鐘を鋳た親方が、銅に鉛を混ぜていた。鐘は、割れた鍋のような音で鳴った。', a: ['faith', 'この音で死者を送れとおっしゃるのですか'], b: ['craft', '銅の値は去年の倍だ。約束の銀では、まともな鐘は作れなかった'], hard: ['親方の印を取り上げる', [['faith', 4], ['craft', -6]]], pay: ['鋳直しの費用を負わせる', [['faith', 1]]], mild: ['足りない銅を町が買う', [['craft', 4], ['faith', -4]]] },
    { c: 'よそ者', t: '巡礼の宿', x: '巡礼を泊めた宿の主が、組合の許しなく部屋を増やしていた。ほかの宿は、客を取られたと怒っている。', a: ['trade', '決まりどおりに税を納めた宿だけが、馬鹿を見ている'], b: ['faith', '巡礼を雨の中に立たせておくのが、町の決まりですか'], hard: ['増やした部屋を閉じさせる', [['trade', 4], ['faith', -5]]], pay: ['さかのぼって税を払わせる', [['trade', 1]], 30], mild: ['巡礼のためとして認める', [['faith', 5], ['trade', -5]]] },
    { c: '盗み', t: '石工の抜け荷', x: '大聖堂の石が、夜ごとに数えるたび減っていた。石工のひとりが、自分の家の土台に使っていた。', a: ['faith', '神の家の石で、自分の家を建てたのです'], b: ['craft', '半年、賃金が遅れている。石で受け取っただけだと言うだろうよ'], hard: ['家を壊して石を戻させる', [['faith', 4], ['craft', -6]]], pay: ['石の代金を賃金から引く', [['faith', 1]], 25], mild: ['遅れた賃金として認める', [['craft', 5], ['faith', -5]]] },
    { c: '争い', t: '橋の上の決闘', x: '二人の若い商人が、橋の上で剣を抜いた。止めに入った粉ひきが、肩を斬られている。', a: ['field', '麦を運んでいただけの男が斬られた。若旦那の誇りのためにな'], b: ['trade', '名を汚されて黙っていれば、商いはできない'], hard: ['二人を一年、町から追う', [['field', 4], ['trade', -6]]], pay: ['粉ひきの一年分の稼ぎを払わせる', [['field', 1], ['trade', -1]]], mild: ['橋の修理をさせて終える', [['trade', 4], ['field', -5]]] },
  );
  COUNCIL.push(
    { id: 'h_intro', ph: 5, title: '繁栄都市のはじまり', text: S => `${S.skip5 ? `それから${S.skip5}年。` : ''}橋を渡る荷車は絶えず、壁の外にも屋根が並びはじめた。町は南の森と対岸の土地を得た。千人が暮らす都市へ。そして、百年先まで残る大聖堂を。${first(S).length ? `最初の春、天幕で眠った人は、まだ${first(S).length}人いる。` : ''}`, opts: [{ s: '鍬入れの日を決める', eff: '大聖堂、商館、三階建ての家がつくれる。周辺の村と結べば、麦が届く', f: S => {} }] },
    { id: 'h_plan', ph: 5, when: S => domOf(S), title: '寄り合い：棟梁を選ぶ', text: '大聖堂の図面を持って、二人の棟梁が市庁舎に来た。ひとりは西の国で尖った天井を学び、もうひとりはこの町の家々を建ててきた。',
      who: S => voices(S, ['faith', '天へ昇るような、あの高い天井を。一度きりのことなのです'], ['craft', '見たこともない工法に、何百人の頭の上を任せるのか']), opts: [
        { s: '西の国の棟梁に任せる', eff: 'この先の工期の石が1割5分増える。祈る家 +8、商う家 +3、作る家 −4', f: S => { S.master = 1.15; tr2(['faith', 8], ['trade', 3], ['craft', -4])(S); log(S, '西の国の棟梁が、大聖堂を任された。', 'good'); } },
        { s: '町の棟梁に任せる', eff: 'この先の工期の石が2割減る。作る家 +8、祈る家 −3', f: S => { S.master = .8; tr2(['craft', 8], ['faith', -3])(S); log(S, '町の棟梁が、大聖堂を任された。', 'good'); } }] },
    { id: 'h_fall', ph: 5, when: S => (domOf(S) || {}).lv >= 2, title: '落ちた足場', text: '朝霧の中で、身廊の足場が崩れた。命を落とした者はいないが、三人が起き上がれない。石工たちは道具を置いたまま動かない。',
      who: S => voices(S, ['craft', '縄が腐っていると、先月から言っていた。誰も聞かなかった'], ['faith', '冬までに屋根を掛けなければ、内陣が雪に埋もれます']), opts: [
        { s: '足場をすべて組み直す', eff: '丸太 −60。作る家 +7', need: { logs: 60 }, f: S => { trust(S, 'craft', 7); log(S, '足場を組み直し、縄を新しくした。', 'good'); } },
        { s: '見舞金を払い、仕事を続けさせる', eff: '銀貨 −50。作る家 −2、祈る家 +2', ok: S => S.money >= 50, no: '銀貨50が要る', f: S => { S.money -= 50; tr2(['craft', -2], ['faith', 2])(S); log(S, '石工たちは、黙って仕事に戻った。'); } },
        { s: '急がせる', eff: '作る家 −9、祈る家 +4', f: S => { tr2(['craft', -9], ['faith', 4])(S); log(S, '石工たちは、互いの縄を確かめてから登っていった。', 'warn'); } }] },
    { id: 'h_glass', ph: 5, when: S => (domOf(S) || {}).lv >= 3, title: '寄り合い：いちばん大きな窓', text: '南の大窓に、誰の姿を残すか。ガラス職人は、下絵を三枚並べて待っている。', opts: S => [
      { s: '寄進した商人たちを描く', eff: '銀貨 +220。商う家 +6、祈る家 −4', f: S => { S.money += 220; tr2(['trade', 6], ['faith', -4])(S); S.glass = '寄進した商人たち'; log(S, '大窓には、寄進した商人たちが描かれる。'); } },
      { s: 'パン焼き、織工、鍛冶を描く', eff: '作る家 +8', f: S => { trust(S, 'craft', 8); S.glass = '働く職人たち'; log(S, '大窓には、働く職人たちが描かれる。', 'good'); } },
      { s: '1225年の春、最初の天幕を描く', eff: `どの家も +4${first(S).length ? `。${first(S)[0].n}たちの顔が残る` : ''}`, f: S => { for (const k in S.trust) trust(S, k, 4); S.glass = '最初の春の天幕'; log(S, '大窓には、川辺の天幕と13の家族が描かれる。', 'good'); } }] },
    { id: 'h_seat', ph: 5, when: S => S.t - S.v5 > 260 && S.mayor, title: '職人たちの行進', text: '槌と杼を掲げた職人たちが、市庁舎の前を埋めた。参事会の席は、商う家と古い家ばかりが占めている。', who: S => voices(S, ['craft', '町を建てたのは誰の手だ。その手に、決める席をくれ'], ['trade', '帳簿も読めぬ者に、町の金庫を任せるというのか']), opts: [
      { s: '参事会に職人の席を設ける', eff: '作る家の信頼がこの先も上がりやすい。作る家 +8、商う家 −7', f: S => { S.seat = 1; tr2(['craft', 8], ['trade', -7])(S); log(S, '参事会に、職人の席が四つ設けられた。', 'good'); } },
      { s: '法にもとづいて話し合う', eff: '法への信用が70あればできる。作る家 +4、商う家 +2、法への信用 +4', ok: S => S.law >= 70, no: '法への信用70が要る', f: S => { tr2(['craft', 4], ['trade', 2])(S); S.law = Math.min(100, S.law + 4); log(S, '賃金と席次の決まりが、法として書き留められた。', 'good'); } },
      { s: '民兵を出して広場を空けさせる', eff: '作る家 −14、商う家 +5、法への信用 −6', f: S => { tr2(['craft', -14], ['trade', 5])(S); S.law = Math.max(0, S.law - 6); log(S, '広場は静かになった。槌の音も、しばらく止まった。', 'warn'); } }] },
    { id: 'h_plague', ph: 5, when: (S, c) => S.t - S.v5 > 140 && c.m >= 6 && c.m <= 8, title: '門の前の熱病', text: '川下の町で熱病が広がっている。今朝、門の前で倒れた旅人も、同じ赤い斑点を浮かべていた。', who: S => voices(S, ['faith', '戸を閉ざすより先に、寝台を増やしてください'], ['field', '一人入れれば、百人が寝込む。門を閉めろ']), opts: S => [
      { s: '施療院で受け入れる', eff: '施療院が要る。15人ほどが寝込む。祈る家 +8、どの家も +1', ok: S => cnt(S, 'hosp', 1) > 0, no: '施療院が要る', f: S => { sickN(S, 15); for (const k in S.trust) trust(S, k, k === 'faith' ? 9 : 1); log(S, '施療院は、病人を一人も断らなかった。', 'good'); } },
      { s: 'ひと月、門を閉ざす', eff: '病は入らない。商う家 −8、祈る家 −5', f: S => { tr2(['trade', -8], ['faith', -5])(S); log(S, '門が閉ざされ、市もまばらになった。', 'warn'); } },
      { s: '何もしない', eff: '80人ほどが寝込む', f: S => { sickN(S, 80); log(S, '熱病が、家から家へ広がった。', 'bad'); } }] },
    { id: 'h_famine', ph: 5, when: (S, c) => S.t - S.v5 > 500 && c.m === 10 && c.d >= 3, title: '実らなかった村々', text: '長雨で、近隣の麦が腐った。空の袋を提げた人々が、町の蔵を見上げている。', who: S => voices(S, ['faith', '蔵は、こういう年のために建てたのではないのですか'], ['trade', '今なら麦は倍で売れる。大聖堂の鐘が買えるぞ']), opts: [
      { s: '蔵を開き、麦を配る', eff: '穀物 −900。祈る家 +8、耕す家 +6', need: { grain: 900 }, f: S => { tr2(['faith', 8], ['field', 6])(S); log(S, '町の蔵が開かれ、三日三晩、麦が配られた。', 'good'); } },
      { s: '高値で売る', eff: '穀物 −900、銀貨 +420。商う家 +5、祈る家 −8、耕す家 −6', need: { grain: 900 }, f: S => { S.money += 420; tr2(['trade', 5], ['faith', -8], ['field', -6])(S); log(S, '麦は倍の値で売れた。', 'warn'); } },
      { s: '町の分だけを守る', eff: '祈る家 −5', f: S => { trust(S, 'faith', -5); log(S, '蔵の扉は閉じたままだった。'); } }] },
    { id: 'h_league', ph: 5, when: S => S.trips >= 1, title: '港町からの使者', text: '北の港町から、羊皮紙を携えた使者が着いた。「街道と航路を、互いに守る。盟約に加わる都市を求めている」。', opts: [
      { s: '盟約に加わる', eff: '銀貨 −120。隊商の危険が4割減り、もうけが2割増える', ok: S => S.money >= 120, no: '銀貨120が要る', f: S => { S.money -= 120; S.league = 1; trust(S, 'trade', 5); log(S, '遠い港町との盟約に、都市の印章を押した。', 'good'); } },
      { s: '公の顔を立てて断る', eff: '公の覚え +10。商う家 −4', f: S => { S.league = 2; S.duke = Math.min(100, S.duke + 10); trust(S, 'trade', -4); log(S, '使者は、肩をすくめて帰っていった。'); } }] },
    { id: 'h_bishop', ph: 5, now: 1, when: S => S.pk && !S.pk.st && S.t >= S.pk.t, title: '司教がさらわれた', text: S => `${S.pk.real ? '教会堂の献堂に出かけた司教トマスが、眠っているところを捕らえられた。連れ去ったのは、レグニツァの公ボレスワフ。' : '旅先の司教が、隣の公の手勢に連れ去られた。'}公は銀を求め、断れば町を攻めると言っている。`, who: S => voices(S, ['faith', '司教さまは寝間着のまま、馬に乗せられたそうです'], ['trade', '一度払えば、次は誰がさらわれるか分からんぞ']), opts: S => [
      { s: '身代金を払う', eff: '銀貨 −450。争いは収まる。祈る家 +8、商う家 −5', ok: S => S.money >= 450, no: '銀貨450が要る', f: S => { S.money -= 450; tr2(['faith', 8], ['trade', -5])(S); S.pk.st = 3; S.pk.how = 'pay'; log(S, '身代金を払い、司教が町へ戻った。', 'good'); } },
      { s: '諸侯の法廷に訴える', eff: '法への信用が85あれば勝てる。争いは収まり、どの家も +3', ok: S => S.law >= 85, no: '法への信用85が要る', f: S => { for (const k in S.trust) trust(S, k, 3); S.pk.st = 3; S.pk.how = 'law'; log(S, '諸侯は町の訴えを認め、公は司教を放した。', 'good'); } },
      D_(S).rent ? { s: '要求を断り、門を固める', eff: `120日ほどで公の軍勢およそ${siegeN(S)}人が来る。作る家 +3`, f: S => { S.pk.st = 1; S.pk.at = Math.floor(S.t) + 120; trust(S, 'craft', 3); log(S, '町は公の要求を断った。軍勢が来るまで、およそ120日。', 'warn'); } }
        : { s: 'ほかの公にとりなしを頼む', eff: '争いは収まる。祈る家 −3', f: S => { trust(S, 'faith', -3); S.pk.st = 3; S.pk.how = 'law'; log(S, 'とりなしが実り、司教は冬の前に戻った。', 'good'); } }] },
    { id: 'h_castle', ph: 5, now: 1, when: S => (domOf(S, 'castle') || {}).lv === 4, title: '塔の旗', text: S => `主塔のてっぺんに、町の旗が揚がった。${S.p.length}人の町を見わたす城だ。中庭では、石工も粉ひきも参事も、同じ長い卓についている。`, opts: [{ s: '城開きを祝う', eff: 'どの家も +5。来る家族も増える', f: S => { for (const k in S.trust) trust(S, k, 5); log(S, '城が完成した。', 'good'); } }] },
    { id: 'h_free', ph: 5, now: 1, when: S => S.phase === 5 && !S.over && goals(S).every(g => g.v >= g.n), title: '献堂の朝', text: S => `鐘が鳴った。二つの尖塔に朝日が当たり、${S.glass ? `${S.glass}を描いた` : ''}大窓の色が、石の床に広がっていく。${first(S).length ? `いちばん前の席には、最初の春を知る${first(S).slice(0, 3).map(p => p.n).join('、')}がいた。` : '最初の春を知る者は、もう誰もいない。それでも誰もが、天幕の話を知っている。'}`, opts: [{ s: '扉を開く', eff: '「繁栄都市」の段階を達成', f: S => { S.over = { win: true, stage: 5 }; log(S, '大聖堂が献堂された。', 'good'); } }] },
  );
  const toll = S => Math.round(S.p.length * 1.6);
  const come = S => { const a = mean(S); return (a > 62 ? 5 : a > 50 ? 4 : a > 42 ? 3 : 2) + (S.phase >= 3 && cnt(S, 'market', 1) ? 2 : 0) + (S.phase === 5 ? 4 + ((domOf(S) || {}).lv || 0) + ((domOf(S, 'castle') || {}).lv || 0) + Math.floor(Math.max(0, S.p.length - 700) / 150) : 0); };
  const vacant = S => S.b.reduce((a, b) => a + (isHome(b) && b.ok ? capOf(b) - S.h.filter(h => h.home === b.id).length : 0), 0);
  const thief = S => S.h.filter(h => S.p.some(p => p.hh === h.id && p.a < 12)).sort((a, b) => a.id - b.id)[2] || S.h[0];

  // 自動で進める（途中の段階から始めるときと、難しさの確認に使う）
  function auto(S, pickOpt) {
    if (S.ev) { const e = event(S), ok = e.opts.map((o, i) => afford(S, o) ? i : -1).filter(i => i >= 0); if (e.id === 'c_new') { const n = S.phase >= 3 ? (food(S) > S.p.length * eat(S) * (month(S) === 5 ? 70 : 150) ? 99 : 0) : fieldPow(S, 1) * 11 + 14 - S.p.length; return choose(S, n > come(S) * 3.6 ? 0 : n > 0 && e.opts.length > 2 ? 1 : e.opts.length - 1); }
      choose(S, pickOpt ? pickOpt(e, ok) : S.phase ? ok[0] : ok[ok.length - 1]); return; }
    const t = Math.floor(S.t); if (S.at === t || t % 2) return; S.at = t;
    const put = k => { if (S.stock.logs < B[k].logs) return false; const s = suggest(S, k); if (s) return !!place(S, k, s.x, s.y);
      if (Object.keys(S.mark).length < 12) S.T.map((T, i) => i).filter(i => S.T[i] === 2 && !S.mark[i] && reach(S, X(i), Y(i))).sort((a, b) => Math.hypot(X(a) - CAMP.x, Y(a) - CAMP.y) - Math.hypot(X(b) - CAMP.x, Y(b) - CAMP.y)).slice(0, 16).forEach(i => { S.mark[i] = 1; }); return false; };
    if (S.raidAt || S.raid) jobAdd(S, 'guard', 1);
    const q = (S.prom || []).filter(q => cnt(S, q.k) < q.n).sort((a, b) => a.by - b.by)[0]; if (q) { put(q.k); if (S.stock.logs < 60) return; }
    if (S.phase >= 3) { const T = (k, m, n) => { const r = S.trade[k] || {}; if (r.m !== m) setTrade(S, k, m); S.trade[k].keep = n; };
      if (cnt(S, 'market', 1)) { if (S.phase >= 4 && S.stock.logs < 150) T('logs', 'buy', 150); else T('logs', 'sell', S.phase >= 4 ? 260 : 90); T('cloth', 'sell', 8); T('beer', 'sell', 45); T('tools', 'sell', 12); if (cnt(S, 'smith', 1)) T('iron', 'buy', 10); const w = winter(S); T('grain', 'buy', w.food < S.p.length * eat(S) * 110 && S.money > 120 ? Math.round(S.stock.grain) + 70 : 0); } }
    const keep = S.phase ? Math.max(8, cnt(S, 'field') * 1.4) : 4, w = winter(S);
    if (S.phase && free(S).length > keep) { const low = S.stock.logs < 40; [...(low ? ['wood'] : []), ...(w.fire < w.fireNeed ? ['split'] : []), ...(S.phase >= 4 && S.stock.stone < 250 ? ['quarry'] : []), 'bake', 'mill', 'cow', 'hen', 'weave', 'fold', 'brew', 'smith', 'fish', 'hunt', 'gather', 'wood'].some(k => (k !== 'wood' || S.b.filter(b => b.k === 'wood').reduce((a, b) => a + workers(S, b.id).length, 0) < S.p.length / 12) && jobAdd(S, k, 1)); }
    if (S.phase && w.fire < w.fireNeed * .6 && S.t % YEAR > 60 && cnt(S, 'split') < S.h.length / 12) put('split');
    if (S.phase >= 3 && S.b.filter(b => b.k === 'town').length < 10 && S.stock.logs > 40 && S.money > 60 && S.b.filter(b => b.k === 'town' && !b.ok).length < 2) rebuild(S);
    if (S.phase >= 4) {
      if (cnt(S, 'hall') && S.b.filter(b => !b.ok && B[b.k].up).length < 2) { if (S.b.some(b => b.k === 'church' && b.ok) && !lack(S, 'minster')) rebuild(S, 0, 'minster'); else if (S.b.filter(b => b.k === 'stoneh').length < 8 && (S.b.some(b => b.k === 'minster') || S.b.filter(b => b.k === 'stoneh').length < 3)) { if (!rebuild(S, 0, 'stoneh') && !S.b.some(b => b.k === 'town')) rebuild(S); } }
      if (S.mg && !S.mg.done && D_(S).rent && cnt(S, 'hall', 1)) { if (!S.done.ring) { S.done.ring = 1; planRing(S); } if (guardsOf(S) < (D_(S).raid === 2 ? 16 : 12) && S.t > S.mg.t - 400) jobAdd(S, 'guard', 1); }
    }
    if (S.phase === 5) {
      const dm = domOf(S), T = (k, m, n) => { const r = S.trade[k] || {}; if (r.m !== m) setTrade(S, k, m); S.trade[k].keep = n; }, near = fieldNeed(S) > fieldPow(S, 1);
      if (near && S.vil < vilMax(S) && S.money > vilCost(S) + (food(S) < S.p.length * 12 ? 0 : 60)) addVil(S);
      if (dm && dm.ok && dm.lv < 4) domNext(S); else if (S.p.length >= CASTLE_POP) domOf(S, 'castle') ? domNext(S, 'castle') : lack(S, 'castle') || put('castle');
      T('stone', S.money > 350 ? 'buy' : '', 600); T('cloth', 'sell', 14); T('beer', 'sell', 60); T('tools', 'sell', 22);
      if (cnt(S, 'kontor', 1) && !S.trip && !S.pack) setPack(S, ['krakow', 'praha', 'lubeck'].sort((a, b) => ROADS[a].q - S.stock[ROADS[a].k] - ROADS[b].q + S.stock[ROADS[b].k])[0], 1);
      if (S.b.filter(b => !b.ok && B[b.k].up).length < 3 && S.h.length + 14 > homeCap(S)) { if (S.stock.stone > (dm && dm.lv > 2 ? 60 : 240)) rebuild(S, 0, 'block') || rebuild(S, 0, 'stoneh') || rebuild(S, 0, 'town') || S.b.filter(b => b.k === 'block' && b.imp).length < 3 && improve(S, 0, 'block'); else if (S.money > 200) rebuild(S, 0, 'town'); }
      if (D_(S).rent && t % 60 === 0 && inwall(S) < 72) { unplan(S); planRing(S); }
      if (S.pk.st === 1 && guardsOf(S) < (D_(S).raid === 2 ? 28 : 20)) jobAdd(S, 'guard', 1);
    }
    for (const r of reqView(S)) { if (r.under) continue;
      if (r.act[0] === 'vill' || r.act[0] === 'dom' || r.k === 'trip') continue;
      if (r.act[0] === 'up' || r.act[1] === 'swall' || r.act[1] === 'castle') continue;
      if (r.k === 'regrow') { let n = 0; for (let i = 0; i < N * N && n < 40; i++) if (S.T[i] === 3 && !S.occ[i] && !S.road[i] && reach(S, X(i), Y(i)) && !(S.plant || {})[i]) { (S.plant = S.plant || {})[i] = 1; n++; } requests(S); break; }
      if (['road', 'plant'].includes(r.act[1])) { const k = r.act[1]; let did = 0;
        for (const h of S.b.filter(b => isHome(b) && b.ok && !sight(S, b)[k === 'road' ? '道' : '木立'])) { let n = k === 'road' ? 1 : 3;
          for (let v = h.y - 3; v < h.y + 5; v++) for (let u = h.x - 3; u < h.x + 5; u++) { if (!n || !inside(u, v)) continue; const i = I(u, v), l = Math.hypot(u - h.x - .5, v - h.y - .5); if (l < (k === 'road' ? 2.9 : 4.5) && !S.occ[i] && (S.T[i] === 0 || S.T[i] === 3) && !S.road[i] && !(S.plant || {})[i]) { n--; did++; if (k === 'road') S.road[i] = 1; else (S.plant = S.plant || {})[i] = 1; } }
          if (did > 5) break; }
        if (did) break; continue; }
      if (r.k === 'timber') { S.T.map((T, i) => i).filter(i => S.T[i] === 2 && !S.mark[i] && reach(S, X(i), Y(i))).sort((a, b) => Math.hypot(X(a) - CAMP.x, Y(a) - CAMP.y) - Math.hypot(X(b) - CAMP.x, Y(b) - CAMP.y)).slice(0, 24).forEach(i => { S.mark[i] = 1; }); requests(S); break; }
      if (r.act[0] === 'wup') { if (improve(S, r.act[1])) break; continue; } if (r.act[0] === 'fup') { improve(S); break; } if (r.act[0] === 'sup') { improve(S, 0, 'store'); break; }
      if (r.act[0] === 'tool') { if (!put(r.act[1]) && D_(S).raid !== 1) continue; } else { const ks = r.k === 'fuel' ? ['split', 'wood'] : r.k === 'eat' ? ['fish', 'hunt', 'gather'] : ['gather', 'fish', 'hunt', 'split', 'wood']; if (free(S).length > keep) ks.some(k => jobAdd(S, k, 1)); }
      break; }
  }
  function quick(seed, df) { const S = create(seed, df); while (!S.over) { step(S, .1); auto(S); } delete S.at; if (S.over.win) startVillage(S); return S; }

  // 冬支度の見通し
  function winter(S) {
    const y0 = S.phase ? Math.floor(S.t / YEAR) * YEAR : 0, end = y0 + YEAR;
    let heat = 0; const from = Math.max(y0 + COLD_START, Math.floor(S.t));
    for (let t = from; t < end; t++) heat += COLD[(Math.floor(t / 30) + 3) % 12 + 1] || 0;
    return { start: y0 + COLD_START, end, days: Math.max(0, end - from), foodNeed: S.p.length * eat(S) * Math.max(0, end - from), food: food(S), fireNeed: heat * heatOf(S) * (S.phase >= 4 ? S.h.reduce((a, h) => a + (inStone(S, h) ? .5 : 1), 0) : S.h.length), fire: S.stock.fire,
      housed: S.h.filter(h => h.home).length, hh: S.h.length, well: S.b.some(b => b.k === 'well' && b.ok), store: S.b.some(b => b.k === 'store' && b.ok), foodDays: food(S) / (S.p.length * eat(S) || 1) };
  }
  use({});
  return { hurtWalls, band, GATE, keepAt, bow, bows, bowMax, bowLack, BW_COST, SHOT, KIN, kinOf, graves, graveMax, joyParts, joyOf, joyHome, joyDay, joyCtx, mob, lordN, serve, outs, HOSP, CLERGY, holy, clergyN, clergyNeed, care, autoOn, setAuto, stepsOf, step1, stepUp, UPA, maxOf, seats, TOWER, GUARD, RANK, XBOW, keepUp, sightOf, aimOf, mightOf, rankText, refuse, refuseCost, powOf, needOf, capOf, TALL, FIELD, STORE, LEVELS, STAGE, CASTLE_POP, POP_MAX, rOf, knight, knights, knMax, knLack, militia, KN_COST, HAY, isGate, setGate, hasWall, canLay, layCell, route, raze, east, breadLack, meal, WORK, short, useOf, beerGrain, SPOIL, larder, dishes, fieldPow, fieldNeed, fieldLack, improve, setKeep, KEEP, UPS, autoUp, forecast, FEE, get N() { return N; }, use, B, NAMES, CAMP, YEAR, COLD_START, RW, riverX, I, X, Y, reach, inside, isCamp, campWhy, strike, pitches, create, step, canPlace, place, remove, rangeInfo, workers, free, adult, hire, fire, jobAdd, month, date, season, cold, food, event, afford, choose, winter, log, suggest, requests, reqView, startVillage, goals, rent, auto, quick, cnt, SIDES, CROP, SOW, REAP, until, DIFF, diff: D_, sight, beauty, warOn, WALL, isHome, capOf, canUp, rebuild, startTown, RECIPE, GOODS, priceOf, visit, setTrade, setToll, covered, layOf, layCheck, layAdd, layDel, layGrid, layCost, layRun, canMove, neat, startProsper, DOM, workOf, domOf, domCost, domLack, domNext, inwall, vilCost, vilMax, VIL_GRAIN, FEED, fieldNeed, addVil, ROADS, setPack, tripRisk, siegeN, first, startCity, planRing, unplan, ring, goodsOf, guardsOf, armed, hordeN, WAY, SEAT, lack, NEXT, STONE, led, bridgeAt, keepWhy, woodState, treesLeft };
})();
if (typeof module !== 'undefined') module.exports = Sim;
