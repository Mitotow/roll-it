<script lang="ts">
	import { rng } from '$lib/stores/rng.svelte';

	let seedInput = $state(rng.seed);

	function applySeed() {
		const next = seedInput.trim();
		if (next === '' || next === rng.seed) {
			seedInput = rng.seed;
			return;
		}
		rng.seed = next;
	}

	function reset() {
		rng.resetSeed();
		seedInput = rng.seed;
	}
</script>

<section class="panel">
	<h2>Source aléatoire</h2>

	<div class="modes">
		<label class:selected={rng.mode === 'crypto'}>
			<input type="radio" value="crypto" bind:group={rng.mode} />
			<span>
				<strong>Vrai aléatoire</strong>
				<small>CSPRNG du navigateur, non reproductible</small>
			</span>
		</label>

		<label class:selected={rng.mode === 'seed'}>
			<input type="radio" value="seed" bind:group={rng.mode} />
			<span>
				<strong>Seed</strong>
				<small>Séquence rejouable et vérifiable</small>
			</span>
		</label>
	</div>

	{#if rng.mode === 'seed'}
		<div class="seed">
			<label for="seed-input">Seed</label>
			<input
				id="seed-input"
				bind:value={seedInput}
				onblur={applySeed}
				onkeydown={(e) => e.key === 'Enter' && applySeed()}
				spellcheck="false"
				autocomplete="off"
			/>
			<button type="button" onclick={reset}>Réinitialiser</button>
		</div>
		<p class="count">
			<!-- Un rang de séquence et non un nombre de tirages : un tirage d'équipe consomme
			     plusieurs pas d'un coup. C'est ce rang que l'historique affiche après `#`. -->
			{rng.drawCount === 0 ? 'Début de la séquence' : `Rang ${rng.drawCount} dans la séquence`}
			{#if rng.drawCount > 0}
				· <button type="button" class="link" onclick={() => rng.rewind()}>
					rejouer depuis le début
				</button>
			{/if}
		</p>
		<p class="note">
			Ressaisir cette seed et rejouer depuis le début redonne exactement la même suite de
			résultats.
		</p>
	{:else}
		<p class="note">Chaque tirage utilise l’entropie du système. Aucune suite n’est reproductible.</p>
	{/if}
</section>

<style>
	.panel {
		display: grid;
		gap: 0.75rem;
	}

	h2 {
		margin: 0;
		font-size: 0.95rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
	}

	.modes {
		display: grid;
		gap: 0.5rem;
	}

	.modes label {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.6rem 0.7rem;
		border: 1px solid var(--border);
		border-radius: 0.6rem;
		cursor: pointer;
		background: var(--surface-2);
	}

	.modes label.selected {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 12%, var(--surface-2));
	}

	.modes span {
		display: grid;
		gap: 0.15rem;
	}

	.modes small {
		color: var(--muted);
	}

	.seed {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		flex-wrap: wrap;
	}

	.seed label {
		font-size: 0.85rem;
		color: var(--muted);
	}

	.seed input {
		flex: 1 1 9rem;
		font-family: ui-monospace, monospace;
		letter-spacing: 0.05em;
	}

	.count {
		margin: 0;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.note {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.45;
		color: var(--muted);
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
</style>
