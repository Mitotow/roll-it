<script lang="ts">
	import { wheelStore } from '$lib/stores/wheels.svelte';
	import type { DrawSource } from '$lib/types';

	interface Props {
		/** Restreint l'affichage à une seule source, ou tout si omis. */
		source?: DrawSource;
		/** Libellés à marquer comme déjà sortis dans le cycle en cours. */
		cycleFrom?: number;
	}

	let { source, cycleFrom }: Props = $props();

	let entries = $derived(
		source ? wheelStore.history.filter((d) => d.source === source) : wheelStore.history
	);

	const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
</script>

<section class="panel">
	<header>
		<h2>Historique</h2>
		{#if wheelStore.history.length > 0}
			<button type="button" class="link" onclick={() => wheelStore.clearHistory()}>Vider</button>
		{/if}
	</header>

	{#if entries.length === 0}
		<p class="empty">Aucun tirage pour le moment.</p>
	{:else}
		<ol>
			{#each entries as draw (draw.id)}
				<li class:in-cycle={cycleFrom !== undefined && draw.at >= cycleFrom}>
					<span class="label" class:wrap={draw.source === 'team'} title={draw.label}
						>{draw.label}</span
					>
					<span class="meta">
						{time.format(draw.at)}
						{#if draw.seed}
							· <code title="Seed et rang du tirage">{draw.seed} #{draw.drawIndex}</code>
						{/if}
					</span>
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	.panel {
		display: grid;
		gap: 0.6rem;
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

	ol {
		display: grid;
		gap: 0.3rem;
		max-height: 16rem;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}

	li {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.75rem;
		padding: 0.35rem 0.5rem;
		border-radius: 0.4rem;
		background: var(--surface-2);
	}

	.label {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Une composition d'équipe tronquée perdrait l'essentiel : on la laisse s'étaler. */
	.label.wrap {
		white-space: normal;
		font-size: 0.85rem;
		line-height: 1.4;
	}

	/* Marque les tirages qui excluent encore leur élément du cycle en cours. */
	li.in-cycle {
		box-shadow: inset 2px 0 0 var(--accent);
	}

	.meta {
		flex: 0 0 auto;
		color: var(--muted);
		font-size: 0.75rem;
	}

	code {
		font-size: 0.72rem;
	}

	.empty {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: 0.85rem;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
