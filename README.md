# Les cahiers du fond de la glotte

Ce qui nous reste en travers de la gorge, on le met par écrit : des enquêtes chiffrées et des coups de gueule. Un site en HTML et CSS, façon graffiti des années 90 sur cahier d’écolier, en version sombre : dégradés de gris, noir, blanc, et du rouge en seconde encre. Les enquêtes s’affichent en noir sur blanc sur une réglure de cahier, les coups de gueule en blanc sur noir.

Le site publié est fait de HTML et de CSS, plus deux petits scripts maison, chargés uniquement sur les pages qui s'en servent (`public/scene.js` pour les scènes à personnages, `public/glotte-serie.js` pour la série à la craie) : aucun cookie, aucune police ou ressource chargée depuis un autre site : les polices sont hébergées avec le site. Un petit script, `build.mjs`, assemble les pages à partir des fichiers de `contenu/`. Il n'a besoin d'aucune installation en dehors de Node.js.

## La voix des cahiers

Le site parle comme les notes de veille dont il est parti (dossier Drive « Les cahiers du fond de la glotte ») :

- **Un cahier, une question.** Chaque thème part d'une question qu'on entend partout (« Y a-t-il trop d'étudiants en France ? ») et ne la tranche pas d'avance.
- **On dit « on » et « nous ».** C'est un collectif qui écrit, pas une rédaction neutre.
- **Des chiffres, toujours sourcés.** Chaque donnée renvoie au rapport, à la statistique ou à l'article d'où elle sort. Chaque texte finit par une section « Nos sources ».
- **Deux voix séparées.** Une *enquête* (dossier `contenu/articles/`) rapporte ce qu'on a trouvé, chiffres à l'appui. Un *coup de gueule* (dossier `contenu/editos/`) dit ce qu'on en pense, sans détour.
- **Une langue parlée, directe et un peu crade.** Phrases courtes, questions posées au lecteur, ironie bienvenue. La colère vise des idées, des décisions et des rapports, pas des personnes.
- **Des titres qui interpellent.** Une question, une formule qui claque ; le résumé donne envie de lire la suite en une ou deux phrases.

Les deux textes du Thème 1 servent de modèles : `contenu/articles/y-a-t-il-trop-d-etudiants-en-france.html` pour une enquête, `contenu/editos/frais-d-inscription-fois-cinq.html` pour un coup de gueule. Les deux tutoriels `publier-un-texte.html` et `mettre-en-forme-un-texte.html` restent dans le dépôt comme aide-mémoire technique, en brouillon : ils ne sont pas publiés.

## Écrire depuis Google Docs

Le dossier `outils/` contient un kit qui relie des documents Google aux cadres de texte du site (enquêtes, coups de gueule, pages, blocs de l'accueil) : `node outils/docs.mjs`. Mode d'emploi : [`outils/LISEZMOI-docs.md`](outils/LISEZMOI-docs.md). Un modèle de document est rangé dans le dossier Drive du projet.

## Ce que contient le dépôt

```
site.config.json      réglages du site : nom, description, adresse, auteur, e-mail
contenu/
  accueil.json        les blocs de la page d'accueil, dans l'ordre d'affichage
  articles/           un fichier par article
  editos/             un fichier par édito
  pages/              les pages fixes (à propos, mentions légales)
  blocs/              les textes et intégrations utilisés par la page d'accueil
gabarits/page.html    le squelette commun à toutes les pages (en-tête, menu, pied de page)
public/               les fichiers copiés tels quels : styles.css, favicon.svg, images
  crayon/             les motifs dessinés (explosions, hachures, taches, gribouillis, grain)
  polices/            les trois polices du site et leurs licences (Sedgwick Ave Display, Permanent Marker, Special Elite)
build.mjs             le script qui assemble le site dans dist/
outils/docs.mjs       le kit qui importe des documents Google Docs dans contenu/
contenu/docs.json     la liste des documents Google reliés au site
```

## L'arborescence du site publié

```
/                         accueil
/publications/            « Les cahiers » : toutes les enquêtes et tous les coups de gueule
/articles/nom-du-fichier/ une enquête
/editos/nom-du-fichier/   un coup de gueule
/a-propos/                page fixe
/mentions-legales/        page fixe
/donnees-personnelles/    page fixe : ce que le site sait du lecteur, et ses droits
/jeu-de-massacre/         page fixe : le jeu de massacre de l'hémicycle
/plan-du-site/            plan du site, généré automatiquement
/rss.xml  /sitemap.xml  /robots.txt
```

## Publier un texte

1. Créer un fichier `.html` dans `contenu/articles/` (une enquête) ou `contenu/editos/` (un coup de gueule). Son nom devient l'adresse de la page : minuscules sans accent, chiffres et tirets uniquement.
2. Commencer le fichier par l'en-tête :

   ```html
   <!--
   titre: Le titre du texte
   resume: Une phrase qui donne envie de lire la suite.
   date: 2026-11-24
   -->
   ```

   Lignes facultatives : `auteur: ...`, `maj: 2026-12-01` (date de mise à jour), `brouillon: oui` (le texte reste hors ligne).
3. Écrire le texte en dessous, en HTML : `<p>` pour un paragraphe, `<h2>` pour un intertitre, `<ul>` ou `<ol>` pour une liste, `<blockquote>` pour une citation. L'article « Mettre en forme un texte » sert de modèle.
4. Enregistrer le fichier dans le dépôt. L'accueil, la page « Les cahiers », le flux RSS et le plan du site se mettent à jour à la construction suivante.

Un lien vers une autre page du site s'écrit `href="{{racine}}a-propos/"`. Les apostrophes et les espaces avant `: ; ! ?` sont corrigées automatiquement selon l'usage français.

## Composer la page d'accueil

`contenu/accueil.json` liste les blocs dans l'ordre où ils s'affichent. Pour retirer un bloc sans le supprimer, lui ajouter `"actif": false`.

| Bloc          | Ce qu'il affiche                                             | Réglages                                             |
| ------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| `une`         | Le texte le plus récent, en très grand                       | `publication` : `"articles/nom-du-fichier"` pour en choisir un autre |
| `duo`         | Les dernières enquêtes et les derniers coups de gueule, côte à côte    | `nombre` : combien de textes par colonne (3 par défaut) |
| `texte`       | Un texte libre, pris dans `contenu/blocs/`                   | `titre`, `fichier`, `ton` (`"blanc"` ou `"noir"`)    |
| `integration` | Le code fourni par un autre service (formulaire, vidéo, carte), inséré tel quel | `titre`, `fichier`, `ton`                            |

## Construire le site

```
node build.mjs               construit le site dans dist/
node build.mjs --brouillons  inclut aussi les brouillons
node build.mjs --reperes     construit dans reperes/ une copie où chaque zone de texte est entourée de sa couleur (jamais publiée)
```

Le script s'arrête avec un message explicite si un en-tête est mal rempli ou si un lien interne ne mène nulle part.

## Faire défiler le texte sur une image

Dans un article ou un coup de gueule, une image peut rester en fond pendant que le texte passe devant. Tout est en CSS, sans JavaScript.

1. Déposer l'image dans `public/images/` (JPEG ou WebP, 1600 px de large environ, moins de 300 Ko).
2. Coller ce bloc dans le texte, à l'endroit voulu :

   ```html
   <section class="defilement">
   <figure class="defilement-fond"><img src="{{racine}}images/ma-photo.jpg" alt=""></figure>
   <div class="defilement-texte">
   <p>Premier passage.</p>
   <p>Deuxième passage.</p>
   <p class="papier">Un passage sur papier collé.</p>
   </div>
   </section>
   ```

L'image passe en noir et blanc et s'assombrit pour rester dans la direction artistique ; `class="defilement couleur"` garde ses couleurs. Plusieurs blocs à la suite enchaînent les images. Si l'image apporte une information, la décrire dans `alt`. Le brouillon `contenu/articles/exemple-defilement.html` sert de modèle (visible avec `node build.mjs --brouillons`).

## Une scène : des personnages qui avancent et se parlent

Deux personnages dessinés restent en fond. En faisant défiler la page, ils avancent l'un vers l'autre, pas à pas ; celui qui parle change de pose, se détache et son trait frémit, l'autre s'efface. La réplique en cours s'affiche dans une seule bulle, au-dessus de la tête de celui qui parle ; la précédente s'estompe. Après la dernière réplique, les deux personnages se rejoignent. C'est le script `public/scene.js` qui pilote tout ; il est ajouté automatiquement aux pages qui contiennent une scène. S'il est bloqué, la discussion défile quand même.

```html
<section class="scene">
<div class="scene-fond">
<img class="scene-decor" src="{{racine}}images/decor.png" alt="">
<div class="perso perso-a">
<img data-pose="marche" src="{{racine}}images/perso-a-marche.png" alt="">
<img data-pose="parle" src="{{racine}}images/perso-a-parle.png" alt="">
</div>
<div class="perso perso-b">
<img data-pose="marche" src="{{racine}}images/perso-b-marche.png" alt="">
<img data-pose="parle" src="{{racine}}images/perso-b-parle.png" alt="">
</div>
</div>
<div class="scene-dialogue">
<p class="replique a">Ce que dit le personnage de gauche.</p>
<p class="replique b" data-pose="colere" data-pose-autre="ecoute">Ce que répond celui de droite.</p>
</div>
</section>
```

- **Les dessins** : une image par pose et par personnage (dessin à l'encre noire : PNG à fond transparent, SVG, ou scan sur papier clair ; il est collé sur un morceau de papier translucide), en pied, plus haute que large, toutes à la même taille, dans `public/images/`. Le premier dessin de la liste sert de pose de départ.
- **Les poses** : `marche` entre deux répliques, `parle` pour celui qui parle, `ecoute` pour l'autre. Une réplique peut demander autre chose avec `data-pose` (celui qui parle) et `data-pose-autre` (l'autre) ; si la pose demandée n'existe pas, le premier dessin est utilisé.
- **Les répliques** : `replique a` pour le personnage de gauche, `replique b` pour celui de droite.
- **Une réplique criée** : ajouter `cri` (`class="replique b cri"`). Elle est écrite en gros, à la bombe, et secoue l'écran. À garder pour une ou deux répliques par scène.
- **Le frémissement** : le dessin de celui qui parle tremble légèrement, comme un trait refait à la main. Pour un frémissement dessiné, fournir deux ou trois dessins portant la même pose (`data-pose="parle"` répété) : ils alternent à la place du tremblement automatique.
- **Le décor** (facultatif) : `<img class="scene-decor">`, premier élément de `scene-fond`. Un dessin à l'encre noire, large (environ 16 pour 7), qui apparaît comme un tracé pâle à la craie derrière les personnages et glisse plus lentement qu'eux.
- **La fin** : après la dernière réplique, les deux feuilles se rejoignent et se chevauchent. Avec `data-fin="depart"` sur `<section class="scene">`, le personnage de droite s'en va. Une pose `fin` est utilisée si elle existe.
- **Le papier** : chaque personnage est collé au mur sur un morceau de feuille déchirée, avec un ruban rouge. Transparence, teinte et ombre se règlent en haut de la partie « Papier collé » de `public/styles.css` (`--papier-opacite`, `--papier`, `--ombre-papier`).
- Si le lecteur a demandé moins d'animations à son appareil, rien ne bouge : les personnages restent en place et les bulles se succèdent.

## Une série à la craie, tirée du texte

Un tableau noir d'école en tête d'un texte : chaque phrase devient une case, tracée d'un seul geste par une craie blanche. Un narrateur dessiné façon graffiti dit la phrase dans une bulle, puis la ligne devient l'onde de la phrase (une bosse par mot) et fait surgir un ou deux motifs selon les mots reconnus. Chaque paragraphe du texte est un épisode. Le lecteur lit toute la série, rejoue une case ou passe de l'une à l'autre. La série est en nuances de gris, sans rouge.

Coller ces deux lignes dans le texte, à l'endroit voulu :

```html
<section class="serie-trait"></section>
<script src="{{racine}}glotte-serie.js" defer></script>
```

- Le script `public/glotte-serie.js` lit le texte courant de l'article où le bloc est posé : paragraphes, listes et citations. Il laisse de côté l'en-tête, les graphiques, les notes de marge, les scènes, et s'arrête à l'intertitre « Nos sources ».
- Les motifs viennent d'un lexique (`LEX`, en haut du script) : des débuts de mots, sans accents, reliés à un dessin. Pour qu'un nouveau mot fasse surgir un motif, l'ajouter à la bonne ligne.
- Le script est hébergé avec le site, ne charge rien d'ailleurs, ne collecte rien et ne dépose aucun cookie. Si le lecteur a demandé à son appareil de réduire les animations, les cases s'affichent déjà tracées.
- Contrairement à `scene.js`, il n'est pas ajouté automatiquement par `build.mjs` et son adresse ne porte pas de numéro de version : après une modification du script, un lecteur peut garder l'ancienne version quelques minutes.
- Posée pour la première fois le 7 décembre 2026 en tête du cahier n° 1. Vérifiée sur Chrome, sur ordinateur ; pas encore sur téléphone, ni sur Firefox et Safari.

## Un graphique dans un texte

Les chiffres se tracent directement dans la page, en HTML et CSS, sans image : barres à la craie, rouge pour ce qu'on veut faire remarquer, titre sur une étiquette. Modèle complet dans `contenu/articles/y-a-t-il-trop-d-etudiants-en-france.html`.

```html
<figure class="graphique">
<figcaption>Les frais d'inscription, par an</figcaption>
<ul class="barres">
<li style="--v:13.7"><span class="barre-nom">Licence, aujourd'hui</span><span class="barre-piste"><span class="barre-trait"></span><span class="barre-valeur">178 €</span></span></li>
<li class="rouge" style="--v:69.2"><span class="barre-nom">Licence, proposé</span><span class="barre-piste"><span class="barre-trait"></span><span class="barre-valeur">900 €</span></span></li>
</ul>
<p class="graphique-source">Source : …</p>
</figure>
```

- `--v` est la longueur de la barre, de 0 à 100 : la plus grande valeur vaut 100, les autres en proportion.
- `class="rouge"` sur une ligne passe sa barre en rouge. Dire dans la source ce que le rouge signifie.
- `<ul class="barres ecart">` trace des hausses et des baisses autour d'un trait zéro : `--v` est alors la valeur en points, et les baisses portent `class="baisse rouge"`.
- Une courbe se dessine en SVG dans la page (`<svg class="courbe">`), avec une description dans `aria-label`.
- Toujours une ligne de source sous le graphique.

## Le jeu de massacre de l'hémicycle

Une page de récré, `/jeu-de-massacre/` : un chamboule-tout satirique où l'on fait tomber une pyramide de députés **fictifs** à coups de boulettes d'amendements. Trois manches de trois boulettes, un 49.3 par partie, une motion de censure si tout tombe. À chaque manche, un texte de loi inventé est tiré au sort : son scrutin remplit les bancs, et la manche se termine par une promulgation ou un rejet. Certains textes budgétaires (PLFSS, PLF, PLFR) sont des pièges auxquels seul le 49.3 répond. Le jeu se joue à la souris, au doigt ou au clavier.

- Le texte de la page : `contenu/pages/jeu-de-massacre.html`. Le bloc qui l'annonce sur l'accueil : `contenu/blocs/jeu-de-massacre.html`.
- Le jeu : `public/jeu/game.js` (les règles et la physique), `public/jeu/lois.js` (la base des textes, le tirage et la répartition des bancs) et `public/jeu/main.js` (le dessin et les commandes).
- Pour ajouter un texte : une ligne `loi(...)` dans `LOIS` (`public/jeu/lois.js`), avec quatre nombres (pour, contre, abstention, absents) qui totalisent 577. Un texte `budgetaire` sans majorité devient un piège. Textes et scrutins sont inventés : pas de vrai résultat, pas de nom de personne ni de groupe. Les tests refusent une fiche mal remplie. Les styles sont à la fin de `public/styles.css`.
- Une page fixe peut charger son propre script avec une ligne `script: dossier/fichier.js` dans son en-tête (fichier rangé dans `public/`). La page reçoit alors une politique de sécurité du contenu (CSP) stricte : seuls les fichiers du site peuvent s'y exécuter ou s'y charger.
- Rien n'est stocké ni envoyé : le record s'efface quand on quitte la page.

Pour lancer les tests (règles du jeu et contrôles de sécurité sur la page construite) :

```
node build.mjs
npm test
```

GitHub les lance aussi sur chaque branche et chaque pull request (`.github/workflows/tester.yml`), et avant chaque mise en ligne : si un test échoue, rien n'est publié.

## Mise en ligne

Le site est publié gratuitement sur GitHub Pages, à l'adresse `https://theo2488.github.io/Les-cahiers-de-la-Glotte-/`. Le fichier `.github/workflows/publier.yml` s'en charge : à chaque modification de la branche `main`, GitHub reconstruit le site avec `node build.mjs` et met en ligne le dossier `dist`. Si la construction échoue (lien cassé, en-tête mal rempli, contenu extérieur non déclaré), rien n'est publié et l'ancienne version reste en ligne.

Réglage à faire une seule fois, dans GitHub : **Settings > Pages > Build and deployment > Source : « GitHub Actions »**. Le suivi des publications se lit dans l'onglet **Actions** du dépôt ; le bouton « Run workflow » relance une publication à la main.

Si l'adresse change (dépôt renommé, nom de domaine à soi), changer `url` dans `site.config.json` : les liens, le flux RSS, le plan du site et la page d'erreur suivent. L'hébergeur est déclaré dans `rgpd.hebergeur` ; en changer là aussi si le site déménage.

## Données personnelles (RGPD)

Le site ne dépose aucun cookie, n'a ni formulaire ni mesure d'audience, et ne charge rien depuis un autre site. Il n'a donc pas besoin de bandeau de consentement. Trois choses le garantissent dans la durée :

- **La page « Données personnelles »** (`contenu/pages/donnees-personnelles.html`, adresse `/donnees-personnelles/`, lien dans le pied de page). Son texte se modifie comme n'importe quelle page.
- **Les réglages `rgpd` de `site.config.json`** remplissent cette page et les mentions légales : `responsable` (qui répond du site), `contact`, `hebergeur` (`nom`, `adresse`, `journaux` : durée de conservation des journaux de connexion), `conservation_messages` (durée de conservation des e-mails reçus), `mise_a_jour` (date de la page) et `services`.
- **Le contrôle à chaque construction.** `node build.mjs` relève tout ce que le site ferait charger depuis un autre site : image, vidéo, cadre intégré, script, police, feuille de style, formulaire. Si l'un de ces contenus vient d'un hôte qui n'est pas déclaré dans `rgpd.services`, la construction s'arrête et dit quoi faire. Un simple lien ne compte pas.

Pour intégrer un service extérieur, le déclarer :

```json
"services": [
  {
    "nom": "Nom du service",
    "pays": "France",
    "hotes": ["player.exemple.org"],
    "finalite": "Afficher une vidéo dans la page",
    "donnees": "Votre adresse IP et le type de navigateur",
    "politique": "https://exemple.org/confidentialite"
  }
]
```

Il apparaît alors dans le tableau de la page « Données personnelles ». Penser à changer `mise_a_jour`.

Un service qui dépose des cookies ou des traceurs (la plupart des lecteurs vidéo, des cartes et des outils de statistiques) demande l'accord préalable du lecteur. Le site n'a pas de bandeau : ne pas intégrer ces services, mettre un lien à la place.

## Avant la mise en ligne

Le script rappelle à chaque construction ce qui reste à remplir :

- `site.config.json` : adresse définitive, e-mail, et dans `rgpd` le responsable du site, l'hébergeur et la durée de ses journaux ;
- `contenu/pages/a-propos.html` ;
- `contenu/blocs/integration-exemple.html` (bloc désactivé sur l’accueil) ;
- relire et valider les deux textes du Thème 1, écrits à partir des notes du dossier Drive.

Si un service extérieur est ajouté (lettre d'information, vidéo, statistiques), voir « Données personnelles (RGPD) » ci-dessus : la construction le réclame.
