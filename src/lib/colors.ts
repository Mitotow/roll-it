/** Palette et lisibilité des libellés. */

/**
 * Angle d'or : deux teintes consécutives sont toujours nettement séparées, quel que
 * soit le nombre de choix. Un tirage aléatoire pur produirait régulièrement deux
 * teintes voisines côte à côte sur la roue.
 */
const GOLDEN_ANGLE = 137.508;

function hslToHex(h: number, s: number, l: number): string {
	const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
	const f = (n: number) => {
		const k = (n + h / 30) % 12;
		const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(255 * v)
			.toString(16)
			.padStart(2, '0');
	};
	return `#${f(0)}${f(8)}${f(4)}`;
}

/** Couleur du i-ème choix, `offset` permettant de décaler toute la palette. */
export function paletteColor(i: number, offset = 0): string {
	const hue = (offset + i * GOLDEN_ANGLE) % 360;
	// Saturation et luminosité alternées : évite l'effet « à-plat » sur les grandes roues.
	const s = i % 2 === 0 ? 68 : 58;
	const l = i % 3 === 0 ? 56 : i % 3 === 1 ? 48 : 62;
	return hslToHex(hue, s, l);
}

export function autoPalette(n: number, offset = 0): string[] {
	return Array.from({ length: n }, (_, i) => paletteColor(i, offset));
}

/** Décalage de teinte aléatoire, pour le bouton « couleurs aléatoires ». */
export function randomPaletteOffset(random: () => number = Math.random): number {
	return random() * 360;
}

function parseHex(hex: string): [number, number, number] {
	const clean = hex.replace('#', '').trim();
	const full =
		clean.length === 3
			? clean
					.split('')
					.map((c) => c + c)
					.join('')
			: clean;
	const n = Number.parseInt(full, 16);
	return Number.isNaN(n) || full.length !== 6
		? [0, 0, 0]
		: [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Noir ou blanc selon la luminance relative WCAG du fond, pour que les libellés
 * restent lisibles sur n'importe quelle couleur choisie par l'utilisateur.
 */
export function readableTextOn(background: string): '#000000' | '#ffffff' {
	const channel = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	const [r, g, b] = parseHex(background);
	const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
	// Seuil du point d'égalité de contraste entre noir et blanc.
	return luminance > 0.179 ? '#000000' : '#ffffff';
}
