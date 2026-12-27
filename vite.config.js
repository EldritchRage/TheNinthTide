import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'

function sitesSpaWorker() {
    return {
        name: 'sites-spa-worker',
        apply: 'build',
        async closeBundle() {
            await mkdir('dist/server', { recursive: true })
            await writeFile('dist/server/index.js', `export default {
    async fetch(request, env) {
        const response = await env.ASSETS.fetch(request);
        if (response.status !== 404 || request.method !== "GET") return response;
        const acceptsHtml = request.headers.get("accept")?.includes("text/html");
        if (!acceptsHtml) return response;
        return env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
    }
};
`)
        },
    }
}

// https://vite.dev/config/
// @openai/sites-vite-plugin is intentionally NOT a dependency: v0.1.0 peers
// vite@^8, which breaks npm clean-install against vite 6 (Cloudflare Pages).
// Sites builds only: npm i -D @openai/sites-vite-plugin --legacy-peer-deps
// then vite build --mode sites. Default/Android builds never import it.
export default defineConfig(async ({ mode }) => {
    let sitesPlugins = []
    if (mode === 'sites') {
        const { sites } = await import('@openai/sites-vite-plugin')
        sitesPlugins = [sites(), sitesSpaWorker()]
    }
    return {
        resolve: {
            alias: { '@': path.resolve(process.cwd(), 'src') },
        },
        plugins: [react(), ...sitesPlugins],
        build: { outDir: mode === 'android' ? 'dist-android' : 'dist' },
    }
});
