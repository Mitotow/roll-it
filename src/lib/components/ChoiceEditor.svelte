<script lang="ts">
	import { wheelStore } from '$lib/stores/wheels.svelte';

	let bulk = $state('');
	let showBulk = $state(false);

	let wheel = $derived(wheelStore.active);

	function addBulk() {
		if (bulk.trim() === '') return;
		wheelStore.addChoices(bulk);
		bulk = '';
		showBulk = false;
	}
</script>

<section class="panel">
	<header>
		<h2>Choix</h2>
		<span class="count">{wheel.choices.filter((c) => c.enabled).length}/{wheel.choices.length} actifs</span>
	</header>

	<ul>
		{#each wheel.choices as choice, i (choice.id)}
			<li>
				<input
					type="checkbox"
					checked={choice.enabled}
					onchange={(e) => wheelStore.updateChoice(choice.id, { enabled: e.currentTarget.checked })}
					aria-label={`Activer ${choice.label || 'ce choix'}`}
				/>
				<input
					type="color"
					value={choice.color}
					oninput={(e) => wheelStore.updateChoice(choice.id, { color: e.currentTarget.value })}
					aria-label={`Couleur de ${choice.label || 'ce choix'}`}
				/>
				<input
					class="label"
					value={choice.label}
					placeholder="Choix sans nom"
					oninput={(e) => wheelStore.updateChoice(choice.id, { label: e.currentTarget.value })}
					class:disabled={!choice.enabled}
				/>
				<div class="move">
					<button
						type="button"
						onclick={() => wheelStore.moveChoice(choice.id, -1)}
						disabled={i === 0}
						aria-label="Monter">↑</button
					>
					<button
						type="button"
						onclick={() => wheelStore.moveChoice(choice.id, 1)}
						disabled={i === wheel.choices.length - 1}
						aria-label="Descendre">↓</button
					>
				</div>
				<button
					type="button"
					class="remove"
					onclick={() => wheelStore.removeChoice(choice.id)}
					aria-label={`Supprimer ${choice.label || 'ce choix'}`}>✕</button
				>
			</li>
		{/each}
	</ul>

	{#if wheel.choices.length === 0}
		<p class="empty">Aucun choix pour l’instant.</p>
	{/if}

	<div class="actions">
		<button type="button" onclick={() => wheelStore.addChoice()}>+ Ajouter</button>
		<button type="button" onclick={() => (showBulk = !showBulk)}>Ajout en masse</button>
		<button type="button" onclick={() => wheelStore.shuffleColors()}>Couleurs aléatoires</button>
		<button type="button" onclick={() => wheelStore.resetColors()}>Palette par défaut</button>
	</div>

	{#if showBulk}
		<div class="bulk">
			<textarea
				bind:value={bulk}
				rows="4"
				placeholder="Un choix par ligne&#10;Pizza&#10;Burger&#10;Sushi"
			></textarea>
			<button type="button" onclick={addBulk}>Ajouter ces lignes</button>
		</div>
	{/if}

	<label class="remove-winner">
		<input
			type="checkbox"
			checked={wheel.removeWinner}
			onchange={(e) => wheelStore.setRemoveWinner(e.currentTarget.checked)}
		/>
		Retirer le gagnant après chaque tour
	</label>
</section>

<style>
	.panel {
		display: grid;
		gap: 0.75rem;
	}

	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.5rem;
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

	ul {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}

	.label {
		flex: 1;
		min-width: 0;
	}

	.label.disabled {
		opacity: 0.45;
		text-decoration: line-through;
	}

	input[type='color'] {
		flex: 0 0 auto;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		background: none;
		cursor: pointer;
	}

	.move {
		display: flex;
		flex-direction: column;
	}

	.move button {
		padding: 0 0.3rem;
		border: 0;
		background: none;
		color: var(--muted);
		font-size: 0.7rem;
		line-height: 1;
		cursor: pointer;
	}

	.move button:disabled {
		opacity: 0.25;
		cursor: default;
	}

	.remove {
		padding: 0.25rem 0.45rem;
		border: 0;
		border-radius: 0.35rem;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}

	.remove:hover {
		background: var(--surface-2);
		color: var(--danger);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.bulk {
		display: grid;
		gap: 0.4rem;
	}

	textarea {
		resize: vertical;
		font: inherit;
	}

	.empty {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}

	.remove-winner {
		display: flex;
		gap: 0.45rem;
		align-items: center;
		font-size: 0.9rem;
		color: var(--muted);
	}
</style>
