<script lang="ts">
	import { wheelStore } from '$lib/stores/wheels.svelte';
	import { exportFilename, parseWheelFile, serializeWheels } from '$lib/wheelFile';
	import type { Wheel } from '$lib/types';

	/** Un fichier de roues dépasse rarement quelques Ko : au-delà, ce n'est pas le bon fichier. */
	const MAX_FILE_BYTES = 2 * 1024 * 1024;

	let input = $state<HTMLInputElement | null>(null);
	let dragging = $state(false);
	let feedback = $state<{ kind: 'ok' | 'error'; message: string } | null>(null);

	function download(wheels: Wheel[], label: string) {
		const blob = new Blob([serializeWheels(wheels)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = exportFilename(label);
		link.click();
		// Sans révocation, le blob reste en mémoire jusqu'au rechargement de la page.
		URL.revokeObjectURL(url);
		feedback = { kind: 'ok', message: `Exporté : ${link.download}` };
	}

	function exportActive() {
		const wheel = wheelStore.active;
		download([wheel], wheel.name);
	}

	function exportAll() {
		download(wheelStore.all, 'toutes-les-roues');
	}

	async function handleFile(file: File | null | undefined) {
		if (!file) return;

		if (file.size > MAX_FILE_BYTES) {
			feedback = { kind: 'error', message: 'Fichier trop volumineux pour être un export de roues.' };
			return;
		}

		let text: string;
		try {
			text = await file.text();
		} catch {
			feedback = { kind: 'error', message: 'Impossible de lire ce fichier.' };
			return;
		}

		const result = parseWheelFile(text);
		if (!result.ok) {
			feedback = { kind: 'error', message: result.error };
			return;
		}

		const count = wheelStore.importWheels(result.wheels);
		feedback = {
			kind: 'ok',
			message: `${count} roue${count > 1 ? 's' : ''} importée${count > 1 ? 's' : ''}.`
		};
	}

	async function onpick(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		await handleFile(target.files?.[0]);
		// Réinitialisé pour que réimporter deux fois le même fichier déclenche bien
		// l'événement `change` la seconde fois.
		target.value = '';
	}

	async function ondrop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		await handleFile(event.dataTransfer?.files?.[0]);
	}
</script>

<section class="panel">
	<h2>Sauvegarde</h2>

	<div class="actions">
		<button type="button" onclick={exportActive}>Exporter cette roue</button>
		<button type="button" onclick={exportAll} disabled={wheelStore.all.length <= 1}>
			Exporter tout ({wheelStore.all.length})
		</button>
	</div>

	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="drop"
		class:dragging
		ondragover={(e) => {
			e.preventDefault();
			dragging = true;
		}}
		ondragleave={() => (dragging = false)}
		{ondrop}
	>
		<p>Dépose un fichier <code>.json</code> ici</p>
		<button type="button" onclick={() => input?.click()}>ou choisis un fichier</button>
		<input
			bind:this={input}
			type="file"
			accept="application/json,.json"
			onchange={onpick}
			hidden
		/>
	</div>

	{#if feedback}
		<p class="feedback" class:error={feedback.kind === 'error'} role="status">
			{feedback.message}
		</p>
	{/if}

	<p class="note">
		Les roues importées s’ajoutent aux tiennes, elles n’en remplacent aucune.
	</p>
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

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.drop {
		display: grid;
		gap: 0.5rem;
		justify-items: center;
		padding: 1rem 0.75rem;
		border: 1px dashed var(--border);
		border-radius: 0.6rem;
		background: var(--surface-2);
		text-align: center;
		transition:
			border-color 0.15s ease,
			background-color 0.15s ease;
	}

	.drop.dragging {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 12%, var(--surface-2));
	}

	.drop p {
		margin: 0;
		color: var(--muted);
		font-size: 0.85rem;
	}

	code {
		font-size: 0.8rem;
	}

	.feedback {
		margin: 0;
		padding: 0.45rem 0.6rem;
		border-radius: 0.4rem;
		background: color-mix(in srgb, var(--accent) 14%, var(--surface-2));
		font-size: 0.85rem;
	}

	.feedback.error {
		background: color-mix(in srgb, var(--danger) 18%, var(--surface-2));
		color: var(--danger);
	}

	.note {
		margin: 0;
		color: var(--muted);
		font-size: 0.8rem;
		line-height: 1.45;
	}
</style>
