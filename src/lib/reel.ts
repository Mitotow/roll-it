/**
 * Géométrie de la bande défilante.
 *
 * Strictement le même principe que `wheel.ts` : le tirage produit une POSITION, et le
 * gagnant est l'élément qui se trouve sous le curseur à cette position — résolu par
 * `itemAt`, la fonction qui définit aussi le découpage de la bande. La bande n'est donc
 * jamais « truquée » autour d'un gagnant choisi d'avance.
 *
 * La bande est un pavage du pool répété `tiles` fois : c'est une roue déroulée, où une
 * case joue le rôle d'un secteur. Les cases se touchent (aucun écart), sinon le curseur
 * pourrait s'immobiliser entre deux cases, dans un intervalle qui n'appartient à personne.
 *
 * Aucun accès au DOM : la position finale n'est jamais relue depuis le navigateur.
 */

/** Marge, en fraction de case, conservée entre l'arrêt et le bord d'une case. */
const EDGE_MARGIN = 0.12;

/** Cases parcourues au minimum pendant un lancer, pour que le défilement soit lisible. */
const MIN_TRAVEL = 34;

/** Nombre de répétitions du pool nécessaires pour un défilement d'une longueur correcte. */
export function tileCount(poolSize: number): number {
	// +2 : une répétition d'élan au départ, une de réserve après l'arrivée pour que la
	// bande ne se termine pas dans le vide sous le curseur.
	return Math.max(4, Math.ceil(MIN_TRAVEL / poolSize) + 2);
}

/** Construit la bande : le pool, répété à l'identique. */
export function buildStrip<T>(pool: readonly T[], tiles: number): T[] {
	return Array.from({ length: pool.length * tiles }, (_, i) => pool[i % pool.length]);
}

/**
 * Index de la case sous le curseur, pour un décalage donné.
 *
 * `offset` est la translation appliquée à la bande ; le curseur est au centre du
 * viewport, donc la coordonnée de bande sous le curseur vaut `viewportWidth/2 - offset`.
 */
export function itemAt(offset: number, viewportWidth: number, step: number): number {
	if (step <= 0) return 0;
	return Math.floor((viewportWidth / 2 - offset) / step);
}

/** Décalage plaçant la position fractionnaire `pos` (en cases) sous le curseur. */
export function offsetFor(pos: number, viewportWidth: number, step: number): number {
	return viewportWidth / 2 - pos * step;
}

export interface ReelSpin {
	/** Décalage de départ, appliqué sans transition avant le lancer. */
	startOffset: number;
	/** Décalage d'arrivée, atteint par la transition. */
	targetOffset: number;
	/** Index dans la bande de la case gagnante. */
	stripIndex: number;
	/** Index dans le pool de l'élément gagnant. */
	winnerIndex: number;
}

/**
 * Prépare un lancer.
 *
 * `drawPosition` doit renvoyer un flottant dans [0, 1) : c'est LE tirage aléatoire. Il
 * désigne une position continue dans la répétition d'arrivée, exactement comme l'angle
 * tiré désigne une position continue sur la roue.
 */
export function planReelSpin(
	drawPosition: () => number,
	poolSize: number,
	viewportWidth: number,
	step: number
): ReelSpin {
	if (!Number.isInteger(poolSize) || poolSize <= 0) {
		throw new RangeError(`poolSize doit être un entier > 0, reçu ${poolSize}`);
	}

	const tiles = tileCount(poolSize);
	// L'avant-dernière répétition : il reste ainsi une répétition complète après l'arrivée.
	const landingTile = tiles - 2;

	const drawn = drawPosition() * poolSize;
	const winnerIndex = Math.min(Math.floor(drawn), poolSize - 1);

	// Recentrage anti-bordure : un arrêt à cheval sur la séparation de deux cases est
	// visuellement ambigu. On déplace l'arrêt VISUEL vers l'intérieur de la case déjà
	// déterminée — re-tirer une position biaiserait la distribution.
	const fraction = Math.min(Math.max(drawn - winnerIndex, EDGE_MARGIN), 1 - EDGE_MARGIN);
	const pos = landingTile * poolSize + winnerIndex + fraction;

	return {
		// Départ centré sur la première case de la bande.
		startOffset: offsetFor(0.5, viewportWidth, step),
		targetOffset: offsetFor(pos, viewportWidth, step),
		stripIndex: landingTile * poolSize + winnerIndex,
		winnerIndex
	};
}
