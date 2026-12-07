/**
 * Le jeu de massacre de l'hémicycle : interface, rendu et commandes (page /jeu-de-massacre/).
 *
 * Sécurité et données : tout le texte passe par textContent ou par le canevas, jamais par une
 * API qui interprète du HTML. Rien n'est lu, stocké ni envoyé : le record ne dure que le temps
 * de la visite.
 */
import {
  WORLD, TABLE, BALL, RULES, ARCHETYPES,
  createGame, step, launch, arm493, nextRound,
  velocityFromDrag, velocityFromAngle, predictTrajectory,
} from './game.js';

const ROUGE = '#e10600';
const ROUGE_VIF = '#ff4b3e';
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
  btn493: byId('jeu-btn-493'),
  btnSuivante: byId('jeu-btn-suivante'),
  btnRejouer: byId('jeu-btn-rejouer'),
};

// Les polices du site (servies par le site lui-même) : on les demande pour le canevas.
if (document.fonts) {
  document.fonts.load(`16px ${FEUTRE}`).catch(() => {});
  document.fonts.load(`40px ${BOMBE}`).catch(() => {});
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
  setText(ui.score, String(game.score));
  setText(ui.manche, `${game.round + 1} / ${RULES.rounds}`);
  setText(ui.balles, `${game.ballsLeft} / ${RULES.ballsPerRound}`);
  setText(ui.record, String(best));
  ui.btn493.disabled = game.used493 || game.armed493 || game.phase !== 'aiming';
  setText(ui.btn493, game.armed493 ? '49.3 engagé' : game.used493 ? '49.3 déjà utilisé' : 'Recourir au 49.3');
  ui.btnSuivante.hidden = game.phase !== 'roundOver';
}

function throwBall(vx, vy) {
  const superBall = game.armed493;
  if (launch(game, vx, vy)) {
    thrown = true;
    if (superBall) announce('Article 49, alinéa 3 : la boulette passe en force !');
  }
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'knock') {
      popups.push({ text: `+${ev.points} ${ev.label}`, x: ev.x, y: ev.y, t: 0 });
    } else if (ev.type === 'censure') {
      announce(`Motion de censure adoptée : tout l’hémicycle est tombé ! +${ev.bonus} points.`);
    } else if (ev.type === 'roundEnd') {
      if (!events.some((e) => e.type === 'censure')) announce(`Fin de la manche ${ev.round + 1}. Un remaniement se prépare…`);
    } else if (ev.type === 'gameOver') {
      const record = ev.score > best;
      if (record) best = ev.score;
      announce(`Dissolution ! Score final : ${ev.score} points${record ? ', nouveau record.' : '.'}`);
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
    announce(`Manche ${game.round + 1} : remaniement ! L’hémicycle s’agrandit.`);
    canvas.focus();
  }
});

ui.btnRejouer.addEventListener('click', () => {
  game = createGame(newSeed());
  popups = [];
  thrown = false;
  announce('Nouvelle législature : les bancs sont au complet.');
});

/* ---------- Rendu ---------- */

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, canvas.clientWidth);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round((w * dpr * WORLD.height) / WORLD.width);
}

function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground() {
  const mur = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  mur.addColorStop(0, '#242424');
  mur.addColorStop(1, '#131313');
  ctx.fillStyle = mur;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Gradins de l'hémicycle, à la craie pâle
  const cx = TABLE.x + TABLE.width / 2;
  const cy = TABLE.top + 70;
  for (let i = 0; i < 7; i++) {
    const r = 170 + i * 46;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI);
    ctx.lineWidth = 32;
    ctx.strokeStyle = i % 2 ? '#2a2a2a' : '#303030';
    ctx.stroke();
    ctx.fillStyle = '#4d4d4d';
    const seats = 10 + i * 3;
    for (let s = 1; s < seats; s++) {
      const a = Math.PI + (s / seats) * Math.PI;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  // Sol
  ctx.fillStyle = '#0b0b0b';
  ctx.fillRect(0, WORLD.floorY, WORLD.width, WORLD.height - WORLD.floorY);
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, WORLD.floorY, WORLD.width, 3);

  // Tribune, contour à la craie
  const tw = TABLE.width;
  const th = WORLD.floorY - TABLE.top;
  ctx.fillStyle = '#1e1e1e';
  ctx.fillRect(TABLE.x, TABLE.top, tw, th);
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(TABLE.x - 6, TABLE.top, tw + 12, 10);
  ctx.strokeStyle = CRAIE;
  ctx.lineWidth = 2;
  ctx.strokeRect(TABLE.x + 16, TABLE.top + 22, tw - 32, th - 34);
  ctx.fillStyle = CRAIE;
  ctx.font = `20px ${FEUTRE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TRIBUNE', TABLE.x + tw / 2, TABLE.top + 22 + (th - 34) / 2);

  // Pupitre du lanceur
  const px = BALL.startX - 28;
  const py = BALL.startY + BALL.radius + 2;
  ctx.fillStyle = '#1e1e1e';
  ctx.fillRect(px, py, 56, WORLD.floorY - py);
  ctx.strokeStyle = CRAIE;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px, py, 56, WORLD.floorY - py);
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(px - 6, py, 68, 8);
}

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

  const lookUp = type === 'amendeur' ? -2 : 0;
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
    ctx.arc(sx, ey + lookUp, 2.2, 0, 2 * Math.PI);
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
  } else if (type === 'rapporteur') {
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
  } else if (type === 'amendeur') {
    ctx.beginPath();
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

function drawBox(b) {
  const a = ARCHETYPES[b.type];
  const w = b.w;
  const h = b.h;
  const x = -w / 2;
  const y = -h / 2;
  ctx.save();
  ctx.translate(b.x + w / 2, b.y + h / 2);
  ctx.rotate(b.angle + (b.wobble > 0 ? Math.sin(b.wobble * 70) * 0.09 : 0));

  // Corps, costume et écharpe, découpés dans la forme de la boîte
  ctx.save();
  roundRectPath(x, y, w, h, 7);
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
    ctx.fillStyle = b.type === 'frondeur' ? '#111' : ROUGE;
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

  roundRectPath(x, y, w, h, 7);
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

function drawOverlay() {
  if (game.phase === 'aiming' && !thrown && !aim.dragging) {
    ctx.fillStyle = CRAIE;
    ctx.font = `18px ${FEUTRE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Appuie, tire vers l’arrière, lâche.', 30, 40);
  }
  if (game.phase !== 'roundOver' && game.phase !== 'gameOver') return;
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = game.phase === 'gameOver' ? 'DISSOLUTION' : 'FIN DE LA MANCHE';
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
  const sub = game.phase === 'gameOver'
    ? `Score final : ${game.score} points`
    : `Score : ${game.score}. Clique sur « Manche suivante ».`;
  ctx.fillText(sub, WORLD.width / 2, WORLD.height / 2 + 34);
}

function draw() {
  ctx.setTransform(canvas.width / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
  drawBackground();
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
requestAnimationFrame(frame);
