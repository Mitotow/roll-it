/**
 * Noyau aléatoire de ROLL-IT.
 *
 * Deux sources interchangeables derrière la même interface :
 *  - `cryptoSource()`   : CSPRNG du navigateur, non reproductible (mode par défaut).
 *  - `seededSource()`   : PRNG mulberry32 amorcé par une seed textuelle, rejouable.
 *
 * Aucune dépendance externe, aucun accès au DOM : ce module est testable tel quel.
 */

const UINT32_RANGE = 0x1_0000_0000;

export interface RandomSource {
	/** Flottant uniforme dans [0, 1). Utilisé pour tirer l'angle final de la roue. */
	nextFloat(): number;
	/** Entier uniforme dans [0, maxExclusive). Sans biais de modulo. */
	nextInt(maxExclusive: number): number;
	/** Élément uniforme d'une liste non vide. */
	pick<T>(items: readonly T[]): { value: T; index: number };
}

/**
 * Entier uniforme par rejection sampling.
 *
 * Un simple `draw32() % max` favorise les premiers indices dès que 2^32 n'est pas
 * divisible par `max` (le cas général). On écarte donc la queue non divisible.
 */
function unbiasedInt(maxExclusive: number, draw32: () => number): number {
	if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
		throw new RangeError(`maxExclusive doit être un entier > 0, reçu ${maxExclusive}`);
	}
	if (maxExclusive === 1) return 0;

	const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
	let x: number;
	do {
		x = draw32();
	} while (x >= limit);
	return x % maxExclusive;
}

function makeSource(draw32: () => number): RandomSource {
	return {
		nextFloat: () => draw32() / UINT32_RANGE,
		nextInt: (maxExclusive) => unbiasedInt(maxExclusive, draw32),
		pick<T>(items: readonly T[]) {
			if (items.length === 0) throw new RangeError('pick() sur une liste vide');
			const index = unbiasedInt(items.length, draw32);
			return { value: items[index], index };
		}
	};
}

/* -------------------------------------------------------------------------- */
/* Source CSPRNG                                                              */
/* -------------------------------------------------------------------------- */

export function cryptoSource(): RandomSource {
	const buffer = new Uint32Array(1);
	return makeSource(() => {
		crypto.getRandomValues(buffer);
		return buffer[0];
	});
}

/* -------------------------------------------------------------------------- */
/* Source seedée                                                              */
/* -------------------------------------------------------------------------- */

/** Hash d'une chaîne vers un entier 32 bits (xmur3), pour amorcer mulberry32. */
function xmur3(str: string): () => number {
	let h = 1779033703 ^ str.length;
	for (let i = 0; i < str.length; i++) {
		h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
		h = (h << 13) | (h >>> 19);
	}
	return () => {
		h = Math.imul(h ^ (h >>> 16), 2246822507);
		h = Math.imul(h ^ (h >>> 13), 3266489909);
		h ^= h >>> 16;
		return h >>> 0;
	};
}

/** PRNG mulberry32 : renvoie des entiers 32 bits non signés. */
function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return (t ^ (t >>> 14)) >>> 0;
	};
}

/**
 * Source déterministe positionnée au `skip`-ième tirage de la séquence de `seed`.
 *
 * On rejoue la séquence depuis le début à chaque instanciation plutôt que de
 * sérialiser l'état interne du PRNG : persister `{ seed, drawCount }` suffit alors
 * à reprendre exactement où l'on en était, et un résultat passé reste vérifiable.
 */
export function seededSource(seed: string, skip = 0): RandomSource {
	const draw32 = mulberry32(xmur3(seed)());
	for (let i = 0; i < skip; i++) draw32();
	return makeSource(draw32);
}

/**
 * Source seedée qui compte les pas réellement consommés.
 *
 * Nécessaire dès qu'une seule action utilisateur tire plusieurs valeurs — un tirage
 * d'équipe, par exemple : le nombre de pas dépend de la répartition tirée, et seul ce
 * compteur permet de reprendre la séquence exactement là où elle s'est arrêtée.
 *
 * Le comptage porte sur les appels au générateur sous-jacent, et non sur les appels de
 * méthode : `nextInt` peut en consommer plusieurs lorsqu'il rejette un tirage biaisé.
 */
export function seededBatch(seed: string, skip = 0): { source: RandomSource; consumed(): number } {
	const draw32 = mulberry32(xmur3(seed)());
	for (let i = 0; i < skip; i++) draw32();

	let consumed = 0;
	return {
		source: makeSource(() => {
			consumed++;
			return draw32();
		}),
		consumed: () => consumed
	};
}

/* -------------------------------------------------------------------------- */
/* Génération de seed                                                          */
/* -------------------------------------------------------------------------- */

/** Seed lisible et transcriptible à la main, du type `4F2A-9C13-B0E7`. */
export function generateSeed(): string {
	const parts = new Uint16Array(3);
	crypto.getRandomValues(parts);
	return Array.from(parts, (p) => p.toString(16).toUpperCase().padStart(4, '0')).join('-');
}
