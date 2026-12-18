import { execSync } from 'node:child_process'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function parsePort(raw: string | undefined, fallback: number): number {
  const num = Number(raw)
  return Number.isInteger(num) && num >= 1 && num <= 65535 ? num : fallback
}

function resolveGitShortSha(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString('utf8')
      .trim()
  } catch {
    return 'prod'
  }
}

function versionManifestPlugin(buildId: string, builtAt: string): Plugin {
  const payload = JSON.stringify({ buildId, builtAt }, null, 2)
  return {
    name: 'polyville-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      })
    },
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
        res.end(payload)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanPath = (req.url ?? '').split('?')[0]
        if (cleanPath === '/' || cleanPath === '/index.html' || cleanPath === '/version.json') {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
        }
        next()
      })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const devPort = parsePort(env.VITE_PORT, 5173)
  const previewPort = parsePort(env.VITE_PREVIEW_PORT, 4173)
  const serverPort = parsePort(env.VITE_SERVER_PORT, 2567)
  const serverTarget = env.VITE_SERVER_INTERNAL_URL || `http://127.0.0.1:${serverPort}`

  const builtAt = new Date().toISOString()
  const buildId =
    command === 'build' ? `${resolveGitShortSha()}-${Date.now().toString(36)}` : 'dev'

  const proxyConfig = {
    '/colyseus': {
      target: serverTarget,
      changeOrigin: true,
      ws: true,
      rewrite: (path: string) => path.replace(/^\/colyseus/, ''),
    },
  }

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [react(), tailwindcss(), versionManifestPlugin(buildId, builtAt)],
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
