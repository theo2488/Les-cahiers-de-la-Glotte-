/**
 * Tests des lois du jeu de massacre : la base (public/jeu/lois.js), le tirage au sort,
 * la pyramide composée d'après le scrutin, les pièges budgétaires et la promulgation.
 */
import {
  RULES, ARCHETYPES, createRng, rowsForRound, buildRound, typesPourLoi, hitBox, makeBox,
  createGame, launch, arm493, peutArmer493, nextRound, step, issueDeLaManche,
} from '../../public/jeu/game.js';
import {
  SIEGES, CLASSES, NATURES, LOIS, validerLoi, estPiege, melanger, tirerLois, composerPyramide,
} from '../../public/jeu/lois.js';

export const tests = [];
const test = (name, fn) => tests.push({ name, fn });

function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
function equal(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg} (attendu : ${String(expected)}, obtenu : ${String(actual)})`);
}
function refuse(fn, msg) {
  let leve = false;
  try { fn(); } catch { leve = true; }
  ok(leve, msg);
}

const parId = (id) => LOIS.find((l) => l.id === id);
const ORDINAIRE = parId('simplification'); // 331 pour, 172 contre
const SERREE = parId('lois-inutiles'); // 244 pour, 239 contre
const PIEGE = parId('plfss');
const somme = (o) => Object.values(o).reduce((s, n) => s + n, 0);
const compter = (liste, f) => liste.filter(f).length;

function settle(game) {
  const events = [];
  for (let i = 0; i < 60 * 30 && game.phase === 'flying'; i++) events.push(...step(game, 1 / 60));
  for (let i = 0; i < 120; i++) events.push(...step(game, 1 / 60));
  return events;
}
/** Tire toutes les boulettes de la manche dans le vide (vers la gauche). */
function viderLaManche(game) {
  const events = [];
  while (game.phase === 'aiming') {
    launch(game, -600, -100);
    events.push(...settle(game));
  }
  return events;
}
/** Renverse à la main les boîtes choisies, sans passer par la physique. */
function coucher(game, filtre) {
  for (const b of game.boxes) if (filtre(b)) b.state = 'down';
}

/* ---------- La base de données ---------- */

test('lois : chaque fiche de la base est valide et totalise 577 sièges', () => {
  ok(LOIS.length >= 10, 'la base doit compter au moins dix textes');
  for (const fiche of LOIS) {
    const defauts = validerLoi(fiche);
    equal(defauts.length, 0, `fiche « ${fiche.id} » : ${defauts.join(', ')}`);
    equal(somme(fiche.votes), SIEGES, `total du scrutin de « ${fiche.id} »`);
  }
});

test('lois : identifiants, sigles et titres sont uniques', () => {
  for (const champ of ['id', 'sigle', 'titre']) {
    equal(new Set(LOIS.map((l) => l[champ])).size, LOIS.length, `doublon sur « ${champ} »`);
  }
});

test('lois : la base et ses fiches sont figées', () => {
  ok(Object.isFrozen(LOIS), 'LOIS doit être figée');
  for (const fiche of LOIS) ok(Object.isFrozen(fiche) && Object.isFrozen(fiche.votes), `fiche « ${fiche.id} » modifiable`);
  ok(Object.isFrozen(CLASSES) && Object.isFrozen(NATURES), 'listes de référence modifiables');
});

test('lois : validerLoi signale les fiches mal remplies', () => {
  const base = { id: 'essai', sigle: 'ESSAI', titre: 'Loi d’essai', nature: 'ordinaire', votes: { pour: 300, contre: 200, abstention: 40, absent: 37 } };
  equal(validerLoi(base).length, 0, 'la fiche témoin doit être valide');
  ok(validerLoi(null).length > 0, 'null accepté');
  ok(validerLoi({ ...base, id: 'Pas Bon' }).length > 0, 'identifiant invalide accepté');
  ok(validerLoi({ ...base, titre: '' }).length > 0, 'titre vide accepté');
  ok(validerLoi({ ...base, nature: 'constitutionnelle' }).length > 0, 'nature inconnue acceptée');
  ok(validerLoi({ ...base, votes: undefined }).length > 0, 'scrutin manquant accepté');
  ok(validerLoi({ ...base, votes: { ...base.votes, pour: 301 } }).length > 0, 'total différent de 577 accepté');
  ok(validerLoi({ ...base, votes: { ...base.votes, pour: -1 } }).length > 0, 'nombre négatif accepté');
  ok(validerLoi({ ...base, votes: { ...base.votes, pour: 300.5, contre: 199.5 } }).length > 0, 'nombre à virgule accepté');
});

test('lois : la base contient des pièges, dont le PLFSS, tous budgétaires et sans majorité', () => {
  const pieges = LOIS.filter(estPiege);
  ok(pieges.length >= 2, 'il faut au moins deux pièges');
  ok(estPiege(PIEGE), 'le PLFSS doit être un piège');
  for (const p of pieges) {
    equal(p.nature, 'budgetaire', `« ${p.id} » : un piège est un texte budgétaire`);
    ok(p.votes.pour <= p.votes.contre, `« ${p.id} » : un piège n’a pas de majorité`);
  }
  ok(compter(LOIS, (l) => !estPiege(l)) >= RULES.rounds, 'pas assez de textes ordinaires pour une partie');
  ok(!estPiege(ORDINAIRE), 'un texte ordinaire n’est pas un piège');
  ok(!estPiege({ nature: 'budgetaire', votes: { pour: 300, contre: 200 } }), 'un budget majoritaire n’est pas un piège');
  ok(!estPiege({ nature: 'ordinaire', votes: { pour: 100, contre: 300 } }), 'un texte ordinaire minoritaire n’est pas un piège');
});

test('lois : aucun nom de personne ni de groupe dans la base (textes inventés)', async ({ readText }) => {
  const src = await readText('public/jeu/lois.js');
  ok(/INVENTÉS/.test(src), 'l’avertissement « scrutins inventés » doit rester en tête du fichier');
  for (const fiche of LOIS) {
    ok(!/\b(M\.|Mme|député[e]? [A-Z]|ministre [A-Z]|groupe [A-Z])/.test(fiche.titre), `« ${fiche.id} » semble désigner quelqu’un`);
    ok(!/[<>&]/.test(fiche.titre + fiche.sigle), `« ${fiche.id} » contient un caractère de balisage`);
  }
});

/* ---------- Le tirage au sort ---------- */

test('tirage : melanger garde tous les éléments et ne touche pas à la liste d’origine', () => {
  const origine = [1, 2, 3, 4, 5, 6, 7, 8];
  const copie = [...origine];
  const m = melanger(origine, createRng(5));
  equal(origine.join(), copie.join(), 'liste d’origine modifiée');
  equal([...m].sort((a, b) => a - b).join(), copie.join(), 'éléments perdus ou dupliqués');
});

test('tirage : trois textes différents et un seul piège au plus, quelle que soit la graine', () => {
  for (let graine = 1; graine <= 400; graine++) {
    const tirage = tirerLois(createRng(graine), RULES.rounds);
    equal(tirage.length, RULES.rounds, `graine ${graine} : nombre de textes`);
    equal(new Set(tirage.map((l) => l.id)).size, RULES.rounds, `graine ${graine} : texte en double`);
    ok(compter(tirage, estPiege) <= 1, `graine ${graine} : plus d’un piège`);
    for (const l of tirage) ok(LOIS.includes(l), `graine ${graine} : texte hors de la base`);
  }
});

test('tirage : la même graine donne les mêmes textes, des graines différentes les font varier', () => {
  const ids = (graine) => tirerLois(createRng(graine), RULES.rounds).map((l) => l.id).join();
  equal(ids(77), ids(77), 'tirage non reproductible');
  ok(new Set(Array.from({ length: 50 }, (_, i) => ids(i + 1))).size > 10, 'le tirage ne varie presque pas');
});

test('tirage : chaque texte de la base finit par sortir, et les pièges sortent vraiment', () => {
  const vus = new Set();
  let avecPiege = 0;
  for (let graine = 1; graine <= 400; graine++) {
    const tirage = tirerLois(createRng(graine), RULES.rounds);
    for (const l of tirage) vus.add(l.id);
    if (tirage.some(estPiege)) avecPiege += 1;
  }
  equal(vus.size, LOIS.length, 'un texte ne sort jamais');
  ok(avecPiege > 80 && avecPiege < 380, `part des parties avec piège anormale : ${avecPiege}/400`);
});

test('tirage : les demandes impossibles sont refusées', () => {
  refuse(() => tirerLois(createRng(1), 0), 'zéro texte accepté');
  refuse(() => tirerLois(createRng(1), 1.5), 'nombre à virgule accepté');
  refuse(() => tirerLois(createRng(1), LOIS.length + 1), 'plus de textes que la base');
  refuse(() => tirerLois(createRng(1), 2, LOIS.filter(estPiege).slice(0, 2)), 'deux pièges dans la même partie');
});

/* ---------- La pyramide d'après le scrutin ---------- */

test('pyramide : la répartition remplit exactement les places, pour tous les textes et toutes les tailles', () => {
  for (const fiche of LOIS) {
    for (let places = 0; places <= 20; places++) {
      const c = composerPyramide(fiche.votes, places);
      equal(somme(c), places, `« ${fiche.id} », ${places} places`);
      for (const classe of CLASSES) {
        const quota = (fiche.votes[classe] * places) / SIEGES;
        ok(Number.isInteger(c[classe]) && c[classe] >= 0, `« ${fiche.id} » : nombre invalide pour ${classe}`);
        ok(Math.abs(c[classe] - quota) < 1, `« ${fiche.id} », ${places} places : ${classe} s’écarte de la proportionnelle`);
      }
    }
  }
});

test('pyramide : quelques répartitions connues', () => {
  const r = (pour, contre, abstention, absent, places) => {
    const c = composerPyramide({ pour, contre, abstention, absent }, places);
    return `${c.pour}/${c.contre}/${c.abstention}/${c.absent}`;
  };
  equal(r(577, 0, 0, 0, 14), '14/0/0/0', 'unanimité');
  equal(r(100, 100, 100, 100, 8), '2/2/2/2', 'quatre quarts');
  equal(r(1, 1, 1, 1, 5), '2/1/1/1', 'à égalité de restes, l’ordre des classes départage');
  equal(r(300, 100, 0, 0, 5), '4/1/0/0', 'plus fort reste');
  equal(r(41, 17, 3, 516, 9), '1/0/0/8', 'un vendredi soir, les bancs sont vides');
});

test('pyramide : les scrutins invalides sont refusés', () => {
  refuse(() => composerPyramide({ pour: 0, contre: 0, abstention: 0, absent: 0 }, 5), 'scrutin vide accepté');
  refuse(() => composerPyramide({ pour: -1, contre: 5, abstention: 0, absent: 0 }, 5), 'nombre négatif accepté');
  refuse(() => composerPyramide({ pour: Number.NaN, contre: 5, abstention: 0, absent: 0 }, 5), 'NaN accepté');
  refuse(() => composerPyramide(null, 5), 'scrutin manquant accepté');
  refuse(() => composerPyramide(ORDINAIRE.votes, -1), 'nombre de places négatif accepté');
  refuse(() => composerPyramide(ORDINAIRE.votes, 2.5), 'nombre de places à virgule accepté');
});

test('pyramide : les bancs de chaque manche reflètent le scrutin du texte', () => {
  for (const fiche of LOIS) {
    for (let manche = 0; manche < RULES.rounds; manche++) {
      const places = rowsForRound(manche).reduce((s, n) => s + n, 0) - 1;
      const attendu = composerPyramide(fiche.votes, places);
      const boxes = buildRound(manche, createRng(31 + manche), fiche);
      for (const classe of CLASSES) {
        equal(compter(boxes, (b) => b.vote === classe), attendu[classe], `« ${fiche.id} », manche ${manche + 1}, classe ${classe}`);
      }
      const perchoirs = boxes.filter((b) => b.type === 'perchoir');
      equal(perchoirs.length, 1, 'un seul perchoir');
      equal(perchoirs[0].vote, null, 'le perchoir ne vote pas');
      equal(perchoirs[0].row, rowsForRound(manche).length - 1, 'le perchoir est au sommet');
    }
  }
});

test('pyramide : chaque classe du scrutin a ses archétypes, un Contre sur trois est un Amendeur', () => {
  for (const classe of CLASSES) {
    ok(Object.values(ARCHETYPES).some((a) => a.vote === classe), `aucun archétype pour « ${classe} »`);
  }
  for (const [cle, a] of Object.entries(ARCHETYPES)) {
    ok(a.vote === null || CLASSES.includes(a.vote), `vote inconnu pour ${cle}`);
  }
  const types = typesPourLoi(PIEGE, 14, createRng(3)); // 242 pour, 296 contre : 6 pour, 7 contre, 1 abstention
  equal(compter(types, (t) => t === 'godillot'), 6, 'Godillots');
  equal(compter(types, (t) => t === 'frondeur'), 5, 'Frondeurs');
  equal(compter(types, (t) => t === 'amendeur'), 2, 'Amendeurs');
  equal(compter(types, (t) => t === 'abstentionniste'), 1, 'Abstentionnistes');
  equal(compter(types, (t) => t === 'absent'), 0, 'Absents');
});

test('pyramide : même graine, même placement ; un texte invalide est refusé', () => {
  const types = (graine) => buildRound(2, createRng(graine), SERREE).map((b) => b.type).join();
  equal(types(9), types(9), 'placement non reproductible');
  ok(new Set(Array.from({ length: 30 }, (_, i) => types(i + 1))).size > 5, 'le remaniement ne mélange pas les bancs');
  refuse(() => buildRound(0, createRng(1), undefined), 'manche sans texte acceptée');
  refuse(() => buildRound(0, createRng(1), { ...ORDINAIRE, votes: { pour: 1, contre: 1, abstention: 1, absent: 1 } }), 'scrutin faux accepté');
});

/* ---------- Les pièges : seule réponse, le 49.3 ---------- */

test('piège : les bancs sont cadenassés sur un texte sans majorité, libres sinon', () => {
  ok(buildRound(1, createRng(2), PIEGE).every((b) => b.locked), 'banc non cadenassé sur un piège');
  ok(buildRound(1, createRng(2), ORDINAIRE).every((b) => !b.locked), 'banc cadenassé sur un texte ordinaire');
});

test('piège : une boulette ordinaire ne renverse rien, même en insistant', () => {
  for (const type of Object.keys(ARCHETYPES)) {
    const box = makeBox(0, type, 0, 0, 0);
    box.locked = true;
    for (let i = 0; i < 5; i++) {
      box.hitCooldown = 0;
      equal(hitBox(box, 900, -200, false), false, `${type} renversé sans 49.3`);
    }
    equal(box.state, 'standing', `${type} n’est plus debout`);
    equal(box.hp, ARCHETYPES[type].hp, `${type} a perdu de la résistance`);
    box.hitCooldown = 0;
    equal(hitBox(box, 900, -200, true), true, `${type} résiste au 49.3`);
  }
});

test('piège : en jeu, toute la grille de tirs rebondit sans marquer un point', () => {
  let touches = 0;
  for (let vx = 500; vx <= 1200; vx += 100) {
    for (let vy = -900; vy <= 0; vy += 100) {
      const g = createGame(3, { lois: [PIEGE, ORDINAIRE, SERREE] });
      launch(g, vx, vy);
      const events = settle(g);
      ok(g.boxes.every((b) => b.state === 'standing'), `un banc est tombé (vx=${vx}, vy=${vy})`);
      equal(g.score, 0, 'points marqués sans 49.3');
      equal(compter(events, (e) => e.type === 'knock'), 0, 'événement de chute');
      const bloques = compter(events, (e) => e.type === 'bloque');
      ok(bloques <= 1, 'le blocage est signalé une seule fois par lancer');
      touches += bloques;
    }
  }
  ok(touches > 0, 'aucun tir de la grille n’a touché les bancs');
});

test('piège : sans 49.3, le texte est rejeté et ne rapporte rien', () => {
  const g = createGame(4, { lois: [PIEGE, ORDINAIRE, SERREE] });
  const events = viderLaManche(g);
  const issue = events.find((e) => e.type === 'issue');
  ok(issue, 'aucune issue annoncée');
  equal(issue.issue, 'rejetee', 'issue de la manche');
  equal(issue.piege, true, 'l’issue doit signaler le piège');
  equal(issue.bonus, 0, 'bonus');
  equal(g.score, 0, 'score');
});

test('piège : le 49.3 fait tomber les bancs, ne s’use pas, et le texte est adopté sans vote', () => {
  for (let vx = 500; vx <= 1200; vx += 50) {
    for (let vy = -900; vy <= 0; vy += 60) {
      const g = createGame(3, { lois: [PIEGE, ORDINAIRE, SERREE] });
      ok(arm493(g), '49.3 refusé sur un piège');
      launch(g, vx, vy);
      ok(g.ball.super, 'la boulette doit passer en force');
      const events = settle(g);
      if (compter(events, (e) => e.type === 'knock') === 0) continue;
      equal(g.used493, false, 'le 49.3 budgétaire ne doit pas consommer celui de la partie');
      ok(peutArmer493(g), 'le 49.3 doit rester disponible sur le piège');
      ok(arm493(g), 'second 49.3 refusé sur le piège');
      events.push(...viderLaManche(g));
      const issue = events.find((e) => e.type === 'issue');
      if (issue.issue === 'censure') continue; // tout est tombé : autre cas, testé plus bas
      equal(issue.issue, 'adoptee-493', 'issue de la manche');
      equal(issue.bonus, RULES.bonus493, 'bonus du 49.3');
      ok(nextRound(g), 'manche suivante');
      ok(arm493(g), 'le 49.3 de la partie doit être intact après le piège');
      return;
    }
  }
  throw new Error('aucun 49.3 de la grille ne renverse de banc');
});

test('49.3 : une fois par partie sur les textes ordinaires, même après un piège', () => {
  const g = createGame(6, { lois: [ORDINAIRE, PIEGE, SERREE] });
  ok(arm493(g), 'premier 49.3');
  launch(g, -600, -100);
  settle(g);
  equal(g.used493, true, '49.3 consommé');
  ok(!peutArmer493(g) && !arm493(g), 'second 49.3 sur un texte ordinaire');
  viderLaManche(g);
  nextRound(g); // le piège
  ok(arm493(g), '49.3 refusé sur le piège alors que celui de la partie est usé');
  launch(g, -600, -100);
  settle(g);
  viderLaManche(g);
  nextRound(g); // texte ordinaire
  ok(!arm493(g), 'le piège a rendu un 49.3');
});

/* ---------- La promulgation ---------- */

test('promulgation : plus de Pour que de Contre debout, la loi est promulguée', () => {
  const g = createGame(2, { lois: [SERREE, ORDINAIRE, PIEGE] }); // 2 pour, 2 contre, 1 abstention
  coucher(g, (b) => b.vote === 'contre');
  equal(issueDeLaManche(g), 'promulguee', 'issue calculée');
  const avant = g.score;
  const issue = viderLaManche(g).find((e) => e.type === 'issue');
  equal(issue.issue, 'promulguee', 'issue annoncée');
  equal(issue.bonus, RULES.promulgationBonus, 'bonus');
  equal(g.score - avant, RULES.promulgationBonus, 'le bonus est ajouté au score');
  equal(g.issues.length, 1, 'une issue enregistrée');
  equal(g.issues[0].id, SERREE.id, 'texte de l’issue');
});

test('promulgation : à égalité ou en minorité, le texte est rejeté', () => {
  const egalite = createGame(2, { lois: [SERREE, ORDINAIRE, PIEGE] });
  equal(compter(egalite.boxes, (b) => b.vote === 'pour'), compter(egalite.boxes, (b) => b.vote === 'contre'), 'le texte serré donne autant de Pour que de Contre');
  equal(viderLaManche(egalite).find((e) => e.type === 'issue').issue, 'rejetee', 'égalité');
  const minorite = createGame(2, { lois: [ORDINAIRE, SERREE, PIEGE] });
  coucher(minorite, (b) => b.vote === 'pour');
  const issue = viderLaManche(minorite).find((e) => e.type === 'issue');
  equal(issue.issue, 'rejetee', 'minorité');
  equal(issue.piege, false, 'ce n’est pas un piège');
  equal(issue.bonus, 0, 'bonus');
});

test('promulgation : un 49.3 lancé sur un texte ordinaire le fait adopter sans vote', () => {
  const g = createGame(2, { lois: [ORDINAIRE, SERREE, PIEGE] });
  coucher(g, (b) => b.vote === 'pour'); // sans le 49.3, ce serait un rejet
  arm493(g);
  const issue = viderLaManche(g).find((e) => e.type === 'issue');
  equal(issue.issue, 'adoptee-493', 'issue');
  equal(issue.bonus, RULES.bonus493, 'bonus');
  nextRound(g);
  equal(g.round493, false, 'le 49.3 ne déborde pas sur la manche suivante');
});

test('promulgation : la censure l’emporte sur tout, 49.3 compris', () => {
  const g = createGame(2, { lois: [PIEGE, ORDINAIRE, SERREE] });
  coucher(g, () => true);
  arm493(g);
  launch(g, -600, -100);
  const events = settle(g);
  const issue = events.find((e) => e.type === 'issue');
  equal(issue.issue, 'censure', 'issue');
  equal(issue.bonus, RULES.censureBonus + 2 * RULES.ballBonus, 'bonus de censure');
  equal(compter(events, (e) => e.type === 'censure'), 1, 'un seul événement de censure');
  equal(g.score, issue.bonus, 'le bonus n’est compté qu’une fois');
});

test('partie : un texte par manche, dans l’ordre du tirage, et une issue par manche', () => {
  const g = createGame(1234);
  equal(g.lois.length, RULES.rounds, 'nombre de textes tirés');
  const attendu = tirerLois(createRng(1234), RULES.rounds).map((l) => l.id).join();
  equal(g.lois.map((l) => l.id).join(), attendu, 'la partie suit le tirage de sa graine');
  for (let r = 0; r < RULES.rounds; r++) {
    equal(g.loi, g.lois[r], `texte de la manche ${r + 1}`);
    equal(g.boxes.every((b) => b.locked), estPiege(g.loi), `cadenas de la manche ${r + 1}`);
    viderLaManche(g);
    equal(g.issues.length, r + 1, 'une issue par manche');
    equal(g.issues[r].id, g.lois[r].id, 'l’issue porte sur le bon texte');
    if (r < RULES.rounds - 1) ok(nextRound(g), 'manche suivante');
  }
  equal(g.phase, 'gameOver', 'dissolution');
  equal(g.score, g.issues.reduce((s, i) => s + i.bonus, 0), 'le score est la somme des bonus');
  refuse(() => createGame(1, { lois: [ORDINAIRE] }), 'partie acceptée avec un seul texte');
});
