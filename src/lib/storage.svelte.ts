import { browser } from '$app/environment';

/**
 * État réactif persisté dans localStorage.
 *
 * La garde `browser` est indispensable : sans elle le prérendu casse sur
 * `localStorage is not defined`. La lecture est défensive — un stockage corrompu ou
 * un schéma d'une version précédente ne doit jamais empêcher la page de s'afficher,
 * on retombe alors silencieusement sur la valeur initiale.
 */
export function persisted<T>(key: string, initial: T, revive?: (raw: unknown) => T | null) {
	const storageKey = `roll-it:${key}`;

	let current = $state<T>(initial);

	if (browser) {
		try {
			const raw = localStorage.getItem(storageKey);
			if (raw !== null) {
				const parsed = JSON.parse(raw) as unknown;
				const value = revive ? revive(parsed) : (parsed as T);
				if (value !== null && value !== undefined) current = value;
			}
		} catch {
			// Stockage illisible : on garde la valeur initiale.
		}
	}

	return {
		get value() {
			return current;
		},
		set value(next: T) {
			current = next;
			if (!browser) return;
			try {
				localStorage.setItem(storageKey, JSON.stringify(next));
			} catch {
				// Quota dépassé ou stockage bloqué : l'app reste utilisable sans persistance.
			}
		},
		/** À appeler après une mutation en place de la valeur (push, édition de champ…). */
		save() {
			if (!browser) return;
			try {
				localStorage.setItem(storageKey, JSON.stringify(current));
			} catch {
				// idem
			}
		}
	};
}
