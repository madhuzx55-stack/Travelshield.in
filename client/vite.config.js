import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5190, proxy: { '/api': { target: 'http://127.0.0.1:5000' } } },
  build: { outDir: '../server/public', emptyOutDir: true, chunkSizeWarningLimit: 3000 },
})
