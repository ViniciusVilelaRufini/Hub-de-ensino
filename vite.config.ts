import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    // Espera o arquivo terminar de ser gravado; sem isso, o Windows pode entregar uma versão vazia.
    watch: { awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } },
    host: '127.0.0.1',
    // O servidor só aceita pedidos da 5173: outra porta daria erro em tudo.
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  test: {
    // Testes de tela pedem jsdom com o comentário `// @vitest-environment jsdom`.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
