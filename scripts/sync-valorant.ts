/**
 * Synchronise les données d'armes Valorant depuis valorant-api.com.
 *
 * Lancer avec `npm run sync:valorant`. Écrit `src/lib/data/weapons.json` et les
 * icônes dans `static/weapons/`. Ces fichiers sont versionnés : le site fonctionne
 * ensuite entièrement hors-ligne, et le script n'est relancé que pour suivre les
 * mises à jour du jeu.
 */

import { mkdir, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEAPONS_API = 'https://valorant-api.com/v1/weapons?language=fr-FR';
const AGENTS_API = 'https://valorant-api.com/v1/agents?language=fr-FR&isPlayableCharacter=true';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICON_DIR = join(ROOT, 'static', 'weapons');
const AGENT_DIR = join(ROOT, 'static', 'agents');
const DATA_DIR = join(ROOT, 'src', 'lib', 'data');
const DATA_FILE = join(DATA_DIR, 'weapons.json');
const AGENTS_FILE = join(DATA_DIR, 'agents.json');

const CATEGORIES = {
	'EEquippableCategory::Sidearm': 'Sidearm',
	'EEquippableCategory::SMG': 'SMG',
	'EEquippableCategory::Shotgun': 'Shotgun',
	'EEquippableCategory::Rifle': 'Rifle',
	'EEquippableCategory::Sniper': 'Sniper',
	'EEquippableCategory::Heavy': 'Heavy',
	'EEquippableCategory::Melee': 'Melee'
} as const;

type ApiCategory = keyof typeof CATEGORIES;
type Category = (typeof CATEGORIES)[ApiCategory];

const CATEGORY_LABELS: Record<Category, string> = {
	Sidearm: 'Pistolets',
	SMG: 'Mitraillettes',
	Shotgun: 'Fusils à pompe',
	Rifle: 'Fusils',
	Sniper: 'Fusils de précision',
	Heavy: 'Armes lourdes',
	Melee: 'Corps à corps'
};

const CATEGORY_ORDER: Category[] = [
	'Sidearm',
	'SMG',
	'Shotgun',
	'Rifle',
	'Sniper',
	'Heavy',
	'Melee'
];

interface ApiWeapon {
	uuid: string;
	displayName: string;
	category: string;
	displayIcon: string | null;
	shopData: { cost?: number } | null;
}

interface Weapon {
	uuid: string;
	name: string;
	category: Category;
	categoryLabel: string;
	cost: number | null;
	icon: string;
}

interface ApiAgent {
	uuid: string;
	displayName: string;
	displayIcon: string | null;
	role: { displayName: string } | null;
	backgroundGradientColors: string[] | null;
}

interface Agent {
	uuid: string;
	name: string;
	role: string;
	/** Couleur dominante de l'agent, réutilisée pour l'accent du résultat. */
	color: string;
	icon: string;
}

async function fetchWeapons(): Promise<Weapon[]> {
	const response = await fetch(WEAPONS_API);
	if (!response.ok) throw new Error(`API ${response.status} ${response.statusText}`);

	const body = (await response.json()) as { status: number; data: ApiWeapon[] };
	if (body.status !== 200 || !Array.isArray(body.data)) {
		throw new Error(`Réponse inattendue de l'API (status ${body.status})`);
	}

	// La réponse brute pèse plusieurs Mo (tous les skins de chaque arme) : on ne
	// conserve que les quelques champs dont le site a besoin.
	const weapons = body.data
		.filter((w): w is ApiWeapon & { displayIcon: string } => {
			if (!(w.category in CATEGORIES)) {
				console.warn(`  ! catégorie inconnue ignorée : ${w.displayName} (${w.category})`);
				return false;
			}
			if (!w.displayIcon) {
				console.warn(`  ! sans icône, ignorée : ${w.displayName}`);
				return false;
			}
			return true;
		})
		.map((w) => {
			const category = CATEGORIES[w.category as ApiCategory];
			return {
				uuid: w.uuid,
				name: w.displayName,
				category,
				categoryLabel: CATEGORY_LABELS[category],
				cost: typeof w.shopData?.cost === 'number' ? w.shopData.cost : null,
				icon: `weapons/${w.uuid}.png`
			} satisfies Weapon;
		});

	weapons.sort((a, b) => {
		const byCategory = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
		return byCategory !== 0 ? byCategory : (a.cost ?? 0) - (b.cost ?? 0);
	});

	return weapons;
}

async function fetchAgents(): Promise<Agent[]> {
	const response = await fetch(AGENTS_API);
	if (!response.ok) throw new Error(`API agents ${response.status} ${response.statusText}`);

	const body = (await response.json()) as { status: number; data: ApiAgent[] };
	if (body.status !== 200 || !Array.isArray(body.data)) {
		throw new Error(`Réponse inattendue de l'API agents (status ${body.status})`);
	}

	const agents = body.data
		.filter((a): a is ApiAgent & { displayIcon: string } => {
			if (!a.displayIcon) {
				console.warn(`  ! agent sans icône, ignoré : ${a.displayName}`);
				return false;
			}
			return true;
		})
		.map((a) => ({
			uuid: a.uuid,
			name: a.displayName,
			role: a.role?.displayName ?? 'Inconnu',
			// Les couleurs de l'API sont en RRGGBBAA : on retire le canal alpha.
			color: `#${(a.backgroundGradientColors?.[0] ?? 'ff4655ff').slice(0, 6)}`,
			icon: `agents/${a.uuid}.png`
		}));

	agents.sort((a, b) => a.role.localeCompare(b.role, 'fr') || a.name.localeCompare(b.name, 'fr'));
	return agents;
}

/** Écriture atomique : un échec en cours de route ne laisse pas un fichier tronqué. */
async function writeAtomic(path: string, data: Uint8Array | string): Promise<void> {
	const tmp = `${path}.tmp`;
	await writeFile(tmp, data);
	await rename(tmp, path);
}

async function downloadIcon(kind: 'weapons' | 'agents', uuid: string, name: string): Promise<void> {
	const url = `https://media.valorant-api.com/${kind}/${uuid}/displayicon.png`;
	const response = await fetch(url);
	if (!response.ok) throw new Error(`icône ${name} : ${response.status}`);
	const bytes = new Uint8Array(await response.arrayBuffer());
	const dir = kind === 'weapons' ? ICON_DIR : AGENT_DIR;
	await writeAtomic(join(dir, `${uuid}.png`), bytes);
}

/** Supprime les icônes d'entités retirées du jeu depuis la dernière synchro. */
async function pruneIcons(dir: string, keep: Set<string>): Promise<void> {
	for (const file of await readdir(dir)) {
		if (file.endsWith('.png') && !keep.has(file)) {
			await unlink(join(dir, file));
			console.log(`  - icône obsolète supprimée : ${file}`);
		}
	}
}

async function main(): Promise<void> {
	console.log('Récupération depuis valorant-api.com…');
	// Tout est téléchargé avant la moindre écriture définitive : si l'API est
	// indisponible, les fichiers existants restent intacts.
	const [weapons, agents] = await Promise.all([fetchWeapons(), fetchAgents()]);
	console.log(`  ${weapons.length} armes, ${agents.length} agents retenus`);

	await mkdir(ICON_DIR, { recursive: true });
	await mkdir(AGENT_DIR, { recursive: true });
	await mkdir(DATA_DIR, { recursive: true });

	console.log('Téléchargement des icônes…');
	await Promise.all([
		...weapons.map((w) => downloadIcon('weapons', w.uuid, w.name)),
		...agents.map((a) => downloadIcon('agents', a.uuid, a.name))
	]);

	await pruneIcons(ICON_DIR, new Set(weapons.map((w) => `${w.uuid}.png`)));
	await pruneIcons(AGENT_DIR, new Set(agents.map((a) => `${a.uuid}.png`)));

	await writeAtomic(DATA_FILE, `${JSON.stringify(weapons, null, '\t')}\n`);
	await writeAtomic(AGENTS_FILE, `${JSON.stringify(agents, null, '\t')}\n`);

	console.log('\nRécapitulatif :');
	const parCategorie = new Map<string, number>();
	for (const w of weapons) parCategorie.set(w.category, (parCategorie.get(w.category) ?? 0) + 1);
	for (const [cat, n] of parCategorie) console.log(`  ${CATEGORY_LABELS[cat as Category]} : ${n}`);

	const parRole = new Map<string, number>();
	for (const a of agents) parRole.set(a.role, (parRole.get(a.role) ?? 0) + 1);
	for (const [role, n] of parRole) console.log(`  ${role} : ${n}`);

	console.log(`\nÉcrit ${DATA_FILE}`);
	console.log(`Écrit ${AGENTS_FILE}`);
}

main().catch((error: unknown) => {
	console.error('\nÉchec de la synchronisation :', error instanceof Error ? error.message : error);
	console.error('Les fichiers existants n’ont pas été modifiés.');
	process.exitCode = 1;
});
