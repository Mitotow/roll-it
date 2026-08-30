import { describe, expect, it } from 'vitest';
import { cryptoSource, generateSeed, seededSource } from './random';

describe('seededSource', () => {
	it('rejoue exactement la même suite pour une même seed', () => {
		const a = seededSource('roll-it');
		const b = seededSource('roll-it');
		const suiteA = Array.from({ length: 20 }, () => a.nextInt(100));
		const suiteB = Array.from({ length: 20 }, () => b.nextInt(100));
		expect(suiteA).toEqual(suiteB);
	});

	it('produit des suites différentes pour des seeds différentes', () => {
		const a = Array.from({ length: 20 }, (_, i) => seededSource('seed-a', i).nextInt(1000));
		const b = Array.from({ length: 20 }, (_, i) => seededSource('seed-b', i).nextInt(1000));
		expect(a).not.toEqual(b);
	});

	it('reprend la séquence au bon endroit via skip', () => {
		const complet = seededSource('roll-it');
		const attendu = Array.from({ length: 10 }, () => complet.nextInt(1000));

		// C'est ce qui rend `{ seed, drawCount }` suffisant à persister.
		const repris = Array.from({ length: 10 }, (_, i) => seededSource('roll-it', i).nextInt(1000));
		expect(repris).toEqual(attendu);
	});
});

describe('generateSeed', () => {
	it('génère des seeds distinctes au format lisible', () => {
		const seeds = new Set(Array.from({ length: 50 }, generateSeed));
		expect(seeds.size).toBe(50);
		for (const seed of seeds) expect(seed).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
	});
});

describe.each([
	['crypto', () => cryptoSource()],
	['seeded', () => seededSource('distribution')]
])('%s source', (_nom, make) => {
	it('nextInt reste dans [0, max)', () => {
		const rng = make();
		for (let i = 0; i < 5_000; i++) {
			const v = rng.nextInt(7);
			expect(v).toBeGreaterThanOrEqual(0);
			expect(v).toBeLessThan(7);
			expect(Number.isInteger(v)).toBe(true);
		}
	});

	it('nextInt(1) renvoie toujours 0', () => {
		const rng = make();
		for (let i = 0; i < 100; i++) expect(rng.nextInt(1)).toBe(0);
	});

	it('nextFloat reste dans [0, 1)', () => {
		const rng = make();
		for (let i = 0; i < 5_000; i++) {
			const v = rng.nextFloat();
			expect(v).toBeGreaterThanOrEqual(0);
			expect(v).toBeLessThan(1);
		}
	});

	it('répartit uniformément sur 7 valeurs', () => {
		const rng = make();
		const tirages = 140_000;
		const buckets = new Array(7).fill(0);
		for (let i = 0; i < tirages; i++) buckets[rng.nextInt(7)]++;

		const attendu = tirages / 7;
		for (const compte of buckets) {
			expect(Math.abs(compte - attendu) / attendu).toBeLessThan(0.02);
		}
	});

	it('pick renvoie une valeur cohérente avec son index', () => {
		const rng = make();
		const items = ['a', 'b', 'c', 'd'] as const;
		for (let i = 0; i < 1_000; i++) {
			const { value, index } = rng.pick(items);
			expect(items[index]).toBe(value);
		}
	});

	it('rejette les bornes invalides', () => {
		const rng = make();
		expect(() => rng.nextInt(0)).toThrow(RangeError);
		expect(() => rng.nextInt(-3)).toThrow(RangeError);
		expect(() => rng.nextInt(2.5)).toThrow(RangeError);
		expect(() => rng.pick([])).toThrow(RangeError);
	});
});
