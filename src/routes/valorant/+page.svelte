<script lang="ts">
	import { base } from '$app/paths';
	import { celebrate } from '$lib/confetti';
	import HistoryPanel from '$lib/components/HistoryPanel.svelte';
	import Reel from '$lib/components/Reel.svelte';
	import RngPanel from '$lib/components/RngPanel.svelte';
	import agentsData from '$lib/data/agents.json';
	import weaponsData from '$lib/data/weapons.json';
	import { persisted } from '$lib/storage.svelte';
	import { rng } from '$lib/stores/rng.svelte';
	import { wheelStore } from '$lib/stores/wheels.svelte';
	import type { Agent, ReelItem, Weapon } from '$lib/types';
	import { tick } from 'svelte';

	const weapons = weaponsData as Weapon[];
	const agents = agentsData as Agent[];

	type Mode = 'weapon' | 'agent';

	const mode = persisted<Mode>('valorant-mode', 'weapon', (raw) =>
		raw === 'weapon' || raw === 'agent' ? raw : null
	);
	const gunRound = persisted('valorant-gun-round', false);
	const includeMelee = persisted('valorant-melee', false);
	const noRepeat = persisted('valorant-no-repeat', false);
	/** Début du cycle en cours par mode : seuls les tirages postérieurs excluent. */
	const cycleStart = persisted<Record<Mode, number>>('valorant-cycle', { weapon: 0, agent: 0 });

	let reel = $state<Reel | null>(null);
	let result = $state<ReelItem | null>(null);
	let spinning = $state(false);

	/** Pool complet du mode courant, avant application du mode sans répétition. */
	let basePool = $derived.by<ReelItem[]>(() => {
		if (mode.value === 'agent') return agents;
		// Gun Round : uniquement les pistolets (round pistolet).
		if (gunRound.value) return weapons.filter((w) => w.category === 'Sidearm');
		return weapons.filter((w) => includeMelee.value || w.category !== 'Melee');
	});

	let drawnThisCycle = $derived(
		new Set(
			wheelStore.history
				.filter((d) => d.source === mode.value && d.at >= cycleStart.value[mode.value])
				.map((d) => d.label)
		)
	);

	let remaining = $derived(basePool.filter((item) => !drawnThisCycle.has(item.name)));

	/** Tout est sorti : le prochain lancer repartira sur un cycle neuf. */
	let cycleComplete = $derived(noRepeat.value && remaining.length === 0 && basePool.length > 0);

	let pool = $derived(noRepeat.value && !cycleComplete ? remaining : basePool);

	let lastDraw: { seed: string | null; drawIndex: number | null } = { seed: null, drawIndex: null };

	function drawPosition(): number {
		const draw = rng.drawFloat();
		lastDraw = { seed: draw.seed, drawIndex: draw.drawIndex };
		return draw.value;
	}

	function onresult(item: ReelItem) {
		result = item;
		spinning = false;
		wheelStore.record({ source: mode.value, label: item.name, ...lastDraw });

		const agentColor = (item as Agent).color;
		celebrate({
			origin: { x: 0.5, y: 0.4 },
			colors: agentColor ? [agentColor, '#ff4655', '#f2f5f8', '#ffb545'] : undefined
		});
	}

	function startNewCycle() {
		cycleStart.value = { ...cycleStart.value, [mode.value]: Date.now() };
	}

	async function launch() {
		if (spinning || basePool.length === 0) return;
		// Cycle épuisé : on le renouvelle avant de tirer, pour que la bande reparte
		// sur le pool complet plutôt que sur une bande vide.
		if (cycleComplete) {
			startNewCycle();
			await tick();
		}
		spinning = true;
		result = null;
		await reel?.spin();
	}

	function switchMode(next: Mode) {
		if (mode.value === next) return;
		mode.value = next;
		result = null;
	}
</script>

<svelte:head>
	<title>Tirage Valorant — ROLL·IT</title>
</svelte:head>

<div class="head">
	<h1>Tirage Valorant</h1>
	<div class="tabs" role="tablist" aria-label="Type de tirage">
		<button
			type="button"
			role="tab"
			aria-selected={mode.value === 'weapon'}
			class:active={mode.value === 'weapon'}
			onclick={() => switchMode('weapon')}
			disabled={spinning}>Armes</button
		>
		<button
			type="button"
			role="tab"
			aria-selected={mode.value === 'agent'}
			class:active={mode.value === 'agent'}
			onclick={() => switchMode('agent')}
			disabled={spinning}>Agents</button
		>
	</div>
</div>

<div class="layout">
	<div class="stage">
		<Reel bind:this={reel} {pool} {drawPosition} {onresult} square={mode.value === 'agent'} />

		<div class="controls">
			<button class="primary launch" type="button" onclick={launch} disabled={spinning}>
				{spinning
					? 'Tirage en cours…'
					: mode.value === 'agent'
						? 'Tirer un agent'
						: 'Tirer une arme'}
			</button>

			{#if mode.value === 'weapon'}
				<label class="toggle" class:on={gunRound.value}>
					<input type="checkbox" bind:checked={gunRound.value} disabled={spinning} />
					<span>
						<strong>Gun Round</strong>
						<small>Pistolets uniquement</small>
					</span>
				</label>

				<label class="toggle" class:on={includeMelee.value} class:muted={gunRound.value}>
					<input
						type="checkbox"
						bind:checked={includeMelee.value}
						disabled={gunRound.value || spinning}
					/>
					<span>
						<strong>Couteau</strong>
						<small>{gunRound.value ? 'exclu en Gun Round' : 'inclure le corps à corps'}</small>
					</span>
				</label>
			{/if}

			<label class="toggle" class:on={noRepeat.value}>
				<input type="checkbox" bind:checked={noRepeat.value} disabled={spinning} />
				<span>
					<strong>Sans répétition</strong>
					<small>exclut ce qui est déjà sorti</small>
				</span>
			</label>
		</div>

		<output class="result" class:visible={result !== null}>
			{#if result}
				<img src="{base}/{result.icon}" alt="" class:square={mode.value === 'agent'} />
				<div class="details">
					<span class="name">{result.name}</span>
					<span class="meta">
						{#if mode.value === 'agent'}
							{(result as Agent).role}
						{:else}
							{(result as Weapon).categoryLabel}{(result as Weapon).cost !== null
								? ` · ${(result as Weapon).cost} crédits`
								: ''}
						{/if}
					</span>
				</div>
			{/if}
		</output>

		<p class="pool-info">
			{#if noRepeat.value && cycleComplete}
				<strong>Cycle terminé</strong> — les {basePool.length} possibilités sont sorties. Le
				prochain tirage repart de zéro.
			{:else if noRepeat.value}
				{pool.length} restant{pool.length > 1 ? 's' : ''} sur {basePool.length}
				{#if drawnThisCycle.size > 0}
					· <button type="button" class="link" onclick={startNewCycle} disabled={spinning}>
						recommencer un cycle
					</button>
				{/if}
			{:else}
				{pool.length}
				{mode.value === 'agent' ? 'agents' : 'armes'} dans le tirage
			{/if}
		</p>
	</div>

	<aside>
		<div class="card"><RngPanel /></div>
		<div class="card">
			<HistoryPanel
				source={mode.value}
				cycleFrom={noRepeat.value ? cycleStart.value[mode.value] : undefined}
			/>
		</div>
	</aside>
</div>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 1.25rem;
	}

	.tabs {
		display: flex;
		gap: 0.25rem;
		padding: 0.25rem;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		background: var(--surface);
	}

	.tabs button {
		border: 0;
		background: none;
		color: var(--muted);
		font-weight: 600;
	}

	.tabs button.active {
		background: var(--accent);
		color: #fff;
	}

	.layout {
		display: grid;
		gap: 1rem;
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
		align-items: start;
	}

	@media (max-width: 900px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}

	.stage {
		display: grid;
		gap: 1rem;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}

	.launch {
		padding-inline: 1.4rem;
		font-size: 1rem;
	}

	.toggle {
		display: flex;
		gap: 0.55rem;
		align-items: center;
		padding: 0.4rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		background: var(--surface);
		cursor: pointer;
	}

	.toggle.on {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 12%, var(--surface));
	}

	.toggle.muted {
		opacity: 0.5;
		cursor: default;
	}

	.toggle span {
		display: grid;
		line-height: 1.25;
	}

	.toggle small {
		color: var(--muted);
		font-size: 0.72rem;
	}

	.result {
		display: flex;
		gap: 0.9rem;
		align-items: center;
		min-height: 5rem;
		padding: 0.75rem 1.1rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: var(--surface);
		opacity: 0;
		transition: opacity 0.3s ease;
	}

	.result.visible {
		opacity: 1;
		border-color: var(--accent);
	}

	.result img {
		width: 7rem;
		height: 3.5rem;
		object-fit: contain;
	}

	.result img.square {
		width: 3.5rem;
		border-radius: 0.4rem;
	}

	.details {
		display: grid;
	}

	.name {
		font-size: 1.35rem;
		font-weight: 700;
	}

	.meta {
		color: var(--muted);
		font-size: 0.85rem;
	}

	.pool-info {
		margin: 0;
		color: var(--muted);
		font-size: 0.85rem;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}

	aside {
		display: grid;
		gap: 1rem;
	}
</style>
