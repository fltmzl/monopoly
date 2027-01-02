import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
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

function computeDirContentHash(dirPath: string): string {
  if (!existsSync(dirPath)) return '0'
  const hash = createHash('sha1')
  const walk = (current: string) => {
    const entries = readdirSync(current).sort()
    for (const name of entries) {
      const full = resolve(current, name)
      const st = statSync(full)
      if (st.isDirectory()) {
        walk(full)
      } else if (st.isFile()) {
        hash.update(full.slice(dirPath.length))
        hash.update(readFileSync(full))
      }
    }
  }
  walk(dirPath)
  return hash.digest('hex').slice(0, 8)
}

function versionManifestPlugin(buildId: string, builtAt: string, adminPortalPath: string): Plugin {
  const payload = JSON.stringify({ buildId, builtAt }, null, 2)
  const ALLOWED_EXACT_PATHS = new Set([
    '/',
    '/index.html',
    '/version.json',
    '/robots.txt',
    '/favicon.ico',
    '/favicon.svg',
  ])
  const ALLOWED_PREFIXES = [
    '/assets/',
    '/audio/',
    '/dice-skins/',
    '/fonts/',
    '/landmarks/',
    '/logos/',
    '/maps/',
    '/tokens/',
    '/colyseus',
  ]
  const loadNotFoundHtml = (): string => {
    for (const candidate of [resolve(process.cwd(), 'dist/404.html'), resolve(process.cwd(), 'public/404.html')]) {
      if (existsSync(candidate)) {
        return readFileSync(candidate, 'utf8')
      }
    }
    return 'Not Found'
  }

  const isAllowedPreviewPath = (cleanPath: string): boolean => {
    if (ALLOWED_EXACT_PATHS.has(cleanPath)) return true
    if (ALLOWED_PREFIXES.some((prefix) => cleanPath.startsWith(prefix))) return true
    if (
      adminPortalPath &&
      (cleanPath === adminPortalPath || cleanPath.startsWith(`${adminPortalPath}/`))
    ) {
      return true
    }
    return false
  }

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
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.setHeader('X-Frame-Options', 'DENY')
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
        res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
        const cleanPath = (req.url ?? '/').split('?')[0] || '/'
        if (!isAllowedPreviewPath(cleanPath)) {
          res.statusCode = 404
          res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
          const accept = String(req.headers?.accept ?? '')
          const looksLikeProbe = /\/\.|\.(php|env|git|sql|bak|ini|yml|yaml|json|xml|txt)$/i.test(cleanPath)
          if (accept.includes('text/html') && !looksLikeProbe) {
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(loadNotFoundHtml())
          } else {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8')
            res.end('Not Found')
          }
          return
        }
        if (cleanPath === '/' || cleanPath === '/index.html' || cleanPath === '/version.json') {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
        } else if (cleanPath.startsWith('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else if (
          cleanPath.startsWith('/landmarks/') ||
          cleanPath.startsWith('/dice-skins/') ||
          cleanPath.startsWith('/logos/') ||
          cleanPath.startsWith('/maps/') ||
          cleanPath.startsWith('/tokens/') ||
          cleanPath.startsWith('/audio/') ||
          cleanPath.startsWith('/fonts/')
        ) {
          const hasVersionQuery = (req.url ?? '').includes('?v=')
          res.setHeader(
            'Cache-Control',
            hasVersionQuery
              ? 'public, max-age=31536000, immutable'
              : 'no-cache',
          )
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
  const publicAssetHashes: Record<string, string> = {
    '/dice-skins/': computeDirContentHash(resolve(process.cwd(), 'public/dice-skins')),
    '/landmarks/': computeDirContentHash(resolve(process.cwd(), 'public/landmarks')),
    '/maps/': computeDirContentHash(resolve(process.cwd(), 'public/maps')),
    '/logos/': computeDirContentHash(resolve(process.cwd(), 'public/logos')),
    '/audio/': computeDirContentHash(resolve(process.cwd(), 'public/audio')),
    '/fonts/': computeDirContentHash(resolve(process.cwd(), 'public/fonts')),
  }

  const proxyConfig: Record<
    string,
    { target: string; changeOrigin: boolean; ws?: boolean; rewrite?: (path: string) => string }
  > = {
    '/colyseus': {
      target: serverTarget,
      changeOrigin: true,
      ws: true,
      rewrite: (path: string) => path.replace(/^\/colyseus/, ''),
    },
  }
  const rawAdminPath = (env.ADMIN_PORTAL_PATH || '').trim()
  const validAdminPath = /^\/[a-zA-Z0-9_-]{8,64}$/.test(rawAdminPath) ? rawAdminPath : ''
  if (validAdminPath) {
    proxyConfig[validAdminPath] = {
      target: serverTarget,
      changeOrigin: true,
    }
  }

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __PUBLIC_ASSET_HASHES__: JSON.stringify(publicAssetHashes),
    },
    plugins: [react(), tailwindcss(), versionManifestPlugin(buildId, builtAt, validAdminPath)],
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
