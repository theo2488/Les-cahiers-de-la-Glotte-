/**
 * Le jeu de massacre de l'hémicycle : logique du jeu (page /jeu-de-massacre/).
 *
 * Module pur : aucun accès au DOM, au réseau ni au stockage, pour pouvoir
 * être testé à l'identique dans Node et dans le navigateur.
 * Toutes les entrées venant de l'interface sont validées ici.
 *
 * Chaque manche met un texte à l'ordre du jour (tiré de lois.js). La pyramide est composée
 * à la proportionnelle de son scrutin, et la manche se termine par une promulgation, un rejet
 * ou une censure.
 */
import { composerPyramide, estPiege, melanger, tirerLois, validerLoi } from './lois.js';

export const WORLD = Object.freeze({ width: 960, height: 540, floorY: 510, gravity: 1300 });
export const TABLE = Object.freeze({ x: 600, top: 400, width: 320 });
export const BALL = Object.freeze({
  radius: 11, startX: 130, startY: 360, maxSpeed: 1250, dragScale: 7, maxLife: 7,
});
export const BOX = Object.freeze({ w: 54, h: 64, gap: 3 });
export const RULES = Object.freeze({
  rounds: 3,
  ballsPerRound: 3,
  censureBonus: 100,
  ballBonus: 40,
  promulgationBonus: 80,
  bonus493: 40,
  supportOverlap: 0.25,
});

const SUBSTEP = 1 / 240;
const MAX_FRAME = 0.05;
const MAX_SETTLE = 3;

/**
 * Archétypes fictifs : aucun ne représente un député réel (la colère vise le système, pas des personnes).
 * Couleurs de la DA du site : gris, blanc, et le rouge en seconde encre.
 * « vote » relie l'archétype à une colonne du scrutin ; le Perchoir préside et ne vote pas.
 */
export const ARCHETYPES = Object.freeze({
  godillot: Object.freeze({ label: 'Le Godillot', short: 'GODILLOT', vote: 'pour', points: 10, hp: 1, color: '#d9d9d9' }),
  frondeur: Object.freeze({ label: 'Le Frondeur', short: 'FRONDEUR', vote: 'contre', points: 15, hp: 1, color: '#e10600' }),
  amendeur: Object.freeze({ label: "L'Amendeur", short: 'AMENDEUR', vote: 'contre', points: 25, hp: 2, color: '#a30500' }),
  abstentionniste: Object.freeze({ label: "L'Abstentionniste", short: 'ABSTENTION', vote: 'abstention', points: 5, hp: 1, color: '#9a9a9a' }),
  absent: Object.freeze({ label: "L'Absent", short: 'ABSENT', vote: 'absent', points: 2, hp: 1, color: '#5a5a5a' }),
  perchoir: Object.freeze({ label: 'Le Perchoir', short: 'PERCHOIR', vote: null, points: 50, hp: 1, color: '#ffffff' }),
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function createRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rowsForRound(round) {
  const layouts = [[3, 2, 1], [4, 3, 2, 1], [5, 4, 3, 2, 1]];
  return layouts[clamp(Math.floor(Number(round) || 0), 0, layouts.length - 1)];
}

export function makeBox(id, type, x, y, row) {
  const a = ARCHETYPES[type];
  if (!a) throw new Error(`Archétype inconnu : ${type}`);
  return {
    id, type, row, x, y, w: BOX.w, h: BOX.h, homeX: x, homeY: y,
    vote: a.vote, hp: a.hp, points: a.points, state: 'standing', locked: false,
    vx: 0, vy: 0, angle: 0, spin: 0, wobble: 0, hitCooldown: 0, hits: [],
  };
}

/**
 * Les archétypes d'une pyramide de `places` boîtes, à la proportionnelle du scrutin :
 * les Pour deviennent des Godillots, les Contre des Frondeurs (un sur trois est un Amendeur),
 * puis les Abstentionnistes et les Absents. L'ordre est mélangé : c'est le remaniement.
 */
export function typesPourLoi(loi, places, rng) {
  const c = composerPyramide(loi.votes, places);
  const amendeurs = Math.floor(c.contre / 3);
  const types = [
    ...Array(c.pour).fill('godillot'),
    ...Array(c.contre - amendeurs).fill('frondeur'),
    ...Array(amendeurs).fill('amendeur'),
    ...Array(c.abstention).fill('abstentionniste'),
    ...Array(c.absent).fill('absent'),
  ];
  return melanger(types, rng);
}

/** Construit la pyramide d'une manche à partir du scrutin du texte à l'ordre du jour. */
export function buildRound(round, rng, loi) {
  const defauts = validerLoi(loi);
  if (defauts.length > 0) throw new Error(`Texte invalide : ${defauts.join(', ')}`);
  const rows = rowsForRound(round);
  const total = rows.reduce((s, n) => s + n, 0);
  const types = typesPourLoi(loi, total - 1, rng);
  const locked = estPiege(loi);
  const boxes = [];
  const cx = TABLE.x + TABLE.width / 2;
  let id = 0;
  rows.forEach((count, row) => {
    const rowWidth = count * BOX.w + (count - 1) * BOX.gap;
    const x0 = cx - rowWidth / 2;
    const y = TABLE.top - (row + 1) * BOX.h;
    for (let i = 0; i < count; i++) {
      const type = row === rows.length - 1 ? 'perchoir' : types[id];
      const box = makeBox(id++, type, x0 + i * (BOX.w + BOX.gap), y, row);
      box.locked = locked;
      boxes.push(box);
    }
  });
  return boxes;
}

const overlapX = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
const overlapY = (a, b) => Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Fait tomber les boîtes qui n'ont plus d'appui. Renvoie celles qui tombent. */
export function updateSupport(boxes) {
  const fallen = [];
  const maxRow = boxes.reduce((m, b) => Math.max(m, b.row), 0);
  for (let row = 1; row <= maxRow; row++) {
    for (const box of boxes) {
      if (box.row !== row || box.state !== 'standing') continue;
      const supported = boxes.some((b) => b.state === 'standing' && b.row === row - 1
        && overlapX(b, box) >= RULES.supportOverlap * box.w);
      if (!supported) {
        box.state = 'falling';
        box.vx = 0;
        box.vy = 0;
        box.spin = (box.id % 2 ? 1 : -1) * 1.2;
        fallen.push(box);
      }
    }
  }
  return fallen;
}

/**
 * Applique un coup à une boîte. Renvoie true si elle tombe.
 * Une boîte verrouillée (texte sans majorité) ne cède qu'au 49.3.
 */
export function hitBox(box, vx, vy, superBall = false) {
  if (box.state !== 'standing' || box.hitCooldown > 0) return false;
  if (box.locked && !superBall) {
    box.wobble = 0.35;
    box.hitCooldown = 0.15;
    return false;
  }
  if (superBall || box.hp <= 1) {
    box.hp = 0;
    box.state = 'falling';
    box.vx = clamp(vx * 0.55, -650, 650);
    box.vy = Math.min(vy * 0.4, 0) - 220;
    box.spin = (vx >= 0 ? 1 : -1) * (3 + Math.min(Math.abs(vx), 1200) / 300);
    return true;
  }
  box.hp -= 1;
  box.wobble = 0.35;
  box.hitCooldown = 0.15;
  return false;
}

/**
 * Nouvelle partie. Les textes sont tirés au sort dans la base ; `options.lois` permet d'en
 * imposer la liste (un par manche), pour les tests.
 */
export function createGame(seed = 1, options = {}) {
  const rng = createRng(seed);
  const lois = options.lois ? [...options.lois] : tirerLois(rng, RULES.rounds);
  if (lois.length < RULES.rounds) throw new Error(`Il faut ${RULES.rounds} textes, un par manche`);
  return {
    rng,
    round: 0,
    ballsLeft: RULES.ballsPerRound,
    score: 0,
    lois,
    loi: lois[0],
    issues: [], // une entrée par manche terminée : { id, issue, bonus }
    boxes: buildRound(0, rng, lois[0]),
    ball: null,
    phase: 'aiming', // aiming | flying | roundOver | gameOver
    used493: false, // le 49.3 « ordinaire », une fois par partie
    round493: false, // un 49.3 a été lancé pendant cette manche
    armed493: false,
    settle: 0,
  };
}

/** Lance une balle. Refusé hors phase de visée ou pour une vitesse invalide. */
export function launch(game, vx, vy) {
  if (game.phase !== 'aiming' || game.ballsLeft <= 0) return false;
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return false;
  const speed = Math.hypot(vx, vy);
  if (speed < 1) return false;
  const k = speed > BALL.maxSpeed ? BALL.maxSpeed / speed : 1;
  game.ball = {
    x: BALL.startX, y: BALL.startY, vx: vx * k, vy: vy * k,
    r: BALL.radius, life: 0, super: game.armed493, done: false,
  };
  if (game.armed493) {
    // Sur un texte budgétaire, le 49.3 ne s'use pas.
    if (!estPiege(game.loi)) game.used493 = true;
    game.round493 = true;
    game.armed493 = false;
  }
  game.ballsLeft -= 1;
  game.phase = 'flying';
  game.settle = 0;
  return true;
}

/** Le 49.3 est-il disponible ? Sans limite sur un piège budgétaire, une fois par partie ailleurs. */
export function peutArmer493(game) {
  if (game.armed493 || game.phase !== 'aiming') return false;
  return estPiege(game.loi) || !game.used493;
}

/** Engage le 49.3 pour la prochaine balle. */
export function arm493(game) {
  if (!peutArmer493(game)) return false;
  game.armed493 = true;
  return true;
}

export function nextRound(game) {
  if (game.phase !== 'roundOver') return false;
  game.round += 1;
  game.loi = game.lois[game.round];
  game.round493 = false;
  game.boxes = buildRound(game.round, game.rng, game.loi);
  game.ballsLeft = RULES.ballsPerRound;
  game.ball = null;
  game.phase = 'aiming';
  return true;
}

function award(game, box, events) {
  game.score += box.points;
  events.push({
    type: 'knock', id: box.id, kind: box.type, label: ARCHETYPES[box.type].label,
    points: box.points, x: box.x + box.w / 2, y: box.y,
  });
}

function contact(ball, rx, ry, rw, rh) {
  const px = clamp(ball.x, rx, rx + rw);
  const py = clamp(ball.y, ry, ry + rh);
  const dx = ball.x - px;
  const dy = ball.y - py;
  const d2 = dx * dx + dy * dy;
  if (d2 > ball.r * ball.r) return null;
  const d = Math.sqrt(d2);
  if (d > 1e-6) return { nx: dx / d, ny: dy / d, pen: ball.r - d };
  // Centre à l'intérieur du rectangle : sortie par le côté le plus proche.
  const sides = [
    { m: ball.x - rx, nx: -1, ny: 0 },
    { m: rx + rw - ball.x, nx: 1, ny: 0 },
    { m: ball.y - ry, nx: 0, ny: -1 },
    { m: ry + rh - ball.y, nx: 0, ny: 1 },
  ];
  const s = sides.reduce((a, b) => (b.m < a.m ? b : a));
  return { nx: s.nx, ny: s.ny, pen: ball.r + s.m };
}

function bounce(ball, c, restitution) {
  ball.x += c.nx * c.pen;
  ball.y += c.ny * c.pen;
  const vn = ball.vx * c.nx + ball.vy * c.ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * c.nx;
    ball.vy -= (1 + restitution) * vn * c.ny;
  }
}

function rest(box, surfaceY) {
  const quarter = Math.PI / 2;
  box.angle = Math.round(box.angle / quarter) * quarter;
  const sideways = Math.abs(Math.round(box.angle / quarter)) % 2 === 1;
  box.y = sideways ? surfaceY - box.w / 2 - box.h / 2 : surfaceY - box.h;
  box.state = 'down';
  box.vx = 0;
  box.vy = 0;
  box.spin = 0;
}

function domino(game, falling, events) {
  for (const s of game.boxes) {
    if (s === falling || s.state !== 'standing' || falling.hits.includes(s.id)) continue;
    if (overlapX(falling, s) * overlapY(falling, s) > 0.3 * s.w * s.h) {
      falling.hits.push(s.id);
      if (hitBox(s, falling.vx, falling.vy, false)) award(game, s, events);
    }
  }
}

function substep(game, h, events) {
  const g = WORLD.gravity;

  for (const b of game.boxes) {
    if (b.wobble > 0) b.wobble = Math.max(0, b.wobble - h);
    if (b.hitCooldown > 0) b.hitCooldown = Math.max(0, b.hitCooldown - h);
    if (b.state !== 'falling') continue;
    const prevBottom = b.y + b.h;
    b.vy += g * h;
    b.x += b.vx * h;
    b.y += b.vy * h;
    b.angle += b.spin * h;
    const cx = b.x + b.w / 2;
    const bottom = b.y + b.h;
    const overTable = cx >= TABLE.x && cx <= TABLE.x + TABLE.width;
    if (overTable && prevBottom <= TABLE.top + 0.5 && bottom >= TABLE.top) rest(b, TABLE.top);
    else if (bottom >= WORLD.floorY) rest(b, WORLD.floorY);
    else if (b.x > WORLD.width + 120 || b.x < -200) b.state = 'down';
    if (b.state === 'falling' && Math.hypot(b.vx, b.vy) > 150) domino(game, b, events);
  }

  const ball = game.ball;
  if (ball && !ball.done) {
    ball.vy += g * h;
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;
    ball.life += h;

    for (const b of game.boxes) {
      if (b.state !== 'standing') continue;
      const c = contact(ball, b.x, b.y, b.w, b.h);
      if (!c) continue;
      const vn = ball.vx * c.nx + ball.vy * c.ny;
      if (!ball.super && vn >= 0) continue;
      if (hitBox(b, ball.vx, ball.vy, ball.super)) {
        award(game, b, events);
        const keep = ball.super ? 0.85 : 0.5;
        ball.vx *= keep;
        ball.vy *= keep;
      } else if (!ball.super) {
        if (b.locked && !ball.bloque) {
          ball.bloque = true; // signalé une seule fois par lancer
          events.push({ type: 'bloque', x: ball.x, y: ball.y });
        }
        bounce(ball, c, 0.35);
      }
    }

    const t = contact(ball, TABLE.x, TABLE.top, TABLE.width, WORLD.floorY - TABLE.top);
    if (t) bounce(ball, t, 0.3);

    if (ball.y + ball.r > WORLD.floorY) {
      ball.y = WORLD.floorY - ball.r;
      if (ball.vy > 0) ball.vy = -ball.vy * 0.3;
      ball.vx *= 1 - 2 * h;
    }
    const slow = Math.hypot(ball.vx, ball.vy) < 30 && ball.life > 0.5;
    if (slow || ball.x > WORLD.width + 60 || ball.x < -60 || ball.life > BALL.maxLife) ball.done = true;
  }

  for (const f of updateSupport(game.boxes)) award(game, f, events);
}

/**
 * Le sort du texte en fin de manche :
 * - « censure » : tout l'hémicycle est tombé, le gouvernement aussi, le texte est rejeté ;
 * - « adoptee-493 » : un 49.3 a été lancé et la censure a échoué, le texte passe sans vote ;
 * - « promulguee » : il reste plus de Pour que de Contre debout ;
 * - « rejetee » : la majorité n'y est pas (ou c'était un piège et le 49.3 n'a pas servi).
 */
export function issueDeLaManche(game) {
  const debout = game.boxes.filter((b) => b.state === 'standing');
  if (debout.length === 0) return 'censure';
  if (game.round493) return 'adoptee-493';
  if (estPiege(game.loi)) return 'rejetee';
  const pour = debout.filter((b) => b.vote === 'pour').length;
  const contre = debout.filter((b) => b.vote === 'contre').length;
  return pour > contre ? 'promulguee' : 'rejetee';
}

function endThrow(game, events) {
  game.ball = null;
  const standing = game.boxes.some((b) => b.state === 'standing');
  if (standing && game.ballsLeft > 0) {
    game.phase = 'aiming';
    return;
  }
  const issue = issueDeLaManche(game);
  let bonus = 0;
  if (issue === 'censure') {
    bonus = RULES.censureBonus + game.ballsLeft * RULES.ballBonus;
    events.push({ type: 'censure', bonus });
  } else if (issue === 'promulguee') {
    bonus = RULES.promulgationBonus;
  } else if (issue === 'adoptee-493') {
    bonus = RULES.bonus493;
  }
  game.score += bonus;
  game.issues.push({ id: game.loi.id, issue, bonus });
  events.push({ type: 'issue', issue, bonus, round: game.round, titre: game.loi.titre, piege: estPiege(game.loi) });
  if (game.round >= RULES.rounds - 1) {
    game.phase = 'gameOver';
    events.push({ type: 'gameOver', score: game.score });
  } else {
    game.phase = 'roundOver';
    events.push({ type: 'roundEnd', round: game.round });
  }
}

/** Avance la simulation de dt secondes (borné). Renvoie les événements produits. */
export function step(game, dt) {
  const events = [];
  if (!Number.isFinite(dt) || dt <= 0) return events;
  const frame = Math.min(dt, MAX_FRAME);
  const n = Math.max(1, Math.ceil(frame / SUBSTEP - 1e-9));
  const h = frame / n;
  for (let i = 0; i < n; i++) substep(game, h, events);
  if (game.phase === 'flying' && game.ball && game.ball.done) {
    game.settle += frame;
    const falling = game.boxes.some((b) => b.state === 'falling');
    if (!falling || game.settle > MAX_SETTLE) endThrow(game, events);
  }
  return events;
}

/** Visée à la souris : on tire vers l'arrière, la balle part à l'opposé. */
export function velocityFromDrag(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { vx: 0, vy: 0, power: 0 };
  let vx = -dx * BALL.dragScale;
  let vy = -dy * BALL.dragScale;
  const s = Math.hypot(vx, vy);
  if (s > BALL.maxSpeed) {
    vx *= BALL.maxSpeed / s;
    vy *= BALL.maxSpeed / s;
  }
  return { vx, vy, power: Math.min(1, s / BALL.maxSpeed) };
}

/** Visée au clavier : angle en degrés (vers le haut positif), puissance de 0 à 1. */
export function velocityFromAngle(deg, power) {
  const p = clamp(Number(power) || 0, 0, 1);
  const a = (clamp(Number(deg) || 0, -80, 85) * Math.PI) / 180;
  return { vx: Math.cos(a) * p * BALL.maxSpeed, vy: -Math.sin(a) * p * BALL.maxSpeed };
}

/** Trajectoire prévue (sans collision), pour l'aide à la visée. */
export function predictTrajectory(vx, vy, count = 24, dt = 0.04) {
  const pts = [];
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return pts;
  for (let i = 1; i <= count; i++) {
    const t = i * dt;
    const x = BALL.startX + vx * t;
    const y = BALL.startY + vy * t + (WORLD.gravity * t * t) / 2;
    if (y > WORLD.floorY || x > WORLD.width || x < 0) break;
    pts.push({ x, y });
  }
  return pts;
}
