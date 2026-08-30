<script lang="ts">
	import { base } from '$app/paths';
	import { buildStrip, itemAt, offsetFor, planReelSpin, tileCount } from '$lib/reel';
	import type { ReelItem } from '$lib/types';
	import { tick, untrack } from 'svelte';

	interface Props {
		pool: ReelItem[];
		/** Doit renvoyer un flottant dans [0, 1) : c'est LE tirage aléatoire. */
		drawPosition: () => number;
		onresult: (item: ReelItem) => void;
		/** Vignettes carrées (agents) plutôt que larges (armes). */
		square?: boolean;
	}

	let { pool, drawPosition, onresult, square = false }: Props = $props();

	const SPIN_MS = 4000;

	let viewport = $state<HTMLDivElement | null>(null);
	let strip = $state<HTMLDivElement | null>(null);

	// Initialisé depuis le pool, et pas seulement par l'effet plus bas : les effets ne
	// s'exécutent pas au prérendu, la bande apparaîtrait vide jusqu'à l'hydratation.
	let items = $state<ReelItem[]>(untrack(() => pool).slice());
	let offset = $state(0);
	let duration = $state(0);
	let spinning = $state(false);
	let revealedIndex = $state<number | null>(null);

	/** Mesures et décalage figés au lancement, dont le gagnant sera déduit. */
	let landing: { offset: number; viewportWidth: number; step: number } | null = null;
	let fallback: ReturnType<typeof setTimeout> | null = null;

	// `spinning` est lu via `untrack` à dessein : s'il était suivi, la fin d'un lancer
	// relancerait cet effet et effacerait aussitôt la vignette gagnante.
	$effect(() => {
		const source = pool;
		if (untrack(() => spinning)) return;

		items = source.slice();
		revealedIndex = null;
		duration = 0;
		// Le recentrage attend que la nouvelle bande soit dans le DOM : les mesures
		// porteraient sinon sur les vignettes précédentes.
		tick().then(() => {
			if (spinning) return;
			const m = metrics();
			offset = offsetFor(0.5, m.viewportWidth, m.step);
		});
	});

	/**
	 * Mesures prises sur le DOM rendu plutôt que codées en dur : le pas change avec la
	 * police, le zoom et la largeur de l'écran. `getBoundingClientRect` est préféré à
	 * `offsetWidth`, qui arrondit à l'entier et décalerait progressivement le curseur.
	 */
	function metrics(): { step: number; viewportWidth: number } {
		const viewportWidth = viewport?.getBoundingClientRect().width ?? 0;
		const children = strip?.children;
		if (!children || children.length === 0) return { step: 0, viewportWidth };

		const first = children[0].getBoundingClientRect();
		const step =
			children.length > 1 ? children[1].getBoundingClientRect().left - first.left : first.width;
		return { step, viewportWidth };
	}

	function reducedMotion(): boolean {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function reveal() {
		if (!landing) return;
		if (fallback) clearTimeout(fallback);
		fallback = null;

		// Le gagnant est LU à la position d'arrêt, avec la fonction qui définit aussi le
		// découpage de la bande — jamais choisi d'avance, jamais relu depuis le DOM.
		const index = itemAt(landing.offset, landing.viewportWidth, landing.step);
		landing = null;
		spinning = false;
		revealedIndex = index;

		const item = items[index];
		if (item) onresult(item);
	}

	/**
	 * `transitionend` remonte depuis les enfants : sans ce filtre, la vignette gagnante
	 * du tour précédent qui repasse de `scale(1.12)` à `scale(1)` déclencherait la
	 * révélation 250 ms après le départ, au lieu de l'arrivée.
	 */
	function ontransitionend(event: TransitionEvent) {
		if (event.target === strip && event.propertyName === 'transform') reveal();
	}

	export async function spin() {
		if (spinning || pool.length === 0) return;

		spinning = true;
		revealedIndex = null;
		items = buildStrip(pool, tileCount(pool.length));

		// Repositionnement instantané au début de la nouvelle bande…
		duration = 0;
		await tick();

		const { step, viewportWidth } = metrics();
		const plan = planReelSpin(drawPosition, pool.length, viewportWidth, step);
		offset = plan.startOffset;

		// …puis lancement, une fois ce repositionnement réellement appliqué.
		await new Promise(requestAnimationFrame);
		await new Promise(requestAnimationFrame);

		duration = reducedMotion() ? 0 : SPIN_MS;
		offset = plan.targetOffset;
		landing = { offset: plan.targetOffset, viewportWidth, step };

		// Filet de sécurité : `transitionend` ne se déclenche pas en onglet inactif ni à
		// durée nulle. La révélation lisant la position d'arrêt, le résultat est identique.
		fallback = setTimeout(reveal, duration + 250);
	}

	function onresize() {
		if (spinning) return;
		const m = metrics();
		duration = 0;
		offset = offsetFor((revealedIndex ?? 0) + 0.5, m.viewportWidth, m.step);
	}
</script>

<svelte:window on:resize={onresize} />

<div class="reel" class:square bind:this={viewport}>
	<div class="cursor" aria-hidden="true"></div>
	<div
		class="strip"
		bind:this={strip}
		style="transform: translateX({offset}px); transition-duration: {duration}ms"
		{ontransitionend}
	>
		{#each items as item, i (i)}
			<div class="cell">
				<div class="card" class:won={revealedIndex === i}>
					<img src="{base}/{item.icon}" alt="" loading="eager" />
					<span>{item.name}</span>
				</div>
			</div>
		{/each}
	</div>
	<div class="fade fade-left" aria-hidden="true"></div>
	<div class="fade fade-right" aria-hidden="true"></div>
</div>

<style>
	.reel {
		position: relative;
		overflow: hidden;
		padding: 1.25rem 0;
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--surface-2);
	}

	.strip {
		display: flex;
		/* Aucun écart : les cases pavent la bande exactement comme les secteurs pavent
		   la roue. Un écart créerait un intervalle n'appartenant à aucun élément, où le
		   curseur pourrait s'immobiliser. */
		gap: 0;
		width: max-content;
		transition-property: transform;
		/* Décélération très longue : l'arrêt se lit comme un ralentissement progressif. */
		transition-timing-function: cubic-bezier(0.12, 0.78, 0.16, 1);
	}

	.cell {
		flex: 0 0 auto;
		width: 11rem;
		padding-inline: 0.75rem;
	}

	.reel.square .cell {
		width: 8rem;
	}

	.card {
		display: grid;
		gap: 0.35rem;
		justify-items: center;
		padding: 0.5rem;
		border-radius: 0.5rem;
		transition:
			transform 0.25s ease,
			background-color 0.25s ease;
	}

	.card img {
		width: 100%;
		height: 3.75rem;
		object-fit: contain;
	}

	.reel.square .card img {
		width: 4.5rem;
		height: 4.5rem;
		border-radius: 0.4rem;
	}

	.card span {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}

	.card.won {
		background: color-mix(in srgb, var(--accent) 20%, transparent);
		transform: scale(1.1);
	}

	.card.won span {
		color: var(--text);
	}

	.card.won img {
		filter: drop-shadow(0 0 10px color-mix(in srgb, var(--accent) 70%, transparent));
	}

	.cursor {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		z-index: 2;
		width: 2px;
		background: var(--accent);
		transform: translateX(-50%);
		box-shadow: 0 0 12px var(--accent);
	}

	.fade {
		position: absolute;
		top: 0;
		bottom: 0;
		z-index: 1;
		width: 4rem;
		pointer-events: none;
	}

	.fade-left {
		left: 0;
		background: linear-gradient(to right, var(--surface-2), transparent);
	}

	.fade-right {
		right: 0;
		background: linear-gradient(to left, var(--surface-2), transparent);
	}

	@media (max-width: 600px) {
		.cell {
			width: 8rem;
		}
		.reel.square .cell {
			width: 6.5rem;
		}
	}
</style>
