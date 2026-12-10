/**
 * Le jeu de massacre de l'hémicycle : la petite base des lois, le tirage et la composition
 * de la pyramide à partir d'un scrutin.
 *
 * Module pur : ni DOM, ni réseau, ni stockage.
 *
 * Les textes et les scrutins sont INVENTÉS. Seuls les genres de textes existent (une loi de
 * finances, une loi de financement de la sécurité sociale…). Aucun chiffre ne vient d'un vrai
 * scrutin : ne pas les citer comme tels, et ne pas y mettre de nom de personne ni de groupe.
 *
 * Pour ajouter un texte : une ligne dans LOIS. Les quatre nombres (pour, contre, abstention,
 * absents) doivent totaliser 577. Un texte « budgetaire » sans majorité est un piège : les
 * boulettes rebondissent, la seule réponse est le 49.3. Les tests vérifient tout cela.
 */

export const SIEGES = 577;
export const CLASSES = Object.freeze(['pour', 'contre', 'abstention', 'absent']);
export const NATURES = Object.freeze(['ordinaire', 'budgetaire']);

function loi(id, sigle, titre, nature, pour, contre, abstention, absent) {
  return Object.freeze({ id, sigle, titre, nature, votes: Object.freeze({ pour, contre, abstention, absent }) });
}

export const LOIS = Object.freeze([
  loi('simplification', 'SIMPLIFICATION', 'Loi relative à la simplification de la simplification administrative', 'ordinaire', 331, 172, 31, 43),
  loi('ronds-points', 'RONDS-POINTS', 'Loi d’orientation pour la réindustrialisation des ronds-points', 'ordinaire', 289, 214, 38, 36),
  loi('ministere', 'MINISTÈRE RENOMMÉ', 'Loi visant à renommer un ministère (troisième lecture)', 'ordinaire', 402, 61, 54, 60),
  loi('ddadue', 'DDADUE', 'Loi portant diverses dispositions d’adaptation au droit de l’Union européenne', 'ordinaire', 356, 98, 47, 76),
  loi('heure', 'HEURE D’ÉTÉ', 'Loi relative à l’heure d’été, à l’heure d’hiver et à l’heure des questions au gouvernement', 'ordinaire', 268, 251, 33, 25),
  loi('numero-vert', 'NUMÉRO VERT', 'Loi créant un numéro vert', 'ordinaire', 512, 9, 21, 35),
  loi('programmation', 'PROGRAMMATION', 'Loi de programmation des lois de programmation', 'ordinaire', 301, 187, 52, 37),
  loi('lois-inutiles', 'LOIS INUTILES', 'Loi visant à lutter contre les lois inutiles', 'ordinaire', 244, 239, 61, 33),
  loi('vendredi-soir', 'VENDREDI SOIR', 'Proposition de loi examinée un vendredi soir', 'ordinaire', 41, 17, 3, 516),
  loi('plfss', 'PLFSS', 'Projet de loi de financement de la sécurité sociale (PLFSS)', 'budgetaire', 242, 296, 22, 17),
  loi('plf', 'PLF', 'Projet de loi de finances (PLF), première partie', 'budgetaire', 251, 301, 14, 11),
  loi('plfr', 'PLFR', 'Projet de loi de finances rectificative (PLFR)', 'budgetaire', 238, 289, 31, 19),
]);

/** Renvoie la liste des défauts d'une fiche (vide si elle est valide). */
export function validerLoi(fiche) {
  const defauts = [];
  if (!fiche || typeof fiche !== 'object') return ['la fiche n’est pas un objet'];
  if (typeof fiche.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fiche.id)) defauts.push('identifiant invalide');
  if (typeof fiche.titre !== 'string' || fiche.titre.trim().length < 5) defauts.push('titre manquant');
  if (typeof fiche.sigle !== 'string' || fiche.sigle.length < 2 || fiche.sigle.length > 20) defauts.push('sigle manquant ou trop long');
  if (!NATURES.includes(fiche.nature)) defauts.push('nature inconnue');
  const votes = fiche.votes;
  if (!votes || typeof votes !== 'object') {
    defauts.push('scrutin manquant');
    return defauts;
  }
  let total = 0;
  for (const classe of CLASSES) {
    const n = votes[classe];
    if (!Number.isInteger(n) || n < 0) defauts.push(`nombre invalide pour « ${classe} »`);
    else total += n;
  }
  if (total !== SIEGES) defauts.push(`le scrutin totalise ${total} et non ${SIEGES}`);
  return defauts;
}

/** Un piège : un texte budgétaire qui n'a pas de majorité. Seule réponse, le 49.3. */
export function estPiege(fiche) {
  return fiche.nature === 'budgetaire' && fiche.votes.pour <= fiche.votes.contre;
}

/** Copie mélangée (Fisher-Yates) avec le générateur fourni. */
export function melanger(liste, rng) {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

/**
 * Tire au sort les textes d'une partie : tous différents, et un seul piège au plus,
 * pour qu'une partie ne soit pas qu'une suite de 49.3.
 */
export function tirerLois(rng, nombre, lois = LOIS) {
  if (!Number.isInteger(nombre) || nombre < 1) throw new Error('Nombre de textes invalide');
  const tirage = [];
  let pieges = 0;
  for (const fiche of melanger(lois, rng)) {
    if (tirage.length === nombre) break;
    if (estPiege(fiche)) {
      if (pieges >= 1) continue;
      pieges += 1;
    }
    tirage.push(fiche);
  }
  if (tirage.length < nombre) throw new Error('Pas assez de textes dans la base');
  return tirage;
}

/**
 * Répartit `places` boîtes entre les quatre classes, à la proportionnelle du scrutin
 * (méthode du plus fort reste ; à égalité, l'ordre de CLASSES départage).
 */
export function composerPyramide(votes, places) {
  if (!Number.isInteger(places) || places < 0) throw new Error('Nombre de places invalide');
  if (!votes || typeof votes !== 'object') throw new Error('Scrutin manquant');
  let total = 0;
  for (const classe of CLASSES) {
    const n = votes[classe];
    if (!Number.isFinite(n) || n < 0) throw new Error(`Scrutin invalide pour « ${classe} »`);
    total += n;
  }
  if (total <= 0) throw new Error('Scrutin vide');

  const parts = CLASSES.map((classe, ordre) => {
    const quota = (votes[classe] * places) / total;
    return { classe, ordre, entier: Math.floor(quota), reste: quota - Math.floor(quota) };
  });
  let restantes = places - parts.reduce((s, p) => s + p.entier, 0);
  for (const p of [...parts].sort((a, b) => b.reste - a.reste || a.ordre - b.ordre)) {
    if (restantes <= 0) break;
    p.entier += 1;
    restantes -= 1;
  }
  const composition = {};
  for (const p of parts) composition[p.classe] = p.entier;
  return composition;
}
