export interface Choice {
	id: string;
	label: string;
	color: string;
	enabled: boolean;
}

export interface Wheel {
	id: string;
	name: string;
	choices: Choice[];
	/** Désactive le gagnant après révélation, pour un tirage sans remise. */
	removeWinner: boolean;
}

export type DrawSource = 'wheel' | 'weapon' | 'agent' | 'team';

export interface Draw {
	id: string;
	source: DrawSource;
	label: string;
	/** Horodatage epoch ms. */
	at: number;
	/** Seed active au moment du tirage, `null` en mode CSPRNG. */
	seed: string | null;
	/** Rang du tirage dans la séquence de la seed, `null` en mode CSPRNG. */
	drawIndex: number | null;
}

/** Contrat minimal attendu par la bande défilante, satisfait par les armes et les agents. */
export interface ReelItem {
	uuid: string;
	name: string;
	icon: string;
}

export type WeaponCategory = 'Sidearm' | 'SMG' | 'Shotgun' | 'Rifle' | 'Sniper' | 'Heavy' | 'Melee';

export interface Weapon extends ReelItem {
	category: WeaponCategory;
	categoryLabel: string;
	cost: number | null;
}

export interface Agent extends ReelItem {
	role: string;
	color: string;
}

/** Un joueur et l'agent qui lui a été attribué. */
export interface TeamSlot {
	player: string;
	agent: Agent;
}

export function uid(): string {
	return crypto.randomUUID();
}
