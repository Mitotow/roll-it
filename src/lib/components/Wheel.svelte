<script lang="ts">
	import { readableTextOn } from '$lib/colors';
	import type { Choice } from '$lib/types';
	import { planSpin, sectorLabel, sectorPath } from '$lib/wheel';

	interface Props {
		choices: Choice[];
		/** Doit renvoyer un flottant dans [0, 1) : c'est LE tirage aléatoire. */
		drawAngle: () => number;
		onresult: (choice: Choice) => void;
	}

	let { choices, drawAngle, onresult }: Props = $props();

	const R = 100;
	const SPIN_MS = 5000;

	let disc = $state<SVGGElement | null>(null);
	let rotation = $state(0);
	let spinning = $state(false);
	let duration = $state(SPIN_MS);
	let pending: { choice: Choice; timer: ReturnType<typeof setTimeout> } | null = null;

	let active = $derived(choices.filter((c) => c.enabled && c.label.trim() !== ''));
	let canSpin = $derived(active.length > 0 && !spinning);

	function reducedMotion(): boolean {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function reveal() {
		if (!pending) return;
		clearTimeout(pending.timer);
		const { choice } = pending;
		pending = null;
		spinning = false;
		onresult(choice);
	}

	function spin() {
		if (!canSpin) return;

		// Le gagnant est déterminé ici, à partir du nombre tiré — jamais relu du DOM.
		const plan = planSpin(drawAngle, active.length, rotation);
		const choice = active[plan.winnerIndex];

		spinning = true;
		duration = reducedMotion() ? 0 : SPIN_MS;
		rotation = plan.targetRotation;

		// Filet de sécurité : `transitionend` ne se déclenche pas si l'onglet passe en
		// arrière-plan, ou si la durée est nulle. Le gagnant étant déjà connu, cette
		// révélation de secours donne exactement le même résultat.
		pending = { choice, timer: setTimeout(reveal, duration + 250) };
	}

	/**
	 * `transitionend` remonte depuis les enfants : on n'accepte que la transition du
	 * disque lui-même, pour qu'une animation ajoutée un jour sur un secteur ne puisse
	 * pas déclencher la révélation en plein tour.
	 */
	function ontransitionend(event: TransitionEvent) {
		if (event.target === disc && event.propertyName === 'transform') reveal();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			spin();
		}
	}
</script>

<div class="wheel">
	<div class="pointer" aria-hidden="true"></div>

	<svg
		viewBox="-110 -110 220 220"
		role="button"
		tabindex={canSpin ? 0 : -1}
		aria-label={canSpin
			? `Lancer la roue, ${active.length} choix`
			: spinning
				? 'La roue tourne'
				: 'Aucun choix actif'}
		aria-disabled={!canSpin}
		class:spinning
		class:idle={canSpin}
		onclick={spin}
		{onkeydown}
	>
		<g
			bind:this={disc}
			style="transform: rotate({rotation}deg); transition-duration: {duration}ms"
			{ontransitionend}
		>
			{#if active.length === 0}
				<circle r={R} fill="var(--surface-2)" />
			{:else if active.length === 1}
				<circle r={R} fill={active[0].color} />
				<text
					y="0"
					text-anchor="middle"
					dominant-baseline="middle"
					fill={readableTextOn(active[0].color)}
					font-size="10"
				>
					{active[0].label}
				</text>
			{:else}
				{#each active as choice, i (choice.id)}
					{@const label = sectorLabel(i, active.length, R)}
					<path d={sectorPath(i, active.length, R)} fill={choice.color} />
					<text
						transform={label.transform}
						text-anchor={label.anchor}
						dominant-baseline="middle"
						fill={readableTextOn(choice.color)}
						font-size={Math.max(5, Math.min(11, 90 / active.length + 4))}
					>
						{choice.label.length > 18 ? `${choice.label.slice(0, 17)}…` : choice.label}
					</text>
				{/each}
			{/if}
		</g>

		<circle r={R} fill="none" stroke="var(--border)" stroke-width="3" />
		<circle r="14" fill="var(--surface)" stroke="var(--border)" stroke-width="2" />
	</svg>

	<p class="hint">
		{#if active.length === 0}
			Ajoute au moins un choix pour lancer la roue.
		{:else if spinning}
			…
		{:else}
			Clique sur la roue pour lancer
		{/if}
	</p>
</div>

<style>
	.wheel {
		position: relative;
		display: grid;
		gap: 0.75rem;
		justify-items: center;
	}

	svg {
		width: min(70vw, 26rem);
		height: auto;
		overflow: visible;
		border-radius: 50%;
		outline-offset: 6px;
	}

	svg.idle {
		cursor: pointer;
	}

	svg.spinning {
		cursor: default;
	}

	svg.idle:hover g {
		filter: brightness(1.06);
	}

	g {
		transform-origin: 0 0;
		transition-property: transform;
		/* Départ franc puis décélération longue, comme une vraie roue. */
		transition-timing-function: cubic-bezier(0.15, 0.9, 0.25, 1);
	}

	text {
		font-weight: 600;
		pointer-events: none;
		user-select: none;
	}

	.pointer {
		position: absolute;
		top: -0.35rem;
		left: 50%;
		z-index: 1;
		width: 0;
		height: 0;
		border-top: 1.1rem solid var(--accent);
		border-right: 0.7rem solid transparent;
		border-left: 0.7rem solid transparent;
		transform: translateX(-50%);
		filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.5));
	}

	.hint {
		min-height: 1.2em;
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
</style>
