<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import favicon from '$lib/assets/favicon.svg';
	import '../app.css';

	let { children } = $props();

	const links = [
		{ href: '/', label: 'Accueil' },
		{ href: '/roue', label: 'Roue' },
		{ href: '/valorant', label: 'Valorant' }
	];

	function isActive(href: string): boolean {
		const path = page.url.pathname.replace(base, '') || '/';
		return href === '/' ? path === '/' : path.startsWith(href);
	}
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="shell">
	<header>
		<a class="brand" href="{base}/">ROLL<span>·</span>IT</a>
		<nav>
			{#each links as link (link.href)}
				<a href="{base}{link.href === '/' ? '/' : link.href}" class:active={isActive(link.href)}>
					{link.label}
				</a>
			{/each}
		</nav>
	</header>

	<main>
		{@render children()}
	</main>
</div>

<style>
	.shell {
		display: grid;
		grid-template-rows: auto 1fr;
		min-height: 100vh;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		align-items: center;
		justify-content: space-between;
		padding: 0.9rem clamp(1rem, 4vw, 2.5rem);
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}

	.brand {
		color: var(--text);
		font-size: 1.15rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-decoration: none;
	}

	.brand span {
		color: var(--accent);
	}

	nav {
		display: flex;
		gap: 0.35rem;
	}

	nav a {
		padding: 0.35rem 0.75rem;
		border-radius: 0.45rem;
		color: var(--muted);
		font-size: 0.92rem;
		text-decoration: none;
	}

	nav a:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	nav a.active {
		background: var(--surface-2);
		color: var(--text);
		box-shadow: inset 0 -2px 0 var(--accent);
	}

	main {
		width: 100%;
		max-width: 72rem;
		margin: 0 auto;
		padding: clamp(1rem, 4vw, 2.5rem);
	}
</style>
