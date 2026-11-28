import { describe, expect, it } from 'vitest';
import agentsData from './data/agents.json';
import { cryptoSource, seededSource } from './random';
import type { Agent } from './types';
import {
	binomial,
	checkFeasible,
	drawTeam,
	groupByRole,
	roleCompositions,
	rolesOf,
	sample
} from './team';

const agents = agentsData as Agent[];

/** Pool réduit et contrôlé, pour des dénombrements vérifiables à la main. */
function fakePool(counts: Record<string, number>): Agent[] {
	const pool: Agent[] = [];
	for (const [role, n] of Object.entries(counts)) {
		for (let i = 0; i < n; i++) {
			pool.push({
				uuid: `${role}-${i}`,
				name: `${role}-${i}`,
				role,
				color: '#000000',
				icon: `agents/${role}-${i}.png`
			});
		}
	}
	return pool;
}

describe('binomial', () => {
	it('donne les valeurs exactes attendues', () => {
		expect(binomial(5, 0)).toBe(1);
		expect(binomial(5, 5)).toBe(1);
		expect(binomial(7, 2)).toBe(21);
		expect(binomial(29, 5)).toBe(118755);
		expect(binomial(52, 5)).toBe(2598960);
	});

	it('renvoie 0 hors domaine', () => {
		expect(binomial(3, 4)).toBe(0);
		expect(binomial(3, -1)).toBe(0);
	});
});

describe('checkFeasible', () => {
	const pool = fakePool({ A: 3, B: 2 });

	it('accepte une configuration réalisable', () => {
		expect(checkFeasible(pool, 4, { A: 1, B: 1 })).toEqual({ ok: true });
		expect(checkFeasible(pool, 5, {})).toEqual({ ok: true });
	});

	it('refuse plus de joueurs que d’agents', () => {
		const result = checkFeasible(pool, 6, {});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.reason).toContain('5 agents');
	});

	it('refuse un minimum dépassant les agents du rôle', () => {
		const result = checkFeasible(pool, 5, { B: 3 });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.reason).toContain('3');
	});

	it('refuse des minimums qui excèdent la taille de l’équipe', () => {
		const result = checkFeasible(pool, 2, { A: 2, B: 2 });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.reason).toContain('4');
	});

	it('refuse une taille invalide', () => {
		expect(checkFeasible(pool, 0, {}).ok).toBe(false);
		expect(checkFeasible(pool, -1, {}).ok).toBe(false);
		expect(checkFeasible(pool, 2.5, {}).ok).toBe(false);
		expect(checkFeasible(agents, 11, {}).ok).toBe(false);
	});

	it('ignore les minimums nuls ou négatifs', () => {
		expect(checkFeasible(pool, 2, { A: 0, B: -3, C: 0 })).toEqual({ ok: true });
	});
});

describe('roleCompositions', () => {
	it('énumère toutes les répartitions valides', () => {
		// 2 rôles, 3 places, au moins 1 de chaque : (1,2) et (2,1).
		const result = roleCompositions(['A', 'B'], [3, 3], [1, 1], 3);
		expect(result).toEqual([
			[1, 2],
			[2, 1]
		]);
	});

	it('respecte les disponibilités', () => {
		// Le rôle B n'a qu'un agent : impossible d'en prendre deux.
		const result = roleCompositions(['A', 'B'], [3, 1], [0, 0], 3);
		expect(result).toEqual([
			[2, 1],
			[3, 0]
		]);
	});

	it('renvoie une liste vide si rien n’est réalisable', () => {
		expect(roleCompositions(['A'], [2], [0], 5)).toEqual([]);
	});

	it('couvre exactement les équipes possibles', () => {
		// La somme des poids doit égaler le nombre total d'équipes de cette taille.
		const available = [7, 8, 7, 7];
		const compositions = roleCompositions(['a', 'b', 'c', 'd'], available, [0, 0, 0, 0], 5);
		const total = compositions.reduce(
			(sum, c) => sum + c.reduce((p, k, i) => p * binomial(available[i], k), 1),
			0
		);
		expect(total).toBe(binomial(29, 5));
	});
});

describe('sample', () => {
	it('renvoie des éléments distincts', () => {
		const source = seededSource('sample');
		for (let i = 0; i < 200; i++) {
			const picked = sample([1, 2, 3, 4, 5, 6, 7], 4, source);
			expect(picked).toHaveLength(4);
			expect(new Set(picked).size).toBe(4);
		}
	});

	it('ne dépasse jamais la taille du pool', () => {
		const source = seededSource('sample');
		expect(sample([1, 2], 5, source)).toHaveLength(2);
	});

	it('place chaque élément à chaque position aussi souvent', () => {
		// L'uniformité de l'ORDRE compte autant que celle de la sélection : c'est elle
		// qui garantit qu'aucun joueur n'est favorisé lors de l'affectation.
		const source = seededSource('ordre');
		const items = [0, 1, 2, 3];
		const tirages = 60_000;
		const grid = Array.from({ length: 4 }, () => new Array(4).fill(0));

		for (let i = 0; i < tirages; i++) {
			sample(items, 4, source).forEach((value, position) => grid[position][value]++);
		}

		const attendu = tirages / 4;
		for (const row of grid) {
			for (const count of row) expect(Math.abs(count - attendu) / attendu).toBeLessThan(0.03);
		}
	});
});

describe('drawTeam — validité', () => {
	it('respecte taille, unicité et minimums sur le pool réel', () => {
		const source = seededSource('valorant');
		const minimums = { Contrôleur: 1, Initiateur: 1, Duelliste: 1, Sentinelle: 1 };

		for (let i = 0; i < 500; i++) {
			const { agents: team, composition } = drawTeam(agents, 5, minimums, source);

			expect(team).toHaveLength(5);
			expect(new Set(team.map((a) => a.uuid)).size).toBe(5);

			const byRole = groupByRole(team);
			for (const [role, min] of Object.entries(minimums)) {
				expect(byRole.get(role)?.length ?? 0).toBeGreaterThanOrEqual(min);
			}

			// La composition annoncée correspond à l'équipe réellement tirée.
			for (const role of rolesOf(agents)) {
				expect(composition[role] ?? 0).toBe(byRole.get(role)?.length ?? 0);
			}
		}
	});

	it('honore une contrainte saturante', () => {
		// 5 contrôleurs sur 5 places : le cas qui met à genoux un tirage avec rejet.
		const source = seededSource('sature');
		for (let i = 0; i < 200; i++) {
			const { agents: team } = drawTeam(agents, 5, { Contrôleur: 5 }, source);
			expect(team.every((a) => a.role === 'Contrôleur')).toBe(true);
		}
	});

	it('fonctionne sans aucune contrainte', () => {
		const source = seededSource('libre');
		const { agents: team } = drawTeam(agents, 5, {}, source);
		expect(new Set(team.map((a) => a.uuid)).size).toBe(5);
	});

	it('gère une équipe d’un seul joueur', () => {
		const source = seededSource('solo');
		expect(drawTeam(agents, 1, {}, source).agents).toHaveLength(1);
	});

	it('gère une équipe aussi grande que le pool', () => {
		const pool = fakePool({ A: 3, B: 2 });
		const source = seededSource('plein');
		const { agents: team } = drawTeam(pool, 5, { B: 2 }, source);
		expect(new Set(team.map((a) => a.uuid)).size).toBe(5);
	});

	it('refuse une configuration infaisable plutôt que de bricoler', () => {
		const source = seededSource('refus');
		expect(() => drawTeam(agents, 5, { Contrôleur: 6 }, source)).toThrow(RangeError);
		expect(() => drawTeam(agents, 3, { Contrôleur: 2, Duelliste: 2 }, source)).toThrow(RangeError);
	});
});

describe('drawTeam — uniformité', () => {
	it('tire uniformément parmi les équipes valides', () => {
		// Pool minuscule pour énumérer toutes les équipes et comparer les fréquences.
		// C'est le test qui distingue cette implémentation de l'approche naïve
		// « minimums d'abord » : celle-ci donnerait 1/2 à {A-0,A-1} contre 1/4 aux autres.
		const pool = fakePool({ A: 2, B: 1 });
		const source = seededSource('uniforme');
		const tirages = 90_000;
		const counts = new Map<string, number>();

		for (let i = 0; i < tirages; i++) {
			const { agents: team } = drawTeam(pool, 2, { A: 1 }, source);
			const key = team
				.map((a) => a.uuid)
				.sort()
				.join('+');
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}

		// Les trois équipes de 2 contiennent toutes au moins un A : toutes sont valides.
		expect([...counts.keys()].sort()).toEqual(['A-0+A-1', 'A-0+B-0', 'A-1+B-0']);
		const attendu = tirages / 3;
		for (const count of counts.values()) {
			expect(Math.abs(count - attendu) / attendu).toBeLessThan(0.03);
		}
	});

	it('reste uniforme sur un pool réaliste et contraint', () => {
		const pool = fakePool({ Ctrl: 3, Duel: 3, Init: 2 });
		const source = seededSource('realiste');
		const tirages = 120_000;
		const counts = new Map<string, number>();

		for (let i = 0; i < tirages; i++) {
			const { agents: team } = drawTeam(pool, 3, { Ctrl: 1, Init: 1 }, source);
			const key = team
				.map((a) => a.uuid)
				.sort()
				.join('+');
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}

		// Équipes de 3 avec ≥1 Ctrl et ≥1 Init : (1,1,1) → 3·3·2 = 18,
		// (2,0,1) → 3·2 = 6, (1,0,2) → 3·1 = 3, (2,1,0) et (1,2,0) exclus faute d'Init.
		expect(counts.size).toBe(18 + 6 + 3);
		const attendu = tirages / counts.size;
		for (const count of counts.values()) {
			expect(Math.abs(count - attendu) / attendu).toBeLessThan(0.12);
		}
	});

	it('donne à chaque agent la même chance, à contrainte symétrique', () => {
		// Dimensionné pour ne pas être instable : à ce nombre de tirages, l'écart-type
		// relatif attendu est de 0,7 %, donc le seuil de 4 % laisse près de 6 σ. À
		// 20 000 tirages il n'en restait que 3, et le test échouait par intermittence.
		const source = seededSource('agents');
		const tirages = 100_000;
		const counts = new Map<string, number>();

		for (let i = 0; i < tirages; i++) {
			for (const agent of drawTeam(agents, 5, {}, source).agents) {
				counts.set(agent.uuid, (counts.get(agent.uuid) ?? 0) + 1);
			}
		}

		expect(counts.size).toBe(agents.length);
		const attendu = (tirages * 5) / agents.length;
		for (const count of counts.values()) {
			expect(Math.abs(count - attendu) / attendu).toBeLessThan(0.04);
		}
	});
});

describe('drawTeam — reproductibilité', () => {
	it('rejoue la même équipe pour une même seed', () => {
		const a = drawTeam(agents, 5, { Contrôleur: 1 }, seededSource('lan-2026'));
		const b = drawTeam(agents, 5, { Contrôleur: 1 }, seededSource('lan-2026'));
		expect(a.agents.map((x) => x.uuid)).toEqual(b.agents.map((x) => x.uuid));
	});

	it('fonctionne aussi avec la source cryptographique', () => {
		const { agents: team } = drawTeam(agents, 5, { Sentinelle: 2 }, cryptoSource());
		expect(team).toHaveLength(5);
		expect(team.filter((a) => a.role === 'Sentinelle').length).toBeGreaterThanOrEqual(2);
	});
});
