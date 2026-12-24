import { defineConfig } from 'vite'

// Relativ base, så siden også virker i en undermappe (GitHub Pages).
export default defineConfig({ base: './', worker: { format: 'es' }, build: { chunkSizeWarningLimit: 1500 } })
