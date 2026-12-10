// Lance les tests du jeu : node build.mjs && node tests/jeu-de-massacre/lancer.mjs (ou npm test).
import { readFile } from 'node:fs/promises';
import { tests as testsDuJeu } from './jeu.test.js';
import { tests as testsDesLois } from './lois.test.js';

const tests = [...testsDuJeu, ...testsDesLois];

const racine = new URL('../../', import.meta.url);
const readText = (chemin) => readFile(new URL(chemin, racine), 'utf8');

let echecs = 0;
for (const t of tests) {
  try {
    await t.fn({ readText });
    console.log(`ok    ${t.name}`);
  } catch (erreur) {
    echecs += 1;
    console.error(`ÉCHEC ${t.name}\n      ${erreur && erreur.message}`);
  }
}
console.log(`\n${tests.length - echecs}/${tests.length} tests réussis`);
process.exitCode = echecs ? 1 : 0;
