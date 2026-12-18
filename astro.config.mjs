// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

const vercel = await import('@astrojs/vercel').then((module) => module.default).catch(() => undefined);

// https://astro.build/config
export default defineConfig({
	output: 'server',
	adapter: vercel?.({ isr: { expiration: 60 * 60, exclude: ['/admin'] } }),
	integrations: [],
	vite: {
		plugins: [tailwindcss()],
	},
});
