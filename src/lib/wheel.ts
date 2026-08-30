/**
 * Géométrie de la roue.
 *
 * Convention unique, utilisée à la fois pour DESSINER les secteurs et pour RÉSOUDRE
 * le gagnant — c'est ce qui rend impossible un désaccord entre ce que la roue affiche
 * et ce que l'application annonce :
 *
 *   - le secteur `i` occupe les angles de disque [i·θ, (i+1)·θ), θ = 360/n,
 *     mesurés dans le sens horaire depuis le 12 h du disque ;
 *   - le disque subit une rotation horaire de `rotation` degrés (CSS `rotate()`) ;
 *   - le pointeur est fixe au 12 h de l'écran.
 *
 * Un point du disque d'angle `a` apparaît donc à l'écran en `a + rotation`, et l'angle
 * de disque situé sous le pointeur vaut `-rotation` (modulo 360).
 *
 * Aucun accès au DOM : la rotation finale n'est jamais relue depuis le navigateur.
 */

/** Marge, en degrés, conservée entre l'arrêt visuel et la bordure d'un secteur. */
const EDGE_MARGIN_DEG = 0.75;

/** Nombre de tours complets ajoutés à l'animation, purement cosmétique. */
const MIN_TURNS = 5;
const MAX_TURNS = 7;

/**
 * Ramène un angle dans [0, 360).
 *
 * Écrit en évitant le classique `((deg % 360) + 360) % 360` : pour un angle juste
 * sous 360, le `+ 360` intermédiaire arrondit à 720 exactement et le résultat
 * retombe sur 0 — donc sur le premier secteur au lieu du dernier.
 */
export function normalizeDeg(deg: number): number {
	let r = deg % 360;
	if (r < 0) r += 360;
	// Symétriquement, un reste négatif minuscule peut arrondir à 360 en repassant positif.
	if (r >= 360) r = 0;
	return r + 0; // ramène -0 à +0
}

/** Angle du disque actuellement sous le pointeur (12 h), dans [0, 360). */
export function angleUnderPointer(rotationDeg: number): number {
	return normalizeDeg(-rotationDeg);
}

/** Index du secteur sous le pointeur pour une rotation donnée. */
export function sectorAt(rotationDeg: number, n: number): number {
	if (!Number.isInteger(n) || n <= 0) {
		throw new RangeError(`n doit être un entier > 0, reçu ${n}`);
	}
	const theta = 360 / n;
	// `% n` : garde-fou si l'angle vaut 359.999… et que la division arrondit à n.
	return Math.floor(angleUnderPointer(rotationDeg) / theta) % n;
}

export interface Spin {
	/** Rotation absolue à atteindre, toujours supérieure à la rotation courante. */
	targetRotation: number;
	/** Secteur gagnant, déduit de l'angle tiré. */
	winnerIndex: number;
	/** Angle de disque effectivement tiré, avant recentrage anti-bordure. */
	drawnAngle: number;
}

/**
 * Prépare un lancer.
 *
 * Le tirage aléatoire est **l'angle de disque qui finira sous le pointeur** : uniforme
 * sur le disque, donc uniforme sur les secteurs. Le gagnant en est déduit, et jamais
 * l'inverse.
 *
 * `cosmeticRandom` ne sert qu'au nombre de tours d'emballage. Il est délibérément
 * séparé de `rng` pour qu'un lancer ne consomme qu'un seul tirage de la séquence
 * seedée : « le 3ᵉ tirage de la seed X » reste ainsi rejouable tel quel.
 */
export function planSpin(
	drawAngle: () => number,
	n: number,
	currentRotation: number,
	cosmeticRandom: () => number = Math.random
): Spin {
	if (!Number.isInteger(n) || n <= 0) {
		throw new RangeError(`n doit être un entier > 0, reçu ${n}`);
	}

	const theta = 360 / n;
	const drawnAngle = normalizeDeg(drawAngle() * 360);
	const winnerIndex = Math.min(Math.floor(drawnAngle / theta), n - 1);

	// Recentrage anti-bordure : un arrêt à cheval sur une séparation est visuellement
	// ambigu. On déplace l'arrêt VISUEL vers l'intérieur du secteur déjà déterminé —
	// re-tirer un angle biaiserait la distribution.
	const margin = Math.min(EDGE_MARGIN_DEG, theta / 4);
	const visualAngle =
		n === 1
			? drawnAngle
			: Math.min(
					Math.max(drawnAngle, winnerIndex * theta + margin),
					(winnerIndex + 1) * theta - margin
				);

	// On cherche R tel que l'angle sous le pointeur vaille `visualAngle`, soit R ≡ -visualAngle.
	const targetMod = normalizeDeg(-visualAngle);
	const currentMod = normalizeDeg(currentRotation);
	const delta = normalizeDeg(targetMod - currentMod);

	const turns = MIN_TURNS + Math.floor(cosmeticRandom() * (MAX_TURNS - MIN_TURNS + 1));

	return {
		// Les tours sont des multiples exacts de 360 : ils ne déplacent pas le secteur d'arrivée.
		targetRotation: currentRotation + turns * 360 + delta,
		winnerIndex,
		drawnAngle
	};
}

/* -------------------------------------------------------------------------- */
/* Rendu SVG — même convention d'angles                                       */
/* -------------------------------------------------------------------------- */

/** Point du cercle de rayon `r` à l'angle de disque `deg` (horaire depuis le 12 h). */
function pointOnCircle(deg: number, r: number): [number, number] {
	const rad = (deg * Math.PI) / 180;
	return [r * Math.sin(rad), -r * Math.cos(rad)];
}

/** Chemin SVG du secteur `i`, dans un repère centré en (0, 0). */
export function sectorPath(i: number, n: number, r: number): string {
	const theta = 360 / n;
	const start = i * theta;
	const end = start + theta;
	const [x1, y1] = pointOnCircle(start, r);
	const [x2, y2] = pointOnCircle(end, r);
	const largeArc = theta > 180 ? 1 : 0;
	// sweep-flag = 1 : sens horaire à l'écran (l'axe y du SVG pointe vers le bas).
	return `M 0 0 L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

export interface LabelPlacement {
	transform: string;
	anchor: 'start' | 'end';
}

/**
 * Place le libellé le long du rayon du secteur, retourné dans la moitié gauche pour
 * qu'il ne se lise jamais à l'envers.
 */
export function sectorLabel(i: number, n: number, r: number): LabelPlacement {
	const theta = 360 / n;
	const mid = i * theta + theta / 2;
	const radius = 0.9 * r;
	return mid <= 180
		? { transform: `rotate(${mid - 90}) translate(${radius} 0)`, anchor: 'end' }
		: { transform: `rotate(${mid + 90}) translate(${-radius} 0)`, anchor: 'start' };
}
