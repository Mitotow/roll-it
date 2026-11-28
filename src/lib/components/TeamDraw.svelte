<script lang="ts">
	import { base } from '$app/paths';
	import { celebrate } from '$lib/confetti';
	import { persisted } from '$lib/storage.svelte';
	import { rng } from '$lib/stores/rng.svelte';
	import { checkFeasible, drawTeam, MAX_TEAM_SIZE, rolesOf } from '$lib/team';
	import type { Agent, TeamSlot } from '$lib/types';
	import { onDestroy, untrack } from 'svelte';

	interface Props {
		agents: Agent[];
		onresult: (slots: TeamSlot[], meta: { seed: string | null; drawIndex: number | null }) => void;
		/** Vrai pendant la révélation, exposé pour que la page bloque ses onglets. */
		drawing?: boolean;
	}

	let { agents, onresult, drawing = $bindable(false) }: Props = $props();

	const STAGGER_MS = 260;
	const SCRAMBLE_MS = 900;
	const FRAME_MS = 70;

	// `untrack` explicite la capture de la valeur initiale : le pool d'agents vient d'un
	// import statique et ne change jamais, mais les réglages persistés ci-dessous sont
	// construits une seule fois, sur les rôles connus à cet instant.
	const roles = rolesOf(untrack(() => agents));

	const players = persisted<string[]>(
		'team-players',
		['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4', 'Joueur 5'],
		(raw) =>
			Array.isArray(raw) && raw.length > 0 && raw.every((p) => typeof p === 'string')
				? raw.slice(0, MAX_TEAM_SIZE)
				: null
	);

	const minimums = persisted<Record<string, number>>(
		'team-minimums',
		Object.fromEntries(roles.map((role) => [role, 1])),
		(raw) => {
			if (typeof raw !== 'object' || raw === null) return null;
			const source = raw as Record<string, unknown>;
			// Reconstruit sur les rôles réellement présents : une resynchronisation du
			// jeu pourrait en ajouter ou en retirer depuis la dernière visite.
			return Object.fromEntries(
				roles.map((role) => [
					role,
					typeof source[role] === 'number' && source[role] >= 0
						? Math.min(Math.floor(source[role] as number), MAX_TEAM_SIZE)
						: 0
				])
			);
		}
	);

	let result = $state<TeamSlot[] | null>(null);
	let locked = $state(0);
	let scramble = $state<Agent[]>([]);
	/** Tirage décidé mais pas encore enregistré, le temps de la révélation. */
	let pending: { slots: TeamSlot[]; seed: string | null; drawIndex: number | null } | null = null;

	let timers: ReturnType<typeof setTimeout>[] = [];
	let frames: ReturnType<typeof setInterval>[] = [];

	let totalMinimums = $derived(
		roles.reduce((sum, role) => sum + (minimums.value[role] ?? 0), 0)
	);
	let feasibility = $derived(checkFeasible(agents, players.value.length, minimums.value));

	function clearTimers() {
		timers.forEach(clearTimeout);
		frames.forEach(clearInterval);
		timers = [];
		frames = [];
	}

	// Quitter la page pendant la révélation ne doit pas perdre le tirage : en mode seed le
	// compteur a déjà avancé, et un tirage absent de l'historique deviendrait invérifiable.
	onDestroy(() => {
		clearTimers();
		if (pending) {
			onresult(pending.slots, { seed: pending.seed, drawIndex: pending.drawIndex });
			pending = null;
		}
	});

	function reducedMotion(): boolean {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function setPlayer(index: number, name: string) {
		const next = [...players.value];
		next[index] = name;
		players.value = next;
	}

	function addPlayer() {
		if (players.value.length >= MAX_TEAM_SIZE) return;
		players.value = [...players.value, `Joueur ${players.value.length + 1}`];
	}

	function removePlayer(index: number) {
		if (players.value.length <= 1) return;
		players.value = players.value.filter((_, i) => i !== index);
		result = null;
	}

	function setMinimum(role: string, value: number) {
		minimums.value = { ...minimums.value, [role]: Math.max(0, Math.min(MAX_TEAM_SIZE, value)) };
	}

	function launch() {
		if (drawing || !feasibility.ok) return;
		clearTimers();

		// L'équipe entière est décidée ICI, à partir des valeurs tirées. L'animation qui
		// suit ne fait que la révéler — elle ne choisit rien, comme la roue et la bande.
		const draw = rng.drawBatch((source) =>
			drawTeam(agents, players.value.length, minimums.value, source)
		);

		const slots = players.value.map((player, i) => ({
			player: player.trim() === '' ? `Joueur ${i + 1}` : player,
			agent: draw.value.agents[i]
		}));

		drawing = true;
		pending = { slots, seed: draw.seed, drawIndex: draw.drawIndex };
		result = slots;
		locked = 0;
		scramble = slots.map(() => agents[Math.floor(Math.random() * agents.length)]);

		if (reducedMotion()) {
			finish(slots, draw);
			return;
		}

		// Défilement cosmétique : `Math.random` et non le tirage seedé, pour qu'un même
		// rang de séquence redonne toujours la même équipe.
		slots.forEach((_, i) => {
			const frame = setInterval(() => {
				scramble[i] = agents[Math.floor(Math.random() * agents.length)];
			}, FRAME_MS);
			frames.push(frame);

			timers.push(
				setTimeout(() => {
					clearInterval(frame);
					locked = i + 1;
					if (i === slots.length - 1) finish(slots, draw);
				}, SCRAMBLE_MS + i * STAGGER_MS)
			);
		});
	}

	function finish(slots: TeamSlot[], draw: { seed: string | null; drawIndex: number | null }) {
		locked = slots.length;
		drawing = false;
		pending = null;
		celebrate({
			origin: { x: 0.5, y: 0.38 },
			colors: [...slots.map((s) => s.agent.color), '#f2f5f8']
		});
		onresult(slots, { seed: draw.seed, drawIndex: draw.drawIndex });
	}
</script>

<div class="team">
	<section class="card setup">
		<div class="col">
			<header>
				<h2>Joueurs</h2>
				<span class="count">{players.value.length}</span>
			</header>

			<ul>
				{#each players.value as player, i (i)}
					<li>
						<span class="num">{i + 1}</span>
						<input
							value={player}
							placeholder={`Joueur ${i + 1}`}
							oninput={(e) => setPlayer(i, e.currentTarget.value)}
							disabled={drawing}
							aria-label={`Nom du joueur ${i + 1}`}
						/>
						<button
							type="button"
							class="remove"
							onclick={() => removePlayer(i)}
							disabled={players.value.length <= 1 || drawing}
							aria-label={`Retirer ${player || `le joueur ${i + 1}`}`}>✕</button
						>
					</li>
				{/each}
			</ul>

			<button
				type="button"
				onclick={addPlayer}
				disabled={players.value.length >= MAX_TEAM_SIZE || drawing}
			>
				+ Ajouter un joueur
			</button>
		</div>

		<div class="col">
			<header>
				<h2>Rôles imposés</h2>
				<span class="count" class:over={totalMinimums > players.value.length}>
					{totalMinimums}/{players.value.length}
				</span>
			</header>

			<ul class="roles">
				{#each roles as role (role)}
					{@const value = minimums.value[role] ?? 0}
					<li>
						<span class="role-name">{role}</span>
						<div class="stepper">
							<button
								type="button"
								onclick={() => setMinimum(role, value - 1)}
								disabled={value <= 0 || drawing}
								aria-label={`Moins de ${role}`}>−</button
							>
							<span class="value" class:zero={value === 0}>{value}</span>
							<button
								type="button"
								onclick={() => setMinimum(role, value + 1)}
								disabled={drawing}
								aria-label={`Plus de ${role}`}>+</button
							>
						</div>
					</li>
				{/each}
			</ul>

			<p class="note">
				Minimum garanti par rôle. Les places restantes sont tirées librement parmi tous les agents.
			</p>
		</div>
	</section>

	<div class="launch-row">
		<button class="primary launch" type="button" onclick={launch} disabled={drawing || !feasibility.ok}>
			{drawing ? 'Tirage en cours…' : 'Tirer l’équipe'}
		</button>
		{#if !feasibility.ok}
			<p class="error" role="status">{feasibility.reason}</p>
		{/if}
	</div>

	{#if result}
		<ul class="board">
			{#each result as slot, i (i)}
				{@const revealed = i < locked}
				{@const shown = revealed ? slot.agent : (scramble[i] ?? slot.agent)}
				<li class="slot" class:revealed style="--agent: {shown.color}">
					<img src="{base}/{shown.icon}" alt="" width="96" height="96" />
					<span class="agent-name">{shown.name}</span>
					<span class="agent-role">{revealed ? shown.role : '…'}</span>
					<span class="player">{slot.player}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.team {
		display: grid;
		gap: 1rem;
	}

	.setup {
		display: grid;
		gap: 1.5rem;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	}

	@media (max-width: 720px) {
		.setup {
			grid-template-columns: 1fr;
		}
	}

	.col {
		display: grid;
		gap: 0.6rem;
		align-content: start;
	}

	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}

	h2 {
		margin: 0;
		font-size: 0.95rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
	}

	.count {
		font-size: 0.8rem;
		color: var(--muted);
	}

	.count.over {
		color: var(--danger);
		font-weight: 700;
	}

	ul {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.45rem;
		align-items: center;
	}

	.num {
		width: 1.2rem;
		color: var(--muted);
		font-size: 0.8rem;
		text-align: right;
	}

	.col input {
		flex: 1;
		min-width: 0;
	}

	.remove {
		padding: 0.25rem 0.45rem;
		border: 0;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}

	.remove:hover:not(:disabled) {
		color: var(--danger);
	}

	.roles li {
		justify-content: space-between;
		padding: 0.3rem 0.5rem;
		border-radius: 0.4rem;
		background: var(--surface-2);
	}

	.role-name {
		font-size: 0.9rem;
	}

	.stepper {
		display: flex;
		gap: 0.3rem;
		align-items: center;
	}

	.stepper button {
		width: 1.7rem;
		padding: 0.1rem;
		line-height: 1;
	}

	.stepper .value {
		min-width: 1.2rem;
		font-weight: 700;
		text-align: center;
	}

	.stepper .value.zero {
		color: var(--muted);
		font-weight: 400;
	}

	.note {
		margin: 0;
		color: var(--muted);
		font-size: 0.8rem;
		line-height: 1.45;
	}

	.launch-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		align-items: center;
	}

	.launch {
		padding-inline: 1.4rem;
		font-size: 1rem;
	}

	.error {
		margin: 0;
		color: var(--danger);
		font-size: 0.85rem;
	}

	.board {
		display: grid;
		gap: 0.6rem;
		grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
	}

	.slot {
		display: grid;
		gap: 0.25rem;
		justify-items: center;
		padding: 0.9rem 0.6rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: var(--surface);
		text-align: center;
		transition:
			border-color 0.25s ease,
			transform 0.25s ease;
	}

	.slot.revealed {
		border-color: var(--agent);
		box-shadow: 0 0 0 1px var(--agent), 0 6px 18px -10px var(--agent);
		transform: translateY(-2px);
	}

	.slot img {
		width: 4.5rem;
		height: 4.5rem;
		border-radius: 0.5rem;
		object-fit: cover;
		/* Pendant le défilement les vignettes changent vite : la désaturation évite
		   un clignotement de couleurs agressif, et la levée marque la révélation. */
		filter: grayscale(0.7);
		transition: filter 0.25s ease;
	}

	.slot.revealed img {
		filter: none;
	}

	.agent-name {
		font-size: 1rem;
		font-weight: 700;
	}

	.agent-role {
		min-height: 1.1em;
		color: var(--muted);
		font-size: 0.75rem;
	}

	.player {
		margin-top: 0.35rem;
		padding-top: 0.35rem;
		border-top: 1px solid var(--border);
		width: 100%;
		color: var(--text);
		font-size: 0.85rem;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
