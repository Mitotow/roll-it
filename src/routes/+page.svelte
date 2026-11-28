<script lang="ts">
	import { base } from '$app/paths';
</script>

<svelte:head>
	<title>ROLL·IT — tirages aléatoires</title>
</svelte:head>

<h1>Deux façons de laisser le hasard trancher</h1>
<p class="lead">
	Tirages issus du générateur cryptographique du navigateur, ou d’une seed rejouable quand tu veux
	pouvoir vérifier un résultat.
</p>

<div class="cards">
	<a class="card" href="{base}/roue">
		<span class="icon" aria-hidden="true">🎡</span>
		<h2>Roue personnalisable</h2>
		<p>
			Tes propres choix, tes couleurs, plusieurs roues sauvegardées. Un clic sur la roue et elle
			tourne.
		</p>
		<span class="go">Ouvrir la roue →</span>
	</a>

	<a class="card" href="{base}/valorant">
		<span class="icon" aria-hidden="true">🔫</span>
		<h2>Tirage Valorant</h2>
		<p>
			Une arme (mode Gun Round inclus), un agent, éventuellement d’un rôle précis, ou toute une
			équipe : un agent par joueur, avec des rôles minimums garantis.
		</p>
		<span class="go">Lancer un tirage →</span>
	</a>
</div>

<style>
	.lead {
		max-width: 44rem;
		margin: 0.6rem 0 2rem;
		color: var(--muted);
	}

	.cards {
		display: grid;
		gap: 1rem;
		grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
	}

	a.card {
		display: grid;
		gap: 0.4rem;
		align-content: start;
		color: inherit;
		text-decoration: none;
		transition:
			border-color 0.15s ease,
			transform 0.15s ease;
	}

	a.card:hover {
		border-color: var(--accent);
		transform: translateY(-2px);
	}

	.icon {
		font-size: 1.8rem;
		line-height: 1;
	}

	h2 {
		margin: 0.3rem 0 0;
		font-size: 1.15rem;
	}

	p {
		margin: 0;
		color: var(--muted);
		font-size: 0.92rem;
	}

	.go {
		margin-top: 0.5rem;
		color: var(--accent);
		font-size: 0.9rem;
		font-weight: 600;
	}
</style>
