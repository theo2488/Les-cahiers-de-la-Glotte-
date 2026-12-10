/**
 * Tests du jeu de massacre de l'hémicycle (public/jeu/) : logique du jeu, puis contrôles de
 * sécurité sur le code publié et sur la page construite. Lancer « node build.mjs » avant.
 */
import {
  WORLD, TABLE, BALL, RULES, ARCHETYPES,
  createRng, rowsForRound, buildRound, makeBox, updateSupport, hitBox,
  createGame, launch, arm493, step, nextRound,
  velocityFromDrag, velocityFromAngle, predictTrajectory,
} from '../../public/jeu/game.js';
import { LOIS } from '../../public/jeu/lois.js';

// Des textes imposés, pour que les tests de règles ne dépendent pas du tirage au sort.
const parId = (id) => LOIS.find((l) => l.id === id);
const ORDINAIRE = parId('simplification');
const ORDINAIRES = [ORDINAIRE, parId('ministere'), parId('numero-vert')];
const partie = (graine) => createGame(graine, { lois: ORDINAIRES });

export const tests = [];
const test = (name, fn) => tests.push({ name, fn });

function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
function equal(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg} (attendu : ${String(expected)}, obtenu : ${String(actual)})`);
}

/** Simule jusqu'à la fin du lancer, puis encore deux secondes, en collectant les événements. */
function settle(game) {
  const events = [];
  for (let i = 0; i < 60 * 30 && game.phase === 'flying'; i++) events.push(...step(game, 1 / 60));
  for (let i = 0; i < 120; i++) events.push(...step(game, 1 / 60));
  return events;
}

/* ---------- Disposition ---------- */

test('chaque manche empile les rangées prévues, avec un seul perchoir au sommet', () => {
  for (let r = 0; r < RULES.rounds; r++) {
    const rows = rowsForRound(r);
    const boxes = buildRound(r, createRng(42), ORDINAIRE);
    equal(boxes.length, rows.reduce((a, b) => a + b, 0), `nombre de boîtes, manche ${r + 1}`);
    const top = boxes.filter((b) => b.row === rows.length - 1);
    equal(top.length, 1, 'une seule boîte au sommet');
    equal(top[0].type, 'perchoir', 'le sommet est le perchoir');
    equal(boxes.filter((b) => b.type === 'perchoir').length, 1, 'un seul perchoir');
  }
});

test('les boîtes reposent sur la tribune, sans chevauchement ni débordement', () => {
  for (let r = 0; r < RULES.rounds; r++) {
    const boxes = buildRound(r, createRng(9), ORDINAIRE);
    for (const b of boxes) {
      ok(b.x >= TABLE.x && b.x + b.w <= TABLE.x + TABLE.width, `boîte ${b.id} hors de la tribune`);
      ok(b.y >= 0, `boîte ${b.id} hors de la scène`);
      if (b.row === 0) equal(b.y + b.h, TABLE.top, 'la première rangée touche la tribune');
    }
    for (const a of boxes) {
      for (const b of boxes) {
        if (a === b) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        ok(!(ox > 0.5 && oy > 0.5), `boîtes ${a.id} et ${b.id} se chevauchent`);
      }
    }
  }
});

test('la même graine donne la même disposition (remaniement reproductible)', () => {
  const a = buildRound(2, createRng(1234), ORDINAIRE).map((b) => b.type).join();
  const b = buildRound(2, createRng(1234), ORDINAIRE).map((b2) => b2.type).join();
  equal(a, b, 'dispositions identiques');
});

test('tous les archétypes ont des points et une résistance valides', () => {
  for (const [key, a] of Object.entries(ARCHETYPES)) {
    ok(Number.isInteger(a.points) && a.points > 0, `points invalides pour ${key}`);
    ok(Number.isInteger(a.hp) && a.hp >= 1, `résistance invalide pour ${key}`);
  }
  let threw = false;
  try { makeBox(0, 'inconnu', 0, 0, 0); } catch { threw = true; }
  ok(threw, 'un archétype inconnu doit être refusé');
});

/* ---------- Physique ---------- */

test('une pyramide intacte reste debout', () => {
  const g = partie(7);
  for (let i = 0; i < 180; i++) step(g, 1 / 60);
  ok(g.boxes.every((b) => b.state === 'standing'), 'une boîte est tombée sans être touchée');
  equal(g.score, 0, 'aucun point sans tir');
});

test('une boîte ne tombe que lorsqu’elle a perdu tous ses appuis', () => {
  const boxes = buildRound(0, createRng(3), ORDINAIRE); // rangées 3, 2, 1
  const row0 = boxes.filter((b) => b.row === 0);
  const row1 = boxes.filter((b) => b.row === 1);
  row0[0].state = 'down';
  equal(updateSupport(boxes).length, 0, 'encore appuyée sur sa voisine');
  row0[1].state = 'down';
  const fallen = updateSupport(boxes);
  equal(fallen.length, 1, 'une seule boîte doit tomber');
  equal(fallen[0].id, row1[0].id, 'la boîte de gauche de la 2e rangée tombe');
  equal(boxes.find((b) => b.type === 'perchoir').state, 'standing', 'le perchoir tient encore');
});

test('l’Amendeur encaisse deux coups, avec un délai entre deux coups', () => {
  const box = makeBox(0, 'amendeur', 0, 0, 0);
  equal(hitBox(box, 500, 0), false, 'premier coup : il tient');
  equal(box.hp, 1, 'il perd un point de résistance');
  equal(hitBox(box, 500, 0), false, 'pas de double coup immédiat');
  box.hitCooldown = 0;
  equal(hitBox(box, 500, 0), true, 'second coup : il tombe');
  equal(box.state, 'falling', 'état après chute');
});

test('un tir bien ajusté renverse des boîtes et le score correspond', () => {
  for (let vx = 500; vx <= 1200; vx += 50) {
    for (let vy = -900; vy <= 0; vy += 60) {
      const g = partie(3);
      ok(launch(g, vx, vy), 'lancer refusé');
      const events = settle(g);
      const knocked = g.boxes.filter((b) => b.state !== 'standing');
      if (knocked.length === 0) continue;
      const bonus = events.filter((e) => e.type === 'censure').reduce((s, e) => s + e.bonus, 0);
      equal(g.score, knocked.reduce((s, b) => s + b.points, 0) + bonus, 'score = points des boîtes tombées');
      equal(events.filter((e) => e.type === 'knock').length, knocked.length, 'un événement par boîte tombée');
      return;
    }
  }
  throw new Error('aucun tir de la grille ne renverse de boîte');
});

/* ---------- Règles ---------- */

test('une manche compte trois balles et une partie trois manches', () => {
  const g = partie(11);
  for (let r = 0; r < RULES.rounds; r++) {
    equal(g.round, r, 'numéro de manche');
    for (let i = 0; i < RULES.ballsPerRound; i++) {
      equal(g.phase, 'aiming', 'phase de visée');
      ok(launch(g, -600, -100), 'lancer accepté');
      settle(g);
    }
    equal(g.ballsLeft, 0, 'plus aucune balle');
    if (r < RULES.rounds - 1) {
      equal(g.phase, 'roundOver', 'fin de manche');
      ok(!launch(g, -600, -100), 'pas de lancer entre deux manches');
      ok(nextRound(g), 'passage à la manche suivante');
    }
  }
  equal(g.phase, 'gameOver', 'dissolution après la dernière manche');
  ok(!launch(g, -600, -100), 'pas de lancer après la dissolution');
  ok(!nextRound(g), 'pas de manche après la dissolution');
  // Personne n'est tombé : les trois textes, majoritaires, sont promulgués.
  equal(g.score, RULES.rounds * RULES.promulgationBonus, 'seuls les bonus de promulgation comptent');
});

test('motion de censure : bonus quand tout l’hémicycle est tombé', () => {
  const g = partie(5);
  for (const b of g.boxes) b.state = 'down';
  launch(g, -600, -100);
  const events = settle(g);
  const c = events.find((e) => e.type === 'censure');
  ok(c, 'pas de motion de censure');
  equal(c.bonus, RULES.censureBonus + 2 * RULES.ballBonus, 'bonus avec deux balles restantes');
  equal(g.phase, 'roundOver', 'la manche se termine');
});

test('le 49.3 ne sert qu’une fois et renverse l’Amendeur d’un seul coup', () => {
  const g = partie(8);
  ok(arm493(g), 'premier 49.3 accepté');
  ok(!arm493(g), 'pas de double engagement');
  ok(launch(g, -600, -100), 'lancer accepté');
  ok(g.ball.super, 'la balle passe en force');
  ok(g.used493 && !g.armed493, '49.3 consommé');
  settle(g);
  ok(!arm493(g), 'pas de second 49.3 dans la partie');
  const box = makeBox(0, 'amendeur', 0, 0, 0);
  ok(hitBox(box, 300, 0, true), 'la balle forcée renverse l’obstruction');
});

/* ---------- Entrées invalides ---------- */

test('les lancers invalides sont refusés et la vitesse est bornée', () => {
  const g = partie(2);
  ok(!launch(g, Number.NaN, 0), 'NaN refusé');
  ok(!launch(g, Infinity, 0), 'Infinity refusé');
  ok(!launch(g, 0, 0), 'vitesse nulle refusée');
  equal(g.ballsLeft, RULES.ballsPerRound, 'aucune balle consommée');
  ok(launch(g, 1e9, -1e9), 'grande vitesse acceptée');
  ok(Math.hypot(g.ball.vx, g.ball.vy) <= BALL.maxSpeed + 1e-6, 'vitesse bornée');
  ok(!launch(g, 500, 0), 'pas de second lancer en vol');
});

test('step ignore les pas de temps invalides et borne les grands pas', () => {
  const g = partie(4);
  for (const dt of [Number.NaN, -1, 0, Infinity, -Infinity]) equal(step(g, dt).length, 0, `dt=${dt}`);
  step(g, 1e6);
  ok(g.boxes.every((b) => b.state === 'standing'), 'un très grand pas ne casse rien');
});

test('visée à la souris : on tire à l’opposé et la vitesse est bornée', () => {
  const v = velocityFromDrag(-50, 20);
  ok(v.vx > 0 && v.vy < 0, 'tirer en arrière et en bas lance en avant et en haut');
  const big = velocityFromDrag(-1e6, 1e6);
  ok(Math.abs(Math.hypot(big.vx, big.vy) - BALL.maxSpeed) < 1e-6, 'vitesse bornée');
  equal(big.power, 1, 'puissance maximale');
  equal(velocityFromDrag(Number.NaN, 0).power, 0, 'NaN neutralisé');
});

test('visée au clavier : angle et puissance bornés', () => {
  const v = velocityFromAngle(45, 5);
  ok(Math.abs(Math.hypot(v.vx, v.vy) - BALL.maxSpeed) < 1e-6, 'puissance bornée à 1');
  const z = velocityFromAngle('abc', 'abc');
  equal(Math.hypot(z.vx, z.vy), 0, 'texte neutralisé');
});

test('la trajectoire prévue reste dans la scène', () => {
  const pts = predictTrajectory(900, -700);
  ok(pts.length > 0, 'trajectoire vide');
  ok(pts.every((p) => p.y <= WORLD.floorY && p.x <= WORLD.width && p.x >= 0), 'point hors scène');
  equal(predictTrajectory(Number.NaN, 0).length, 0, 'NaN neutralisé');
});

/* ---------- Sécurité du code publié ---------- */

const JS_DU_JEU = ['public/jeu/game.js', 'public/jeu/lois.js', 'public/jeu/main.js'];
const PAGE_SOURCE = 'contenu/pages/jeu-de-massacre.html';
const PAGE_CONSTRUITE = 'dist/jeu-de-massacre/index.html';

async function lirePageConstruite(readText) {
  try {
    return await readText(PAGE_CONSTRUITE);
  } catch {
    throw new Error(`${PAGE_CONSTRUITE} introuvable : lancez « node build.mjs » avant les tests.`);
  }
}

test('sécurité : la page construite porte une CSP stricte et charge le jeu comme module', async ({ readText }) => {
  const html = await lirePageConstruite(readText);
  const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  ok(m, 'CSP absente');
  const csp = m[1];
  for (const d of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "connect-src 'none'"]) {
    ok(csp.includes(d), `directive manquante : ${d}`);
  }
  ok(!/unsafe-inline|unsafe-eval|unsafe-hashes|\*|data:|blob:|https?:/i.test(csp), 'CSP trop permissive');
  ok(/<meta\s+name="referrer"\s+content="no-referrer"/i.test(html), 'politique de référent absente');
  ok(/<script type="module" src="\.\.\/jeu\/main\.js\?v=[0-9a-f]{10}"><\/script>/.test(html), 'script du jeu absent ou sans numéro de version');
});

test('sécurité : la page construite n’a ni script, ni style, ni gestionnaire en ligne', async ({ readText }) => {
  const html = await lirePageConstruite(readText);
  for (const tag of html.match(/<script\b[^>]*>/gi) || []) ok(/\ssrc="[^"]+"/.test(tag), `script en ligne : ${tag}`);
  ok(!/<style\b/i.test(html), 'bloc <style> en ligne');
  ok(!/\sstyle\s*=/i.test(html), 'attribut style en ligne');
  ok(!/\son[a-z]+\s*=/i.test(html), 'gestionnaire d’événement en ligne');
  ok(!/javascript:/i.test(html), 'URL javascript:');
});

test('sécurité : la CSP est réservée à la page du jeu', async ({ readText }) => {
  const accueil = await readText('dist/index.html');
  ok(!/Content-Security-Policy/.test(accueil), 'l’accueil ne doit pas recevoir la CSP du jeu');
  ok(!/jeu\/main\.js/.test(accueil), 'l’accueil ne doit pas charger le jeu');
});

test('sécurité : la source de la page n’a ni script ni gestionnaire en ligne', async ({ readText }) => {
  const html = await readText(PAGE_SOURCE);
  ok(!/<script\b/i.test(html), 'script dans la page : passer par « script: » dans l’en-tête');
  ok(!/\sstyle\s*=|<style\b/i.test(html), 'style en ligne');
  ok(!/\son[a-z]+\s*=/i.test(html), 'gestionnaire d’événement en ligne');
});

test('sécurité : aucune API d’injection HTML ni d’évaluation dynamique', async ({ readText }) => {
  const forbidden = /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new\s+Function\b|set(?:Timeout|Interval)\s*\(\s*['"`]|setAttribute\s*\(\s*['"]style/;
  for (const file of JS_DU_JEU) {
    const src = await readText(file);
    const m = src.match(forbidden);
    ok(!m, `${file} utilise une API risquée : ${m && m[0]}`);
  }
});

test('sécurité : le jeu ne charge rien d’ailleurs et n’importe que ses propres modules', async ({ readText }) => {
  for (const file of JS_DU_JEU) {
    const src = await readText(file);
    ok(!/https?:\/\//i.test(src), `${file} référence une URL externe`);
    for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]/g)) ok(m[1].startsWith('./'), `${file} importe un module externe : ${m[1]}`);
    ok(!/\bimport\s*\(/.test(src), `${file} utilise un import dynamique`);
  }
});

test('données : le jeu ne lit, ne stocke ni n’envoie rien', async ({ readText }) => {
  for (const file of JS_DU_JEU) {
    const src = await readText(file);
    const m = src.match(/\b(localStorage|sessionStorage|indexedDB|document\.cookie|fetch|XMLHttpRequest|WebSocket|sendBeacon|navigator\.geolocation)\b/);
    ok(!m, `${file} touche aux données : ${m && m[0]}`);
  }
});

test('sécurité : la logique du jeu n’accède pas au DOM', async ({ readText }) => {
  const src = await readText('public/jeu/game.js');
  const m = src.match(/\b(document|window|navigator)\b/);
  ok(!m, `accès interdit dans game.js : ${m && m[0]}`);
});

test('sécurité : aucune dépendance npm ni script d’installation', async ({ readText }) => {
  const pkg = JSON.parse(await readText('package.json'));
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    ok(!pkg[key] || Object.keys(pkg[key]).length === 0, `${key} non vide`);
  }
  for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) ok(!(pkg.scripts && pkg.scripts[hook]), `script ${hook} présent`);
  equal(pkg.private, true, 'le paquet doit rester privé');
});
