import { describe, expect, it } from 'vitest';
import { seededSource } from './random';
import { normalizeDeg, planSpin, sectorAt } from './wheel';

describe('sectorAt', () => {
	it('place le secteur 0 sous le pointeur à rotation nulle', () => {
		for (const n of [1, 2, 3, 7, 12]) expect(sectorAt(0, n)).toBe(0);
	});

	it.each([1, 2, 3, 5, 7, 12, 36])('atteint chaque secteur pour n = %i', (n) => {
		const theta = 360 / n;
		for (let i = 0; i < n; i++) {
			// L'angle sous le pointeur vaut -rotation : viser le centre du secteur i.
			const rotation = -(i * theta + theta / 2);
			expect(sectorAt(rotation, n)).toBe(i);
		}
	});

	it('résout les bordures sans trou ni chevauchement', () => {
		const n = 8;
		const theta = 360 / n;
		for (let i = 0; i < n; i++) {
			// Le début du secteur lui appartient (intervalle semi-ouvert)…
			expect(sectorAt(-(i * theta), n)).toBe(i);
			// …et la fin appartient déjà au suivant.
			expect(sectorAt(-((i + 1) * theta), n)).toBe((i + 1) % n);
		}
	});

	it('est insensible à l’accumulation des tours', () => {
		const n = 7;
		for (const base of [12.5, 180, 359.9, 44]) {
			const attendu = sectorAt(base, n);
			for (const tours of [1, 5, 42, -3, -17]) {
				expect(sectorAt(base + tours * 360, n)).toBe(attendu);
			}
		}
	});

	it('rejette un nombre de secteurs invalide', () => {
		expect(() => sectorAt(0, 0)).toThrow(RangeError);
		expect(() => sectorAt(0, -2)).toThrow(RangeError);
		expect(() => sectorAt(0, 3.5)).toThrow(RangeError);
	});
});

describe('planSpin', () => {
	it('atterrit toujours sur le secteur annoncé', () => {
		// La garantie centrale : ce que la roue montre EST ce que l'app annonce.
		for (const n of [1, 2, 3, 5, 7, 12, 24]) {
			const rng = seededSource(`spin-${n}`);
			let rotation = 0;
			for (let i = 0; i < 500; i++) {
				const spin = planSpin(() => rng.nextFloat(), n, rotation, () => rng.nextFloat());
				expect(sectorAt(spin.targetRotation, n)).toBe(spin.winnerIndex);
				rotation = spin.targetRotation;
			}
		}
	});

	it('reste cohérent aux angles tirés pile sur une bordure', () => {
		const n = 8;
		for (let i = 0; i < n; i++) {
			// Angle exactement sur la séparation entre le secteur i-1 et le secteur i.
			const spin = planSpin(() => i / n, n, 0, () => 0);
			expect(spin.winnerIndex).toBe(i);
			expect(sectorAt(spin.targetRotation, n)).toBe(i);
		}
	});

	it('gère un angle tiré au maximum du domaine', () => {
		const n = 5;
		// nextFloat() ne renvoie jamais 1, mais on vérifie la valeur juste en dessous.
		const spin = planSpin(() => 1 - Number.EPSILON, n, 0, () => 0);
		expect(spin.winnerIndex).toBe(n - 1);
		expect(sectorAt(spin.targetRotation, n)).toBe(n - 1);
	});

	it('avance toujours vers l’avant, sans marche arrière', () => {
		const rng = seededSource('forward');
		let rotation = 0;
		for (let i = 0; i < 200; i++) {
			const spin = planSpin(() => rng.nextFloat(), 6, rotation, () => rng.nextFloat());
			// Au moins MIN_TURNS tours complets à chaque lancer.
			expect(spin.targetRotation).toBeGreaterThanOrEqual(rotation + 5 * 360);
			rotation = spin.targetRotation;
		}
	});

	it('ne laisse jamais le pointeur sur une séparation', () => {
		const n = 10;
		const theta = 360 / n;
		const rng = seededSource('margin');
		let rotation = 0;
		for (let i = 0; i < 2_000; i++) {
			const spin = planSpin(() => rng.nextFloat(), n, rotation, () => rng.nextFloat());
			const dansLeSecteur = normalizeDeg(-spin.targetRotation) - spin.winnerIndex * theta;
			expect(dansLeSecteur).toBeGreaterThan(0.5);
			expect(dansLeSecteur).toBeLessThan(theta - 0.5);
			rotation = spin.targetRotation;
		}
	});

	it('conserve une répartition uniforme entre secteurs', () => {
		// Le recentrage anti-bordure déplace l'arrêt visuel : il ne doit pas
		// déplacer le gagnant, sinon les secteurs extrêmes seraient favorisés.
		const n = 7;
		const tirages = 140_000;
		const rng = seededSource('uniforme');
		const buckets = new Array(n).fill(0);
		let rotation = 0;
		for (let i = 0; i < tirages; i++) {
			const spin = planSpin(() => rng.nextFloat(), n, rotation, () => 0);
			buckets[spin.winnerIndex]++;
			rotation = spin.targetRotation;
		}

		const attendu = tirages / n;
		for (const compte of buckets) {
			expect(Math.abs(compte - attendu) / attendu).toBeLessThan(0.02);
		}
	});

	it('rend le nombre de tours purement cosmétique', () => {
		const n = 9;
		// Même angle tiré, emballages différents : même gagnant, même secteur d'arrivée.
		for (const cosmetic of [0, 0.3, 0.99]) {
			const spin = planSpin(() => 0.42, n, 137.5, () => cosmetic);
			expect(spin.winnerIndex).toBe(3);
			expect(sectorAt(spin.targetRotation, n)).toBe(3);
		}
	});
});
