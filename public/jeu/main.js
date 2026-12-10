/**
 * Le jeu de massacre de l'hémicycle : interface, rendu et commandes (page /jeu-de-massacre/).
 *
 * Sécurité et données : tout le texte passe par textContent ou par le canevas, jamais par une
 * API qui interprète du HTML. Rien n'est lu, stocké ni envoyé : le record ne dure que le temps
 * de la visite.
 */
import {
  WORLD, TABLE, BALL, BOX, RULES, ARCHETYPES,
  createGame, step, launch, arm493, peutArmer493, nextRound,
  velocityFromDrag, velocityFromAngle, predictTrajectory,
} from './game.js';
import { estPiege } from './lois.js';

const ROUGE = '#e10600';
const ROUGE_VIF = '#ff4b3e';
const VELOURS = '#7a120e';
const CRAIE = '#f2f2f2';
const FEUTRE = '"Permanent Marker", "Comic Sans MS", cursive';
const BOMBE = '"Sedgwick Ave Display", "Arial Black", Impact, sans-serif';

function byId(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Élément manquant : #${id}`);
  return el;
}

const canvas = byId('jeu-scene');
const ctx = canvas.getContext('2d');
const ui = {
  score: byId('jeu-score'),
  manche: byId('jeu-manche'),
  balles: byId('jeu-balles'),
  record: byId('jeu-record'),
  annonce: byId('jeu-annonce'),
  loiNature: byId('jeu-loi-nature'),
  loiTitre: byId('jeu-loi-titre'),
  votePour: byId('jeu-vote-pour'),
  voteContre: byId('jeu-vote-contre'),
  voteAbstention: byId('jeu-vote-abstention'),
  voteAbsent: byId('jeu-vote-absent'),
  btn493: byId('jeu-btn-493'),
  btnSuivante: byId('jeu-btn-suivante'),
  btnRejouer: byId('jeu-btn-rejouer'),
};

// Le décor ne change qu'à chaque manche : il est dessiné une fois dans un canevas à part.
const decor = document.createElement('canvas');
const decorCtx = decor.getContext('2d');
let decorPerime = true;

// Les polices du site (servies par le site lui-même) : on les demande pour le canevas.
if (document.fonts) {
  Promise.all([document.fonts.load(`16px ${FEUTRE}`), document.fonts.load(`40px ${BOMBE}`)])
    .catch(() => {})
    .then(() => { decorPerime = true; });
}

function newSeed() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

let game = createGame(newSeed());
let best = 0;
let popups = [];
let thrown = false;
const aim = {
  dragging: false, startX: 0, startY: 0,
  vx: 0, vy: 0, power: 0,
  keyboard: false, angle: 35, kpower: 0.65,
};

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function announce(text) {
  ui.annonce.textContent = text;
}

function updateHud() {
  const { loi } = game;
  const piege = estPiege(loi);
  setText(ui.score, String(game.score));
  setText(ui.manche, `${game.round + 1} / ${RULES.rounds}`);
  setText(ui.balles, `${game.ballsLeft} / ${RULES.ballsPerRound}`);
  setText(ui.record, String(best));
  setText(ui.loiNature, loi.nature === 'budgetaire' ? 'À l’ordre du jour · texte budgétaire' : 'À l’ordre du jour');
  setText(ui.loiTitre, loi.titre);
  setText(ui.votePour, String(loi.votes.pour));
  setText(ui.voteContre, String(loi.votes.contre));
  setText(ui.voteAbstention, String(loi.votes.abstention));
  setText(ui.voteAbsent, String(loi.votes.absent));
  ui.btn493.disabled = !peutArmer493(game);
  let libelle = 'Recourir au 49.3';
  if (game.armed493) libelle = '49.3 engagé';
  else if (piege) libelle = 'Recourir au 49.3 (budget : sans limite)';
  else if (game.used493) libelle = '49.3 déjà utilisé';
  setText(ui.btn493, libelle);
  ui.btnSuivante.hidden = game.phase !== 'roundOver';
}

function annoncerLoi() {
  announce(`À l’ordre du jour : ${game.loi.titre}.`);
}

function throwBall(vx, vy) {
  const superBall = game.armed493;
  if (launch(game, vx, vy)) {
    thrown = true;
    if (superBall) announce('Article 49, alinéa 3 : la boulette passe en force !');
  }
}

function phraseIssue(ev) {
  if (ev.issue === 'promulguee') return `La loi est promulguée au Journal officiel : +${ev.bonus} points.`;
  if (ev.issue === 'adoptee-493') return `Adoptée sans vote, promulguée dans la foulée : +${ev.bonus} points.`;
  if (ev.issue === 'censure') return `Motion de censure adoptée : tout l’hémicycle est tombé, le texte avec. +${ev.bonus} points.`;
  return ev.piege
    ? 'Texte rejeté : sans majorité, la seule réponse était le 49.3.'
    : 'Texte rejeté : il ne reste pas plus de Pour que de Contre debout.';
}

function handleEvents(events) {
  let issue = '';
  for (const ev of events) {
    if (ev.type === 'knock') {
      popups.push({ text: `+${ev.points} ${ev.label}`, x: ev.x, y: ev.y, t: 0 });
    } else if (ev.type === 'bloque') {
      popups.push({ text: 'Pas de majorité !', x: ev.x, y: ev.y - 20, t: 0 });
      announce('Pas de majorité : les boulettes rebondissent. Seule réponse, le 49.3.');
    } else if (ev.type === 'issue') {
      issue = phraseIssue(ev);
      announce(issue);
    } else if (ev.type === 'gameOver') {
      const record = ev.score > best;
      if (record) best = ev.score;
      announce(`${issue} Dissolution ! Score final : ${ev.score} points${record ? ', nouveau record.' : '.'}`);
    }
  }
}

/* ---------- Commandes ---------- */

// La visée se mesure en pixels d'écran : le même geste donne la même puissance,
// que le plateau soit affiché en grand sur ordinateur ou en petit sur téléphone.
function updateDrag(e) {
  Object.assign(aim, velocityFromDrag(e.clientX - aim.startX, e.clientY - aim.startY));
}

canvas.addEventListener('pointerdown', (e) => {
  if (game.phase !== 'aiming') return;
  aim.dragging = true;
  aim.keyboard = false;
  aim.startX = e.clientX;
  aim.startY = e.clientY;
  Object.assign(aim, { vx: 0, vy: 0, power: 0 });
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
  if (aim.dragging) updateDrag(e);
});

canvas.addEventListener('pointerup', (e) => {
  if (!aim.dragging) return;
  aim.dragging = false;
  updateDrag(e);
  if (aim.power > 0.08) throwBall(aim.vx, aim.vy);
});

canvas.addEventListener('pointercancel', () => {
  aim.dragging = false;
});

canvas.addEventListener('keydown', (e) => {
  if (game.phase !== 'aiming') return;
  let handled = true;
  switch (e.key) {
    case 'ArrowUp': aim.angle = Math.min(85, aim.angle + 2); break;
    case 'ArrowDown': aim.angle = Math.max(-30, aim.angle - 2); break;
    case 'ArrowRight': aim.kpower = Math.min(1, aim.kpower + 0.02); break;
    case 'ArrowLeft': aim.kpower = Math.max(0.1, aim.kpower - 0.02); break;
    case ' ':
    case 'Enter': {
      const v = velocityFromAngle(aim.angle, aim.kpower);
      throwBall(v.vx, v.vy);
      break;
    }
    default: handled = false;
  }
  if (handled) {
    aim.keyboard = true;
    e.preventDefault();
  }
});

canvas.addEventListener('focus', () => { aim.keyboard = true; });
canvas.addEventListener('blur', () => { aim.keyboard = false; });

ui.btn493.addEventListener('click', () => {
  if (arm493(game)) announce('49.3 engagé : la prochaine boulette passera en force.');
});

ui.btnSuivante.addEventListener('click', () => {
  if (nextRound(game)) {
    popups = [];
    decorPerime = true;
    announce(`Manche ${game.round + 1}, remaniement. À l’ordre du jour : ${game.loi.titre}.`);
    canvas.focus();
  }
});

ui.btnRejouer.addEventListener('click', () => {
  game = createGame(newSeed());
  popups = [];
  thrown = false;
  decorPerime = true;
  announce(`Nouvelle législature. À l’ordre du jour : ${game.loi.titre}.`);
});

/* ---------- Décor : l'hémicycle ---------- */

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, canvas.clientWidth);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round((w * dpr * WORLD.height) / WORLD.width);
  decor.width = canvas.width;
  decor.height = canvas.height;
  decorPerime = true;
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Les tribunes du public, tout en haut : des arcades, quelques têtes, une rambarde.
function drawGaleries(g) {
  g.fillStyle = '#1b1b1b';
  g.fillRect(0, 12, WORLD.width, 60);
  for (let i = 0; i * 60 < WORLD.width; i++) {
    const x = i * 60;
    g.fillStyle = '#0d0d0d';
    g.beginPath();
    g.moveTo(x + 6, 72);
    g.lineTo(x + 6, 40);
    g.arc(x + 30, 40, 24, Math.PI, 0);
    g.lineTo(x + 54, 72);
    g.closePath();
    g.fill();
    g.fillStyle = '#3d3d3d';
    [16, 30, 44].forEach((dx, k) => {
      if ((i * 3 + k) % 4 === 0) return; // une place vide de temps en temps
      g.beginPath();
      g.arc(x + dx, 60, 5, 0, 2 * Math.PI);
      g.fill();
      g.fillRect(x + dx - 6, 65, 12, 8);
    });
  }
  g.fillStyle = '#4a4a4a';
  g.fillRect(0, 71, WORLD.width, 3);
  g.fillRect(0, 83, WORLD.width, 2);
  g.fillStyle = '#333';
  for (let x = 4; x < WORLD.width; x += 12) g.fillRect(x, 74, 2, 9);
}

function drawColonne(g, x) {
  g.fillStyle = '#212121';
  g.fillRect(x, 96, 20, WORLD.floorY - 96);
  g.strokeStyle = '#363636';
  g.lineWidth = 1;
  for (const dx of [5, 10, 15]) {
    g.beginPath();
    g.moveTo(x + dx, 98);
    g.lineTo(x + dx, WORLD.floorY - 10);
    g.stroke();
  }
  g.fillStyle = '#3a3a3a';
  g.fillRect(x - 5, 86, 30, 6);
  g.fillRect(x - 3, 92, 26, 4);
  g.fillRect(x - 4, WORLD.floorY - 10, 28, 10);
}

// Les travées : des gradins en arc, un pupitre et des sièges de velours rouge par rangée.
function drawTravees(g) {
  const cx = TABLE.x + TABLE.width / 2;
  const cy = TABLE.top + 70;
  for (let i = 0; i < 7; i++) {
    const r = 170 + i * 46;
    g.beginPath();
    g.arc(cx, cy, r, Math.PI, 2 * Math.PI);
    g.lineWidth = 36;
    g.strokeStyle = i % 2 ? '#1c1c1c' : '#202020';
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, r + 14, Math.PI, 2 * Math.PI);
    g.lineWidth = 3;
    g.strokeStyle = '#3c3c3c';
    g.stroke();
    const places = 12 + i * 4;
    for (let s = 0; s < places; s++) {
      const a = Math.PI + ((s + 0.5) / places) * Math.PI;
      g.save();
      g.translate(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      g.rotate(a + Math.PI / 2);
      if (s % 7 === 3) {
        // une allée : quelques marches à la craie
        g.strokeStyle = '#4a4a4a';
        g.lineWidth = 1.5;
        for (const dy of [-8, -1, 6]) {
          g.beginPath();
          g.moveTo(-6, dy);
          g.lineTo(6, dy);
          g.stroke();
        }
      } else {
        roundRectPath(g, -7, -7, 14, 13, 3);
        g.fillStyle = '#431210';
        g.fill();
      }
      g.restore();
    }
  }
  // Le muret qui ferme l'hémicycle
  g.fillStyle = '#161616';
  g.fillRect(290, cy, WORLD.width - 290, WORLD.floorY - cy);
  g.fillStyle = '#3c3c3c';
  g.fillRect(290, cy, WORLD.width - 290, 3);
}

function drawDrapeau(g, x) {
  g.strokeStyle = '#8a8a8a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, 300);
  g.lineTo(x, 196);
  g.stroke();
  ['#2f2f2f', CRAIE, ROUGE].forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(x + 1 + i * 8, 198, 8, 30);
  });
  g.strokeStyle = '#000';
  g.lineWidth = 1;
  g.strokeRect(x + 1, 198, 24, 30);
}

// À gauche : le perchoir (le bureau de la présidence) et, devant, la tribune d'où l'on lance.
function drawPerchoir(g) {
  drawDrapeau(g, 44);
  drawDrapeau(g, 196);

  // L'escalier
  g.fillStyle = '#1a1a1a';
  g.strokeStyle = '#3c3c3c';
  g.lineWidth = 1.5;
  [[18, 470, 40, 40], [28, 430, 30, 80], [38, 390, 20, 120]].forEach(([x, y, w, h]) => {
    g.fillRect(x, y, w, h);
    g.strokeRect(x, y, w, h);
  });

  // Le fauteuil de la présidence
  roundRectPath(g, 108, 252, 46, 56, 8);
  g.fillStyle = VELOURS;
  g.fill();
  g.strokeStyle = CRAIE;
  g.lineWidth = 1.5;
  g.stroke();

  // Le bureau
  g.fillStyle = '#191919';
  g.fillRect(56, 304, 152, WORLD.floorY - 304);
  g.strokeStyle = CRAIE;
  g.lineWidth = 2;
  g.strokeRect(56, 304, 152, WORLD.floorY - 304);
  g.fillStyle = '#3a3a3a';
  g.fillRect(50, 298, 164, 9);
  g.strokeStyle = '#4a4a4a';
  g.lineWidth = 1.5;
  g.strokeRect(66, 318, 26, 180);
  g.strokeRect(172, 318, 26, 180);

  // La tribune de l'orateur
  const px = BALL.startX - 28;
  const py = BALL.startY + BALL.radius + 2;
  g.fillStyle = '#262626';
  g.fillRect(px, py, 56, WORLD.floorY - py);
  g.strokeStyle = CRAIE;
  g.lineWidth = 2;
  g.strokeRect(px, py, 56, WORLD.floorY - py);
  g.fillStyle = '#444';
  g.fillRect(px - 6, py, 68, 8);
  g.strokeStyle = '#555';
  g.lineWidth = 1.5;
  g.strokeRect(px + 10, py + 22, 36, 60);
  // Les micros
  g.strokeStyle = '#9a9a9a';
  g.lineWidth = 2;
  for (const [x0, x1] of [[px + 6, px - 2], [px + 50, px + 58]]) {
    g.beginPath();
    g.moveTo(x0, py);
    g.lineTo(x1, py - 18);
    g.stroke();
    g.fillStyle = '#9a9a9a';
    g.beginPath();
    g.arc(x1, py - 20, 3.5, 0, 2 * Math.PI);
    g.fill();
  }
}

// Le tableau de scrutin, accroché au-dessus du perchoir.
function drawScrutin(g) {
  const { loi } = game;
  const x = 22;
  const y = 98;
  const w = 228;
  const h = 78;
  g.fillStyle = '#050505';
  g.fillRect(x, y, w, h);
  g.strokeStyle = CRAIE;
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillStyle = CRAIE;
  let taille = 13;
  const titre = `SCRUTIN · ${loi.sigle}`;
  do {
    g.font = `${taille}px ${FEUTRE}`;
    taille -= 1;
  } while (g.measureText(titre).width > w - 20 && taille > 7);
  g.fillText(titre, x + 10, y + 15);
  const colonnes = [
    ['POUR', loi.votes.pour, CRAIE],
    ['CONTRE', loi.votes.contre, ROUGE_VIF],
    ['ABST.', loi.votes.abstention, '#9a9a9a'],
    ['ABSENTS', loi.votes.absent, '#6e6e6e'],
  ];
  g.textAlign = 'center';
  colonnes.forEach(([nom, nombre, couleur], i) => {
    const cxCol = x + (w / 4) * (i + 0.5);
    g.fillStyle = couleur;
    g.font = `9px ${FEUTRE}`;
    g.fillText(nom, cxCol, y + 35);
    g.font = `21px ${BOMBE}`;
    g.fillText(String(nombre), cxCol, y + 58);
  });
}

// À droite : les bancs. Chaque député a son siège de velours ; quand il tombe, le siège reste vide.
function drawBancs(g) {
  const tw = TABLE.width;
  const th = WORLD.floorY - TABLE.top;
  const rangs = new Map();
  for (const b of game.boxes) {
    if (!rangs.has(b.row)) rangs.set(b.row, []);
    rangs.get(b.row).push(b);
  }
  const ordre = [...rangs.keys()].sort((a, b) => a - b);
  const sommet = ordre[ordre.length - 1];
  for (const row of ordre) {
    const places = rangs.get(row);
    const x0 = Math.min(...places.map((b) => b.homeX)) - 9;
    const x1 = Math.max(...places.map((b) => b.homeX + b.w)) + 9;
    const y = places[0].homeY;
    // le gradin
    g.fillStyle = row % 2 ? '#171717' : '#1b1b1b';
    g.fillRect(x0, y - 12, x1 - x0, BOX.h + 12);
    g.strokeStyle = '#3c3c3c';
    g.lineWidth = 1.5;
    g.strokeRect(x0, y - 12, x1 - x0, BOX.h + 12);
    for (const b of places) {
      const haut = row === sommet ? 20 : 9;
      roundRectPath(g, b.homeX + 5, b.homeY - haut, b.w - 10, 44 + haut, 7);
      g.fillStyle = VELOURS;
      g.fill();
      g.strokeStyle = row === sommet ? CRAIE : '#2b0705';
      g.lineWidth = 1.5;
      g.stroke();
      // les boutons du capitonnage
      g.fillStyle = '#4a0b08';
      for (const dx of [16, 27, 38]) {
        g.beginPath();
        g.arc(b.homeX + dx, b.homeY + 12, 1.6, 0, 2 * Math.PI);
        g.fill();
      }
      // le pupitre
      g.fillStyle = '#2b2b2b';
      g.fillRect(b.homeX + 2, b.homeY + BOX.h - 16, b.w - 4, 16);
      g.fillStyle = '#4a4a4a';
      g.fillRect(b.homeX + 2, b.homeY + BOX.h - 16, b.w - 4, 2);
    }
  }
  // Le premier banc, celui qui porte tout
  g.fillStyle = '#1c1c1c';
  g.fillRect(TABLE.x, TABLE.top, tw, th);
  g.fillStyle = '#444';
  g.fillRect(TABLE.x - 6, TABLE.top, tw + 12, 10);
  g.fillStyle = VELOURS;
  g.fillRect(TABLE.x, TABLE.top + 10, tw, 6);
  g.strokeStyle = CRAIE;
  g.lineWidth = 2;
  g.strokeRect(TABLE.x + 16, TABLE.top + 28, tw - 32, th - 40);
  g.fillStyle = CRAIE;
  g.font = `20px ${FEUTRE}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('LES BANCS', TABLE.x + tw / 2, TABLE.top + 28 + (th - 40) / 2);
}

function drawDecor(g) {
  const mur = g.createLinearGradient(0, 0, 0, WORLD.height);
  mur.addColorStop(0, '#262626');
  mur.addColorStop(1, '#131313');
  g.fillStyle = mur;
  g.fillRect(0, 0, WORLD.width, WORLD.height);

  drawGaleries(g);
  for (const x of [262, 372, 482, 936]) drawColonne(g, x);
  drawTravees(g);

  // Le sol
  g.fillStyle = '#0b0b0b';
  g.fillRect(0, WORLD.floorY, WORLD.width, WORLD.height - WORLD.floorY);
  g.fillStyle = '#2a2a2a';
  g.fillRect(0, WORLD.floorY, WORLD.width, 3);

  drawPerchoir(g);
  drawScrutin(g);
  drawBancs(g);
}

/* ---------- Les députés, la boulette, les annonces ---------- */

function drawFace(type, x, y, w, h, hp) {
  const ey = y + h * 0.3;
  const skin = ARCHETYPES[type].color;
  ctx.lineCap = 'round';

  if (type === 'absent') {
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    for (const sx of [-10, 10]) {
      ctx.beginPath();
      ctx.arc(sx, ey - 1, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-5, ey + 13);
    ctx.lineTo(5, ey + 13);
    ctx.stroke();
    ctx.fillStyle = CRAIE;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `12px ${FEUTRE}`;
    ctx.fillText('z', w / 2 - 4, y - 2);
    ctx.font = `16px ${FEUTRE}`;
    ctx.fillText('Z', w / 2 + 4, y - 10);
    return;
  }

  const dy = type === 'amendeur' ? -2 : 0;
  const dx = type === 'abstentionniste' ? 2.4 : 0;
  for (const sx of [-10, 10]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, ey, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(sx + dx, ey + dy, 2.2, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.strokeStyle = '#111';
  ctx.fillStyle = '#111';
  ctx.lineWidth = 2;

  if (type === 'frondeur') {
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, ey - 10);
    ctx.lineTo(-5, ey - 5);
    ctx.moveTo(16, ey - 10);
    ctx.lineTo(5, ey - 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, ey + 14, 5, 4, 0, 0, 2 * Math.PI);
    ctx.fill();
  } else if (type === 'godillot') {
    // Lunettes et sourire appliqué
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-10, ey, 7.5, 0, 2 * Math.PI);
    ctx.moveTo(17.5, ey);
    ctx.arc(10, ey, 7.5, 0, 2 * Math.PI);
    ctx.moveTo(-2.5, ey);
    ctx.lineTo(2.5, ey);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, ey + 9, 6, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (type === 'abstentionniste') {
    // Regard de côté, bouche qui hésite, point d'interrogation
    ctx.beginPath();
    ctx.moveTo(-7, ey + 13);
    ctx.quadraticCurveTo(-3, ey + 9, 0, ey + 13);
    ctx.quadraticCurveTo(3, ey + 17, 7, ey + 13);
    ctx.stroke();
    ctx.fillStyle = CRAIE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `15px ${FEUTRE}`;
    ctx.fillText('?', w / 2 - 6, y - 3);
  } else if (type === 'amendeur') {
    ctx.strokeStyle = CRAIE;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, ey - 10);
    ctx.lineTo(-5, ey - 7);
    ctx.moveTo(16, ey - 10);
    ctx.lineTo(5, ey - 7);
    ctx.moveTo(-6, ey + 13);
    ctx.lineTo(6, ey + 13);
    ctx.stroke();
    // Pile d'amendements sur la tête : elle fond quand il est touché
    const sheets = hp >= 2 ? 4 : 1;
    for (let i = 0; i < sheets; i++) {
      ctx.fillStyle = CRAIE;
      ctx.fillRect(x + 6 + (i % 2) * 3, y - 6 - i * 5, w - 14, 5);
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 6 + (i % 2) * 3, y - 6 - i * 5, w - 14, 5);
    }
  } else if (type === 'perchoir') {
    // Paupières mi-closes et sourire satisfait
    ctx.fillStyle = skin;
    ctx.fillRect(-16, ey - 6, 12, 5.5);
    ctx.fillRect(4, ey - 6, 12, 5.5);
    ctx.beginPath();
    ctx.arc(0, ey + 8, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // Cloche présidentielle, à la craie
    ctx.fillStyle = CRAIE;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, y - 3);
    ctx.quadraticCurveTo(-8, y - 18, 0, y - 18);
    ctx.quadraticCurveTo(8, y - 18, 8, y - 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-1.5, y - 23, 3, 6);
    ctx.fillStyle = ROUGE;
    ctx.beginPath();
    ctx.arc(0, y - 2, 2.5, 0, 2 * Math.PI);
    ctx.fill();
  }
}

// Le cadenas des textes sans majorité : seule une boulette de 49.3 le fait sauter.
function drawCadenas(x, y) {
  ctx.strokeStyle = CRAIE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y - 4, 4, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = CRAIE;
  ctx.fillRect(x - 6, y - 4, 12, 9);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 6, y - 4, 12, 9);
}

function drawBox(b) {
  const a = ARCHETYPES[b.type];
  const w = b.w;
  const h = b.h;
  const x = -w / 2;
  const y = -h / 2;
  const rouge = b.vote === 'contre';
  ctx.save();
  ctx.translate(b.x + w / 2, b.y + h / 2);
  ctx.rotate(b.angle + (b.wobble > 0 ? Math.sin(b.wobble * 70) * 0.09 : 0));

  // Corps, costume et écharpe, découpés dans la forme de la boîte
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 7);
  ctx.clip();
  ctx.fillStyle = a.color;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#111';
  ctx.fillRect(x, y + h * 0.62, w, h * 0.38);
  ctx.fillStyle = CRAIE;
  ctx.beginPath();
  ctx.moveTo(-8, y + h * 0.62);
  ctx.lineTo(0, y + h * 0.74);
  ctx.lineTo(8, y + h * 0.62);
  ctx.fill();
  if (b.type === 'perchoir') {
    [ROUGE, CRAIE, ROUGE].forEach((c, i) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - 4 + i * 4, y + h * 0.55);
      ctx.lineTo(x + w + i * 4, y + h + 6);
      ctx.stroke();
    });
  } else {
    ctx.fillStyle = rouge ? '#3a3a3a' : ROUGE;
    ctx.beginPath();
    ctx.moveTo(-3, y + h * 0.67);
    ctx.lineTo(3, y + h * 0.67);
    ctx.lineTo(4, y + h * 0.82);
    ctx.lineTo(0, y + h * 0.86);
    ctx.lineTo(-4, y + h * 0.82);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  drawFace(b.type, x, y, w, h, b.hp);

  ctx.fillStyle = CRAIE;
  ctx.font = `7px ${FEUTRE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(a.short, 0, y + h - 3);

  if (b.locked && b.state === 'standing') drawCadenas(x + w - 11, y + h * 0.62 - 8);

  roundRectPath(ctx, x, y, w, h, 7);
  ctx.lineWidth = 2;
  if (b.type === 'absent') {
    ctx.strokeStyle = '#cfcfcf';
    ctx.setLineDash([4, 3]);
  } else {
    ctx.strokeStyle = '#000';
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawBall(x, y, superBall) {
  ctx.save();
  if (superBall) {
    ctx.shadowColor = ROUGE_VIF;
    ctx.shadowBlur = 18;
  }
  ctx.beginPath();
  ctx.arc(x, y, BALL.radius, 0, 2 * Math.PI);
  ctx.fillStyle = superBall ? '#ffd9d6' : CRAIE;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#6b6b6b';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 3);
  ctx.lineTo(x - 1, y + 1);
  ctx.lineTo(x + 5, y - 4);
  ctx.moveTo(x - 4, y + 5);
  ctx.lineTo(x + 3, y + 3);
  ctx.stroke();
  ctx.restore();
}

function drawAim() {
  let v = null;
  let power = 0;
  if (aim.dragging) {
    v = aim;
    power = aim.power;
  } else if (aim.keyboard) {
    v = velocityFromAngle(aim.angle, aim.kpower);
    power = aim.kpower;
  }
  if (!v || power <= 0) return;
  const pts = predictTrajectory(v.vx, v.vy);
  pts.forEach((p, i) => {
    ctx.globalAlpha = 1 - i / pts.length;
    ctx.fillStyle = CRAIE;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, 2 * Math.PI);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  // Jauge de puissance
  const gx = BALL.startX - 35;
  const gy = BALL.startY + 30;
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(gx, gy, 70, 8);
  ctx.fillStyle = power > 0.85 ? ROUGE_VIF : CRAIE;
  ctx.fillRect(gx, gy, 70 * power, 8);
  ctx.strokeStyle = CRAIE;
  ctx.lineWidth = 1;
  ctx.strokeRect(gx, gy, 70, 8);
}

function drawPopups() {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `16px ${FEUTRE}`;
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / 1.4);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = ROUGE_VIF;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

const TAMPONS = {
  promulguee: 'PROMULGUÉE',
  'adoptee-493': 'ADOPTÉE SANS VOTE',
  rejetee: 'REJETÉE',
  censure: 'CENSURE',
};

function drawOverlay() {
  if (game.phase === 'aiming' && !thrown && !aim.dragging) {
    ctx.fillStyle = CRAIE;
    ctx.font = `15px ${FEUTRE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Appuie, tire vers l’arrière, lâche.', 24, WORLD.floorY + 16);
  }
  if (game.phase !== 'roundOver' && game.phase !== 'gameOver') return;
  const derniere = game.issues[game.issues.length - 1];
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = game.phase === 'gameOver' ? 'DISSOLUTION' : TAMPONS[derniere.issue];
  ctx.save();
  ctx.translate(WORLD.width / 2, WORLD.height / 2 - 28);
  ctx.rotate(-0.05);
  ctx.font = `56px ${BOMBE}`;
  ctx.fillStyle = ROUGE;
  ctx.fillText(title, 4, 4);
  ctx.fillStyle = CRAIE;
  ctx.fillText(title, 0, 0);
  ctx.restore();
  ctx.fillStyle = CRAIE;
  ctx.font = `20px ${FEUTRE}`;
  const promulguees = game.issues.filter((i) => i.issue === 'promulguee' || i.issue === 'adoptee-493').length;
  const sub = game.phase === 'gameOver'
    ? `Score final : ${game.score} points · ${promulguees} texte${promulguees > 1 ? 's' : ''} promulgué${promulguees > 1 ? 's' : ''} sur ${RULES.rounds}`
    : `${game.loi.sigle} · Score : ${game.score}. Clique sur « Manche suivante ».`;
  ctx.fillText(sub, WORLD.width / 2, WORLD.height / 2 + 34);
}

function draw() {
  const sx = canvas.width / WORLD.width;
  const sy = canvas.height / WORLD.height;
  if (decorPerime) {
    decorCtx.setTransform(sx, 0, 0, sy, 0, 0);
    drawDecor(decorCtx);
    decorPerime = false;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(decor, 0, 0);
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  for (const b of game.boxes) drawBox(b);
  if (game.phase === 'aiming') {
    drawAim();
    drawBall(BALL.startX, BALL.startY, game.armed493);
  } else if (game.ball) {
    drawBall(game.ball.x, game.ball.y, game.ball.super);
  }
  drawPopups();
  drawOverlay();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const events = step(game, dt);
  if (events.length) handleEvents(events);
  for (const p of popups) {
    p.t += dt;
    p.y -= 30 * dt;
  }
  popups = popups.filter((p) => p.t < 1.4);
  draw();
  updateHud();
  requestAnimationFrame(frame);
}

new ResizeObserver(resize).observe(canvas);
resize();
updateHud();
annoncerLoi();
requestAnimationFrame(frame);
