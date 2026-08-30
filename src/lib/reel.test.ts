import { describe, expect, it } from 'vitest';
import { seededSource } from './random';
import { buildStrip, itemAt, offsetFor, planReelSpin, tileCount } from './reel';

/** Dimensions plausibles, choisies non rondes pour ne rien masquer des arrondis. */
const VIEWPORT = 837;
const STEP = 163;

describe('buildStrip', () => {
	it('pave le pool sans trou ni décalage', () => {
		const pool = ['a', 'b', 'c'];
		const strip = buildStrip(pool, 4);
		expect(strip).toHaveLength(12);
		expect(strip.slice(0, 6)).toEqual(['a', 'b', 'c', 'a', 'b', 'c']);
	});
});

describe('itemAt / offsetFor', () => {
	it('sont réciproques au centre de chaque case', () => {
		for (let i = 0; i < 60; i++) {
			const offset = offsetFor(i + 0.5, VIEWPORT, STEP);
			expect(itemAt(offset, VIEWPORT, STEP)).toBe(i);
		}
	});

	it('découpe les cases sans trou ni chevauchement', () => {
		for (let i = 0; i < 20; i++) {
			// Le début d'une case lui appartient, sa fin appartient déjà à la suivante.
			expect(itemAt(offsetFor(i, VIEWPORT, STEP), VIEWPORT, STEP)).toBe(i);
			expect(itemAt(offsetFor(i + 1, VIEWPORT, STEP), VIEWPORT, STEP)).toBe(i + 1);
		}
	});
});

describe('planReelSpin', () => {
	it.each([1, 2, 5, 6, 19, 20, 29])('atterrit sur la case annoncée pour %i éléments', (n) => {
		// La garantie centrale : ce que la bande montre EST ce qui est annoncé.
		const rng = seededSource(`reel-${n}`);
		const strip = buildStrip(
			Array.from({ length: n }, (_, i) => i),
			tileCount(n)
		);

		for (let i = 0; i < 500; i++) {
			const spin = planReelSpin(() => rng.nextFloat(), n, VIEWPORT, STEP);
			const sousCurseur = itemAt(spin.targetOffset, VIEWPORT, STEP);

			expect(sousCurseur).toBe(spin.stripIndex);
			// L'élément réellement sous le curseur est bien le gagnant annoncé.
			expect(strip[sousCurseur]).toBe(spin.winnerIndex);
		}
	});

	it('reste dans les limites de la bande', () => {
		for (const n of [1, 3, 7, 19, 29]) {
			const longueur = n * tileCount(n);
			const rng = seededSource(`bornes-${n}`);
			for (let i = 0; i < 200; i++) {
				const spin = planReelSpin(() => rng.nextFloat(), n, VIEWPORT, STEP);
				expect(spin.stripIndex).toBeGreaterThanOrEqual(0);
				// Une répétition complète subsiste après l'arrivée : la bande ne finit
				// jamais dans le vide sous le curseur.
				expect(spin.stripIndex).toBeLessThanOrEqual(longueur - n - 1);
			}
		}
	});

	it('parcourt une distance suffisante pour que le défilement se voie', () => {
		for (const n of [1, 2, 6, 19, 29]) {
			const spin = planReelSpin(() => 0, n, VIEWPORT, STEP);
			const cases = (spin.startOffset - spin.targetOffset) / STEP;
			expect(cases).toBeGreaterThan(30);
		}
	});

	it('ne laisse jamais le curseur sur une séparation', () => {
		const n = 19;
		const rng = seededSource('marge');
		for (let i = 0; i < 3_000; i++) {
			const spin = planReelSpin(() => rng.nextFloat(), n, VIEWPORT, STEP);
			const pos = (VIEWPORT / 2 - spin.targetOffset) / STEP;
			const fraction = pos - Math.floor(pos);
			expect(fraction).toBeGreaterThan(0.05);
			expect(fraction).toBeLessThan(0.95);
		}
	});

	it('gère les positions tirées aux bornes du domaine', () => {
		for (const n of [1, 6, 29]) {
			const strip = buildStrip(
				Array.from({ length: n }, (_, i) => i),
				tileCount(n)
			);

			const bas = planReelSpin(() => 0, n, VIEWPORT, STEP);
			expect(bas.winnerIndex).toBe(0);
			expect(strip[itemAt(bas.targetOffset, VIEWPORT, STEP)]).toBe(0);

			// nextFloat() ne renvoie jamais 1, mais on vérifie la valeur juste en dessous.
			const haut = planReelSpin(() => 1 - Number.EPSILON, n, VIEWPORT, STEP);
			expect(haut.winnerIndex).toBe(n - 1);
			expect(strip[itemAt(haut.targetOffset, VIEWPORT, STEP)]).toBe(n - 1);
		}
	});

	it('conserve une répartition uniforme', () => {
		// Le recentrage anti-bordure déplace l'arrêt visuel : il ne doit pas déplacer
		// le gagnant, sinon les cases extrêmes seraient favorisées.
		const n = 19;
		const tirages = 190_000;
		const rng = seededSource('uniforme');
		const buckets = new Array(n).fill(0);
		for (let i = 0; i < tirages; i++) {
			buckets[planReelSpin(() => rng.nextFloat(), n, VIEWPORT, STEP).winnerIndex]++;
		}

		const attendu = tirages / n;
		for (const compte of buckets) {
			expect(Math.abs(compte - attendu) / attendu).toBeLessThan(0.03);
		}
	});

	it('reste cohérent quelles que soient les dimensions mesurées', () => {
		// `step` et `viewportWidth` viennent de mesures DOM : ils changent avec le zoom,
		// la police ou la taille de fenêtre.
		for (const [viewport, step] of [
			[320, 112],
			[1440.5, 176.33],
			[900, 12.75]
		]) {
			const rng = seededSource('dimensions');
			for (let i = 0; i < 200; i++) {
				const spin = planReelSpin(() => rng.nextFloat(), 19, viewport, step);
				expect(itemAt(spin.targetOffset, viewport, step)).toBe(spin.stripIndex);
			}
		}
	});

	it('rejette un pool vide', () => {
		expect(() => planReelSpin(() => 0.5, 0, VIEWPORT, STEP)).toThrow(RangeError);
	});
});
