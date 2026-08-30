import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
// `defineConfig` de vitest/config, et non de vite : c'est lui qui connaît la clé `test`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Site entièrement statique : toutes les pages sont prérendues (voir +layout.ts).
			adapter: adapter({ fallback: undefined })
		})
	],
	test: {
		include: ['src/**/*.test.ts']
	}
});
