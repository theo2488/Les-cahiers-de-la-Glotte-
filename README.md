# Les cahiers du fond de la glotte

Ce qui nous reste en travers de la gorge, on le met par écrit : des enquêtes chiffrées et des coups de gueule. Un site en HTML et CSS, façon graffiti des années 90 sur cahier d’écolier, en version sombre : dégradés de gris, noir, blanc, et du rouge en seconde encre. Les enquêtes s’affichent en noir sur blanc sur une réglure de cahier, les coups de gueule en blanc sur noir.

Le site publié est fait de HTML et de CSS, plus un seul petit script maison (`public/scene.js`) chargé uniquement sur les pages qui ont une scène à personnages : aucun cookie, aucune police ou ressource chargée depuis un autre site : les polices sont hébergées avec le site. Un petit script, `build.mjs`, assemble les pages à partir des fichiers de `contenu/`. Il n'a besoin d'aucune installation en dehors de Node.js.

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
  traits/             les dessins en lignes simples, que le site redessine à la plume
gabarits/page.html    le squelette commun à toutes les pages (en-tête, menu, pied de page)
public/               les fichiers copiés tels quels : styles.css, favicon.svg, images
  crayon/             les motifs dessinés (explosions, hachures, taches, gribouillis, grain)
  polices/            les trois polices du site et leurs licences (Sedgwick Ave Display, Permanent Marker, Special Elite)
build.mjs             le script qui assemble le site dans dist/
outils/docs.mjs       le kit qui importe des documents Google Docs dans contenu/
outils/plume.mjs      la plume : redessine les traits de contenu/traits/ dans images/plume/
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

- **Les dessins** : une image par pose et par personnage (dessin à l'encre noire : PNG à fond transparent, SVG, ou scan sur papier clair ; il est collé sur un morceau de papier translucide), en pied, plus haute que large, toutes à la même taille, dans `public/images/`. Le premier dessin de la liste sert de pose de départ. Le site peut aussi les fabriquer à partir d'un simple trait : voir « Dessiner à la plume ».
- **Les poses** : `marche` entre deux répliques, `parle` pour celui qui parle, `ecoute` pour l'autre. Une réplique peut demander autre chose avec `data-pose` (celui qui parle) et `data-pose-autre` (l'autre) ; si la pose demandée n'existe pas, le premier dessin est utilisé.
- **Les répliques** : `replique a` pour le personnage de gauche, `replique b` pour celui de droite.
- **Une réplique criée** : ajouter `cri` (`class="replique b cri"`). Elle est écrite en gros, à la bombe, et secoue l'écran. À garder pour une ou deux répliques par scène.
- **Le frémissement** : le dessin de celui qui parle tremble légèrement, comme un trait refait à la main. Pour un frémissement dessiné, fournir deux ou trois dessins portant la même pose (`data-pose="parle"` répété) : ils alternent à la place du tremblement automatique.
- **Le décor** (facultatif) : `<img class="scene-decor">`, premier élément de `scene-fond`. Un dessin à l'encre noire, large (environ 16 pour 7), qui apparaît comme un tracé pâle à la craie derrière les personnages et glisse plus lentement qu'eux.
- **La fin** : après la dernière réplique, les deux feuilles se rejoignent et se chevauchent. Avec `data-fin="depart"` sur `<section class="scene">`, le personnage de droite s'en va. Une pose `fin` est utilisée si elle existe.
- **Le papier** : chaque personnage est collé au mur sur un morceau de feuille déchirée, avec un ruban rouge. Transparence, teinte et ombre se règlent en haut de la partie « Papier collé » de `public/styles.css` (`--papier-opacite`, `--papier`, `--ombre-papier`).
- Si le lecteur a demandé moins d'animations à son appareil, rien ne bouge : les personnages restent en place et les bulles se succèdent.

## Dessiner à la plume : du trait au dessin

Le site sait fabriquer des dessins. On lui donne un **trait** : un dessin tout simple, fait de quelques lignes et de zones de gris, enregistré en SVG dans `contenu/traits/`. À chaque construction, `outils/plume.mjs` repasse dessus à la plume et range le résultat dans `images/plume/`, sous le même nom. Le dessin s'utilise ensuite comme n'importe quelle image :

```html
<img data-pose="marche" src="{{racine}}images/plume/perso-a-marche.svg" alt="">
```

Ce que fait la plume, comme une main :

- **Pleins et déliés.** Le trait s'épaissit quand la plume descend, s'affine quand elle remonte. Une longue ligne qui monte est tracée dans l'autre sens : la plume tire, elle ne pousse pas.
- **La main tremble**, et une forme fermée se referme en débordant un peu.
- **L'encre s'épuise.** Le trait maigrit, accroche, le bec s'ouvre en deux rails ; puis la plume est rechargée et repart gras, parfois avec un pâté et des éclaboussures.
- **Le remplissage.** Une forme coloriée est remplie à la plume, et cache ce qui a été tracé avant elle.

Le même trait donne toujours le même dessin : rien n'est tiré au hasard d'une construction à l'autre.

### Écrire un trait

Un fichier SVG, dessiné dans un logiciel vectoriel (Inkscape, par exemple) ou écrit à la main. Son nom devient celui du dessin : minuscules sans accent, chiffres et tirets.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 600">
<g fill="none" stroke="#111" stroke-width="3">
<path d="M110 200 L100 560 L200 560 L190 200 Z" fill="#777"/>
<circle cx="150" cy="130" r="50" fill="#fff"/>
<circle cx="134" cy="126" r="4" fill="#000"/>
<circle cx="168" cy="126" r="4" fill="#000"/>
<path d="M132 152 C144 160 158 160 168 150" stroke-width="2"/>
</g>
</svg>
```

- **La taille** : `viewBox="0 0 300 600"` pour un personnage en pied, `viewBox="0 0 1600 700"` pour un décor. Une autre taille est ramenée à celles-là.
- **Une ligne** (`path`, `line`, `polyline`, `polygon`, `rect`, `circle`, `ellipse`) est tracée à la plume. Son épaisseur (`stroke-width`) ne compte que par comparaison : une ligne deux fois plus épaisse que les autres sera plus appuyée.
- **Une forme coloriée** (`fill`) est remplie selon son gris :

  | Couleur de la forme | Remplissage |
  | --- | --- |
  | blanc | rien : le papier reste nu, mais la forme cache ce qui est derrière |
  | gris clair (`#c4c4c4`) | hachures |
  | gris moyen (`#888`) | gribouillis : un zigzag d'un seul geste |
  | gris foncé (`#333`) | hachures croisées |
  | noir | aplat d'encre |

  Plus le gris est foncé, plus les lignes sont serrées. Les formes s'empilent dans l'ordre du fichier : la dernière passe devant.
- **Réglages d'une forme** : `data-remplir="hachures"` (ou `gribouillis`, `croise`, `plein`, `blanc`, `gouache` pour un blanc opaque, `rien`) choisit le remplissage sans passer par la couleur ; `data-angle="20"` change la pente des hachures ; `data-espacement="6"` leur écart ; `data-poids="1.5"` appuie le trait. `stroke="none"` remplit sans tracer le contour.
- **Ce qui est ignoré** : les textes et les images incrustées. Un scan ou une photo n'est pas un trait : on le dépose dans `public/images/` et on l'utilise tel quel.

### Régler la plume

Les réglages s'écrivent sur la balise `<svg>` du trait : `<svg … data-epaisseur="6" data-repasse="2">`.

| Réglage | Départ | Effet |
| --- | --- | --- |
| `data-plume` | `pointue` | `pointue` : pleins en descendant, déliés en montant. `large` : bec plat tenu en biais, façon calligraphie |
| `data-epaisseur` | `4.6` | largeur d'un plein |
| `data-delie` | `0.16` | finesse des déliés (part du plein) |
| `data-biais` | `35` | inclinaison du bec plat, en degrés |
| `data-tremble` | `1` | tremblé de la main : `0` tiré à la règle, `2.5` main nerveuse |
| `data-repasse` | `1` | passages sur chaque ligne : `2` ou `3` donnent un croquis repassé |
| `data-encre` | `1` | autonomie entre deux bains : plus grand, la plume est moins souvent à sec |
| `data-pates` | `1` | pâtés et éclaboussures : `0` aucun, `4` plume qui bave |
| `data-angle` | `-38` | pente des hachures, en degrés |
| `data-papier` | `0.5` | clarté du papier sous les formes remplies : `0` rien que de l'encre (très sombre sur le mur), `1` personnage découpé dans du papier blanc |
| `data-variantes` | `1` | nombre de dessins tirés du même trait |
| `data-graine` | | un mot ou un nombre : change les pâtés et le tremblé sans toucher au trait |

**Le frémissement dessiné.** Avec `data-variantes="3"`, le trait `perso-a-parle.svg` donne `perso-a-parle.svg`, `perso-a-parle-2.svg` et `perso-a-parle-3.svg` : le même dessin refait trois fois, tremblé différent, pâtés à la même place. Les trois, posés sur la même pose d'une scène, alternent quand le personnage parle.

Pour essayer un réglage sans reconstruire le site :

```
node outils/plume.mjs contenu/traits/perso-a-parle.svg essai.svg --epaisseur 6 --repasse 2
```

Les traits `contenu/traits/essai-*.svg` et l'article `contenu/articles/essai-scene-plume.html` servent de modèles. La construction s'arrête avec un message explicite si un trait est mal fait (pas de taille, tracé illisible, réglage inconnu).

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
