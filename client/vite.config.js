import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // expõe na rede local (http://SEU-IP:4321 — ex.: celular)
    port: 4321,
    proxy: {
      '/api': 'http://localhost:3600',
      '/covers': 'http://localhost:3600',
    },
  },
  build: {
    // browsers-alvo são modernos (Chrome/Edge do Windows) — o polyfill
    // de modulepreload só adicionaria KB à toa
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        // vendors separados por pacote: carregam em paralelo e ficam em cache
        // entre atualizações do app (só o chunk de aplicação muda de hash).
        // Forma-função (o objeto { react: ['react'] } não casa com a
        // resolução do Vite 7 e gerava chunk vazio)
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-router') || id.includes('@remix-run')) return 'router';
          if (
            id.includes('react-dom') ||
            id.includes('scheduler') ||
            /node_modules[\\/]react[\\/]/.test(id)
          ) {
            return 'react';
          }
          if (id.includes('motion') || id.includes('framer')) return 'motion';
          return 'vendor';
        },
      },
    },
  },
});