/**
 * Tirage d'une équipe d'agents distincts sous contraintes de rôles.
 *
 * Même exigence que le reste du projet : le tirage doit être **uniforme sur les
 * équipes valides**, pas seulement « valide ».
 *
 * L'approche naïve — prendre d'abord les minimums de chaque rôle, puis compléter au
 * hasard — produit des équipes valides mais biaisées. Exemple avec 2 contrôleurs
 * (Omen, Brimstone), 1 duelliste (Jett), une équipe de 2 et « au moins 1 contrôleur » :
 * les trois équipes {Omen, Brim}, {Omen, Jett}, {Brim, Jett} sont valides, mais cette
 * méthode donne 1/2 à la première et 1/4 aux deux autres.
 *
 * On tire donc d'abord la **répartition par rôle**, pondérée par le nombre d'équipes
 * qu'elle représente, puis les agents à l'intérieur de chaque rôle. Le résultat est
 * exactement uniforme, et le temps de calcul est borné — contrairement au tirage avec
 * rejet, qui s'effondre sur une contrainte serrée comme « 5 contrôleurs » (une équipe
 * valide sur 5 700 environ).
 *
 * Aucun accès au DOM : ce module est testable tel quel.
 */

import type { RandomSource } from '$lib/random';
import type { Agent } from '$lib/types';

/** Taille maximale d'une équipe, garde-fou contre une saisie aberrante. */
export const MAX_TEAM_SIZE = 10;

/** Nombre minimal d'agents attendu par rôle. */
export type RoleMinimums = Record<string, number>;

export type Feasibility = { ok: true } | { ok: false; reason: string };

/** Rôles présents dans le pool, dans leur ordre d'apparition. */
export function rolesOf(pool: readonly Agent[]): string[] {
	const seen = new Set<string>();
	for (const agent of pool) seen.add(agent.role);
	return [...seen];
}

export function groupByRole(pool: readonly Agent[]): Map<string, Agent[]> {
	const groups = new Map<string, Agent[]>();
	for (const agent of pool) {
		const list = groups.get(agent.role);
		if (list) list.push(agent);
		else groups.set(agent.role, [agent]);
	}
	return groups;
}

/**
 * Vérifie qu'au moins une équipe valide existe.
 *
 * Les trois conditions sont nécessaires **et suffisantes** : si elles tiennent, on peut
 * toujours construire une équipe en prenant les minimums puis en complétant, car il
 * reste assez d'agents. Inutile donc de chercher plus loin avant de tirer.
 */
export function checkFeasible(
	pool: readonly Agent[],
	size: number,
	minimums: RoleMinimums
): Feasibility {
	if (!Number.isInteger(size) || size <= 0) {
		return { ok: false, reason: 'La taille de l’équipe doit être un entier positif.' };
	}
	if (size > MAX_TEAM_SIZE) {
		return { ok: false, reason: `Équipe limitée à ${MAX_TEAM_SIZE} joueurs.` };
	}
	if (size > pool.length) {
		return {
			ok: false,
			reason: `Seulement ${pool.length} agents disponibles pour ${size} joueurs.`
		};
	}

	const groups = groupByRole(pool);
	let totalMinimums = 0;

	for (const [role, min] of Object.entries(minimums)) {
		if (min <= 0) continue;
		totalMinimums += min;
		const available = groups.get(role)?.length ?? 0;
		if (min > available) {
			return {
				ok: false,
				reason: `${min} ${role.toLowerCase()}s demandés, ${available} disponible${available > 1 ? 's' : ''}.`
			};
		}
	}

	if (totalMinimums > size) {
		return {
			ok: false,
			reason: `${totalMinimums} agents imposés par les rôles, pour seulement ${size} joueurs.`
		};
	}

	return { ok: true };
}

/**
 * Coefficient binomial C(n, k).
 *
 * Calculé multiplicativement pour rester dans les entiers exacts : la valeur
 * intermédiaire est toujours un entier mathématiquement, et `Math.round` absorbe
 * l'erreur des divisions flottantes. Largement suffisant ici, le pool ne dépassant
 * pas quelques dizaines d'agents.
 */
export function binomial(n: number, k: number): number {
	if (k < 0 || k > n) return 0;
	const m = Math.min(k, n - k);
	let result = 1;
	for (let i = 0; i < m; i++) result = (result * (n - i)) / (i + 1);
	return Math.round(result);
}

/**
 * Toutes les répartitions par rôle respectant les minimums et totalisant `size`.
 * Chaque entrée donne, dans l'ordre de `roles`, le nombre d'agents de ce rôle.
 */
export function roleCompositions(
	roles: readonly string[],
	available: readonly number[],
	minimums: readonly number[],
	size: number
): number[][] {
	const out: number[][] = [];
	const current = new Array<number>(roles.length);

	// Minimums restant à couvrir à partir de chaque position, pour élaguer une branche
	// dès qu'il ne reste plus assez de places.
	const suffixMinimums = new Array<number>(roles.length + 1).fill(0);
	for (let i = roles.length - 1; i >= 0; i--) {
		suffixMinimums[i] = suffixMinimums[i + 1] + minimums[i];
	}

	function walk(index: number, remaining: number) {
		if (index === roles.length) {
			if (remaining === 0) out.push(current.slice());
			return;
		}
		if (remaining < suffixMinimums[index]) return;

		const max = Math.min(available[index], remaining);
		for (let count = minimums[index]; count <= max; count++) {
			current[index] = count;
			walk(index + 1, remaining - count);
		}
	}

	walk(0, size);
	return out;
}

/**
 * `k` éléments distincts, tirés uniformément — mélange de Fisher-Yates partiel.
 * L'ordre du résultat est lui aussi uniforme, ce dont dépend l'affectation aux joueurs.
 */
export function sample<T>(items: readonly T[], k: number, source: RandomSource): T[] {
	const pool = items.slice();
	const take = Math.min(k, pool.length);
	for (let i = 0; i < take; i++) {
		const j = i + source.nextInt(pool.length - i);
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}
	return pool.slice(0, take);
}

export interface TeamDrawResult {
	agents: Agent[];
	/** Répartition effective par rôle, pour affichage. */
	composition: Record<string, number>;
}

/**
 * Tire `size` agents distincts respectant les minimums par rôle.
 *
 * Lève si la configuration est infaisable : `checkFeasible` doit être appelé en amont,
 * ce que fait l'interface pour désactiver le bouton et expliquer pourquoi.
 */
export function drawTeam(
	pool: readonly Agent[],
	size: number,
	minimums: RoleMinimums,
	source: RandomSource
): TeamDrawResult {
	const feasible = checkFeasible(pool, size, minimums);
	if (!feasible.ok) throw new RangeError(feasible.reason);

	const groups = groupByRole(pool);
	const roles = [...groups.keys()];
	const available = roles.map((role) => groups.get(role)!.length);
	const mins = roles.map((role) => Math.max(0, minimums[role] ?? 0));

	const compositions = roleCompositions(roles, available, mins, size);

	// Chaque répartition pèse le nombre d'équipes qu'elle représente. C'est ce qui rend
	// le tirage uniforme sur les équipes, et non sur les répartitions — sans quoi une
	// répartition rare compterait autant qu'une répartition très fréquente.
	const weights = compositions.map((composition) =>
		composition.reduce((product, count, i) => product * binomial(available[i], count), 1)
	);
	const total = weights.reduce((sum, weight) => sum + weight, 0);

	let threshold = source.nextFloat() * total;
	let chosen = weights.length - 1;
	for (let i = 0; i < weights.length; i++) {
		threshold -= weights[i];
		if (threshold < 0) {
			chosen = i;
			break;
		}
		// `chosen` reste sur la dernière répartition si les arrondis flottants
		// empêchent le seuil de passer sous zéro.
	}

	const composition = compositions[chosen];
	const picked: Agent[] = [];
	const summary: Record<string, number> = {};

	for (let i = 0; i < roles.length; i++) {
		const count = composition[i];
		summary[roles[i]] = count;
		if (count > 0) picked.push(...sample(groups.get(roles[i])!, count, source));
	}

	// Mélange final indispensable : `picked` est groupé par rôle, donc sans lui le
	// premier joueur recevrait systématiquement un agent du premier rôle contraint.
	return { agents: sample(picked, picked.length, source), composition: summary };
}
