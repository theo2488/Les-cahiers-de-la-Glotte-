// La plume : part d'un trait (un dessin fait de lignes simples) et le redessine à la plume.
//
//   contenu/traits/nom.svg  →  images/plume/nom.svg      fait à chaque construction du site (build.mjs)
//   node outils/plume.mjs trait.svg sortie.svg [--epaisseur 6] [--repasse 2] …   pour essayer un réglage
//
// Le trait est un dessin vectoriel tout simple : des lignes (path, line, polyline, polygon, rect,
// circle, ellipse), sans épaisseur travaillée. La plume repasse dessus comme le ferait une main :
//   - pleins et déliés : le trait s'épaissit quand la plume descend et s'affine quand elle remonte ;
//   - la main tremble, les formes fermées se referment en débordant un peu ;
//   - l'encre s'épuise : le trait maigrit, accroche, le bec s'ouvre, puis la plume est rechargée
//     et repart gras, parfois avec un pâté et des éclaboussures ;
//   - une forme coloriée est remplie à la plume (hachures, gribouillis ou aplat selon son gris)
//     et cache ce qui a été tracé avant elle.
// Aucune dépendance, et aucun hasard caché : le même trait donne toujours le même dessin.
// Mode d'emploi : README, « Dessiner à la plume ».

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Erreur due au trait (fichier mal fait) : le message dit quoi corriger.
export class ErreurTrait extends Error {}

export const DOSSIER_TRAITS = 'contenu/traits';
export const DOSSIER_DESSINS = 'images/plume';

// Les réglages, avec leur valeur de départ. Chacun peut être donné dans le trait lui-même
// (<svg data-epaisseur="6" data-repasse="2" …>) ou sur la ligne de commande (--epaisseur 6).
export const REGLAGES = {
  plume: 'pointue', // « pointue » : pleins en descendant, déliés en montant ; « large » : bec plat tenu en biais
  epaisseur: 4.6, // largeur d'un plein, pour un personnage dessiné sur 300 × 600
  delie: 0.16, // largeur d'un délié, en part du plein
  biais: 35, // inclinaison du bec plat (plume large), en degrés
  tremble: 1, // tremblé de la main : 0 = tiré à la règle, 2 = main nerveuse
  repasse: 1, // nombre de passages sur chaque ligne : 2 ou 3 = croquis repassé
  encre: 1, // autonomie de la plume entre deux bains : plus grand = moins souvent à sec
  pates: 1, // pâtés et éclaboussures : 0 = aucun, 2 = plume qui bave
  angle: -38, // pente des hachures, en degrés
  papier: 0.5, // clarté du papier sous les formes remplies : 0 = rien que de l'encre, 1 = découpe de papier blanc
  variantes: 1, // nombre de dessins tirés du même trait (pour le frémissement des scènes)
  graine: '', // un mot ou un nombre : change le hasard sans changer le trait
};

const BORNES = {
  epaisseur: [0.5, 30],
  delie: [0.02, 1],
  biais: [-180, 180],
  tremble: [0, 4],
  repasse: [1, 4],
  encre: [0.1, 100],
  pates: [0, 5],
  angle: [-180, 180],
  papier: [0, 1],
  variantes: [1, 6],
};

const TAU = Math.PI * 2;
const PAS = 1.6; // distance entre deux points du trait, une fois le dessin ramené à sa taille de travail
const FINESSE = 0.11; // écart toléré quand on allège les contours
const PLANCHER = 0.65; // largeur du trait le plus fin
const SEC = 0.08; // niveau d'encre sous lequel la plume accroche et saute
const AUTONOMIE = 1150; // longueur de trait plein qu'un bain d'encre permet de tracer
const LONG_REBOURS = 55; // au-delà de cette longueur, un passage à rebours est tracé à part, dans le bon sens
const ENCRE = '#111';
const REMPLISSAGES = ['blanc', 'hachures', 'gribouillis', 'croise', 'plein', 'gouache'];

// ---------- Hasard reproductible ----------

function graineDe(texte) {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hasard(graine) {
  let a = graine >>> 0;
  const tirer = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  tirer.entre = (mini, maxi) => mini + (maxi - mini) * tirer();
  // Somme de trois tirages : une cloche, entre -1 et 1.
  tirer.cloche = () => (tirer() + tirer() + tirer()) / 1.5 - 1;
  return tirer;
}

// Un bruit doux le long d'une ligne, entre -1 et 1.
function grain(n, cle) {
  let x = Math.imul(n ^ Math.imul(cle | 0, 374761393), 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function bruit(x, cle) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return (grain(i, cle) * (1 - u) + grain(i + 1, cle) * u) * 2 - 1;
}

const borner = (valeur, mini, maxi) => Math.max(mini, Math.min(maxi, valeur));

// ---------- Lecture du trait ----------

const IDENTITE = [1, 0, 0, 1, 0, 0];

// Enchaîne deux transformations : n d'abord, m ensuite.
function composer(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function lireTransformation(texte) {
  let m = IDENTITE;
  for (const [, nom, arguments_] of texte.matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)) {
    const v = (arguments_.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
    let t = IDENTITE;
    if (nom === 'matrix' && v.length === 6) t = v;
    else if (nom === 'translate') t = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0];
    else if (nom === 'scale') t = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0];
    else if (nom === 'rotate') {
      const a = ((v[0] ?? 0) * Math.PI) / 180;
      t = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
      if (v.length >= 3) t = composer(composer([1, 0, 0, 1, v[1], v[2]], t), [1, 0, 0, 1, -v[1], -v[2]]);
    } else if (nom === 'skewX') t = [1, 0, Math.tan(((v[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (nom === 'skewY') t = [1, Math.tan(((v[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = composer(m, t);
  }
  return m;
}

function lireAttributs(texte) {
  const attributs = {};
  for (const [, nom, a, b] of texte.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attributs[nom] = a ?? b;
  // Les logiciels de dessin rangent souvent tout dans style="…" : ces valeurs passent devant.
  for (const morceau of (attributs.style ?? '').split(';')) {
    const coupe = morceau.indexOf(':');
    if (coupe > 0) attributs[morceau.slice(0, coupe).trim()] = morceau.slice(coupe + 1).trim();
  }
  return attributs;
}

// La clarté d'une couleur, de 0 (noir) à 1 (blanc) ; null s'il n'y a pas de couleur.
const NOMS_DE_COULEURS = {
  black: 0,
  white: 1,
  gray: 0.5,
  grey: 0.5,
  silver: 0.75,
  dimgray: 0.41,
  dimgrey: 0.41,
  darkgray: 0.66,
  darkgrey: 0.66,
  lightgray: 0.83,
  lightgrey: 0.83,
  gainsboro: 0.86,
  whitesmoke: 0.96,
  red: 0.3,
};

function clarte(couleur) {
  if (couleur === undefined || couleur === null) return null;
  const c = couleur.trim().toLowerCase();
  if (c === '' || c === 'none' || c === 'transparent') return null;
  if (c === 'currentcolor') return 0;
  let rvb = null;
  const hexa = /^#([0-9a-f]{3,8})$/.exec(c);
  if (hexa) {
    const h = hexa[1];
    if (h.length === 3 || h.length === 4) rvb = [0, 1, 2].map((i) => parseInt(h[i] + h[i], 16) / 255);
    else if (h.length === 6 || h.length === 8) rvb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  }
  const fonction = /^rgba?\(([^)]*)\)$/.exec(c);
  if (fonction) {
    const morceaux = fonction[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3);
    if (morceaux.length === 3) rvb = morceaux.map((m) => (m.endsWith('%') ? parseFloat(m) / 100 : parseFloat(m) / 255));
  }
  if (rvb && rvb.every((v) => Number.isFinite(v))) return borner(0.2126 * rvb[0] + 0.7152 * rvb[1] + 0.0722 * rvb[2], 0, 1);
  return NOMS_DE_COULEURS[c] ?? 0.5;
}

// Lit un tracé SVG (attribut d) et le ramène à des suites de points.
function lireChemin(d, origine) {
  const sous = [];
  let courant = null;
  let i = 0;
  const n = d.length;
  const NOMBRE = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
  const illisible = () =>
    new ErreurTrait(`${origine} : un tracé est illisible près de « ${d.slice(Math.max(0, i - 14), i + 14).trim()} ».`);
  const sauter = () => {
    while (i < n && (d[i] === ',' || d.charCodeAt(i) <= 32)) i++;
  };
  const nombre = () => {
    sauter();
    NOMBRE.lastIndex = i;
    const trouve = NOMBRE.exec(d);
    if (!trouve) throw illisible();
    i = NOMBRE.lastIndex;
    return Number(trouve[0]);
  };
  const drapeau = () => {
    sauter();
    if (d[i] !== '0' && d[i] !== '1') throw illisible();
    return d[i++] === '1';
  };

  let x = 0;
  let y = 0;
  let x0 = 0;
  let y0 = 0;
  let px = 0; // dernier point de contrôle, pour les courbes enchaînées (S et T)
  let py = 0;
  let commande = '';
  let precedente = '';

  const ouvrir = (nx, ny) => {
    courant = { points: [[nx, ny]], ferme: false };
    sous.push(courant);
    x = x0 = nx;
    y = y0 = ny;
  };
  const assurer = () => {
    if (!courant) ouvrir(x, y);
  };
  const ligne = (nx, ny) => {
    assurer();
    courant.points.push([nx, ny]);
    x = nx;
    y = ny;
  };
  const cubique = (x1, y1, x2, y2, nx, ny) => {
    assurer();
    const longueur = Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(nx - x2, ny - y2);
    const pas = borner(Math.ceil(longueur / 2), 8, 200);
    for (let k = 1; k <= pas; k++) {
      const t = k / pas;
      const u = 1 - t;
      courant.points.push([
        u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * nx,
        u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ny,
      ]);
    }
    px = x2;
    py = y2;
    x = nx;
    y = ny;
  };
  const quadratique = (x1, y1, nx, ny) => {
    const ax = x;
    const ay = y;
    cubique(ax + (2 * (x1 - ax)) / 3, ay + (2 * (y1 - ay)) / 3, nx + (2 * (x1 - nx)) / 3, ny + (2 * (y1 - ny)) / 3, nx, ny);
    px = x1;
    py = y1;
  };
  const arc = (rx, ry, rotation, grand, sens, nx, ny) => {
    if (rx === 0 || ry === 0 || (x === nx && y === ny)) return ligne(nx, ny);
    assurer();
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    const phi = (rotation * Math.PI) / 180;
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    const dx = (x - nx) / 2;
    const dy = (y - ny) / 2;
    const x1 = c * dx + s * dy;
    const y1 = -s * dx + c * dy;
    const trop = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (trop > 1) {
      rx *= Math.sqrt(trop);
      ry *= Math.sqrt(trop);
    }
    const haut = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
    const bas = rx * rx * y1 * y1 + ry * ry * x1 * x1;
    let k = Math.sqrt(Math.max(0, haut / bas));
    if (grand === sens) k = -k;
    const cx1 = (k * rx * y1) / ry;
    const cy1 = (-k * ry * x1) / rx;
    const cx = c * cx1 - s * cy1 + (x + nx) / 2;
    const cy = s * cx1 + c * cy1 + (y + ny) / 2;
    const a1 = Math.atan2((y1 - cy1) / ry, (x1 - cx1) / rx);
    const a2 = Math.atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx);
    let balayage = a2 - a1;
    if (sens && balayage < 0) balayage += TAU;
    if (!sens && balayage > 0) balayage -= TAU;
    const pas = borner(Math.ceil((Math.abs(balayage) * Math.max(rx, ry)) / 2), Math.max(6, Math.ceil(Math.abs(balayage) / 0.16)), 240);
    for (let j = 1; j <= pas; j++) {
      const a = a1 + (balayage * j) / pas;
      const ex = rx * Math.cos(a);
      const ey = ry * Math.sin(a);
      courant.points.push([c * ex - s * ey + cx, s * ex + c * ey + cy]);
    }
    x = nx;
    y = ny;
  };

  while (true) {
    sauter();
    if (i >= n) break;
    if (/[A-Za-z]/.test(d[i])) commande = d[i++];
    else if (commande === '') throw illisible();
    const relatif = commande === commande.toLowerCase();
    const type = commande.toUpperCase();
    const ox = relatif ? x : 0;
    const oy = relatif ? y : 0;
    if (type === 'M') {
      const nx = nombre() + ox;
      const ny = nombre() + oy;
      ouvrir(nx, ny);
      commande = relatif ? 'l' : 'L';
    } else if (type === 'L') {
      const nx = nombre() + ox;
      ligne(nx, nombre() + oy);
    } else if (type === 'H') ligne(nombre() + ox, y);
    else if (type === 'V') ligne(x, nombre() + oy);
    else if (type === 'C') {
      const v = [nombre(), nombre(), nombre(), nombre(), nombre(), nombre()];
      cubique(v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy, v[4] + ox, v[5] + oy);
    } else if (type === 'S') {
      const lie = precedente === 'C' || precedente === 'S';
      const x1 = lie ? 2 * x - px : x;
      const y1 = lie ? 2 * y - py : y;
      const v = [nombre(), nombre(), nombre(), nombre()];
      cubique(x1, y1, v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy);
    } else if (type === 'Q') {
      const v = [nombre(), nombre(), nombre(), nombre()];
      quadratique(v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy);
    } else if (type === 'T') {
      const lie = precedente === 'Q' || precedente === 'T';
      const x1 = lie ? 2 * x - px : x;
      const y1 = lie ? 2 * y - py : y;
      const nx = nombre() + ox;
      quadratique(x1, y1, nx, nombre() + oy);
    } else if (type === 'A') {
      const rx = nombre();
      const ry = nombre();
      const rotation = nombre();
      const grand = drapeau();
      const sens = drapeau();
      const nx = nombre() + ox;
      arc(rx, ry, rotation, grand, sens, nx, nombre() + oy);
    } else if (type === 'Z') {
      if (courant) {
        courant.ferme = true;
        x = x0;
        y = y0;
        courant = null;
      }
      commande = '';
    } else throw illisible();
    precedente = type;
  }
  return sous;
}

const FORMES = new Set(['path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse']);
// Ce qui n'est pas dessiné : définitions, masques, textes, images incrustées…
const IGNORES = new Set([
  'defs', 'clippath', 'mask', 'pattern', 'symbol', 'marker', 'metadata', 'title', 'desc', 'style', 'script',
  'text', 'image', 'use', 'lineargradient', 'radialgradient', 'filter', 'foreignobject',
]);

// Ramène n'importe quelle forme à des suites de points.
function aplatir(type, a, origine) {
  const v = (cle) => parseFloat(a[cle] ?? '0') || 0;
  if (type === 'path') return lireChemin(a.d ?? '', origine);
  if (type === 'line') return [{ points: [[v('x1'), v('y1')], [v('x2'), v('y2')]], ferme: false }];
  if (type === 'polyline' || type === 'polygon') {
    const nombres = ((a.points ?? '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
    const points = [];
    for (let i = 0; i + 1 < nombres.length; i += 2) points.push([nombres[i], nombres[i + 1]]);
    return [{ points, ferme: type === 'polygon' }];
  }
  if (type === 'rect') {
    const x = v('x');
    const y = v('y');
    const l = v('width');
    const h = v('height');
    if (l <= 0 || h <= 0) return [];
    const rx = Math.min(l / 2, a.rx !== undefined ? v('rx') : v('ry'));
    const ry = Math.min(h / 2, a.ry !== undefined ? v('ry') : v('rx'));
    if (rx <= 0 || ry <= 0) return lireChemin(`M${x} ${y}H${x + l}V${y + h}H${x}Z`, origine);
    return lireChemin(
      `M${x + rx} ${y}H${x + l - rx}A${rx} ${ry} 0 0 1 ${x + l} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + l - rx} ${y + h}` +
        `H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`,
      origine,
    );
  }
  // Cercle et ellipse : la plume part du haut et tourne vers la gauche, comme une main droite.
  const cx = v('cx');
  const cy = v('cy');
  const rx = type === 'circle' ? v('r') : v('rx');
  const ry = type === 'circle' ? v('r') : v('ry');
  if (rx <= 0 || ry <= 0) return [];
  return lireChemin(`M${cx} ${cy - ry}A${rx} ${ry} 0 1 0 ${cx} ${cy + ry}A${rx} ${ry} 0 1 0 ${cx} ${cy - ry}Z`, origine);
}

// Lit le trait : sa taille, ses réglages (attributs data-… de la balise <svg>) et ses formes,
// ramenées à la taille de travail (un personnage fait 600 de haut, un décor 700).
export function lireTrait(source, origine = 'le trait') {
  if (typeof source !== 'string' || !/<svg[\s>]/i.test(source)) {
    throw new ErreurTrait(
      `${origine} : ce n'est pas un dessin en lignes. La plume part d'un fichier SVG fait de traits ; une photo ou un scan ne convient pas.`,
    );
  }
  const propre = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const pile = [{ matrice: IDENTITE, saute: false }];
  let cadre = null;
  let reglages = {};
  let images = 0;
  const brutes = [];

  for (const [, fermante, balise, corps, seule] of propre.matchAll(/<(\/)?([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/)?>/g)) {
    if (fermante) {
      if (pile.length > 1) pile.pop();
      continue;
    }
    const type = balise.toLowerCase().replace(/^svg:/, '');
    const a = lireAttributs(corps);
    const parent = pile.at(-1);
    if (type === 'image') images += 1;
    if (type === 'svg' && cadre === null) {
      const boite = (a.viewBox ?? a.viewbox ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
      if (boite.length === 4 && boite.every(Number.isFinite) && boite[2] > 0 && boite[3] > 0) cadre = boite;
      else {
        const l = parseFloat(a.width);
        const h = parseFloat(a.height);
        if (l > 0 && h > 0) cadre = [0, 0, l, h];
      }
      for (const [cle, valeur] of Object.entries(a)) {
        if (cle.startsWith('data-') && cle.slice(5) in REGLAGES) reglages[cle.slice(5)] = valeur;
      }
    }
    const contexte = {
      matrice: a.transform ? composer(parent.matrice, lireTransformation(a.transform)) : parent.matrice,
      contour: a.stroke ?? parent.contour,
      fond: a.fill ?? parent.fond,
      largeur: a['stroke-width'] !== undefined ? parseFloat(a['stroke-width']) : parent.largeur,
      remplir: a['data-remplir'] ?? parent.remplir,
      poids: a['data-poids'] ?? parent.poids,
      angle: a['data-angle'] ?? parent.angle,
      espacement: a['data-espacement'] ?? parent.espacement,
      saute: parent.saute || IGNORES.has(type) || a.display === 'none' || a.visibility === 'hidden',
    };
    if (FORMES.has(type) && !contexte.saute) {
      const sous = aplatir(type, a, origine).filter((s) => s.points.length >= 2);
      if (sous.length > 0) brutes.push({ sous, contexte });
    }
    if (!seule) pile.push(contexte);
  }

  if (cadre === null) {
    throw new ErreurTrait(`${origine} : la balise <svg> doit donner la taille du dessin, par exemple viewBox="0 0 300 600".`);
  }
  if (brutes.length === 0) {
    throw new ErreurTrait(
      images > 0
        ? `${origine} : le fichier contient une image (photo ou scan) mais aucune ligne. La plume part d'un dessin en traits.`
        : `${origine} : aucun trait trouvé. Le fichier doit contenir des lignes (path, line, polyline, polygon, rect, circle ou ellipse).`,
    );
  }

  const [minX, minY, largeur, hauteur] = cadre;
  const echelle = (largeur > hauteur ? 700 : 600) / hauteur;
  const formes = brutes.map(({ sous, contexte }) => {
    const m = contexte.matrice;
    const grossi = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    return {
      sous: sous.map((s) => ({
        ferme: s.ferme,
        points: s.points.map(([x, y]) => [(m[0] * x + m[2] * y + m[4] - minX) * echelle, (m[1] * x + m[3] * y + m[5] - minY) * echelle]),
      })),
      contour: contexte.contour !== undefined ? clarte(contexte.contour) !== null : clarte(contexte.fond) === null,
      fond: contexte.fond,
      remplir: contexte.remplir,
      angle: contexte.angle,
      espacement: contexte.espacement,
      poids: contexte.poids,
      largeur: Number.isFinite(contexte.largeur) && contexte.largeur > 0 ? contexte.largeur * grossi : null,
    };
  });

  // Le poids d'une ligne : son épaisseur dans le trait, comparée à l'épaisseur la plus courante.
  const donnees = formes.map((f) => f.largeur).filter((l) => l !== null).sort((p, q) => p - q);
  const mediane = donnees.length > 0 ? donnees[Math.floor(donnees.length / 2)] : 1;
  for (const forme of formes) {
    const choisi = forme.poids !== undefined ? parseFloat(forme.poids) : NaN;
    if (forme.poids !== undefined && !(choisi > 0)) {
      throw new ErreurTrait(`${origine} : data-poids="${forme.poids}" doit être un nombre plus grand que zéro (1 = trait normal).`);
    }
    forme.poids = Number.isFinite(choisi) ? choisi : forme.largeur === null ? 1 : borner((forme.largeur / mediane) ** 0.7, 0.4, 2.6);
  }

  return { largeur: largeur * echelle, hauteur: hauteur * echelle, formes, reglages };
}

// Vérifie les réglages et les range dans l'ordre : valeur de départ, puis le trait, puis la demande.
export function lireReglages(duTrait = {}, demandes = {}, origine = 'le trait') {
  const reglages = { ...REGLAGES };
  for (const [cle, valeur] of [...Object.entries(duTrait), ...Object.entries(demandes)]) {
    if (!(cle in REGLAGES)) {
      throw new ErreurTrait(`${origine} : le réglage « ${cle} » n'existe pas. Réglages possibles : ${Object.keys(REGLAGES).join(', ')}.`);
    }
    if (cle === 'graine') reglages.graine = String(valeur);
    else if (cle === 'plume') {
      const choix = String(valeur).trim().toLowerCase();
      if (choix !== 'pointue' && choix !== 'large') {
        throw new ErreurTrait(`${origine} : le réglage « plume » vaut « pointue » ou « large », pas « ${valeur} ».`);
      }
      reglages.plume = choix;
    } else {
      const nombre = Number(String(valeur).replace(',', '.'));
      const [mini, maxi] = BORNES[cle];
      if (!Number.isFinite(nombre) || nombre < mini || nombre > maxi) {
        throw new ErreurTrait(`${origine} : le réglage « ${cle} » doit être un nombre entre ${mini} et ${maxi}, pas « ${valeur} ».`);
      }
      reglages[cle] = cle === 'repasse' || cle === 'variantes' ? Math.round(nombre) : nombre;
    }
  }
  return reglages;
}

// ---------- Géométrie ----------

function longueurs(points) {
  const cumul = [0];
  for (let i = 1; i < points.length; i++) {
    cumul.push(cumul[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return cumul;
}

function sansDoublons(points) {
  const sortie = [];
  for (const p of points) {
    const dernier = sortie.at(-1);
    if (!dernier || Math.hypot(p[0] - dernier[0], p[1] - dernier[1]) > 1e-6) sortie.push(p);
  }
  return sortie;
}

// La direction du trait en un point (vecteur de longueur 1).
function tangente(points, i) {
  const a = points[Math.max(0, i - 1)];
  const b = points[Math.min(points.length - 1, i + 1)];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const longueur = Math.hypot(dx, dy);
  return longueur > 1e-9 ? [dx / longueur, dy / longueur] : [1, 0];
}

function estUnCoin(points, i) {
  if (i <= 0 || i >= points.length - 1) return false;
  const a = Math.atan2(points[i][1] - points[i - 1][1], points[i][0] - points[i - 1][0]);
  const b = Math.atan2(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0]);
  let ecart = Math.abs(b - a);
  if (ecart > Math.PI) ecart = TAU - ecart;
  return ecart > 0.5;
}

// Pose un point tous les `pas` le long de la ligne, en gardant les coins.
function reechantillonner(points, pas) {
  const p = sansDoublons(points);
  if (p.length < 2) return p;
  const coins = [0];
  for (let i = 1; i < p.length - 1; i++) if (estUnCoin(p, i)) coins.push(i);
  coins.push(p.length - 1);
  const sortie = [p[0]];
  for (let c = 0; c < coins.length - 1; c++) {
    const morceau = p.slice(coins[c], coins[c + 1] + 1);
    const cumul = longueurs(morceau);
    const total = cumul.at(-1);
    const n = Math.max(1, Math.round(total / pas));
    let j = 0;
    for (let k = 1; k <= n; k++) {
      const s = (total * k) / n;
      while (j < morceau.length - 2 && cumul[j + 1] < s) j++;
      const portion = cumul[j + 1] - cumul[j];
      const t = portion > 0 ? (s - cumul[j]) / portion : 0;
      sortie.push([morceau[j][0] + (morceau[j + 1][0] - morceau[j][0]) * t, morceau[j][1] + (morceau[j + 1][1] - morceau[j][1]) * t]);
    }
  }
  return sortie;
}

// Allège une ligne : retire les points qui ne changent rien à sa forme.
function simplifier(points, tolerance) {
  if (points.length < 3) return points;
  const garde = new Uint8Array(points.length);
  garde[0] = garde[points.length - 1] = 1;
  const pile = [[0, points.length - 1]];
  while (pile.length > 0) {
    const [a, b] = pile.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const longueur = Math.hypot(dx, dy);
    let pire = -1;
    let ecartMax = tolerance;
    for (let i = a + 1; i < b; i++) {
      const ex = points[i][0] - ax;
      const ey = points[i][1] - ay;
      const ecart = longueur > 1e-9 ? Math.abs(ex * dy - ey * dx) / longueur : Math.hypot(ex, ey);
      if (ecart > ecartMax) {
        ecartMax = ecart;
        pire = i;
      }
    }
    if (pire >= 0) {
      garde[pire] = 1;
      pile.push([a, pire], [pire, b]);
    }
  }
  return points.filter((_, i) => garde[i]);
}

function lisser(valeurs, rayon) {
  if (rayon < 1) return valeurs;
  const cumul = [0];
  for (const v of valeurs) cumul.push(cumul.at(-1) + v);
  return valeurs.map((_, i) => {
    const a = Math.max(0, i - rayon);
    const b = Math.min(valeurs.length - 1, i + rayon);
    return (cumul[b + 1] - cumul[a]) / (b - a + 1);
  });
}

function aire(polygone) {
  let somme = 0;
  for (let i = 0; i < polygone.length; i++) {
    const [x1, y1] = polygone[i];
    const [x2, y2] = polygone[(i + 1) % polygone.length];
    somme += x1 * y2 - x2 * y1;
  }
  return somme / 2;
}

// Toutes les taches d'encre tournent dans le même sens que les traits : sans cela, deux
// formes qui se recouvrent s'effaceraient l'une l'autre au lieu de s'ajouter.
function orienter(polygone) {
  return aire(polygone) > 0 ? polygone.reverse() : polygone;
}

// Arrondit un polygone en coupant ses angles.
function arrondir(polygone) {
  const sortie = [];
  for (let i = 0; i < polygone.length; i++) {
    const [x1, y1] = polygone[i];
    const [x2, y2] = polygone[(i + 1) % polygone.length];
    sortie.push([x1 * 0.75 + x2 * 0.25, y1 * 0.75 + y2 * 0.25], [x1 * 0.25 + x2 * 0.75, y1 * 0.25 + y2 * 0.75]);
  }
  return sortie;
}

// ---------- La plume ----------

// Le contour d'un trait d'épaisseur variable : un côté à l'aller, l'autre au retour.
function contour(points, largeurs) {
  const n = points.length;
  const gauche = [];
  const droite = [];
  for (let i = 0; i < n; i++) {
    const [tx, ty] = tangente(points, i);
    const demi = largeurs[i] / 2;
    gauche.push([points[i][0] - ty * demi, points[i][1] + tx * demi]);
    droite.push([points[i][0] + ty * demi, points[i][1] - tx * demi]);
  }
  // Dans un virage serré, le côté intérieur rebrousse chemin : on le pince pour ne pas faire de boucle.
  for (const cote of [gauche, droite]) {
    for (let i = 1; i < n; i++) {
      const avance = (points[i][0] - points[i - 1][0]) * (cote[i][0] - cote[i - 1][0]) + (points[i][1] - points[i - 1][1]) * (cote[i][1] - cote[i - 1][1]);
      if (avance < 0) cote[i] = cote[i - 1];
    }
  }
  const bout = (i, sens) => {
    const demi = largeurs[i] / 2;
    const etapes = demi < 0.55 ? 0 : demi < 1.4 ? 2 : 4;
    const [tx, ty] = tangente(points, i);
    const arrondi = [];
    for (let k = 1; k <= etapes; k++) {
      const a = (Math.PI * k) / (etapes + 1);
      const cote = Math.cos(a) * demi * sens;
      const avant = Math.sin(a) * demi * sens;
      arrondi.push([points[i][0] - ty * cote + tx * avant, points[i][1] + tx * cote + ty * avant]);
    }
    return arrondi;
  };
  return [...simplifier(gauche, FINESSE), ...bout(n - 1, 1), ...simplifier(droite, FINESSE).reverse(), ...bout(0, -1)];
}

// Une tache : un rond cabossé.
function tache(centre, rayon, tirer, cabosse = 0.5) {
  const cotes = 9 + Math.floor(tirer() * 5);
  const axe = tirer() * TAU;
  const etire = 1 + cabosse * tirer();
  let polygone = [];
  for (let j = 0; j < cotes; j++) {
    const a = (TAU * j) / cotes;
    const r = rayon * (1 - cabosse * 0.5 + cabosse * tirer());
    const x = Math.cos(a) * r * etire;
    const y = Math.sin(a) * r;
    polygone.push([centre[0] + x * Math.cos(axe) - y * Math.sin(axe), centre[1] + x * Math.sin(axe) + y * Math.cos(axe)]);
  }
  polygone = arrondir(arrondir(polygone));
  return orienter(simplifier([...polygone, polygone[0]], FINESSE).slice(0, -1));
}

// Un pâté : la plume trop chargée lâche une goutte, et quelques petites autour.
function pate(centre, rayon, tirer, etat) {
  etat.polygones.push(tache(centre, rayon, tirer));
  const gouttes = Math.floor(tirer() * 4);
  for (let g = 0; g < gouttes; g++) {
    const a = tirer() * TAU;
    const d = rayon * (1.5 + 3.2 * tirer());
    etat.polygones.push(tache([centre[0] + Math.cos(a) * d, centre[1] + Math.sin(a) * d], rayon * (0.12 + 0.24 * tirer()), tirer, 0.3));
  }
}

// Trace un passage de plume sur une suite de points, d'un bain d'encre à sa fin.
function passage(base, niveaux, o, etat) {
  const n = base.length;
  const cumul = longueurs(base);
  const total = cumul[n - 1];
  if (n < 2 || total < 0.4) return;

  // Les tirages qui fixent la structure du trait (attaque, filé, pâté) restent les mêmes d'une
  // variante à l'autre ; seuls ceux du tremblé changent.
  const S = etat.structure;
  const T = etat.tremblement;
  const s1 = S();
  const s2 = S();
  const s3 = S();
  const s4 = S();
  const cle = Math.floor(S() * 2 ** 31);
  const onde1 = T.entre(60, 110);
  const onde2 = T.entre(17, 29);
  const phase1 = T() * TAU;
  const phase2 = T() * TAU;
  const ecart = o.passe > 0 ? 0.3 * etat.reference + 0.6 : 0;
  const glisseX = T.cloche() * ecart;
  const glisseY = T.cloche() * ecart;

  // 1. La main tremble.
  const amplitude = etat.tremble * (o.hachure ? 0.55 : 1) * Math.min(1, total / 26);
  const points = base.map((p, i) => {
    const [tx, ty] = tangente(base, i);
    const e = amplitude * (0.74 * Math.sin((TAU * cumul[i]) / onde1 + phase1) + 0.26 * Math.sin((TAU * cumul[i]) / onde2 + phase2));
    return [p[0] - ty * e + glisseX, p[1] + tx * e + glisseY];
  });

  // 2. Pleins et déliés : la plume pointue s'écrase en descendant, le bec plat dépend de son biais.
  const biais = (etat.biais * Math.PI) / 180;
  const brute = points.map((_, i) => {
    const [tx, ty] = tangente(points, i);
    if (etat.plume === 'large') return Math.max(etat.delie, Math.abs(ty * Math.cos(biais) - tx * Math.sin(biais)));
    return etat.delie + (1 - etat.delie) * (0.5 + 0.5 * ty) ** 1.7;
  });
  const pression = lisser(brute, Math.round((0.8 * o.largeur) / PAS));
  // Dans un coin, la plume marque un arrêt : un peu plus d'encre.
  if (!o.hachure) {
    for (let i = 1; i < n - 1; i++) {
      if (!estUnCoin(base, i)) continue;
      const portee = Math.max(1, Math.round((0.5 * o.largeur) / PAS));
      for (let j = Math.max(0, i - 2 * portee); j <= Math.min(n - 1, i + 2 * portee); j++) {
        pression[j] += 0.2 * Math.exp(-(((j - i) / portee) ** 2));
      }
    }
  }

  // 3. L'attaque (la plume se pose), le filé (elle se lève), le débit et le niveau d'encre.
  const attaque = o.recharge ? 1.2 + 0.35 * s1 : o.hachure ? 0.7 + 0.4 * s1 : 0.5 + 0.75 * s1;
  const portee = 1.1 * o.largeur + 1;
  let file = o.hachure ? 0.5 * total : borner(0.35 * total, 2 * o.largeur, 7 * o.largeur);
  file = Math.min(file * (0.7 + 0.6 * s2), 0.62 * total);
  const largeurs = points.map((_, i) => {
    const s = cumul[i];
    const reste = total - s;
    const pose = 1 - (1 - attaque) * Math.exp(-s / portee);
    const leve = reste >= file ? 1 : 0.1 + 0.9 * (reste / file) ** 0.75;
    const debit = 1 + 0.15 * bruit(s / (4.5 * etat.reference), cle);
    const maigre = niveaux[i] > 0.3 ? 1 : 0.55 + 0.45 * (niveaux[i] / 0.3) ** 0.7;
    return Math.max(PLANCHER, o.largeur * pression[i] * pose * leve * debit * maigre * (o.passe > 0 ? 0.72 : 1));
  });

  // 4. L'état du trait en chaque point : plein, sec (la plume saute) ou bec ouvert (deux rails).
  const PLEIN = 1;
  const TROU = 0;
  const OUVERT = 2;
  const etats = points.map((_, i) => {
    const niveau = niveaux[i];
    if (niveau < SEC && bruit(cumul[i] / 2.2 + 17, cle + 1) > 1 - (1 - niveau / SEC)) return TROU;
    if (!o.hachure && niveau < 0.2 && largeurs[i] > 0.62 * etat.reference && bruit(cumul[i] / 26 + 5, cle + 2) > 0.2) return OUVERT;
    return PLEIN;
  });
  // Un bec ne s'ouvre pas sur un point isolé.
  for (let i = 0; i < n; ) {
    let j = i;
    while (j < n && etats[j] === etats[i]) j++;
    if (etats[i] === OUVERT && j - i < 9) for (let k = i; k < j; k++) etats[k] = PLEIN;
    i = j;
  }

  // 5. Les contours, morceau par morceau.
  for (let i = 0; i < n; ) {
    let j = i;
    while (j < n && etats[j] === etats[i]) j++;
    const fin = j < n && etats[j] !== TROU ? j + 1 : j; // on mord sur le morceau suivant pour ne pas laisser de jour
    if (etats[i] !== TROU && fin - i >= 2) {
      const morceau = points.slice(i, fin);
      const epais = largeurs.slice(i, fin);
      if (etats[i] === PLEIN) etat.polygones.push(contour(morceau, epais));
      else {
        for (const cote of [1, -1]) {
          const rail = morceau.map((p, k) => {
            const [tx, ty] = tangente(morceau, k);
            const retrait = cote * 0.39 * epais[k];
            return [p[0] - ty * retrait, p[1] + tx * retrait];
          });
          etat.polygones.push(contour(rail, epais.map((e) => Math.max(PLANCHER, 0.22 * e))));
        }
      }
    }
    i = j;
  }

  // 6. Les pâtés : surtout quand la plume sort du bain.
  if (!o.hachure && etat.pates > 0 && s3 < (o.recharge ? 0.4 : 0.05 * Math.min(1, total / 60)) * etat.pates) {
    pate(points[0], etat.reference * (0.5 + 0.7 * s4), hasard(cle + 3), etat);
  }
  if (!o.hachure) etat.semis.push(points[Math.floor(s4 * (n - 1))]);
}

// La plume tire, elle ne pousse pas : elle va de haut en bas, ou de gauche à droite.
function aRebours(dx, dy) {
  return dy < -0.6 * Math.abs(dx) || (Math.abs(dy) <= 0.6 * Math.abs(dx) && dx < 0);
}

// Découpe une ligne en gestes, comme le ferait une main : un long passage à rebours (vers le
// haut ou vers la gauche) est tracé à part, dans l'autre sens ; un court passage à rebours
// reste dans le geste et donne un délié. Une forme fermée tracée d'un seul geste se referme
// en débordant sur son départ.
function gestesDe(points, ferme, largeur) {
  const base = reechantillonner(ferme ? [...points, points[0]] : points, PAS);
  if (base.length < 2) return [];
  const cumul = longueurs(base);
  const tirer = (geste) => {
    const dx = geste.at(-1)[0] - geste[0][0];
    const dy = geste.at(-1)[1] - geste[0][1];
    return aRebours(dx, dy) ? geste.slice().reverse() : geste;
  };

  // Les passages : suites de segments qui vont dans le bon sens, ou à rebours.
  let morceaux = [];
  for (let i = 0; i < base.length - 1; ) {
    const sens = aRebours(base[i + 1][0] - base[i][0], base[i + 1][1] - base[i][1]);
    let j = i;
    while (j < base.length - 1 && aRebours(base[j + 1][0] - base[j][0], base[j + 1][1] - base[j][1]) === sens) j++;
    morceaux.push({ debut: i, fin: j, repris: sens && cumul[j] - cumul[i] >= LONG_REBOURS });
    i = j;
  }
  // Ce qui n'est pas repris à part reste d'un seul geste.
  morceaux = morceaux.reduce((liste, morceau) => {
    const dernier = liste.at(-1);
    if (dernier && !dernier.repris && !morceau.repris) dernier.fin = morceau.fin;
    else liste.push({ ...morceau });
    return liste;
  }, []);

  if (morceaux.length === 1 && !morceaux[0].repris) {
    if (!ferme) return [tirer(base)];
    const recouvre = 1.6 * largeur + 3;
    if (cumul.at(-1) <= 2 * recouvre) return [base];
    const suite = [];
    for (let i = 1; i < base.length && cumul[i] < recouvre; i++) suite.push(base[i]);
    return [[...base, ...suite]];
  }

  const gestes = morceaux.map((m) => ({ points: base.slice(m.debut, m.fin + 1), repris: m.repris }));
  // Sur une forme fermée, le dernier geste et le premier se suivent : ils n'en font qu'un.
  if (ferme && gestes.length > 1 && !gestes[0].repris && !gestes.at(-1).repris) {
    const dernier = gestes.pop();
    gestes[0] = { points: [...dernier.points, ...gestes[0].points.slice(1)], repris: false };
  }
  // Chaque geste déborde un peu sur ses voisins, pour que les lignes se rejoignent.
  return gestes.map((g) => allonger(g.repris ? g.points.slice().reverse() : tirer(g.points), 1.5, 1.5));
}

// Encre une ligne entière : la plume la découpe en gestes, repasse si on le lui demande, et
// s'interrompt pour reprendre de l'encre quand elle est à sec.
function encrer(ligne, o, etat) {
  const points = sansDoublons(ligne);
  if (points.length < 2) return;
  const gestes = o.sensLibre ? [points] : gestesDe(points, o.ferme, o.largeur);
  const reservoir = o.hachure ? 'hachures' : 'contours';
  for (const geste of gestes) {
    for (let passe = 0; passe < (o.hachure ? 1 : etat.repasse); passe++) {
      let base = reechantillonner(geste, PAS);
      if (base.length < 2) break;
      // Un croquis repassé ne s'arrête jamais deux fois au même endroit.
      if (etat.repasse > 1) base = allonger(base, etat.structure.entre(-2.5, 3.5), etat.structure.entre(-2.5, 3.5));
      const cumul = longueurs(base);
      const total = cumul.at(-1);
      let debut = 0;
      let recharge = false;
      if (etat.encre[reservoir] <= 0.02) {
        etat.encre[reservoir] = 1;
        recharge = true;
      }
      while (debut < base.length - 1) {
        let niveau = etat.encre[reservoir];
        const niveaux = [Math.max(0, niveau)];
        let fin = base.length - 1;
        for (let i = debut + 1; i < base.length; i++) {
          niveau -= ((cumul[i] - cumul[i - 1]) * (0.3 + (0.7 * o.largeur) / etat.reference)) / etat.autonomie;
          niveaux.push(Math.max(0, niveau));
          if (niveau <= 0 && total - cumul[i] > 3 * o.largeur + 4 && cumul[i] - cumul[debut] > 2 * o.largeur + 2) {
            fin = i;
            break;
          }
        }
        passage(base.slice(debut, fin + 1), niveaux, { ...o, passe, recharge }, etat);
        if (fin === base.length - 1) {
          etat.encre[reservoir] = niveau;
          break;
        }
        // À sec au milieu de la ligne : un bain d'encre, et la plume reprend un peu avant l'arrêt.
        etat.encre[reservoir] = 1;
        recharge = true;
        debut = Math.max(debut + 1, fin - Math.round((1.2 * o.largeur + 2) / PAS));
      }
    }
  }
}

// Prolonge (ou raccourcit, si la valeur est négative) les deux bouts d'une ligne.
function allonger(points, debut, fin) {
  let sortie = points;
  const couper = (liste, longueur) => {
    let reste = longueur;
    let i = 0;
    while (i < liste.length - 2 && reste > 0) {
      reste -= Math.hypot(liste[i + 1][0] - liste[i][0], liste[i + 1][1] - liste[i][1]);
      i++;
    }
    return liste.slice(i);
  };
  const etirer = (liste, longueur) => {
    const [tx, ty] = tangente(liste, 0);
    const ajout = [];
    for (let d = longueur; d > 0; d -= PAS) ajout.push([liste[0][0] - tx * d, liste[0][1] - ty * d]);
    return [...ajout, ...liste];
  };
  if (longueurs(points).at(-1) < 14 && (debut < 0 || fin < 0)) return points;
  sortie = debut < 0 ? couper(sortie, -debut) : etirer(sortie, debut);
  sortie = sortie.slice().reverse();
  sortie = fin < 0 ? couper(sortie, -fin) : etirer(sortie, fin);
  return sortie.reverse();
}

// ---------- Le remplissage ----------

// Trace les lignes de hachure à l'intérieur d'une forme : parallèles (« hachures ») ou
// d'un seul geste en zigzag (« gribouillis »).
function hachurer(sous, { angle, espacement, zigzag }, etat) {
  const a = (angle * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const aretes = [];
  let bas = Infinity;
  let haut = -Infinity;
  for (const { points } of sous) {
    const tournes = points.map(([x, y]) => [x * c + y * s, -x * s + y * c]);
    for (let i = 0; i < tournes.length; i++) {
      const p = tournes[i];
      const q = tournes[(i + 1) % tournes.length];
      if (p[1] !== q[1]) aretes.push([p, q]);
      bas = Math.min(bas, p[1]);
      haut = Math.max(haut, p[1]);
    }
  }
  // La place des lignes tient à la structure (elle ne bouge pas d'une variante à l'autre) ;
  // leurs bouts et leur courbure tiennent au tremblé.
  const S = etat.structure;
  const T = etat.tremblement;
  const retour = ([u, v]) => [u * c - v * s, u * s + v * c];
  const lignes = [];
  const ouvertes = [];
  let chaines = [];
  for (let v = bas + espacement * S.entre(0.3, 0.8); v < haut; v += espacement * S.entre(0.82, 1.18)) {
    const croisements = [];
    for (const [p, q] of aretes) {
      if (p[1] <= v !== q[1] <= v) croisements.push(p[0] + ((v - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
    }
    croisements.sort((x1, x2) => x1 - x2);
    const segments = [];
    for (let k = 0; k + 1 < croisements.length; k += 2) {
      if (croisements[k + 1] - croisements[k] > 1.6) segments.push([croisements[k], croisements[k + 1]]);
    }
    if (!zigzag) {
      for (const [x1, x2] of segments) {
        // Une hachure déborde ou s'arrête court, et n'est jamais tout à fait droite.
        const u1 = x1 + T.cloche() * 1.3;
        const u2 = x2 + T.cloche() * 1.3;
        const ventre = T.cloche() * Math.min(1.8, 0.03 * (u2 - u1));
        lignes.push([[u1, v], [(u1 + u2) / 2, v + ventre], [u2, v + T.cloche() * 0.5]].map(retour));
      }
      continue;
    }
    // Le gribouillis : chaque ligne repart du bout de la précédente, en sens inverse.
    const pris = new Set();
    const suivantes = [];
    for (const chaine of chaines) {
      const k = segments.findIndex((seg, rang) => !pris.has(rang) && seg[0] < chaine.dernier[1] && seg[1] > chaine.dernier[0]);
      if (k < 0) {
        ouvertes.push(chaine);
        continue;
      }
      pris.add(k);
      const segment = segments[k];
      chaine.sens = -chaine.sens;
      const [depart, arrivee] = chaine.sens > 0 ? segment : [segment[1], segment[0]];
      const precedent = chaine.points.at(-1);
      const boucle = espacement * S.entre(0.1, 0.45) * -chaine.sens;
      const dehors = (chaine.sens > 0 ? Math.min(precedent[0], depart) : Math.max(precedent[0], depart)) + boucle;
      chaine.points.push([dehors, (precedent[1] + v) / 2], [depart + T.cloche() * 0.8, v], [arrivee + T.cloche() * 1.2, v + T.cloche() * 0.5]);
      chaine.dernier = segment;
      suivantes.push(chaine);
    }
    segments.forEach((segment, rang) => {
      if (!pris.has(rang)) suivantes.push({ points: [[segment[0], v], [segment[1], v]], dernier: segment, sens: 1 });
    });
    chaines = suivantes;
  }
  for (const chaine of [...ouvertes, ...chaines]) lignes.push(chaine.points.map(retour));
  return lignes;
}

function lireFond(forme, o, origine) {
  const choix = forme.remplir?.trim().toLowerCase();
  if (choix === 'rien') return null;
  const ton = clarte(forme.fond);
  if (choix === undefined && ton === null) return null;
  if (choix !== undefined && !REMPLISSAGES.includes(choix)) {
    throw new ErreurTrait(`${origine} : data-remplir="${forme.remplir}" n'existe pas. Choix possibles : ${REMPLISSAGES.join(', ')}, rien.`);
  }
  // Le gris de la forme choisit le remplissage : blanc = papier laissé nu, noir = aplat d'encre.
  const genre = choix ?? (ton >= 0.9 ? 'blanc' : ton >= 0.62 ? 'hachures' : ton >= 0.36 ? 'gribouillis' : ton >= 0.1 ? 'croise' : 'plein');
  const gris = ton !== null && ton > 0.1 && ton < 0.9 ? ton : { hachures: 0.75, gribouillis: 0.5, croise: 0.25 }[genre] ?? 0.5;
  const nombre = (valeur, nom, mini, maxi, defaut) => {
    if (valeur === undefined) return defaut;
    const lu = Number(String(valeur).replace(',', '.'));
    if (!Number.isFinite(lu) || lu < mini || lu > maxi) {
      throw new ErreurTrait(`${origine} : ${nom}="${valeur}" doit être un nombre entre ${mini} et ${maxi}.`);
    }
    return lu;
  };
  return {
    genre,
    espacement: nombre(forme.espacement, 'data-espacement', 1.5, 80, 2 + 6 * gris),
    angle: nombre(forme.angle, 'data-angle', -180, 180, o.angle),
  };
}

// ---------- Le dessin ----------

function ecrireNombre(dixiemes) {
  const texte = (Math.abs(dixiemes) / 10).toString().replace(/^0\./, '.');
  return dixiemes < 0 ? `-${texte}` : texte;
}

// Écrit des polygones en tracé SVG compact : un départ, puis des déplacements au dixième.
function ecrireChemin(polygones) {
  let d = '';
  for (const polygone of polygones) {
    if (polygone.length < 3) continue;
    let x = Math.round(polygone[0][0] * 10);
    let y = Math.round(polygone[0][1] * 10);
    let morceau = `M${ecrireNombre(x)} ${ecrireNombre(y)}l`;
    let suite = false;
    for (let i = 1; i < polygone.length; i++) {
      const nx = Math.round(polygone[i][0] * 10);
      const ny = Math.round(polygone[i][1] * 10);
      if (nx === x && ny === y) continue;
      const dx = ecrireNombre(nx - x);
      const dy = ecrireNombre(ny - y);
      morceau += `${suite && !dx.startsWith('-') ? ' ' : ''}${dx}${dy.startsWith('-') ? '' : ' '}${dy}`;
      suite = true;
      x = nx;
      y = ny;
    }
    if (suite) d += `${morceau}z`;
  }
  return d;
}

function dessiner(trait, o, variante, origine) {
  const cle = `${origine}|${o.graine}`;
  const etat = {
    plume: o.plume,
    delie: o.delie,
    biais: o.biais,
    reference: o.epaisseur,
    tremble: 0.95 * o.tremble,
    repasse: o.repasse,
    pates: o.pates,
    autonomie: AUTONOMIE * o.encre,
    encre: { contours: 1, hachures: 1 },
    structure: hasard(graineDe(`${cle}|structure`)),
    tremblement: hasard(graineDe(`${cle}|tremble|${variante}`)),
    polygones: [],
    semis: [],
  };
  // Le dessin se fait par couches. Une forme remplie cache ce qui a été tracé avant elle, comme
  // un papier posé par-dessus : elle devient un écran, et chaque couche note combien d'écrans
  // existaient quand elle a été tracée (tous les suivants passeront devant elle).
  const elements = [];
  const ecrans = [];
  const deposer = () => {
    if (etat.polygones.length > 0) elements.push({ genre: 'encre', polygones: etat.polygones, niveau: ecrans.length });
    etat.polygones = [];
  };

  trait.formes.forEach((forme, rang) => {
    const fond = lireFond(forme, o, origine);
    // Chaque forme repart de sa propre graine : retoucher une forme ne change pas les autres,
    // et le contour garde ses pâtés d'une variante à l'autre même si les hachures bougent.
    etat.structure = hasard(graineDe(`${cle}|fond|${rang}`));
    if (fond) {
      const polygones = forme.sous.map((s) => s.points);
      deposer();
      if (fond.genre === 'plein' || fond.genre === 'gouache') elements.push({ genre: fond.genre, polygones, niveau: ecrans.length });
      else {
        ecrans.push(polygones);
        if (o.papier > 0) elements.push({ genre: 'papier', ecran: ecrans.length, niveau: ecrans.length });
      }
      const couches = [];
      if (fond.genre === 'hachures') couches.push({ angle: fond.angle, espacement: fond.espacement, zigzag: false });
      if (fond.genre === 'gribouillis' || fond.genre === 'croise') couches.push({ angle: fond.angle, espacement: fond.espacement, zigzag: true });
      if (fond.genre === 'croise') couches.push({ angle: fond.angle + 68, espacement: fond.espacement * 1.3, zigzag: false });
      for (const couche of couches) {
        for (const ligne of hachurer(forme.sous, couche, etat)) {
          encrer(ligne, { largeur: 0.5 * etat.reference * Math.min(1.4, forme.poids), hachure: true, sensLibre: couche.zigzag }, etat);
        }
      }
    }
    etat.structure = hasard(graineDe(`${cle}|contour|${rang}`));
    if (forme.contour) {
      for (const sous of forme.sous) encrer(sous.points, { largeur: etat.reference * forme.poids, ferme: sous.ferme }, etat);
    }
  });

  // Quelques éclaboussures, là où la plume est passée.
  const S = hasard(graineDe(`${cle}|eclaboussures`));
  const giclees = etat.semis.length > 0 ? Math.round(o.pates * S.entre(1, 3.4)) : 0;
  for (let g = 0; g < giclees; g++) {
    const depart = etat.semis[Math.floor(S() * etat.semis.length)];
    const direction = S() * TAU;
    const gouttes = 3 + Math.floor(S() * 6);
    let distance = etat.reference * S.entre(1.2, 3);
    for (let k = 0; k < gouttes; k++) {
      const a = direction + S.cloche() * 0.5;
      const rayon = Math.max(0.3, etat.reference * S.entre(0.08, 0.3) * (1 - k / (gouttes + 2)));
      etat.polygones.push(tache([depart[0] + Math.cos(a) * distance, depart[1] + Math.sin(a) * distance], rayon, S, 0.3));
      distance += etat.reference * S.entre(0.5, 1.6);
    }
  }
  deposer();

  const largeur = Math.round(trait.largeur * 10) / 10;
  const hauteur = Math.round(trait.hauteur * 10) / 10;
  const lignes = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}">`,
    `<!-- Dessin à la plume fabriqué par outils/plume.mjs à partir de ${origine.replace(/--/g, '-')} : pour le changer, modifier le trait. -->`,
  ];
  // Les écrans (formes remplies) et les caches : le cache « c3 » masque tout ce que recouvrent
  // les écrans tracés après la troisième forme remplie.
  const niveaux = [...new Set(elements.map((e) => e.niveau))].filter((niveau) => niveau < ecrans.length).sort((a, b) => a - b);
  if (ecrans.length > 0) {
    lignes.push('<defs>');
    ecrans.forEach((polygones, rang) => lignes.push(`<path id="e${rang + 1}" fill-rule="evenodd" d="${ecrireChemin(polygones)}"/>`));
    for (const niveau of niveaux) {
      const devant = ecrans.slice(niveau).map((_, rang) => `<use href="#e${niveau + rang + 1}"/>`).join('');
      lignes.push(`<mask id="c${niveau}"><rect x="-20" y="-20" width="${largeur + 40}" height="${hauteur + 40}" fill="#fff"/>${devant}</mask>`);
    }
    lignes.push('</defs>');
  }
  for (const element of elements) {
    const cache = element.niveau < ecrans.length ? ` mask="url(#c${element.niveau})"` : '';
    if (element.genre === 'papier') {
      lignes.push(`<use href="#e${element.ecran}" fill="#fff"${o.papier < 1 ? ` fill-opacity="${Math.round(o.papier * 100) / 100}"` : ''}${cache}/>`);
      continue;
    }
    const d = ecrireChemin(element.polygones);
    if (d === '') continue;
    if (element.genre === 'encre') lignes.push(`<path fill="${ENCRE}"${cache} d="${d}"/>`);
    else lignes.push(`<path fill="${element.genre === 'gouache' ? '#fff' : ENCRE}" fill-rule="evenodd"${cache} d="${d}"/>`);
  }
  lignes.push('</svg>', '');
  return lignes.join('\n');
}

// La fonction : un trait (le texte d'un fichier SVG) entre, un dessin à la plume (SVG) sort.
//   reglages : voir REGLAGES ; ils passent devant ceux écrits dans le trait.
//   origine  : le nom du trait, pour les messages d'erreur et pour fixer le hasard.
//   variante : 0 pour le premier dessin, 1, 2… pour les suivants (même trait, tremblé différent).
export function plume(source, reglages = {}, { origine = 'trait', variante = 0 } = {}) {
  const trait = lireTrait(source, origine);
  return dessiner(trait, lireReglages(trait.reglages, reglages, origine), variante, origine);
}

// Redessine tous les traits de contenu/traits/ dans <sortie>/images/plume/.
// Un trait « nom.svg » donne « nom.svg » ; avec data-variantes="3", il donne aussi
// « nom-2.svg » et « nom-3.svg ». Renvoie la liste des dessins écrits.
export async function dessinerTraits(racine, sortie) {
  const dossier = path.join(racine, DOSSIER_TRAITS);
  if (!existsSync(dossier)) return [];
  const ecrits = new Map(); // dessin → trait d'origine
  const noms = (await readdir(dossier)).filter((nom) => !nom.startsWith('.')).sort();
  await mkdir(path.join(sortie, DOSSIER_DESSINS), { recursive: true });
  for (const nom of noms) {
    const origine = `${DOSSIER_TRAITS}/${nom}`;
    if (!nom.endsWith('.svg')) {
      throw new ErreurTrait(
        `${origine} : la plume part d'un dessin en lignes, au format SVG. Une photo ou un scan se dépose dans public/images/ et s'utilise tel quel.`,
      );
    }
    const identifiant = nom.slice(0, -4);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(identifiant)) {
      throw new ErreurTrait(`${origine} : le nom du fichier doit être en minuscules sans accent, avec des chiffres et des tirets (exemple : perso-a-parle.svg).`);
    }
    const source = await readFile(path.join(dossier, nom), 'utf8');
    const trait = lireTrait(source, origine);
    const reglages = lireReglages(trait.reglages, {}, origine);
    for (let variante = 0; variante < reglages.variantes; variante++) {
      const dessin = variante === 0 ? `${identifiant}.svg` : `${identifiant}-${variante + 1}.svg`;
      if (ecrits.has(dessin)) {
        throw new ErreurTrait(`${origine} : sa variante « ${dessin} » porte le même nom que le dessin tiré de ${ecrits.get(dessin)}. Renommer l'un des deux traits.`);
      }
      ecrits.set(dessin, origine);
      await writeFile(path.join(sortie, DOSSIER_DESSINS, dessin), dessiner(trait, reglages, variante, origine));
    }
  }
  return [...ecrits.keys()];
}

// ---------- En ligne de commande ----------

async function principal(arguments_) {
  const fichiers = [];
  const reglages = {};
  for (let i = 0; i < arguments_.length; i++) {
    if (arguments_[i].startsWith('--')) {
      const [cle, valeur] = arguments_[i].slice(2).split('=');
      reglages[cle] = valeur ?? arguments_[++i] ?? '';
    } else fichiers.push(arguments_[i]);
  }
  if (fichiers.length !== 2) {
    console.log(
      `Usage : node outils/plume.mjs trait.svg dessin.svg [--réglage valeur …]\n` +
        `Réglages : ${Object.entries(REGLAGES).map(([cle, valeur]) => `--${cle} (${valeur === '' ? 'vide' : valeur})`).join(', ')}.\n` +
        `Sans rien faire de plus, « node build.mjs » redessine tous les traits de ${DOSSIER_TRAITS}/ dans ${DOSSIER_DESSINS}/.`,
    );
    process.exit(fichiers.length === 0 && Object.keys(reglages).length === 0 ? 0 : 1);
  }
  const [entree, sortie] = fichiers;
  const source = await readFile(entree, 'utf8');
  const origine = path.relative(process.cwd(), entree).split(path.sep).join('/');
  const trait = lireTrait(source, origine);
  const { variantes, ...choisis } = lireReglages(trait.reglages, reglages, origine);
  for (let variante = 0; variante < variantes; variante++) {
    const cible = variante === 0 ? sortie : sortie.replace(/(\.svg)?$/i, `-${variante + 1}$1`);
    await writeFile(cible, dessiner(trait, { ...choisis, variantes }, variante, origine));
    console.log(`${cible} : dessiné à la plume.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await principal(process.argv.slice(2));
  } catch (erreur) {
    if (erreur.code === 'ENOENT') {
      console.error(`Erreur : le fichier « ${erreur.path} » est introuvable.`);
      process.exit(1);
    }
    if (erreur instanceof ErreurTrait) {
      console.error(`Erreur : ${erreur.message}`);
      process.exit(1);
    }
    throw erreur;
  }
}
