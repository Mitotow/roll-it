<script lang="ts">
	import { celebrate } from '$lib/confetti';
	import ChoiceEditor from '$lib/components/ChoiceEditor.svelte';
	import HistoryPanel from '$lib/components/HistoryPanel.svelte';
	import ImportExport from '$lib/components/ImportExport.svelte';
	import RngPanel from '$lib/components/RngPanel.svelte';
	import Wheel from '$lib/components/Wheel.svelte';
	import { rng } from '$lib/stores/rng.svelte';
	import { wheelStore } from '$lib/stores/wheels.svelte';
	import type { Choice } from '$lib/types';

	let result = $state<Choice | null>(null);
	let renaming = $state(false);
	let nameDraft = $state('');

	let wheel = $derived(wheelStore.active);

	/** Métadonnées du tirage en cours, capturées au moment où l'angle est tiré. */
	let lastDraw: { seed: string | null; drawIndex: number | null } = { seed: null, drawIndex: null };

	function drawAngle(): number {
		const draw = rng.drawFloat();
		lastDraw = { seed: draw.seed, drawIndex: draw.drawIndex };
		return draw.value;
	}

	function onresult(choice: Choice) {
		result = choice;
		wheelStore.record({ source: 'wheel', label: choice.label, ...lastDraw });
		// La couleur du gagnant en tête de palette : la salve désigne le résultat.
		celebrate({ colors: [choice.color, choice.color, '#f2f5f8', '#ffb545'] });
		if (wheel.removeWinner) wheelStore.updateChoice(choice.id, { enabled: false });
	}

	function startRename() {
		nameDraft = wheel.name;
		renaming = true;
	}

	function commitRename() {
		const name = nameDraft.trim();
		if (name !== '') wheelStore.rename(wheel.id, name);
		renaming = false;
	}
</script>

<svelte:head>
	<title>Roue personnalisable — ROLL·IT</title>
</svelte:head>

<h1>Roue personnalisable</h1>

<div class="wheels-bar">
	<label for="wheel-select" class="sr-only">Roue active</label>
	<select
		id="wheel-select"
		value={wheelStore.activeId}
		onchange={(e) => {
			wheelStore.select(e.currentTarget.value);
			result = null;
		}}
	>
		{#each wheelStore.all as w (w.id)}
			<option value={w.id}>{w.name}</option>
		{/each}
	</select>

	{#if renaming}
		<input
			bind:value={nameDraft}
			onblur={commitRename}
			onkeydown={(e) => e.key === 'Enter' && commitRename()}
			aria-label="Nouveau nom de la roue"
		/>
	{:else}
		<button type="button" onclick={startRename}>Renommer</button>
	{/if}
	<button type="button" onclick={() => wheelStore.create()}>Nouvelle</button>
	<button type="button" onclick={() => wheelStore.duplicate(wheel.id)}>Dupliquer</button>
	<button
		type="button"
		onclick={() => wheelStore.remove(wheel.id)}
		disabled={wheelStore.all.length <= 1}
		title={wheelStore.all.length <= 1 ? 'Au moins une roue doit exister' : undefined}
	>
		Supprimer
	</button>
</div>

<div class="layout">
	<div class="stage card">
		<Wheel choices={wheel.choices} {drawAngle} {onresult} />

		<output class="result" class:visible={result !== null}>
			{#if result}
				<span class="dot" style="background: {result.color}"></span>
				{result.label}
			{/if}
		</output>
	</div>

	<aside>
		<div class="card"><ChoiceEditor /></div>
		<div class="card"><RngPanel /></div>
		<div class="card"><ImportExport /></div>
		<div class="card"><HistoryPanel source="wheel" /></div>
	</aside>
</div>

<style>
	h1 {
		margin-bottom: 1rem;
	}

	.wheels-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-bottom: 1.25rem;
	}

	.wheels-bar select {
		min-width: 11rem;
	}

	.layout {
		display: grid;
		gap: 1rem;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
		align-items: start;
	}

	@media (max-width: 860px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}

	.stage {
		display: grid;
		gap: 1rem;
		justify-items: center;
		padding-block: 1.75rem;
	}

	.result {
		display: flex;
		gap: 0.55rem;
		align-items: center;
		min-height: 2.6rem;
		padding: 0.5rem 1.1rem;
		border-radius: 0.6rem;
		background: var(--surface-2);
		font-size: 1.25rem;
		font-weight: 700;
		opacity: 0;
		transition: opacity 0.25s ease;
	}

	.result.visible {
		opacity: 1;
	}

	.dot {
		width: 0.85rem;
		height: 0.85rem;
		border-radius: 50%;
	}

	aside {
		display: grid;
		gap: 1rem;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
