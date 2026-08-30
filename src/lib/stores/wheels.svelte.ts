import { paletteColor, randomPaletteOffset } from '$lib/colors';
import { persisted } from '$lib/storage.svelte';
import type { Choice, Draw, Wheel } from '$lib/types';
import { uid } from '$lib/types';
import { normalizeWheels, withFreshIds } from '$lib/wheelFile';

const MAX_HISTORY = 50;

/**
 * Roue par défaut à identifiants fixes : des `crypto.randomUUID()` évalués au
 * chargement du module différeraient entre le prérendu et l'hydratation.
 */
function defaultWheel(): Wheel {
	const labels = ['Pizza', 'Burger', 'Sushi', 'Tacos', 'Salade'];
	return {
		id: 'wheel-default',
		name: 'Ma première roue',
		removeWinner: false,
		choices: labels.map((label, i) => ({
			id: `choice-default-${i}`,
			label,
			color: paletteColor(i),
			enabled: true
		}))
	};
}

// Le localStorage est relu avec la validation qui sert aussi à l'import de fichier :
// dans les deux cas le contenu peut être corrompu ou issu d'un schéma antérieur.
const wheels = persisted<Wheel[]>('wheels', [defaultWheel()], (raw) => {
	const valid = normalizeWheels(raw);
	return valid.length > 0 ? valid : null;
});

const activeId = persisted<string>('active-wheel', 'wheel-default', (raw) =>
	typeof raw === 'string' ? raw : null
);

const history = persisted<Draw[]>('history', [], (raw) =>
	Array.isArray(raw) ? (raw.filter((d) => typeof d?.label === 'string') as Draw[]) : null
);

export const wheelStore = {
	get all() {
		return wheels.value;
	},

	get active(): Wheel {
		// L'identifiant actif peut pointer sur une roue supprimée dans un autre onglet.
		return wheels.value.find((w) => w.id === activeId.value) ?? wheels.value[0];
	},

	get activeId() {
		return this.active.id;
	},

	select(id: string) {
		if (wheels.value.some((w) => w.id === id)) activeId.value = id;
	},

	save() {
		wheels.save();
	},

	create(name = 'Nouvelle roue') {
		const wheel: Wheel = {
			id: uid(),
			name,
			removeWinner: false,
			choices: ['Choix 1', 'Choix 2', 'Choix 3'].map((label, i) => ({
				id: uid(),
				label,
				color: paletteColor(i),
				enabled: true
			}))
		};
		wheels.value = [...wheels.value, wheel];
		activeId.value = wheel.id;
	},

	duplicate(id: string) {
		const source = wheels.value.find((w) => w.id === id);
		if (!source) return;
		const copy: Wheel = {
			...source,
			id: uid(),
			name: `${source.name} (copie)`,
			choices: source.choices.map((c) => ({ ...c, id: uid() }))
		};
		wheels.value = [...wheels.value, copy];
		activeId.value = copy.id;
	},

	remove(id: string) {
		// On ne descend jamais sous une roue : l'éditeur n'aurait plus rien à afficher.
		if (wheels.value.length <= 1) return;
		wheels.value = wheels.value.filter((w) => w.id !== id);
		if (activeId.value === id) activeId.value = wheels.value[0].id;
	},

	/**
	 * Ajoute des roues importées à la suite des existantes.
	 *
	 * Les identifiants sont systématiquement réattribués : réimporter un fichier ne doit
	 * jamais écraser une roue déjà présente, même si elle en provient. Renvoie le nombre
	 * de roues ajoutées.
	 */
	importWheels(imported: Wheel[]): number {
		if (imported.length === 0) return 0;
		const fresh = withFreshIds(imported);
		wheels.value = [...wheels.value, ...fresh];
		activeId.value = fresh[0].id;
		return fresh.length;
	},

	rename(id: string, name: string) {
		const wheel = wheels.value.find((w) => w.id === id);
		if (!wheel) return;
		wheel.name = name;
		wheels.save();
	},

	addChoice(label = '') {
		const wheel = this.active;
		wheel.choices.push({
			id: uid(),
			label,
			color: paletteColor(wheel.choices.length),
			enabled: true
		});
		wheels.save();
	},

	/** Ajout en masse : une ligne non vide = un choix. */
	addChoices(text: string) {
		const wheel = this.active;
		const labels = text
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);
		for (const label of labels) {
			wheel.choices.push({
				id: uid(),
				label,
				color: paletteColor(wheel.choices.length),
				enabled: true
			});
		}
		wheels.save();
	},

	removeChoice(id: string) {
		const wheel = this.active;
		wheel.choices = wheel.choices.filter((c) => c.id !== id);
		wheels.save();
	},

	moveChoice(id: string, direction: -1 | 1) {
		const choices = this.active.choices;
		const i = choices.findIndex((c) => c.id === id);
		const j = i + direction;
		if (i < 0 || j < 0 || j >= choices.length) return;
		[choices[i], choices[j]] = [choices[j], choices[i]];
		wheels.save();
	},

	updateChoice(id: string, patch: Partial<Omit<Choice, 'id'>>) {
		const choice = this.active.choices.find((c) => c.id === id);
		if (!choice) return;
		Object.assign(choice, patch);
		wheels.save();
	},

	shuffleColors(random?: () => number) {
		const offset = randomPaletteOffset(random);
		this.active.choices.forEach((c, i) => {
			c.color = paletteColor(i, offset);
		});
		wheels.save();
	},

	resetColors() {
		this.active.choices.forEach((c, i) => {
			c.color = paletteColor(i);
		});
		wheels.save();
	},

	setRemoveWinner(value: boolean) {
		this.active.removeWinner = value;
		wheels.save();
	},

	/* ---------------------------------------------------------------------- */

	get history() {
		return history.value;
	},

	record(entry: Omit<Draw, 'id' | 'at'>) {
		history.value = [{ ...entry, id: uid(), at: Date.now() }, ...history.value].slice(
			0,
			MAX_HISTORY
		);
	},

	clearHistory() {
		history.value = [];
	}
};
