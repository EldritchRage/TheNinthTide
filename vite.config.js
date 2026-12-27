import react from '@vitejs/plugin-react'
import { sites } from '@openai/sites-vite-plugin'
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
};\n`)
        },
    }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
    resolve: {
        alias: { '@': path.resolve(process.cwd(), 'src') },
    },
    plugins: [
        react(),
        ...(mode === 'android' ? [] : [sites(), sitesSpaWorker()]),
    ],
    build: { outDir: mode === 'android' ? 'dist-android' : 'dist' },
}));
