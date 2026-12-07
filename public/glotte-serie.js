/* glotte-serie.js : transforme le texte d'une page en série dessinée à la craie sur tableau noir.
   Pose automatique : <section class="serie-trait" data-source="article"></section>
   Pose manuelle    : GlotteSerie.mount('#bloc', { source: 'article' })  ou  { text: '...' } */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const SPEED = 760, BOARD = '#1c1c1c', CHALK = '#ededed';
  // Permanent Marker est la police « feutre » du site (bulles, étiquettes) ; les autres servent de repli.
  const FONT = '"Permanent Marker", Caveat, "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';

  const rel = pts => pts.slice(1).map((p, i) => `l${(p[0] - pts[i][0]).toFixed(1)} ${(p[1] - pts[i][1]).toFixed(1)}`).join(' ');
  function burst(n, r1, r2, stem) {
    const cx = r1 + 10, cy = -(stem + r1), w = 2 * r1 + 20, pts = [[0, 0], [cx, 0]];
    for (let i = 0; i <= 2 * n; i++) {
      const a = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    pts.push([cx, 0], [w, 0]);
    return [w, rel(pts)];
  }

  // Motifs : [largeur, tracé relatif partant du sol et y revenant]
  const M = {
    maison: [90, 'l10 0 l0 -50 l35 -30 l35 30 l0 50 l-25 0 l0 -28 l-18 0 l0 28 l43 0 l10 0'],
    arbre: [70, 'l30 0 l0 -45 c-30 0 -34 -40 -8 -44 c0 -30 44 -30 42 0 c26 4 22 44 -8 44 l-16 0 l0 45 l30 0'],
    montagne: [120, 'l10 0 l30 -70 l14 22 l16 -34 l40 82 l10 0'],
    coeur: [80, 'l40 0 c-50 -30 -50 -80 -20 -80 c15 0 20 12 20 22 c0 -10 5 -22 20 -22 c30 0 30 50 -20 80 l40 0'],
    livre: [100, 'l15 0 l0 -40 c15 -10 25 -10 35 0 c10 -10 20 -10 35 0 l0 40 l-35 0 l0 -40 l0 40 l50 0'],
    oiseau: [90, 'l20 0 c5 -40 10 -60 15 -70 c8 -14 18 -14 22 0 c4 -14 14 -14 22 0 c-10 10 -6 40 -4 70 l15 0'],
    vague: [120, 'c10 -34 30 -34 40 0 c10 -34 30 -34 40 0 c10 -34 30 -34 40 0'],
    question: [60, 'l30 0 l0 -28 c0 -14 22 -16 22 -36 c0 -26 -44 -26 -44 0 c0 -26 44 -26 44 0 c0 20 -22 22 -22 36 l0 28 l30 0'],
    idee: [70, 'l28 0 l0 -30 c-30 -15 -25 -60 7 -60 c32 0 37 45 7 60 l0 30 l28 0'],
    musique: [70, 'l20 0 c-10 -18 20 -24 20 -8 l0 -72 l22 12 l-22 -12 l0 72 c0 10 -14 12 -20 8 l50 0'],
    oreille: [70, 'l20 0 c-20 -70 50 -90 45 -40 c-3 25 -30 20 -25 0 c3 -10 12 -8 10 0 c-2 8 0 30 5 40 l15 0'],
    bouche: [90, 'l15 0 l0 -40 c20 -25 40 -25 60 0 c-20 25 -40 25 -60 0 c20 -6 40 -6 60 0 l0 40 l15 0'],
    oeil: [90, 'l15 0 l0 -40 c20 -28 40 -28 60 0 c-20 28 -40 28 -60 0 l20 0 a10 10 0 1 1 20 0 a10 10 0 1 1 -20 0 l-20 0 c20 -28 40 -28 60 0 l0 40 l15 0'],
    escalier: [100, 'l10 0 l0 -18 l20 0 l0 -18 l20 0 l0 -18 l20 0 l0 54 l30 0'],
    descente: [100, 'l10 0 l0 -54 l20 0 l0 18 l20 0 l0 18 l20 0 l0 18 l30 0'],
    nuage: [80, 'l40 0 l0 -50 c-34 0 -34 -34 -8 -36 c0 -30 44 -30 44 -2 c30 -4 34 38 4 38 l-40 0 l0 50 l40 0'],
    eclair: [70, 'l20 0 l14 -60 l-16 0 l26 -50 l-6 40 l16 0 l-24 70 l40 0'],
    soleil: burst(12, 30, 20, 30),
    etoile: burst(5, 32, 13, 30),
    fleur: burst(8, 22, 12, 45),
    piece: burst(16, 24, 21, 28)
  };

  // Lexique : débuts de mots (sans accents) -> motif. Les mots de 3 lettres ou moins doivent correspondre exactement.
  const LEX = {
    bouche: 'bouche voix parl glotte gorge langue dire debat',
    oreille: 'oreille ecout entend audit',
    vague: 'vague eau mer souffle respir fleuve riviere flux',
    coeur: 'coeur amour aime emotion sentiment',
    maison: 'maison foyer habit famille etat senat gouvern minist bati',
    livre: 'livre lire lecture page texte cahier ecri etud universit ecole lycee bac bachel diplom licence master format enseign',
    musique: 'musique chant note melodi rythm',
    idee: 'idee pens comprend invent concept lumiere strateg eclaire',
    oiseau: 'oiseau voyag voler envol libert immigr etranger',
    soleil: 'soleil jour matin demain ete chaleur climat',
    etoile: 'etoile nuit reve magie excellence reussi',
    montagne: 'montagne sommet effort difficil obstacle plafond',
    arbre: 'arbre foret nature racine pouss jeune',
    escalier: 'appren progres etape niveau monte grandi hausse augment gagn',
    descente: 'baisse diminu perd perdre degrad chute recession echec declin',
    oeil: 'oeil yeux voir regard observ image dessin constat',
    nuage: 'nuage ciel air imagin souvenir memoire',
    fleur: 'fleur jardin printemps beaute',
    piece: 'argent frais cout euro million milliard subvention depense invest econom budget',
    eclair: 'manifest colere violen greve mobilis choc',
    question: 'question pourquoi comment doute'
  };
  const STEMS = [];
  for (const k in LEX) LEX[k].split(' ').forEach(s => STEMS.push([s, k]));
  const norm = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const wordsOf = s => norm(s).split(/[^a-z]+/).filter(Boolean);

  function motifsFor(sentence) {
    const out = [];
    for (const w of wordsOf(sentence)) {
      for (const [s, k] of STEMS) {
        if ((s.length <= 3 ? w === s : w.startsWith(s)) && !out.includes(k)) out.push(k);
      }
      if (out.length >= 2) break;
    }
    if (out.length < 2 && sentence.includes('?') && !out.includes('question')) out.push('question');
    return out.slice(0, 2);
  }

  // Découpe : paragraphes -> épisodes, phrases -> cases (un point entre deux chiffres ne coupe pas)
  function split(text) {
    const cases = [];
    String(text || '').split(/\n+/).map(p => p.trim()).filter(Boolean).forEach((p, e) => {
      (p.match(/(?:[^.!?…]|[.!?…](?!\s|$))+[.!?…]*/g) || []).map(s => s.trim()).filter(s => s.length > 2)
        .forEach((s, i) => cases.push({ text: s, ep: e + 1, n: i + 1 }));
    });
    return cases.slice(0, 80);
  }

  function seeded(str) {
    let s = 7;
    for (let i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) % 2147483647;
    return () => (s = s * 16807 % 2147483647) / 2147483647;
  }

  let ctx = null;
  function wrap(text, maxW, fs) {
    if (!ctx) ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${fs}px ${FONT}`;
    const lines = [[]]; let w = 0;
    const sp = ctx.measureText(' ').width;
    for (const word of text.split(/\s+/)) {
      const ww = ctx.measureText(word).width;
      if (w && w + sp + ww > maxW) { lines.push([]); w = 0; }
      lines[lines.length - 1].push(word); w += (w ? sp : 0) + ww;
    }
    return lines;
  }

  // Le présentateur-narrateur : crête, œil, bouche grande ouverte, micro, torse hachuré.
  // A1 mène du sol à la lèvre ; la bulle part de là ; A2 repart de la bouche jusqu'au sol.
  const A1 = [[12, 0], [16, -44], [8, -50], [10, -92], [22, -98], [34, -100], [20, -106], [16, -150], [26, -166], [30, -190],
    [42, -168], [52, -196], [62, -170], [76, -192], [82, -166], [96, -160], [102, -142], [80, -144], [70, -152], [60, -143],
    [68, -133], [80, -137], [102, -136], [112, -128], [104, -120]];
  const A2 = [[106, -116], [80, -112], [102, -102], [92, -90], [50, -92], [48, -96], [68, -92], [96, -70], [112, -76],
    [108, -86], [118, -94], [128, -86], [122, -76], [112, -76], [100, -60], [72, -60], [14, -72], [68, -60], [16, -54],
    [70, -48], [64, -42], [68, 0], [84, 0]];

  // Une case = un seul geste de craie : sol, narrateur, bulle, onde de la phrase, motifs
  function scene(sentence, W) {
    const rnd = seeded(sentence), j = n => (rnd() - .5) * n, f = n => n.toFixed(1);
    const fs = W < 480 ? 20 : 24, lh = fs * 1.25, x1 = 14, x2 = W - 14, pad = 16;
    const lines = wrap(sentence, (x2 - x1 - 2 * pad) * .94, fs);
    const K = 1.4, bt = 14, bb = bt + lines.length * lh + 22, G = bb + 292, H = G + 58, px = 16;
    const at = (a, lock) => a.map((p, i) => [px + p[0] * K + (p[1] === 0 || i === lock ? 0 : j(4)), G + p[1] * K + (p[1] === 0 || i === lock ? 0 : j(4))]);
    const edge = (a, b, n) => { const o = []; for (let i = 1; i <= n; i++) o.push([a[0] + (b[0] - a[0]) * i / n + j(4), a[1] + (b[1] - a[1]) * i / n + j(4)]); return o; };
    const ax = px + 128 * K, bx = Math.min(px + 162 * K, x2 - 24), nH = Math.max(2, Math.round((x2 - x1) / 90)), nV = Math.max(1, Math.round((bb - bt) / 70));
    let pts = [[0, G], [px, G]].concat(at(A1, A1.length - 1));
    pts.push([ax, bb]);
    pts = pts.concat(edge([ax, bb], [x1 + 8, bb], 2), [[x1, bb - 8]], edge([x1, bb - 8], [x1, bt + 8], nV), [[x1 + 8, bt]],
      edge([x1 + 8, bt], [x2 - 8, bt], nH), [[x2, bt + 8]], edge([x2, bt + 8], [x2, bb - 8], nV), [[x2 - 8, bb]],
      edge([x2 - 8, bb], [bx, bb], Math.max(1, nH - 1)));
    pts[pts.length - 1] = [bx, bb];
    const nPre = pts.length;
    pts = pts.concat(at(A2, 0));
    const dPre = `M0 ${G} ` + rel(pts.slice(0, nPre));
    let d = `M0 ${G} ` + rel(pts) + ' l14 0', x = px + 84 * K + 14;
    const words = wordsOf(sentence).slice(0, 9);
    for (let i = 0; i < words.length; i++) {
      const w = words[i], ww = 16 + w.length * 2, h = Math.min(90, 14 + w.length * 7) * (i % 2 ? 1 : -1);
      if (x + ww > W - 30) break;
      d += ` q${ww / 2} ${h} ${ww} 0`; x += ww;
      if (rnd() < .4) d += ` l${f(-ww * .25)} ${f(h * .3)} l${f(-ww * .25)} ${f(-h * .22)} l${f(-ww * .25)} ${f(h * .3)} l${f(-ww * .25)} ${f(-h * .3)} l${ww} ${f(-h * .08)}`;
    }
    motifsFor(sentence).forEach((k, i) => {
      const w = M[k][0], q = w * .2;
      if (x + 26 + w > W - 16) return;
      d += ` l26 0 ${M[k][1]}`; x += 26 + w;
      if (i === 1 || rnd() < .45) d += ` l${-q} -34 l${-q} 22 l${-q} -26 l${-q} 20 l${-q} -24 l${w} 42`;
    });
    d += ` l${f(Math.max(10, W - x))} 0`;
    return { d, dPre, W, H, G, lines, fs, lh, tx: x1 + pad, ty: bt + 11 + fs * .8, eye: [px + 71 * K, G - 142 * K], seed: sentence };
  }

  const CSS = `.gs{display:grid;gap:12px;background:#0e0e0e;color:${CHALK};padding:14px;border-radius:6px;font-family:inherit}
.gs-board{background:${BOARD};border:7px solid #3a3a3a;border-radius:4px;overflow:hidden}
.gs-board svg{display:block;width:100%;height:auto}
.gs-l{fill:none;stroke-linecap:round;stroke-linejoin:round}
.gs-l0{stroke:#000;stroke-width:9}
.gs-l1{stroke:${CHALK};stroke-width:6}
.gs-l2{stroke:#8f8f8f;stroke-width:2}
.gs-txt{font:24px ${FONT};fill:${CHALK};white-space:pre}
.gs-txt tspan{opacity:0}.gs-txt tspan.on{opacity:1}
.gs-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.gs-bar button{min-height:44px;padding:0 18px;font:600 15px/1 system-ui,sans-serif;border-radius:999px;border:2px solid #8f8f8f;background:transparent;color:${CHALK};cursor:pointer}
.gs-bar button:hover{background:#2a2a2a}
.gs-bar button:focus-visible,.gs-thumb:focus-visible{outline:3px solid #fff;outline-offset:2px}
.gs-bar .gs-main{background:${CHALK};border-color:${CHALK};color:#111}
.gs-bar .gs-main:hover{background:#fff}
.gs-num{font:600 14px/1.2 system-ui,sans-serif;color:#b5b5b5;margin-left:auto}
.gs-strip{display:flex;gap:10px;overflow-x:auto;padding:4px 4px 8px;scroll-snap-type:x proximity}
.gs-thumb{flex:none;width:132px;scroll-snap-align:start;background:${BOARD};color:#b5b5b5;border:2px solid #3a3a3a;border-radius:3px;padding:4px 6px 6px;cursor:pointer;text-align:left;font:600 13px/1.3 system-ui,sans-serif}
.gs-thumb svg{display:block;width:100%;height:auto}
.gs-thumb path{fill:none;stroke:${CHALK};stroke-width:7;stroke-linecap:round;stroke-linejoin:round}
.gs-thumb[aria-current=true]{border-color:#fff;color:#fff}`;

  const el = (tag, attrs, parent, svg) => {
    const n = svg ? document.createElementNS(NS, tag) : document.createElement(tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  let uid = 0;

  function mount(target, opts) {
    opts = opts || {};
    const root = typeof target === 'string' ? document.querySelector(target) : target;
    if (!root) return null;
    if (!document.getElementById('gs-css')) { const st = el('style', { id: 'gs-css' }, document.head); st.textContent = CSS; }
    root.textContent = ''; root.classList.add('gs');
    const gid = 'gs-grain-' + (++uid);

    const board = el('div', { class: 'gs-board' }, root);
    const svg = el('svg', { role: 'img' }, board, true);
    const defs = el('defs', {}, svg, true);
    const pat = el('pattern', { id: gid, width: 67, height: 59, patternUnits: 'userSpaceOnUse' }, defs, true);
    const gr = seeded('grain');
    for (let i = 0; i < 70; i++) el('rect', { x: (gr() * 66).toFixed(1), y: (gr() * 58).toFixed(1), width: (.6 + gr() * .9).toFixed(1), height: (.6 + gr() * .9).toFixed(1), fill: BOARD }, pat, true);
    const decor = el('g', {}, svg, true);
    const l0 = el('path', { class: 'gs-l gs-l0', transform: 'translate(5 6)' }, svg, true);
    const l1 = el('path', { class: 'gs-l gs-l1' }, svg, true);
    const l2 = el('path', { class: 'gs-l gs-l2', transform: 'translate(-2.5 -3)' }, svg, true);
    const eye = el('circle', { r: 4.5, fill: CHALK }, svg, true);
    const txt = el('g', {}, svg, true);
    const grain = el('rect', { x: 0, y: 0, fill: `url(#${gid})` }, svg, true);
    const chalk = el('g', {}, svg, true);
    el('rect', { x: -7, y: -46, width: 14, height: 46, rx: 3, fill: '#f4f4f4' }, chalk, true);
    el('rect', { x: -7, y: -30, width: 14, height: 16, fill: '#9a9a9a' }, chalk, true);

    const bar = el('div', { class: 'gs-bar' }, root);
    const btn = (label, cls) => { const b = el('button', { type: 'button', class: cls || '' }, bar); b.textContent = label; return b; };
    const bPrev = btn('Précédente'), bPlay = btn('Lire la série', 'gs-main'), bAgain = btn('Rejouer'), bNext = btn('Suivante');
    const num = el('span', { class: 'gs-num', 'aria-live': 'polite' }, bar);
    const strip = el('div', { class: 'gs-strip' }, root);

    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = () => Math.round(Math.min(760, Math.max(340, (board.clientWidth || 654) - 14)));
    let cases = [], cur = 0, raf = 0, timer = 0, auto = false, W = width(), source = '';

    function stop() { cancelAnimationFrame(raf); clearTimeout(timer); }
    function setAuto(v) { auto = v; bPlay.textContent = v ? 'Arrêter' : 'Lire la série'; }

    function dress(sc) {
      const rnd = seeded('d' + sc.seed);
      decor.textContent = '';
      for (let i = 0; i < 3; i++) {
        const y = 30 + rnd() * (sc.H - 60), x = rnd() * sc.W * .5;
        el('path', { d: `M${x.toFixed(0)} ${y.toFixed(0)} q${(sc.W * .2).toFixed(0)} ${(rnd() * 40 - 20).toFixed(0)} ${(sc.W * .45).toFixed(0)} ${(rnd() * 30 - 15).toFixed(0)}`, fill: 'none', stroke: '#fff', 'stroke-opacity': .045, 'stroke-width': 34 + rnd() * 30, 'stroke-linecap': 'round' }, decor, true);
      }
      for (let i = 0; i < 40; i++) el('circle', { cx: (rnd() * sc.W).toFixed(0), cy: (rnd() * sc.H).toFixed(0), r: (.6 + rnd() * 1.2).toFixed(1), fill: '#fff', 'fill-opacity': .18 }, decor, true);
    }

    function show(i, animate) {
      stop();
      if (!cases.length) {
        svg.setAttribute('viewBox', `0 0 ${W} 300`);
        [l0, l2].forEach(p => p.setAttribute('d', ''));
        l1.setAttribute('d', `M0 240 l${W} 0`); l1.style.strokeDasharray = 'none';
        txt.textContent = ''; decor.textContent = ''; eye.setAttribute('opacity', 0);
        grain.setAttribute('width', W); grain.setAttribute('height', 300);
        chalk.setAttribute('transform', `translate(${W - 40} 240) rotate(24)`);
        num.textContent = 'Aucun texte à dessiner';
        return;
      }
      cur = (i + cases.length) % cases.length;
      const c = cases[cur], sc = c.scene;
      svg.setAttribute('viewBox', `0 0 ${sc.W} ${sc.H}`);
      svg.setAttribute('aria-label', 'Dessin à la craie. Le narrateur dit : ' + c.text);
      grain.setAttribute('width', sc.W); grain.setAttribute('height', sc.H);
      dress(sc);
      l1.setAttribute('d', sc.dPre); const Lb = l1.getTotalLength();
      [l0, l1, l2].forEach(p => p.setAttribute('d', sc.d));
      eye.setAttribute('cx', sc.eye[0]); eye.setAttribute('cy', sc.eye[1]);
      txt.textContent = '';
      const spans = [];
      sc.lines.forEach((ln, k) => {
        const t = el('text', { class: 'gs-txt', x: sc.tx, y: (sc.ty + k * sc.lh).toFixed(1), 'font-size': sc.fs }, txt, true);
        t.style.fontSize = sc.fs + 'px';
        ln.forEach(w => { const s = el('tspan', {}, t, true); s.textContent = w + ' '; spans.push(s); });
      });
      num.textContent = `Épisode ${c.ep} · case ${c.n} (${cur + 1}/${cases.length})`;
      [...strip.children].forEach((t, k) => t.setAttribute('aria-current', k === cur));
      const th = strip.children[cur];
      if (th && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: th.offsetLeft - 20, behavior: 'smooth' });

      const L = l1.getTotalLength(), n = spans.length;
      [l0, l1, l2].forEach(p => { p.style.strokeDasharray = L; });
      const place = l => {
        l1.style.strokeDashoffset = L - l;
        l0.style.strokeDashoffset = L - Math.max(0, l - 14);
        l2.style.strokeDashoffset = L - Math.max(0, l - 50);
        const p = l1.getPointAtLength(l);
        chalk.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(24)`);
        eye.setAttribute('opacity', l >= Lb ? 1 : 0);
        const said = l < Lb ? 0 : Math.ceil(n * Math.min(1, (l - Lb) / ((L - Lb) * .8 || 1)));
        spans.forEach((s, k) => s.classList.toggle('on', k < said));
      };
      const done = () => { if (auto) { if (cur < cases.length - 1) timer = setTimeout(() => show(cur + 1, true), 1500); else setAuto(false); } };
      if (!animate || still()) { place(L); done(); return; }
      const dur = L / SPEED * 1000 + n * 90; let t0 = 0;
      const step = t => {
        if (!t0) t0 = t;
        const p = Math.min(1, (t - t0) / dur);
        place(L * p);
        if (p < 1) raf = requestAnimationFrame(step); else done();
      };
      place(0); raf = requestAnimationFrame(step);
    }

    function build(animate) {
      W = width();
      cases = split(source).map(c => Object.assign(c, { scene: scene(c.text, W), mini: scene(c.text, 340) }));
      strip.textContent = '';
      cases.forEach((c, i) => {
        const t = el('button', { type: 'button', class: 'gs-thumb', title: c.text }, strip);
        const s = el('svg', { viewBox: `0 ${c.mini.G - 286} 340 330`, 'aria-hidden': 'true' }, t, true);
        el('path', { d: c.mini.d }, s, true);
        const lab = el('span', {}, t); lab.textContent = `É${c.ep} · case ${c.n}`;
        t.addEventListener('click', () => { setAuto(false); show(i, true); });
      });
    }
    function setText(text, animate) { source = text; setAuto(false); build(); show(0, animate !== false); }

    bPrev.addEventListener('click', () => { setAuto(false); show(cur - 1, true); });
    bNext.addEventListener('click', () => { setAuto(false); show(cur + 1, true); });
    bAgain.addEventListener('click', () => { setAuto(false); show(cur, true); });
    bPlay.addEventListener('click', () => {
      if (auto) { setAuto(false); stop(); show(cur, false); return; }
      setAuto(true); show(cur === cases.length - 1 ? 0 : cur, true);
    });

    // Le tableau se recompose quand sa largeur change (téléphone, rotation) ou quand la police arrive
    let rt = 0;
    const redo = () => { if (!cases.length) return; const k = cur; setAuto(false); build(); show(k, false); };
    const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { if (width() !== W) redo(); }, 200); });
    ro.observe(board);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redo);

    const src = opts.source && document.querySelector(opts.source);
    setText(opts.text != null ? opts.text : src ? src.innerText : '', opts.animate);
    return { setText, show, count: () => cases.length };
  }

  // Pose automatique des blocs <section class="serie-trait">
  function auto() {
    document.querySelectorAll('.serie-trait:not(.gs)').forEach(b => {
      const sel = b.getAttribute('data-source');
      const src = sel ? document.querySelector(sel) : b.closest('article') || document.querySelector('article, main');
      // On ne garde que le texte courant : ni en-tête, ni fil d'Ariane, ni graphiques, ni notes de marge,
      // ni scènes, et on s'arrête à l'intertitre « Nos sources ».
      const hors = 'header, nav, figure, aside, .fil, .scene, .defilement, .serie-trait, script, style';
      const parts = [];
      if (src) for (const n of src.querySelectorAll('h2, p, li')) {
        if (n.closest(hors)) continue;
        if (n.tagName === 'H2') { if (/sources/i.test(n.textContent)) break; continue; }
        if (n.tagName === 'P' && n.closest('li')) continue;
        const t = (n.innerText || n.textContent).trim();
        if (t) parts.push(t);
      }
      const text = parts.join('\n');
      mount(b, { text, animate: false });
    });
  }
  window.GlotteSerie = { mount, split, motifsFor, auto };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
