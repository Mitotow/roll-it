# ROLL·IT — contexte pour Claude

Site 100 % statique de tirages aléatoires : roue personnalisable (`/roue`) et randomiseur Valorant
(`/valorant` : arme, agent, composition d'équipe). Le [README](README.md) décrit les fonctionnalités
et le déploiement ; ce fichier liste ce qu'il faut savoir pour **modifier** le code sans casser ses
garanties.

Stack : SvelteKit 2 · Svelte 5 (runes forcées) · TypeScript · `adapter-static` · Vitest. Aucune
dépendance runtime.

## Langue et style

- **Tout est en français** : interface, commentaires, messages d'erreur, noms de tests
  (`it('rejoue la même équipe pour une même seed')`). Identifiants de code en anglais.
- Typographie soignée dans l'UI : apostrophe `’`, guillemets « », `…`, espaces correctes.
- Les commentaires expliquent le **pourquoi** (contrainte, piège évité), jamais le quoi. Garder ce
  niveau : beaucoup de choix non évidents sont justifiés en commentaire, les relire avant de
  « simplifier ».
- Commits au format conventionnel : `feat:`, `fix:`, `chore:`, `docs:`…

## Commandes

```bash
npm run dev            # http://localhost:5173
npm test               # vitest run
npm run check          # svelte-check (types TS + Svelte)
npm run build          # build statique dans build/ — prérend toutes les pages
npm run sync:valorant  # données + icônes depuis valorant-api.com (réseau requis)
```

Avant de considérer une tâche finie : `npm test`, `npm run check` et `npm run build` passent.

**Piège Windows** : si *tous* les tests échouent avec `Cannot read properties of undefined (reading
'config')` ou `failed to find the current suite`, le shell est dans `c:\…` (minuscule) alors que
vitest résout `C:\…` : le module est chargé deux fois. Relancer depuis un chemin en `C:` majuscule
(`Set-Location 'C:\Users\…\ROLL-IT'` en PowerShell). Ce n'est pas un problème de code.

Après un clone, les icônes (`static/weapons/*.png`, `static/agents/*.png`) n'existent pas : elles
sont ignorées par git. Lancer `npm run sync:valorant` pour les avoir en local. Les JSON de
`src/lib/data/` sont, eux, versionnés.

## Déploiement — attention

Un **push sur `main` déploie en production** (`.github/workflows/deploy.yml` : sync, build, FTPS
vers Infomaniak/Apache). Ne jamais pousser sur `main` sans accord explicite. `static/.htaccess`
réécrit `/roue` → `/roue.html` ; il doit rester dans `static/`, `build/` étant régénéré.

## Architecture

```
src/lib/random.ts           RandomSource : cryptoSource, seededSource (mulberry32), seededBatch
src/lib/stores/rng.svelte.ts  mode crypto/seed, compteur de séquence, drawFloat/drawInt/drawBatch
src/lib/wheel.ts            géométrie de la roue : dessin ET résolution du gagnant (sectorAt)
src/lib/reel.ts             géométrie de la bande défilante (armes, agents)
src/lib/team.ts             tirage d'équipe uniforme sous minimums de rôles
src/lib/wheelFile.ts        import/export JSON des roues, validation d'entrée non fiable
src/lib/storage.svelte.ts   persisted() : $state synchronisé avec localStorage
src/lib/stores/wheels.svelte.ts  roues nommées + historique des tirages (toutes sources)
src/lib/components/         Wheel, Reel, TeamDraw, RngPanel, HistoryPanel, éditeurs
src/routes/                 +page (accueil), roue/, valorant/
scripts/sync-valorant.ts    génère src/lib/data/*.json et static/{weapons,agents}/
```

Les modules `random`, `wheel`, `reel`, `team`, `wheelFile` et `colors` sont **purs** : aucun accès au
DOM ni à Svelte, et tous sauf `colors` ont leur `*.test.ts`. Toute logique de tirage nouvelle va dans un module de
ce type, testé, et non dans un composant.

## Invariants à préserver

### Le tirage décide, l'animation révèle
Le résultat est calculé **avant** l'animation à partir de la source aléatoire. La roue tire un
angle, et le gagnant est le secteur sous cet angle (`sectorAt`, la fonction qui dessine aussi). La
bande tire une position. L'équipe est entièrement tirée au clic. Ne jamais relire un résultat
depuis le DOM (transform, scroll…), et ne jamais faire dépendre le résultat de la durée ou d'une
interruption de l'animation. `prefers-reduced-motion` doit donner exactement le même résultat.

L'aléa purement cosmétique (défilement des vignettes, confettis) utilise `Math.random`, **jamais**
la source `rng`. Sinon il consommerait des pas de la seed et casserait la reproductibilité.

### Comptabilité de la seed
En mode seed, la séquence est rejouée depuis `(seed, drawCount)` : `drawCount` est un **rang dans
la séquence de pas**, pas un nombre de tirages.
- Une action qui consomme **une** valeur passe par `rng.drawFloat()` / `rng.drawInt()`.
- Une action qui en consomme **plusieurs**, ou un nombre variable, passe par `rng.drawBatch(fn)`.
  Le compteur avance alors du nombre exact de pas, rejets de `nextInt` compris. Ne pas appeler
  `drawInt` en boucle.
- Chaque entrée d'historique enregistre `seed` et `drawIndex` (rang de départ) pour être
  vérifiable.

### Uniformité
L'exigence du projet est un tirage **uniforme**, pas seulement valide :
- entiers par rejection sampling (`unbiasedInt`), jamais `x % n` ;
- sous-ensembles par Fisher-Yates partiel (`sample`), ordre compris ;
- équipe : répartition par rôle pondérée par le produit des binomiaux, puis tirage intra-rôle,
  puis mélange (voir l'en-tête de `team.ts`, avec le contre-exemple de l'approche naïve).

Les tests statistiques utilisent une **source seedée** (déterministes) et sont dimensionnés avec
une marge d'au moins ~5 σ. Un test qui échoue « par intermittence » est sous-dimensionné : augmenter
le nombre de tirages, et non la tolérance au jugé.

### Persistance
- Tout état utilisateur passe par `persisted(key, initial, revive)` (clé préfixée `roll-it:`).
  Fournir **toujours** un `revive` qui valide et répare : le localStorage peut être corrompu ou
  venir d'un ancien schéma, et la page doit s'afficher quoi qu'il arrive.
- Les valeurs par défaut ont des identifiants **fixes** (`'wheel-default'`…) : un
  `crypto.randomUUID()` à l'import différerait entre prérendu et hydratation.
- Les données de jeu peuvent changer à chaque sync (nouveaux agents, rôles) : les réglages
  persistés qui en dépendent sont reconstruits sur les valeurs actuelles (voir `team-minimums`).

### Statique et prérendu
- Toutes les pages sont prérendues (`+layout.ts`) : code navigateur sous garde `browser` ou dans
  un handler/`onMount`. Pas d'endpoint serveur, pas de `+page.server.ts`.
- Liens et assets toujours préfixés par `base` (`$app/paths`) : `href="{base}/roue"`,
  `src="{base}/{item.icon}"`.

## Svelte 5

Runes uniquement (`$state`, `$derived`, `$props`, `$bindable`, `$effect` avec parcimonie), pas
de stores `svelte/store` ni de syntaxe Svelte 4 (`export let`, `$:`). Les stores partagés sont des
objets à getters au-dessus de `persisted()` (`rng`, `wheelStore`). Événements DOM en attributs
(`onclick=`), callbacks de composant en props (`onresult`).

## Valorant : données et historique

- Rôles et noms en français, issus de l'API (`language=fr-FR`) : `Contrôleur`, `Duelliste`,
  `Initiateur`, `Sentinelle`. Ne pas les coder en dur dans la logique : les dériver avec
  `rolesOf(agents)`.
- `DrawSource` = `'wheel' | 'weapon' | 'agent' | 'team'`. Le mode « sans répétition » filtre
  l'historique par `source` + `label`. Un tirage d'équipe est donc enregistré en **une seule ligne**
  `source: 'team'`, pour ne pas polluer le cycle des agents.
- Une animation en cours (`spinning` / `teamDrawing`) bloque les onglets. `TeamDraw` enregistre
  quand même un tirage en attente s'il est démonté pendant la révélation.
