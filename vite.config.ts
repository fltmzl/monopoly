import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function parsePort(raw: string | undefined, fallback: number): number {
  const num = Number(raw)
  return Number.isInteger(num) && num >= 1 && num <= 65535 ? num : fallback
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const devPort = parsePort(env.VITE_PORT, 5173)
  const previewPort = parsePort(env.VITE_PREVIEW_PORT, 4173)
  const serverPort = parsePort(env.VITE_SERVER_PORT, 2567)
  const serverTarget = env.VITE_SERVER_INTERNAL_URL || `http://127.0.0.1:${serverPort}`

  const proxyConfig = {
    '/colyseus': {
      target: serverTarget,
      changeOrigin: true,
      ws: true,
      rewrite: (path: string) => path.replace(/^\/colyseus/, ''),
    },
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: true,
      port: devPort,
      allowedHosts: true,
      proxy: proxyConfig,
    },
    preview: {
      host: true,
      port: previewPort,
      allowedHosts: true,
      proxy: proxyConfig,
    },
  }
})
