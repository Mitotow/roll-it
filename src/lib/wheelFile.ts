/**
 * Validation, import et export des roues.
 *
 * Un fichier importé est une entrée non fiable : rien de ce qu'il contient n'est
 * supposé valide. Chaque champ est donc vérifié et, quand c'est raisonnable, réparé
 * plutôt que de rejeter tout le fichier — une couleur illisible ne doit pas faire
 * perdre une liste de trente choix.
 *
 * Ces mêmes fonctions relisent le localStorage : le contenu y est tout aussi
 * susceptible d'être corrompu ou d'appartenir à un schéma antérieur.
 */

import { paletteColor } from '$lib/colors';
import type { Choice, Wheel } from '$lib/types';
import { uid } from '$lib/types';

export const EXPORT_KIND = 'roll-it/wheels';
export const EXPORT_VERSION = 1;

/** Garde-fous contre un fichier pathologique qui figerait le navigateur. */
const MAX_WHEELS = 200;
const MAX_CHOICES = 500;
const MAX_LABEL = 200;

const HEX6 = /^#[0-9a-f]{6}$/i;
const HEX3 = /^#[0-9a-f]{3}$/i;

/**
 * Normalise une couleur vers `#rrggbb`.
 *
 * Le format court est développé plutôt que rejeté ; tout le reste retombe sur la
 * palette, car `<input type="color">` n'accepte que la forme longue et afficherait
 * silencieusement du noir pour toute autre valeur.
 */
export function normalizeColor(raw: unknown, index: number): string {
	if (typeof raw === 'string') {
		const value = raw.trim();
		if (HEX6.test(value)) return value.toLowerCase();
		if (HEX3.test(value)) {
			const [, r, g, b] = value;
			return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
		}
	}
	return paletteColor(index);
}

function normalizeChoice(raw: unknown, index: number, makeId: () => string): Choice {
	const c = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
	return {
		id: typeof c.id === 'string' && c.id !== '' ? c.id : makeId(),
		label: typeof c.label === 'string' ? c.label.slice(0, MAX_LABEL) : '',
		color: normalizeColor(c.color, index),
		// Seul un booléen est un signal fiable ; tout le reste, champ absent compris,
		// donne un choix actif. C'est la direction sûre : un choix en trop se désactive
		// d'un clic, un choix disparu sans explication déroute.
		enabled: typeof c.enabled === 'boolean' ? c.enabled : true
	};
}

/** Renvoie `null` si l'objet ne ressemble pas assez à une roue pour être réparé. */
export function normalizeWheel(raw: unknown, makeId: () => string = uid): Wheel | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const w = raw as Record<string, unknown>;
	if (!Array.isArray(w.choices)) return null;

	const name = typeof w.name === 'string' && w.name.trim() !== '' ? w.name.trim() : 'Roue importée';

	return {
		id: typeof w.id === 'string' && w.id !== '' ? w.id : makeId(),
		name: name.slice(0, MAX_LABEL),
		removeWinner: w.removeWinner === true,
		choices: w.choices
			.slice(0, MAX_CHOICES)
			.map((c, i) => normalizeChoice(c, i, makeId))
	};
}

export function normalizeWheels(raw: unknown, makeId: () => string = uid): Wheel[] {
	if (!Array.isArray(raw)) return [];
	return raw
		.slice(0, MAX_WHEELS)
		.map((w) => normalizeWheel(w, makeId))
		.filter((w): w is Wheel => w !== null);
}

/** Réattribue tous les identifiants, pour qu'un import n'écrase jamais une roue existante. */
export function withFreshIds(wheels: Wheel[], makeId: () => string = uid): Wheel[] {
	return wheels.map((w) => ({
		...w,
		id: makeId(),
		choices: w.choices.map((c) => ({ ...c, id: makeId() }))
	}));
}

/* -------------------------------------------------------------------------- */
/* Export                                                                     */
/* -------------------------------------------------------------------------- */

export function serializeWheels(wheels: Wheel[]): string {
	return `${JSON.stringify(
		{
			kind: EXPORT_KIND,
			version: EXPORT_VERSION,
			exportedAt: new Date().toISOString(),
			wheels
		},
		null,
		'\t'
	)}\n`;
}

/**
 * Marques diacritiques que NFD sépare de leur lettre. Construite depuis une chaîne :
 * écrits littéralement, ces caractères combinants sont invisibles dans un éditeur.
 */
const COMBINING_MARKS = new RegExp('[\\u0300-\\u036f]', 'g');

/** Nom de fichier sûr sur tous les systèmes, dérivé du nom de la roue. */
export function exportFilename(label: string): string {
	const slug =
		label
			.normalize('NFD')
			.replace(COMBINING_MARKS, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 40) || 'roues';
	const date = new Date().toISOString().slice(0, 10);
	return `roll-it-${slug}-${date}.json`;
}

/* -------------------------------------------------------------------------- */
/* Import                                                                     */
/* -------------------------------------------------------------------------- */

/** U+FEFF, écrit par code : littéral, il serait invisible dans le source. */
const BOM = String.fromCharCode(0xfeff);

export type ParseResult = { ok: true; wheels: Wheel[] } | { ok: false; error: string };

/**
 * Lit un fichier exporté.
 *
 * Trois formes sont acceptées : l'enveloppe produite par `serializeWheels`, un tableau
 * de roues nu, ou une roue seule. Les deux dernières rendent le format utilisable à la
 * main sans connaître l'enveloppe.
 */
export function parseWheelFile(text: string, makeId: () => string = uid): ParseResult {
	let data: unknown;
	try {
		// Le BOM fait échouer `JSON.parse`, et le Bloc-notes comme PowerShell en écrivent
		// un par défaut. `Blob.text()` le retire déjà, mais on ne dépend pas de l'appelant.
		data = JSON.parse(text.startsWith(BOM) ? text.slice(BOM.length) : text);
	} catch {
		return { ok: false, error: 'Fichier illisible : ce n’est pas du JSON valide.' };
	}

	let rawWheels: unknown;
	if (Array.isArray(data)) {
		rawWheels = data;
	} else if (typeof data === 'object' && data !== null) {
		const envelope = data as Record<string, unknown>;
		if (Array.isArray(envelope.wheels)) {
			if (envelope.kind !== undefined && envelope.kind !== EXPORT_KIND) {
				return { ok: false, error: 'Ce fichier JSON ne provient pas de ROLL·IT.' };
			}
			rawWheels = envelope.wheels;
		} else if (Array.isArray(envelope.choices)) {
			// Une roue seule, sans enveloppe.
			rawWheels = [envelope];
		} else {
			return { ok: false, error: 'Aucune roue trouvée dans ce fichier.' };
		}
	} else {
		return { ok: false, error: 'Aucune roue trouvée dans ce fichier.' };
	}

	const wheels = normalizeWheels(rawWheels, makeId);
	if (wheels.length === 0) {
		return { ok: false, error: 'Aucune roue exploitable dans ce fichier.' };
	}

	return { ok: true, wheels };
}
