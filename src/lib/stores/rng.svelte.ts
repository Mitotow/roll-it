import { cryptoSource, generateSeed, seededBatch, seededSource } from '$lib/random';
import type { RandomSource } from '$lib/random';
import { persisted } from '$lib/storage.svelte';

export type RngMode = 'crypto' | 'seed';

export interface DrawResult<T> {
	value: T;
	/** Seed utilisée, `null` en mode CSPRNG. */
	seed: string | null;
	/** Rang du tirage dans la séquence, `null` en mode CSPRNG. */
	drawIndex: number | null;
}

const mode = persisted<RngMode>('rng-mode', 'crypto', (raw) =>
	raw === 'crypto' || raw === 'seed' ? raw : null
);
const seed = persisted<string>('rng-seed', 'ROLL-IT-0001', (raw) =>
	typeof raw === 'string' && raw.length > 0 ? raw : null
);
const drawCount = persisted<number>('rng-draws', 0, (raw) =>
	typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : null
);

/**
 * Exécute exactement UN tirage.
 *
 * L'API est volontairement découpée par primitive (`drawFloat` / `drawInt`) plutôt
 * que d'exposer une `RandomSource` réutilisable : en mode seed, la source est
 * positionnée au `drawCount`-ième pas de la séquence, et un appelant qui tirerait
 * deux fois consommerait un pas non comptabilisé — le tirage suivant le rejouerait.
 */
function draw<T>(use: (source: ReturnType<typeof cryptoSource>) => T): DrawResult<T> {
	if (mode.value === 'crypto') {
		return { value: use(cryptoSource()), seed: null, drawIndex: null };
	}

	const drawIndex = drawCount.value;
	const value = use(seededSource(seed.value, drawIndex));
	drawCount.value = drawIndex + 1;
	return { value, seed: seed.value, drawIndex };
}

export const rng = {
	get mode() {
		return mode.value;
	},
	set mode(next: RngMode) {
		mode.value = next;
	},
	get seed() {
		return seed.value;
	},
	set seed(next: string) {
		// Changer de seed repart au début de sa séquence.
		seed.value = next;
		drawCount.value = 0;
	},
	get drawCount() {
		return drawCount.value;
	},

	/** Nouvelle seed aléatoire, compteur remis à zéro. */
	resetSeed() {
		seed.value = generateSeed();
		drawCount.value = 0;
	},

	/** Rejoue la séquence courante depuis le début, sans changer de seed. */
	rewind() {
		drawCount.value = 0;
	},

	drawFloat(): DrawResult<number> {
		return draw((source) => source.nextFloat());
	},

	drawInt(maxExclusive: number): DrawResult<number> {
		return draw((source) => source.nextInt(maxExclusive));
	},

	/**
	 * Exécute une action consommant PLUSIEURS valeurs — un tirage d'équipe, par exemple.
	 *
	 * La source reste valable pendant tout l'appel, et le compteur avance du nombre de
	 * pas réellement consommés. C'est ce qui distingue cette méthode de `drawInt`
	 * appelée en boucle : celle-ci recréerait la séquence à chaque appel, et le nombre
	 * de pas, variable selon le chemin emprunté, ne serait plus comptabilisé exactement.
	 */
	drawBatch<T>(use: (source: RandomSource) => T): DrawResult<T> {
		if (mode.value === 'crypto') {
			return { value: use(cryptoSource()), seed: null, drawIndex: null };
		}

		const drawIndex = drawCount.value;
		const batch = seededBatch(seed.value, drawIndex);
		const value = use(batch.source);
		drawCount.value = drawIndex + batch.consumed();
		return { value, seed: seed.value, drawIndex };
	}
};
