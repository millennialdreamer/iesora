import { readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { css } from './tones'
const relative = (s: string) => fileURLToPath(new URL(s, import.meta.url))
export default defineConfig({
  mode: 'experience',
  root: relative('experience/'),
  envDir: false,
  publicDir: relative('public/'),
  plugins: [react()],
  css,
  define: {
    'import.meta.env.IESORA_CARTOGRAPHY': JSON.stringify(
      readdirSync(relative('experience/maps'))
        .filter((f) => /^(11|12|13)-\d+-\d+\.webp$/.test(f))
        .map((f) => f.slice(0, -5)),
    ),
    'import.meta.env.VITE_API_URL': JSON.stringify(''),
    'import.meta.env.VITE_OSM_TILE_URL': JSON.stringify('https://tile.openstreetmap.org/{z}/{x}/{y}.png'),
  },
  resolve: { alias: { '@iesora/shared': relative('../../packages/shared/src/index.ts') } },
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      output: { manualChunks: (id) => (id.includes('/maplibre-gl/') ? 'maplibre' : undefined) },
      treeshake: { moduleSideEffects: (id) => !id.endsWith('/packages/shared/src/validation.ts') },
    },
    outDir: relative('../../.local/experience-build'),
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1100,
  },
  preview: { host: '127.0.0.1', port: 5177, strictPort: true },
})
