import { it } from 'vitest';
import agentsData from './data/agents.json';
import { cryptoSource } from './random';
import { drawTeam } from './team';
import type { Agent } from './types';

const agents = agentsData as Agent[];

it('apercu', () => {
	const players = ['Thomas', 'Amin', 'Lea', 'Marc', 'Sofia'];
	const cas: [string, Record<string, number>][] = [
		['1 de chaque role', { Contrôleur: 1, Initiateur: 1, Duelliste: 1, Sentinelle: 1 }],
		['2 duellistes + 1 controleur', { Duelliste: 2, Contrôleur: 1 }],
		['aucune contrainte', {}]
	];
	const lignes: string[] = [];
	for (const [titre, mins] of cas) {
		const { agents: team } = drawTeam(agents, 5, mins, cryptoSource());
		lignes.push(`[${titre}]`);
		team.forEach((a, i) => lignes.push(`   ${players[i].padEnd(7)} -> ${a.name.padEnd(10)} ${a.role}`));
	}
	process.stdout.write(`\n${lignes.join('\n')}\n`);
});
