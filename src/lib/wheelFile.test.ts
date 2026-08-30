import { describe, expect, it } from 'vitest';
import type { Wheel } from './types';
import {
	EXPORT_KIND,
	exportFilename,
	normalizeColor,
	normalizeWheel,
	parseWheelFile,
	serializeWheels,
	withFreshIds
} from './wheelFile';

/** Générateur d'identifiants déterministe, pour des assertions stables. */
function counter() {
	let n = 0;
	return () => `id-${n++}`;
}

const wheel: Wheel = {
	id: 'w1',
	name: 'Repas du midi',
	removeWinner: true,
	choices: [
		{ id: 'c1', label: 'Pizza', color: '#ff0000', enabled: true },
		{ id: 'c2', label: 'Sushi', color: '#00ff00', enabled: false }
	]
};

describe('aller-retour export → import', () => {
	it('restitue les roues à l’identique, aux identifiants près', () => {
		const result = parseWheelFile(serializeWheels([wheel]), counter());
		expect(result.ok).toBe(true);
		if (!result.ok) return;

		expect(result.wheels).toHaveLength(1);
		expect(result.wheels[0]).toEqual(wheel);
	});

	it('conserve plusieurs roues et leur ordre', () => {
		const autre: Wheel = { ...wheel, id: 'w2', name: 'Qui paye' };
		const result = parseWheelFile(serializeWheels([wheel, autre]), counter());
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.wheels.map((w) => w.name)).toEqual(['Repas du midi', 'Qui paye']);
	});
});

describe('parseWheelFile — formes acceptées', () => {
	it('accepte un tableau de roues nu', () => {
		const result = parseWheelFile(JSON.stringify([wheel]), counter());
		expect(result.ok && result.wheels[0].name).toBe('Repas du midi');
	});

	it('accepte une roue seule, écrite à la main', () => {
		const json = JSON.stringify({ name: 'Vite fait', choices: [{ label: 'Oui' }, { label: 'Non' }] });
		const result = parseWheelFile(json, counter());
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.wheels[0].choices.map((c) => c.label)).toEqual(['Oui', 'Non']);
		// Les champs absents prennent des valeurs saines plutôt que `undefined`.
		expect(result.wheels[0].choices[0].enabled).toBe(true);
		expect(result.wheels[0].removeWinner).toBe(false);
		expect(result.wheels[0].choices[0].color).toMatch(/^#[0-9a-f]{6}$/);
	});
});

describe('parseWheelFile — encodage', () => {
	it('accepte un fichier écrit avec un BOM', () => {
		// Le Bloc-notes et PowerShell écrivent de l'UTF-8 avec BOM par défaut ; sans
		// retrait explicite, `JSON.parse` échoue sur le tout premier caractère.
		const bom = String.fromCharCode(0xfeff);
		const result = parseWheelFile(bom + serializeWheels([wheel]), counter());
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.wheels[0].name).toBe('Repas du midi');
	});
});

describe('parseWheelFile — entrées invalides', () => {
	it.each([
		['du texte qui n’est pas du JSON', 'pas du tout du json {'],
		['un JSON scalaire', '42'],
		['un objet sans roues', '{"foo":1}'],
		['une enveloppe vide', JSON.stringify({ kind: EXPORT_KIND, wheels: [] })],
		['des roues toutes inexploitables', JSON.stringify([1, 'x', null, { name: 'sans choix' }])]
	])('rejette %s sans lever d’exception', (_cas, texte) => {
		const result = parseWheelFile(texte, counter());
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error).toBeTruthy();
	});

	it('refuse un JSON étranger à l’application', () => {
		const json = JSON.stringify({ kind: 'autre-app/export', wheels: [wheel] });
		const result = parseWheelFile(json, counter());
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('ROLL·IT');
	});

	it('ne laisse pas passer de champ hostile ou aberrant', () => {
		const json = JSON.stringify([
			{
				id: 42,
				name: '   ',
				removeWinner: 'oui',
				choices: [
					{ label: 12, color: 'javascript:alert(1)', enabled: 'non' },
					{ label: 'ok', color: '#GGGGGG' }
				]
			}
		]);
		const result = parseWheelFile(json, counter());
		expect(result.ok).toBe(true);
		if (!result.ok) return;

		const w = result.wheels[0];
		expect(typeof w.id).toBe('string');
		expect(w.name).toBe('Roue importée');
		// `'oui'` n'est pas `true` : seul le booléen exact active l'option.
		expect(w.removeWinner).toBe(false);
		expect(w.choices[0].label).toBe('');
		// Toute couleur non hexadécimale retombe sur la palette : `<input type="color">`
		// afficherait sinon du noir sans prévenir.
		expect(w.choices[0].color).toMatch(/^#[0-9a-f]{6}$/);
		expect(w.choices[1].color).toMatch(/^#[0-9a-f]{6}$/);
		// `'non'` n'est pas un booléen, donc pas un signal fiable : le choix reste actif
		// plutôt que de disparaître silencieusement de la roue.
		expect(w.choices[0].enabled).toBe(true);
	});

	it('honore `enabled` quand c’est un vrai booléen', () => {
		const json = JSON.stringify([
			{ name: 'x', choices: [{ label: 'a', enabled: false }, { label: 'b', enabled: true }] }
		]);
		const result = parseWheelFile(json, counter());
		expect(result.ok && result.wheels[0].choices.map((c) => c.enabled)).toEqual([false, true]);
	});

	it('borne un fichier démesuré', () => {
		const enorme = {
			name: 'trop',
			choices: Array.from({ length: 5_000 }, (_, i) => ({ label: `c${i}` }))
		};
		const result = parseWheelFile(JSON.stringify([enorme]), counter());
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.wheels[0].choices.length).toBeLessThanOrEqual(500);
	});

	it('tronque un libellé interminable', () => {
		const json = JSON.stringify([{ name: 'x', choices: [{ label: 'a'.repeat(10_000) }] }]);
		const result = parseWheelFile(json, counter());
		expect(result.ok && result.wheels[0].choices[0].label.length).toBeLessThanOrEqual(200);
	});
});

describe('normalizeColor', () => {
	it('développe la forme courte et normalise la casse', () => {
		expect(normalizeColor('#ABC', 0)).toBe('#aabbcc');
		expect(normalizeColor('  #FF4655  ', 0)).toBe('#ff4655');
	});

	it('retombe sur la palette pour tout le reste', () => {
		for (const invalide of ['red', '#12345', 'rgb(1,2,3)', '', null, 42, undefined]) {
			expect(normalizeColor(invalide, 3)).toMatch(/^#[0-9a-f]{6}$/);
		}
	});
});

describe('withFreshIds', () => {
	it('réattribue tous les identifiants', () => {
		// Sans cela, réimporter un fichier écraserait la roue déjà présente.
		const [copie] = withFreshIds([wheel], counter());
		expect(copie.id).not.toBe(wheel.id);
		expect(copie.choices.map((c) => c.id)).not.toEqual(wheel.choices.map((c) => c.id));
		expect(new Set(copie.choices.map((c) => c.id)).size).toBe(2);
		// Le contenu, lui, est intact.
		expect(copie.choices.map((c) => c.label)).toEqual(['Pizza', 'Sushi']);
	});
});

describe('normalizeWheel', () => {
	it('rejette ce qui n’est pas réparable', () => {
		for (const raw of [null, 42, 'x', {}, { name: 'sans choix' }]) {
			expect(normalizeWheel(raw, counter())).toBeNull();
		}
	});
});

describe('exportFilename', () => {
	it('produit un nom de fichier sûr', () => {
		expect(exportFilename('Repas du midi')).toMatch(/^roll-it-repas-du-midi-\d{4}-\d{2}-\d{2}\.json$/);
		// Accents retirés, séparateurs de chemin neutralisés.
		expect(exportFilename('Où va-t-on ? / C:\\test')).toMatch(/^roll-it-ou-va-t-on-c-test-/);
		expect(exportFilename('  ')).toMatch(/^roll-it-roues-/);
		expect(exportFilename('🎡🎡')).toMatch(/^roll-it-roues-/);
	});
});
