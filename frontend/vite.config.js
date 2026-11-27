import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const BACKEND = 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Túneles HTTPS para probar en el celular (la realidad aumentada exige https): ngrok o Cloudflare
    allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app', '.trycloudflare.com'],
    // El frontend habla con Django a través de Vite: mismo origen, sin CORS.
    // changeOrigin: false conserva el Host, así Django arma las URLs de /media con este mismo origen.
    proxy: {
      '/graphql': { target: BACKEND, changeOrigin: false },
      '/media': { target: BACKEND, changeOrigin: false },
      '/pagos': { target: BACKEND, changeOrigin: false }, // aviso de pago de Libélula
    },
  },
})
