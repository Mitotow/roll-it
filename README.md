# ROLL·IT

Site statique local pour trancher au hasard : une roue de la fortune personnalisable et un
randomiseur Valorant (armes, agents, compositions d'équipe).

SvelteKit 2 · Svelte 5 (runes) · TypeScript · `adapter-static`.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173
```

## Scripts

| Commande                | Rôle                                                            |
| ----------------------- | --------------------------------------------------------------- |
| `npm run dev`           | Serveur de développement                                          |
| `npm run build`         | Build statique dans `build/`                                      |
| `npm run preview`       | Sert le build de production                                       |
| `npm test`              | Tests unitaires (noyau aléatoire et géométrie de la roue)         |
| `npm run check`         | Vérification TypeScript / Svelte                                  |
| `npm run sync:valorant` | Resynchronise les armes depuis valorant-api.com                   |

Le build est un dossier de fichiers statiques : il se sert avec n'importe quel serveur de fichiers,
sans Node côté serveur.

## Déploiement sur Apache (Infomaniak)

Téléverser **le contenu** de `build/` à la racine web du site.

`adapter-static` produit des fichiers plats — `roue.html`, `valorant.html` — et non
`roue/index.html`. Une requête sur `/roue` ne correspond donc à aucun fichier ni dossier, et Apache
répond 404. [`static/.htaccess`](static/.htaccess) règle le problème en réécrivant `/roue` vers
`/roue.html`, et ajoute cache, compression et en-têtes de sécurité.

Ce fichier est dans `static/` et non dans `build/` : `npm run build` régénère entièrement `build/`,
ce qui l'effacerait. SvelteKit recopie `static/` à la racine du build, fichiers cachés compris.

Si le site renvoie une **erreur 500** après le dépôt, commenter les deux directives `Options` en
tête du `.htaccess` : elles supposent `AllowOverride Options`, que tous les mutualisés n'accordent
pas. Elles sont facultatives, la réécriture fonctionne sans.

## Le hasard

Deux sources interchangeables, réglables depuis chaque page :

- **Vrai aléatoire** (défaut) — `crypto.getRandomValues`. Aucune suite n'est reproductible.
- **Seed** — PRNG mulberry32 amorcé par une seed textuelle. Ressaisir une seed et rejouer depuis le
  début redonne exactement la même suite de résultats. L'historique note la seed et le rang de chaque
  tirage, ce qui rend un résultat passé vérifiable.

Les entiers sont tirés par *rejection sampling* et non par `% n`, qui favoriserait légèrement les
premiers choix de la liste.

### Ce que la roue montre est ce qui est annoncé

Le tirage produit **un angle**, pas un index : la roue est menée jusqu'à cet angle, et le gagnant
est le secteur qui s'y trouve, résolu par la même fonction pure (`sectorAt`) que celle qui dessine
les secteurs. Un désaccord entre l'affichage et le résultat annoncé est donc impossible par
construction.

Cet angle n'est jamais relu depuis le DOM : la matrice `transform` est en flottants, une transition
peut être interrompue ou throttlée en onglet inactif, et `prefers-reduced-motion` la supprime
entièrement. Les tours d'emballage de l'animation sont des multiples exacts de 360° et n'influencent
donc pas le résultat.

## Sauvegarder ses roues hors du navigateur

Le panneau **Sauvegarde** de la page Roue exporte la roue active ou l'ensemble des roues en JSON, et
réimporte un fichier par sélection ou glisser-déposer.

Les roues importées **s'ajoutent** aux existantes : tous les identifiants sont réattribués, si bien
que réimporter un fichier ne peut jamais écraser une roue en place. Le fichier étant une entrée non
fiable, chaque champ est validé et réparé quand c'est raisonnable — une couleur illisible retombe
sur la palette plutôt que de faire perdre la liste entière.

Trois formes sont acceptées, ce qui permet d'écrire un fichier à la main sans connaître l'enveloppe :

```jsonc
// l'enveloppe complète, telle qu'exportée
{ "kind": "roll-it/wheels", "version": 1, "wheels": [ /* … */ ] }

// un tableau de roues nu
[{ "name": "Pile ou face", "choices": [{ "label": "Pile" }, { "label": "Face" }] }]

// une roue seule
{ "name": "Pile ou face", "choices": [{ "label": "Pile" }, { "label": "Face" }] }
```

Seuls `name` et `choices[].label` sont réellement nécessaires ; couleurs, identifiants et options
prennent des valeurs par défaut.

## Données Valorant

`npm run sync:valorant` interroge [valorant-api.com](https://valorant-api.com), écrit
`src/lib/data/weapons.json` et `src/lib/data/agents.json`, et télécharge les icônes dans
`static/weapons/` et `static/agents/`. Les JSON sont versionnés ; les icônes PNG ne le sont pas
(`.gitignore`) : lancer le script une fois après un clone. La CI le relance avant chaque build.
Le site déployé fonctionne ensuite entièrement hors-ligne.

La page `/valorant` propose trois onglets :

- **Armes** — le toggle **Gun Round** restreint le tirage aux **pistolets uniquement**. Désactivé,
  toutes les armes sont dans le pool, le couteau restant en option.
- **Agents** — un agent parmi tous, ou parmi un seul rôle (Contrôleur, Duelliste…).
- **Équipe** — un agent distinct par joueur, avec un **minimum garanti par rôle**.

Le mode *sans répétition* (armes et agents) exclut les éléments déjà sortis jusqu'à épuisement du
pool, puis repart sur un cycle neuf.

### Tirage d'équipe

Le tirage est **uniforme sur l'ensemble des équipes valides**, et pas seulement valide. Prendre
d'abord les minimums puis compléter au hasard donnerait des équipes valides mais biaisées. Tirer
avec rejet s'effondrerait sur une contrainte serrée comme « 5 contrôleurs ».
[`src/lib/team.ts`](src/lib/team.ts) tire donc d'abord la **répartition par rôle**, pondérée par
le nombre d'équipes qu'elle représente (produit de coefficients binomiaux), puis les agents dans
chaque rôle, puis mélange l'ordre pour l'affectation aux joueurs.

Une configuration impossible (plus de minimums que de joueurs, plus de contrôleurs demandés
qu'il n'en existe…) est détectée par `checkFeasible`. Le bouton est alors désactivé et la raison
affichée.

Un tirage d'équipe consomme un nombre variable de valeurs aléatoires. En mode seed, il passe par
`rng.drawBatch`, qui avance le compteur du nombre exact de pas consommés. C'est pourquoi le
panneau affiche un **rang dans la séquence** plutôt qu'un nombre de tirages. Une composition
complète tient sur une seule ligne d'historique.

## Structure

```
scripts/sync-valorant.ts     synchronisation des données du jeu (armes, agents, icônes)
src/lib/random.ts            sources aléatoires (CSPRNG, seed, lot compté)
src/lib/wheel.ts             géométrie de la roue — dessin ET résolution du gagnant
src/lib/reel.ts              géométrie de la bande défilante
src/lib/team.ts              tirage d'équipe uniforme sous contraintes de rôles
src/lib/wheelFile.ts         import / export JSON des roues, validation
src/lib/colors.ts            palette et contraste des libellés
src/lib/storage.svelte.ts    état réactif persisté dans localStorage
src/lib/stores/              roues nommées, historique, mode aléatoire
src/lib/components/          Wheel, Reel, TeamDraw, éditeurs et panneaux
src/routes/                  accueil, /roue, /valorant
```
