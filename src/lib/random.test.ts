import { describe, expect, it } from 'vitest';
import { cryptoSource, generateSeed, seededBatch, seededSource } from './random';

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

describe('seededBatch', () => {
	it('produit la même suite que seededSource', () => {
		const attendu = Array.from({ length: 10 }, (_, i) => seededSource('batch', i).nextFloat());
		const batch = seededBatch('batch');
		const obtenu = Array.from({ length: 10 }, () => batch.source.nextFloat());
		expect(obtenu).toEqual(attendu);
	});

	it('compte les pas consommés', () => {
		const batch = seededBatch('compte');
		for (let i = 0; i < 7; i++) batch.source.nextFloat();
		expect(batch.consumed()).toBe(7);
	});

	it('permet de reprendre exactement là où le lot s’est arrêté', () => {
		// C'est la propriété qui rend `drawBatch` utilisable : sans comptage exact, le
		// tirage suivant rejouerait des valeurs déjà servies.
		const complet = seededSource('reprise');
		const attendu = Array.from({ length: 12 }, () => complet.nextFloat());

		const batch = seededBatch('reprise');
		const debut = Array.from({ length: 5 }, () => batch.source.nextFloat());
		const suite = seededSource('reprise', batch.consumed());
		const fin = Array.from({ length: 7 }, () => suite.nextFloat());

		expect([...debut, ...fin]).toEqual(attendu);
	});

	it('compte aussi les pas rejetés par nextInt', () => {
		// `nextInt` peut consommer plusieurs pas quand il rejette un tirage biaisé :
		// compter les appels de méthode, et non les pas, décalerait la séquence.
		const batch = seededBatch('rejets');
		for (let i = 0; i < 50; i++) batch.source.nextInt(7);
		expect(batch.consumed()).toBeGreaterThanOrEqual(50);

		const suite = seededSource('rejets', batch.consumed());
		const direct = seededSource('rejets');
		for (let i = 0; i < 50; i++) direct.nextInt(7);
		expect(suite.nextFloat()).toBe(direct.nextFloat());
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
