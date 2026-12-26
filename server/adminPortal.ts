import type { IncomingMessage, ServerResponse } from 'node:http'

const SCANNER_UA_PATTERNS = [
  /googlebot/i,
  /bingbot/i,
  /slurp/i,
  /duckduckbot/i,
  /baiduspider/i,
  /yandexbot/i,
  /sogou/i,
  /exabot/i,
  /facebot/i,
  /ia_archiver/i,
  /semrushbot/i,
  /ahrefsbot/i,
  /mj12bot/i,
  /dotbot/i,
  /petalbot/i,
  /bytespider/i,
  /gptbot/i,
  /claudebot/i,
  /ccbot/i,
  /scrapy/i,
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /gobuster/i,
  /dirbuster/i,
  /dirb/i,
  /ffuf/i,
  /wfuzz/i,
  /nuclei/i,
  /acunetix/i,
  /nessus/i,
  /openvas/i,
  /zgrab/i,
  /censys/i,
  /shodan/i,
  /httpx/i,
  /python-requests/i,
  /go-http-client/i,
  /libwww-perl/i,
  /^curl\//i,
  /^wget\//i,
]

const DECOY_PROBE_PATHS = new Set([
  '/admin',
  '/superadmin',
  '/administrator',
  '/wp-admin',
  '/wp-login.php',
  '/wp-content',
  '/phpmyadmin',
  '/pma',
  '/.env',
  '/.git',
  '/.git/config',
  '/cpanel',
  '/panel',
  '/console',
  '/xmlrpc.php',
  '/config.json',
  '/backup.sql',
])

export function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim()
  }
  return req.socket?.remoteAddress ?? 'unknown'
}

export function isSuspiciousCrawlerOrScanner(req: IncomingMessage): boolean {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : ''
  if (!ua) return true
  return SCANNER_UA_PATTERNS.some((pattern) => pattern.test(ua))
}

export function isDecoyProbePath(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false
  const cleanPath = rawUrl.split('?')[0].toLowerCase().replace(/\/+$/, '') || '/'
  if (DECOY_PROBE_PATHS.has(cleanPath)) return true
  if (
    cleanPath.startsWith('/wp-') ||
    cleanPath.startsWith('/.git') ||
    cleanPath.startsWith('/.env') ||
    cleanPath.startsWith('/phpmyadmin') ||
    cleanPath.startsWith('/superadmin') ||
    cleanPath.startsWith('/admin/')
  ) {
    return true
  }
  return false
}

export function applyAntiCrawlHeaders(res: ServerResponse, privateNoStore = false): void {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (privateNoStore) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
    res.setHeader('Pragma', 'no-cache')
  }
}

export interface RateLimiter {
  hit(key: string): { allowed: boolean; remaining: number; retryAfterSec: number }
  check(key: string): boolean
  reset(key: string): void
}

export function createSlidingRateLimiter(maxHits: number, windowMs: number): RateLimiter {
  const buckets = new Map<string, number[]>()

  const prune = (key: string, now: number): number[] => {
    const arr = buckets.get(key)
    if (!arr) return []
    const fresh = arr.filter((ts) => now - ts < windowMs)
    if (fresh.length === 0) {
      buckets.delete(key)
    } else {
      buckets.set(key, fresh)
    }
    return fresh
  }

  return {
    hit(key: string) {
      const now = Date.now()
      const fresh = prune(key, now)
      if (fresh.length >= maxHits) {
        const oldest = fresh[0] ?? now
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
        }
      }
      fresh.push(now)
      buckets.set(key, fresh)
      if (buckets.size > 2000) {
        for (const k of buckets.keys()) {
          prune(k, now)
        }
      }
      return {
        allowed: true,
        remaining: Math.max(0, maxHits - fresh.length),
        retryAfterSec: 0,
      }
    },
    check(key: string) {
      const now = Date.now()
      return prune(key, now).length < maxHits
    },
    reset(key: string) {
      buckets.delete(key)
    },
  }
}

export function normalizeAdminPortalPath(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  const cleaned = withLeading.replace(/\/+$/, '')
  if (!/^\/[a-zA-Z0-9_-]{8,64}$/.test(cleaned)) return ''
  return cleaned
}

export function renderAdminPortalHtml(): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex" />
  <meta name="referrer" content="no-referrer" />
  <title>Portal Manajemen Akun</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #060d18;
      --bg-2: #0a1425;
      --surface: rgba(13, 25, 44, 0.9);
      --surface-solid: #0d192c;
      --card: #102038;
      --card-2: #162b4a;
      --border: rgba(148, 163, 184, 0.16);
      --border-strong: rgba(148, 163, 184, 0.28);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --amber: #fbbf24;
      --emerald: #34d399;
      --sky: #38bdf8;
      --rose: #fb7185;
      --blue: #3b82f6;
    }
    * { box-sizing: border-box; }
    html { background-color: var(--bg); }
    body {
      margin: 0;
      min-height: 100dvh;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background-color: var(--bg);
      background-image:
        radial-gradient(900px 500px at 15% -10%, rgba(37, 99, 235, 0.18), transparent 60%),
        radial-gradient(700px 420px at 90% 0%, rgba(251, 191, 36, 0.10), transparent 55%);
      background-repeat: no-repeat;
      background-attachment: fixed;
      color: var(--text);
      -webkit-font-smoothing: antialiased;
    }
    h1, h2 { margin: 0; }
    p.sub { margin: 0; font-size: 13px; color: var(--muted); }
    .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .between { justify-content: space-between; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .hidden { display: none !important; }

    /* Inputs & Buttons */
    input, select {
      background: #07101f;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 12px;
      color: var(--text);
      font-size: 13px;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    input:focus, select:focus {
      border-color: var(--sky);
      box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.15);
    }
    button {
      cursor: pointer;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 8px 13px;
      font-weight: 700;
      font-size: 12.5px;
      background: var(--card-2);
      color: var(--text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: background 0.15s, border-color 0.15s, transform 0.1s, opacity 0.15s;
    }
    button:hover:not(:disabled) { border-color: var(--border-strong); filter: brightness(1.08); }
    button:active:not(:disabled) { transform: translateY(1px); }
    button:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-sm { padding: 6px 10px; font-size: 12px; border-radius: 8px; }
    .btn-pill { border-radius: 999px; padding: 7px 14px; }
    .btn-primary { background: linear-gradient(135deg, #2563eb, #1d4ed8); border-color: rgba(96, 165, 250, 0.6); color: #fff; }
    .btn-amber { background: linear-gradient(135deg, #d97706, #b45309); border-color: rgba(251, 191, 36, 0.55); color: #fff; }
    .btn-rose { background: linear-gradient(135deg, #be123c, #9f1239); border-color: rgba(251, 113, 133, 0.55); color: #fff; }
    .btn-emerald { background: linear-gradient(135deg, #059669, #047857); border-color: rgba(52, 211, 153, 0.55); color: #fff; }
    .btn-ghost { background: rgba(255,255,255,0.04); border-color: var(--border); color: var(--text); }

    /* Login Shell */
    .login-shell {
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .login-box {
      width: 100%;
      max-width: 400px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 22px;
      padding: 26px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.5);
      backdrop-filter: blur(16px);
    }
    .brand-mark {
      width: 38px;
      height: 38px;
      border-radius: 12px;
      background: linear-gradient(135deg, #f59e0b, #d97706);
      color: #0b1322;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 18px;
      box-shadow: 0 6px 20px rgba(245, 158, 11, 0.3);
      flex-shrink: 0;
    }
    .stack { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }

    /* App Shell (Desktop Sidebar + Center Content) */
    .app-shell {
      min-height: 100dvh;
      display: grid;
      grid-template-columns: 264px minmax(0, 1fr);
    }
    .sidebar {
      position: sticky;
      top: 0;
      height: 100dvh;
      display: flex;
      flex-direction: column;
      background: rgba(9, 18, 33, 0.92);
      border-right: 1px solid var(--border);
      padding: 20px 14px;
      backdrop-filter: blur(18px);
      z-index: 10;
    }
    .sb-brand {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 4px 8px 18px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 16px;
    }
    .sb-brand-title { font-size: 16px; font-weight: 800; color: var(--amber); letter-spacing: -0.01em; }
    .sb-brand-sub { font-size: 11px; color: var(--muted); font-weight: 600; }
    .sb-section-lbl {
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #64748b;
      padding: 0 10px 8px;
    }
    .sb-nav { display: flex; flex-direction: column; gap: 5px; }
    .nav-item {
      width: 100%;
      justify-content: space-between;
      padding: 10px 12px;
      border-radius: 12px;
      background: transparent;
      border: 1px solid transparent;
      color: #cbd5e1;
      font-size: 13px;
      font-weight: 700;
      text-align: left;
    }
    .nav-item:hover { background: rgba(255,255,255,0.05); border-color: transparent; color: #fff; }
    .nav-item.active {
      background: linear-gradient(135deg, rgba(37, 99, 235, 0.25), rgba(56, 189, 248, 0.12));
      border-color: rgba(96, 165, 250, 0.45);
      color: #fff;
      box-shadow: 0 6px 18px rgba(37, 99, 235, 0.16);
    }
    .nav-left { display: inline-flex; align-items: center; gap: 9px; }
    .nav-count {
      font-size: 11px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(255,255,255,0.08);
      color: #e2e8f0;
    }
    .nav-item.active .nav-count { background: rgba(56, 189, 248, 0.25); color: #bae6fd; }
    .sb-divider { height: 1px; background: var(--border); margin: 14px 6px; }
    .sb-footer {
      margin-top: auto;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .admin-pill {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 9px 10px;
      border-radius: 12px;
      background: rgba(255,255,255,0.035);
      border: 1px solid var(--border);
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--emerald);
      box-shadow: 0 0 8px rgba(52, 211, 153, 0.75);
      flex-shrink: 0;
    }
    .admin-meta { min-width: 0; }
    .admin-role { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--emerald); }
    .admin-name { font-size: 12.5px; font-weight: 700; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    /* Main Content Area */
    .main-area {
      min-width: 0;
      padding: 18px 26px 28px;
      display: flex;
      flex-direction: column;
    }
    .main-inner {
      width: 100%;
      max-width: 1220px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Dynamic Island Top Bar (Desktop) & Compact Top Strip (Mobile) */
    .island-bar-wrap {
      position: sticky;
      top: 12px;
      z-index: 20;
      display: flex;
      justify-content: center;
    }
    .island-bar {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 12px 9px 18px;
      border-radius: 999px;
      background: rgba(11, 22, 40, 0.84);
      border: 1px solid rgba(148, 163, 184, 0.22);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255,255,255,0.06);
      backdrop-filter: blur(18px);
    }
    .island-title-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .island-title { font-size: 14.5px; font-weight: 800; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .island-sub { font-size: 12px; color: var(--muted); white-space: nowrap; }
    .island-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .mobile-only { display: none; }

    /* KPI Stats */
    .stats {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .stat {
      position: relative;
      overflow: hidden;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px 16px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.22);
    }
    .stat::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: var(--accent, var(--sky));
      opacity: 0.8;
    }
    .stat .num { font-size: 26px; font-weight: 900; line-height: 1.15; letter-spacing: -0.02em; }
    .stat .lbl { font-size: 12px; color: var(--muted); margin-top: 4px; font-weight: 600; }

    /* Alerts */
    .alert {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      border-radius: 14px;
      padding: 11px 12px 11px 15px;
      font-size: 13px;
      font-weight: 600;
    }
    .alert-body { flex: 1; min-width: 0; }
    .alert-close {
      flex-shrink: 0;
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.16);
      color: inherit;
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 999px;
      font-size: 14px;
      line-height: 1;
    }
    .alert-close:hover { background: rgba(255,255,255,0.22); }
    .alert-err { background: rgba(190,18,60,0.22); border: 1px solid rgba(251,113,133,0.45); color: #fecdd3; }
    .alert-ok { background: rgba(5,150,105,0.22); border: 1px solid rgba(52,211,153,0.45); color: #a7f3d0; }

    /* Content Panel */
    .panel-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 16px;
      box-shadow: 0 18px 40px rgba(0,0,0,0.32);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 12px;
    }
    .toolbar-search { flex: 1 1 220px; min-width: 0; }
    .toolbar-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

    /* Table */
    .table-wrap {
      max-height: calc(100dvh - 355px);
      min-height: 240px;
      overflow-y: auto;
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: #081222;
    }
    table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; }
    thead th {
      position: sticky;
      top: 0;
      z-index: 2;
      background: rgba(13, 25, 44, 0.96);
      backdrop-filter: blur(8px);
      color: var(--muted);
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 12px 14px;
      border-bottom: 1px solid var(--border);
      text-align: left;
      white-space: nowrap;
    }
    tbody td {
      padding: 11px 14px;
      border-bottom: 1px solid rgba(255,255,255,0.055);
      vertical-align: middle;
    }
    tbody tr.data-row:nth-child(even) { background: rgba(255,255,255,0.016); }
    tbody tr.data-row:hover { background: rgba(56,189,248,0.075); }
    tbody tr.v-spacer td { padding: 0 !important; border: none !important; background: transparent !important; }

    .badge {
      display: inline-flex;
      align-items: center;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .b-warn { background: rgba(245,158,11,0.16); color: #fde68a; border: 1px solid rgba(245,158,11,0.42); }
    .b-sky { background: rgba(56,189,248,0.16); color: #bae6fd; border: 1px solid rgba(56,189,248,0.42); }
    .b-ok { background: rgba(16,185,129,0.16); color: #a7f3d0; border: 1px solid rgba(16,185,129,0.42); }

    .pager {
      margin-top: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12.5px;
      color: var(--muted);
      padding: 2px 2px 0;
    }
    .pager strong { color: var(--text); }

    /* Dashboard Analytics */
    .stat-sub { font-size: 11px; color: var(--muted); margin-top: 6px; display: flex; flex-wrap: wrap; gap: 6px; }
    .stat-chip {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255,255,255,0.06);
      color: #cbd5e1;
      font-weight: 700;
    }
    .dash-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      margin-top: 14px;
    }
    .dash-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 16px;
      box-shadow: 0 12px 28px rgba(0,0,0,0.24);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .dash-card-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .dash-card-title { font-size: 13.5px; font-weight: 800; color: #fff; }
    .dash-card-sub { font-size: 11px; color: var(--muted); font-weight: 600; }
    .bar-list { display: flex; flex-direction: column; gap: 10px; }
    .bar-item { display: flex; flex-direction: column; gap: 5px; }
    .bar-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12.5px; }
    .bar-track { height: 7px; border-radius: 999px; background: rgba(255,255,255,0.07); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #38bdf8, #3b82f6); transition: width 0.35s ease; }
    .health-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 4px; }
    .health-box { background: #081222; border: 1px solid var(--border); border-radius: 11px; padding: 9px 11px; }
    .health-val { font-size: 15px; font-weight: 800; color: var(--text); }
    .health-lbl { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .rank-list { display: flex; flex-direction: column; gap: 7px; }
    .rank-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 11px;
      background: #081222;
      border: 1px solid rgba(255,255,255,0.06);
      font-size: 12.5px;
    }
    .rank-pos {
      width: 24px;
      height: 24px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 900;
      background: rgba(255,255,255,0.08);
      color: var(--text);
      flex-shrink: 0;
    }
    .rank-pos.r1 { background: rgba(251,191,36,0.22); color: #fde68a; border: 1px solid rgba(251,191,36,0.5); }
    .rank-pos.r2 { background: rgba(148,163,184,0.22); color: #e2e8f0; border: 1px solid rgba(148,163,184,0.45); }
    .rank-pos.r3 { background: rgba(251,146,60,0.22); color: #fed7aa; border: 1px solid rgba(251,146,60,0.45); }
    .empty-mini { color: var(--muted); font-size: 12.5px; text-align: center; padding: 18px 8px; }
    .dash-card-full { grid-column: 1 / -1; }
    .seg-pills {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      background: #081222;
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 3px;
    }
    .seg-pill {
      border: 1px solid transparent;
      background: transparent;
      color: var(--muted);
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 800;
    }
    .seg-pill.active {
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      border-color: rgba(96, 165, 250, 0.55);
      color: #fff;
    }

    /* Modal (Ganti Password Admin) */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(2, 6, 23, 0.74);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
    }
    .modal-card {
      width: 100%;
      max-width: 420px;
      background: var(--surface-solid);
      border: 1px solid var(--border-strong);
      border-radius: 20px;
      padding: 20px;
      box-shadow: 0 24px 64px rgba(0,0,0,0.6);
    }

    /* Mobile Floating Dynamic Island Dock */
    .mobile-island-wrap {
      display: none;
    }

    @media (max-width: 900px) {
      .app-shell { grid-template-columns: 1fr; }
      .sidebar { display: none; }
      .mobile-only { display: inline-flex; }
      .main-area { padding: 12px 14px 96px; }
      .island-bar { padding: 8px 10px 8px 14px; }
      .island-sub { display: none; }
      .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .dash-grid { grid-template-columns: 1fr; }
      .stat { padding: 12px 13px; }
      .stat .num { font-size: 22px; }
      .panel-card { padding: 12px; border-radius: 16px; }
      .table-wrap { max-height: none; min-height: 180px; }

      .mobile-island-wrap {
        display: flex;
        position: fixed;
        left: 0;
        right: 0;
        bottom: max(14px, env(safe-area-inset-bottom));
        z-index: 40;
        justify-content: center;
        padding: 0 14px;
        pointer-events: none;
      }
      .mobile-island {
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px;
        border-radius: 999px;
        background: rgba(8, 17, 32, 0.92);
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255,255,255,0.05) inset;
        backdrop-filter: blur(20px);
        max-width: 100%;
      }
      .mi-btn {
        border: 1px solid transparent;
        background: transparent;
        color: #cbd5e1;
        border-radius: 999px;
        padding: 8px 13px;
        font-size: 12px;
        font-weight: 800;
        white-space: nowrap;
      }
      .mi-btn.active {
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        border-color: rgba(96, 165, 250, 0.6);
        color: #fff;
        box-shadow: 0 4px 14px rgba(37, 99, 235, 0.45);
      }
      .mi-count {
        font-size: 10.5px;
        padding: 1px 6px;
        border-radius: 999px;
        background: rgba(255,255,255,0.14);
      }
    }

    @media (max-width: 680px) {
      .toolbar { flex-direction: column; align-items: stretch; }
      .toolbar-controls { display: grid; grid-template-columns: 1fr auto; width: 100%; }
      .toolbar-controls .btn-full-m { grid-column: 1 / -1; }
      .table-wrap { padding: 8px; max-height: 58vh; }
      table, thead, tbody, tr.data-row, tr.data-row td { display: block; }
      thead { display: none; }
      tr.data-row {
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 10px 12px;
        margin-bottom: 8px;
        background: #0f1d32 !important;
      }
      tr.data-row td { border: none; padding: 3px 0; }
      .pager { justify-content: center; text-align: center; }
    }
  </style>
</head>
<body>
  <div id="loginView" class="login-shell">
    <div class="login-box">
      <div class="row" style="gap:12px;margin-bottom:10px;">
        <div class="brand-mark">&#9813;</div>
        <div>
          <h1 style="font-size:18px;color:var(--amber);">Portal Superadmin</h1>
          <p class="sub">PolyVille Control Console</p>
        </div>
      </div>
      <p class="sub" style="margin-bottom:4px;">Masuk menggunakan akun Superadmin untuk mengelola akun, password sementara, dan sesi tersimpan.</p>
      <div id="loginErr" class="alert alert-err hidden" style="margin-top:12px;"></div>
      <form id="loginForm" class="stack">
        <input id="loginUser" type="text" placeholder="Username Superadmin" autocomplete="username" required />
        <input id="loginPass" type="password" placeholder="Password" autocomplete="current-password" required />
        <button id="loginBtn" type="submit" class="btn-primary" style="padding:10px;">Masuk Portal</button>
      </form>
    </div>
  </div>

  <div id="dashView" class="app-shell hidden">
    <!-- Desktop Sidebar -->
    <aside class="sidebar">
      <div class="sb-brand">
        <div class="brand-mark">&#9813;</div>
        <div>
          <div class="sb-brand-title">PolyVille</div>
          <div class="sb-brand-sub">Superadmin Console</div>
        </div>
      </div>

      <div class="sb-section-lbl">Menu Utama</div>
      <nav class="sb-nav">
        <button id="tabDashboardBtn" type="button" class="nav-item active">
          <span class="nav-left"><span>&#128202;</span><span>Dashboard</span></span>
        </button>
        <button id="tabAccountsBtn" type="button" class="nav-item">
          <span class="nav-left"><span>&#128101;</span><span>Akun &amp; Password</span></span>
          <span id="tabAccCount" class="nav-count">0</span>
        </button>
        <button id="tabSavesBtn" type="button" class="nav-item">
          <span class="nav-left"><span>&#128190;</span><span>Sesi Tersimpan</span></span>
          <span id="tabSaveCount" class="nav-count">0</span>
        </button>
      </nav>

      <div class="sb-divider"></div>
      <div class="sb-section-lbl">Keamanan</div>
      <nav class="sb-nav">
        <button id="changeSelfPassBtn" type="button" class="nav-item">
          <span class="nav-left"><span>&#128274;</span><span>Ganti Password</span></span>
        </button>
      </nav>

      <div class="sb-footer">
        <div class="admin-pill">
          <span class="status-dot"></span>
          <div class="admin-meta">
            <div class="admin-role">Superadmin Aktif</div>
            <div id="adminName" class="admin-name mono">@admin</div>
          </div>
        </div>
        <button id="logoutBtn" type="button" class="btn-rose" style="width:100%;">Keluar</button>
      </div>
    </aside>

    <!-- Center Main Content -->
    <main class="main-area">
      <div class="main-inner">
        <!-- Floating Dynamic Island Header -->
        <div class="island-bar-wrap">
          <div class="island-bar">
            <div class="island-title-wrap">
              <span class="status-dot"></span>
              <span id="sectionTitle" class="island-title">Akun &amp; Password</span>
              <span id="islandAdminSub" class="island-sub mono"></span>
            </div>
            <div class="island-actions">
              <button id="refreshBtn" type="button" class="btn-ghost btn-pill btn-sm">&#8635; Segarkan</button>
              <button id="mobileLogoutBtn" type="button" class="btn-rose btn-pill btn-sm mobile-only">Keluar</button>
            </div>
          </div>
        </div>

        <!-- Dismissible Alerts -->
        <div id="dashErr" class="alert alert-err hidden">
          <div id="dashErrBody" class="alert-body"></div>
          <button id="dashErrClose" type="button" class="alert-close" aria-label="Tutup">&times;</button>
        </div>
        <div id="dashOk" class="alert alert-ok hidden">
          <div id="dashOkBody" class="alert-body"></div>
          <button id="dashOkClose" type="button" class="alert-close" aria-label="Tutup">&times;</button>
        </div>

        <!-- KPI Stats (shown on Accounts & Saves tabs) -->
        <div id="topStatsRow" class="stats hidden">
          <div class="stat" style="--accent: var(--blue);">
            <div id="statTotal" class="num">0</div>
            <div class="lbl">Total Akun</div>
          </div>
          <div class="stat" style="--accent: var(--amber);">
            <div id="statNoPass" class="num" style="color:var(--amber)">0</div>
            <div class="lbl">Belum Ada Password</div>
          </div>
          <div class="stat" style="--accent: var(--sky);">
            <div id="statMustChange" class="num" style="color:var(--sky)">0</div>
            <div class="lbl">Wajib Ganti Password</div>
          </div>
          <div class="stat" style="--accent: var(--emerald);">
            <div id="statSaves" class="num" style="color:var(--emerald)">0</div>
            <div class="lbl">Sesi Tersimpan</div>
          </div>
        </div>

        <!-- Dashboard Analytics Panel -->
        <section id="dashboardPanel">
          <div class="stats">
            <div class="stat" style="--accent: var(--blue);">
              <div id="dTotalPlayers" class="num">0</div>
              <div class="lbl">Total Pemain</div>
              <div class="stat-sub">
                <span id="dNew7d" class="stat-chip">+0 / 7h</span>
                <span id="dActive24h" class="stat-chip">0 aktif 24j</span>
              </div>
            </div>
            <div class="stat" style="--accent: var(--amber);">
              <div id="dTotalMatches" class="num" style="color:var(--amber)">0</div>
              <div class="lbl">Match Selesai</div>
              <div class="stat-sub">
                <span id="dMatches24h" class="stat-chip">0 hari ini</span>
                <span id="dAvgTurns" class="stat-chip">Rata2 0 giliran</span>
              </div>
            </div>
            <div class="stat" style="--accent: var(--emerald);">
              <div id="dLiveRooms" class="num" style="color:var(--emerald)">0</div>
              <div class="lbl">Room Aktif Sekarang</div>
              <div class="stat-sub">
                <span id="dTotalSaves" class="stat-chip">0 sesi tersimpan</span>
                <span id="dPausedSaves" class="stat-chip">0 dijeda</span>
              </div>
            </div>
            <div class="stat" style="--accent: var(--sky);">
              <div id="dGachaDraws" class="num" style="color:var(--sky)">0</div>
              <div class="lbl">Total Gacha Dadu</div>
              <div class="stat-sub">
                <span id="dDiceUnlocks" class="stat-chip">0 koleksi terbuka</span>
              </div>
            </div>
          </div>

          <div class="dash-grid">
            <div class="dash-card">
              <div class="dash-card-hdr">
                <span class="dash-card-title">&#127758; Distribusi Peta &amp; Server</span>
                <span id="dCacheBadge" class="dash-card-sub">Live</span>
              </div>
              <div id="dBoardBars" class="bar-list"></div>
              <div class="health-grid">
                <div class="health-box">
                  <div id="dUptime" class="health-val">-</div>
                  <div class="health-lbl">Uptime Server</div>
                </div>
                <div class="health-box">
                  <div id="dMemory" class="health-val">-</div>
                  <div class="health-lbl">RAM RSS / Heap</div>
                </div>
                <div class="health-box">
                  <div id="dAuthSessions" class="health-val">0</div>
                  <div class="health-lbl">Sesi Login (24j)</div>
                </div>
                <div class="health-box">
                  <div id="dNoPassCount" class="health-val" style="color:var(--amber)">0</div>
                  <div class="health-lbl">Akun Tanpa Password</div>
                </div>
              </div>
            </div>

            <div class="dash-card">
              <div class="dash-card-hdr">
                <span class="dash-card-title">&#127922; Dadu Paling Populer</span>
                <span id="dDiceCatalog" class="dash-card-sub">0 skin</span>
              </div>
              <div id="dTopDice" class="bar-list"></div>
            </div>

            <div class="dash-card dash-card-full">
              <div class="dash-card-hdr" style="flex-wrap:wrap;">
                <div>
                  <span class="dash-card-title">&#128293; Pemain Paling Sering Main</span>
                  <div class="dash-card-sub" style="margin-top:2px;">Jumlah match yang dimainkan per periode</div>
                </div>
                <div id="activePeriodPills" class="seg-pills">
                  <button type="button" class="seg-pill active" data-period="day">Hari Ini</button>
                  <button type="button" class="seg-pill" data-period="week">Minggu</button>
                  <button type="button" class="seg-pill" data-period="month">Bulan</button>
                  <button type="button" class="seg-pill" data-period="all">Semua</button>
                </div>
              </div>
              <div id="dMostActivePlayers" class="rank-list"></div>
            </div>

            <div class="dash-card">
              <div class="dash-card-hdr">
                <span class="dash-card-title">&#127942; Top 5 Juara</span>
                <span class="dash-card-sub">Berdasarkan total menang</span>
              </div>
              <div id="dTopPlayers" class="rank-list"></div>
            </div>

            <div class="dash-card">
              <div class="dash-card-hdr">
                <span class="dash-card-title">&#128337; Match Selesai Terakhir</span>
                <span id="dAvgPlayers" class="dash-card-sub">Rata2 0 pemain</span>
              </div>
              <div id="dRecentMatches" class="rank-list"></div>
            </div>
          </div>
        </section>

        <!-- Accounts Panel -->
        <section id="accountsPanel" class="panel-card hidden">
          <div class="toolbar">
            <input id="searchInput" type="search" class="toolbar-search" placeholder="Cari username..." />
            <div class="toolbar-controls">
              <select id="accFilterSelect" aria-label="Filter status password">
                <option value="all">Semua Status</option>
                <option value="no_pass">Belum Ada Password</option>
                <option value="must_change">Wajib Ganti</option>
                <option value="ok">Aman</option>
              </select>
              <select id="accPageSizeSelect" aria-label="Jumlah per halaman">
                <option value="15">15 / hal</option>
                <option value="30" selected>30 / hal</option>
                <option value="50">50 / hal</option>
                <option value="100">100 / hal</option>
                <option value="200">200 / hal</option>
              </select>
            </div>
          </div>

          <div id="accTableWrap" class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Status Password</th>
                  <th>Statistik</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody id="accTbody"></tbody>
            </table>
          </div>

          <div class="pager">
            <span id="accPagerInfo">Menampilkan 0 data</span>
            <div class="row">
              <button id="accPrevBtn" type="button" class="btn-sm">&lsaquo; Sebelumnya</button>
              <span id="accPageLabel">Hal 1 / 1</span>
              <button id="accNextBtn" type="button" class="btn-sm">Berikutnya &rsaquo;</button>
            </div>
          </div>
        </section>

        <!-- Saved Sessions Panel -->
        <section id="savesPanel" class="panel-card hidden">
          <div class="toolbar">
            <input id="saveSearchInput" type="search" class="toolbar-search" placeholder="Cari host, save ID, atau nama pemain..." />
            <div class="toolbar-controls">
              <select id="saveFilterSelect" aria-label="Filter status sesi">
                <option value="all">Semua Sesi</option>
                <option value="live">Aktif Bermain</option>
                <option value="paused">Dijeda / Non-Aktif</option>
              </select>
              <select id="savePageSizeSelect" aria-label="Jumlah sesi per halaman">
                <option value="15">15 / hal</option>
                <option value="30" selected>30 / hal</option>
                <option value="50">50 / hal</option>
                <option value="100">100 / hal</option>
                <option value="200">200 / hal</option>
              </select>
              <button id="purgeSavesBtn" type="button" class="btn-rose btn-sm btn-full-m">Hapus Non-Aktif</button>
            </div>
          </div>

          <div id="savesTableWrap" class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sesi &amp; Host</th>
                  <th>Detail Match</th>
                  <th>Status &amp; Update</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody id="savesTbody"></tbody>
            </table>
          </div>

          <div class="pager">
            <span id="savesPagerInfo">Menampilkan 0 sesi</span>
            <div class="row">
              <button id="savesPrevBtn" type="button" class="btn-sm">&lsaquo; Sebelumnya</button>
              <span id="savesPageLabel">Hal 1 / 1</span>
              <button id="savesNextBtn" type="button" class="btn-sm">Berikutnya &rsaquo;</button>
            </div>
          </div>
        </section>
      </div>
    </main>

    <!-- Mobile Bottom Dynamic Island Navigation -->
    <div class="mobile-island-wrap">
      <nav class="mobile-island" aria-label="Navigasi Portal">
        <button id="miDashboardBtn" type="button" class="mi-btn active">Dashboard</button>
        <button id="miAccountsBtn" type="button" class="mi-btn">
          Akun <span id="miAccCount" class="mi-count">0</span>
        </button>
        <button id="miSavesBtn" type="button" class="mi-btn">
          Sesi <span id="miSaveCount" class="mi-count">0</span>
        </button>
        <button id="miPassBtn" type="button" class="mi-btn" aria-label="Ganti Password">&#128274;</button>
      </nav>
    </div>
  </div>

  <!-- Modal Ganti Password Superadmin -->
  <div id="selfPassBox" class="modal-backdrop hidden">
    <div class="modal-card">
      <div class="row between" style="margin-bottom:12px;">
        <strong style="font-size:15px;color:var(--amber);">&#128274; Ganti Password Superadmin</strong>
        <button id="closeSelfPassBtn" type="button" class="alert-close" aria-label="Tutup">&times;</button>
      </div>
      <form id="selfPassForm" class="stack" style="margin-top:0;">
        <input id="currSelfPass" type="password" placeholder="Password saat ini" required />
        <input id="newSelfPass" type="password" placeholder="Password baru (min 6 karakter)" minlength="6" required />
        <div class="row" style="justify-content:flex-end;margin-top:4px;">
          <button id="cancelSelfPassBtn" type="button" class="btn-ghost">Batal</button>
          <button type="submit" class="btn-emerald">Simpan Password</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    (() => {
      const BASE = window.location.pathname.replace(/\\/+$/, '');
      const STORAGE_KEY = 'pv_sa_session_v1';
      let token = sessionStorage.getItem(STORAGE_KEY) || '';
      let adminUsername = '';
      let accItems = [];
      let accTotal = 0;
      let accTotalPages = 1;
      let saveItems = [];
      let saveTotal = 0;
      let saveTotalPages = 1;
      let savePausedTotal = 0;
      let activeTab = 'dashboard';
      let activePeriod = 'day';
      let mostActiveCache = { day: [], week: [], month: [], all: [] };
      let accountsLoaded = false;
      let savesLoaded = false;
      let accPage = 1;
      let accPageSize = 30;
      let accQuery = '';
      let accFilter = 'all';
      let savePage = 1;
      let savePageSize = 30;
      let saveQuery = '';
      let saveFilter = 'all';

      const $ = (id) => document.getElementById(id);
      const show = (el) => el.classList.remove('hidden');
      const hide = (el) => el.classList.add('hidden');

      function showDashErr(msg) {
        if (!msg) { hide($('dashErr')); return; }
        $('dashErrBody').textContent = msg;
        show($('dashErr'));
      }

      function showDashOk(msg, isHtml = false) {
        if (!msg) { hide($('dashOk')); return; }
        if (isHtml) $('dashOkBody').innerHTML = msg;
        else $('dashOkBody').textContent = msg;
        show($('dashOk'));
      }

      $('dashErrClose').addEventListener('click', () => hide($('dashErr')));
      $('dashOkClose').addEventListener('click', () => hide($('dashOk')));

      function debounce(fn, waitMs) {
        let timer = null;
        return (...args) => {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => fn(...args), waitMs);
        };
      }

      // Lightweight table virtualizer: renders only visible rows + overscan inside a fixed scroll container
      function createVirtualTable(wrapEl, tbodyEl, rowHeightPx, emptyText, renderRowHtml) {
        let currentItems = [];
        let lastRangeKey = '';
        let rafPending = false;
        const OVERSCAN = 6;

        function paint(force = false) {
          const total = currentItems.length;
          if (total === 0) {
            lastRangeKey = 'empty';
            tbodyEl.innerHTML =
              '<tr><td colspan="4" style="color:var(--muted);text-align:center;padding:24px;">' +
              esc(emptyText) +
              '</td></tr>';
            return;
          }
          const isMobileStack = window.innerWidth <= 680;
          const estRowH = isMobileStack ? Math.max(104, rowHeightPx + 42) : rowHeightPx;
          // Use virtualization whenever list exceeds 25 rows so DOM stays ultra-light
          if (total <= 25) {
            const key = 'all:' + total;
            if (!force && lastRangeKey === key) return;
            lastRangeKey = key;
            tbodyEl.innerHTML = currentItems.map(renderRowHtml).join('');
            return;
          }
          const scrollTop = wrapEl.scrollTop || 0;
          const viewH = wrapEl.clientHeight || 420;
          const start = Math.max(0, Math.floor(scrollTop / estRowH) - OVERSCAN);
          const visibleCount = Math.ceil(viewH / estRowH) + OVERSCAN * 2;
          const end = Math.min(total, start + visibleCount);
          const key = start + ':' + end + ':' + total;
          if (!force && lastRangeKey === key) return;
          lastRangeKey = key;

          const topH = start * estRowH;
          const botH = Math.max(0, (total - end) * estRowH);
          const parts = [];
          if (topH > 0) {
            parts.push('<tr class="v-spacer"><td colspan="4" style="height:' + topH + 'px;"></td></tr>');
          }
          for (let i = start; i < end; i += 1) {
            parts.push(renderRowHtml(currentItems[i]));
          }
          if (botH > 0) {
            parts.push('<tr class="v-spacer"><td colspan="4" style="height:' + botH + 'px;"></td></tr>');
          }
          tbodyEl.innerHTML = parts.join('');
        }

        wrapEl.addEventListener('scroll', () => {
          if (rafPending) return;
          rafPending = true;
          requestAnimationFrame(() => {
            rafPending = false;
            paint(false);
          });
        });

        return {
          setItems(items, resetScroll = false) {
            currentItems = items;
            if (resetScroll) wrapEl.scrollTop = 0;
            paint(true);
          },
        };
      }

      function showErr(el, msg) {
        if (!msg) { hide(el); return; }
        el.textContent = msg;
        show(el);
      }

      async function api(path, opts = {}) {
        const headers = Object.assign({}, opts.headers || {});
        if (token) headers['Authorization'] = 'Bearer ' + token;
        if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
        const res = await fetch(BASE + '/api' + path, Object.assign({}, opts, { headers }));
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || ('Error ' + res.status));
        return data;
      }

      function esc(str) {
        return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      }

      const accVirtual = createVirtualTable(
        $('accTableWrap'),
        $('accTbody'),
        54,
        'Tidak ada akun ditemukan.',
        (a) => {
          const isSelf = a.username.toLowerCase() === adminUsername.toLowerCase();
          const badge = !a.hasPassword
            ? '<span class="badge b-warn">Belum Ada Password</span>'
            : a.mustChangePassword
              ? '<span class="badge b-sky">Wajib Ganti</span>'
              : '<span class="badge b-ok">Aman</span>';
          const actions = isSelf
            ? '<span style="color:var(--muted);font-size:12px;">(Akun ini)</span>'
            : '<div class="row" style="gap:6px;">' +
                '<button type="button" class="btn-amber btn-sm" data-reset="' + esc(a.username) + '">Reset Password</button>' +
                '<button type="button" class="btn-rose btn-sm" data-del="' + esc(a.username) + '">Hapus</button>' +
              '</div>';
          return '<tr class="data-row">' +
            '<td><strong class="mono">@' + esc(a.username) + '</strong>' + (isSelf ? ' <span class="badge b-ok">ADMIN</span>' : '') + '</td>' +
            '<td>' + badge + '</td>' +
            '<td><strong>' + a.totalWins + '</strong> menang &bull; ' + a.totalMatches + ' main &bull; ' + a.unlockedCount + ' dadu</td>' +
            '<td>' + actions + '</td>' +
          '</tr>';
        }
      );

      function renderTable(resetScroll = false) {
        accVirtual.setItems(accItems, resetScroll);
        const startIdx = (accPage - 1) * accPageSize;
        const fromNum = accTotal === 0 ? 0 : startIdx + 1;
        const toNum = accTotal === 0 ? 0 : startIdx + accItems.length;
        $('accPagerInfo').innerHTML =
          'Menampilkan <strong>' + fromNum + '&ndash;' + toNum + '</strong> dari <strong>' + accTotal + '</strong> akun';
        $('accPageLabel').textContent = 'Hal ' + accPage + ' / ' + accTotalPages;
        $('accPrevBtn').disabled = accPage <= 1;
        $('accNextBtn').disabled = accPage >= accTotalPages;
      }

      function formatUptime(sec) {
        const s = Math.max(0, Math.floor(Number(sec) || 0));
        const d = Math.floor(s / 86400);
        const h = Math.floor((s % 86400) / 3600);
        const m = Math.floor((s % 3600) / 60);
        if (d > 0) return d + 'h ' + h + 'j ' + m + 'm';
        if (h > 0) return h + 'j ' + m + 'm';
        return m + 'm ' + (s % 60) + 'd';
      }

      function renderDashboard(data) {
        const acc = data.accounts || {};
        const mat = data.matches || {};
        const eco = data.economy || {};
        const sav = data.saves || {};
        const srv = data.server || {};

        $('dTotalPlayers').textContent = String(acc.total || 0);
        $('dNew7d').textContent = '+' + (acc.new7d || 0) + ' / 7h';
        $('dActive24h').textContent = (acc.active24h || 0) + ' aktif 24j';
        $('dTotalMatches').textContent = String(mat.total || 0);
        $('dMatches24h').textContent = (mat.last24h || 0) + ' hari ini';
        $('dAvgTurns').textContent = 'Rata2 ' + (mat.avgTurns || 0) + ' giliran';
        $('dLiveRooms').textContent = String(sav.live || 0);
        $('dTotalSaves').textContent = (sav.total || 0) + ' sesi';
        $('dPausedSaves').textContent = (sav.paused || 0) + ' dijeda';
        $('dGachaDraws').textContent = String(eco.totalGachaDraws || 0);
        $('dDiceUnlocks').textContent = (eco.totalDiceUnlocks || 0) + ' koleksi terbuka';
        $('dUptime').textContent = formatUptime(srv.uptimeSec);
        $('dMemory').textContent = (srv.rssMb || 0) + ' / ' + (srv.heapUsedMb || 0) + ' MB';
        $('dAuthSessions').textContent = String(acc.activeTokens24h || 0);
        $('dNoPassCount').textContent = String(acc.noPass || 0);
        $('dDiceCatalog').textContent = (eco.totalDiceCatalog || 0) + ' skin katalog';
        $('dAvgPlayers').textContent = 'Rata2 ' + (mat.avgPlayers || 0) + ' pemain';
        $('dCacheBadge').textContent = data.cached ? 'Cache 10s (Ringan)' : 'Fresh Query';

        // Sync sidebar & KPI counts
        $('statTotal').textContent = String(acc.total || 0);
        $('statNoPass').textContent = String(acc.noPass || 0);
        $('statMustChange').textContent = String(acc.mustChange || 0);
        $('statSaves').textContent = String(sav.total || 0);
        $('tabAccCount').textContent = String(acc.total || 0);
        $('miAccCount').textContent = String(acc.total || 0);
        $('tabSaveCount').textContent = String(sav.total || 0);
        $('miSaveCount').textContent = String(sav.total || 0);
        savePausedTotal = Number(sav.paused || 0);

        const bc = sav.boardCounts || {};
        const boardRows = [
          { label: 'Klasik 40', val: Number(bc.standard_40 || 0), color: 'linear-gradient(90deg,#38bdf8,#2563eb)' },
          { label: 'Tropical 56', val: Number(bc.mega_56 || 0), color: 'linear-gradient(90deg,#34d399,#059669)' },
          { label: 'Jawa Tengah 56', val: Number(bc.jateng_56 || 0), color: 'linear-gradient(90deg,#fbbf24,#d97706)' },
        ];
        const maxBoard = Math.max(1, ...boardRows.map((b) => b.val));
        $('dBoardBars').innerHTML = boardRows
          .map(
            (b) =>
              '<div class="bar-item">' +
              '<div class="bar-top"><span>' + esc(b.label) + '</span><strong>' + b.val + ' sesi</strong></div>' +
              '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round((b.val / maxBoard) * 100) + '%;background:' + b.color + ';"></div></div>' +
              '</div>',
          )
          .join('');

        const topDice = Array.isArray(data.topDice) ? data.topDice : [];
        if (topDice.length === 0) {
          $('dTopDice').innerHTML = '<div class="empty-mini">Belum ada data dadu dipakai.</div>';
        } else {
          const maxDice = Math.max(1, ...topDice.map((d) => d.count));
          $('dTopDice').innerHTML = topDice
            .map(
              (d) =>
                '<div class="bar-item">' +
                '<div class="bar-top"><span><strong>' + esc(d.name) + '</strong> <span class="badge b-sky" style="margin-left:4px;font-size:10px;padding:1px 6px;">' + esc(d.rarity) + '</span></span><strong>' + d.count + ' pemain</strong></div>' +
                '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round((d.count / maxDice) * 100) + '%;"></div></div>' +
                '</div>',
            )
            .join('');
        }

        const topPlayers = Array.isArray(data.topPlayers) ? data.topPlayers : [];
        if (topPlayers.length === 0) {
          $('dTopPlayers').innerHTML = '<div class="empty-mini">Belum ada pemain terdaftar.</div>';
        } else {
          $('dTopPlayers').innerHTML = topPlayers
            .map(
              (p, i) =>
                '<div class="rank-item">' +
                '<div class="row" style="gap:9px;min-width:0;">' +
                '<span class="rank-pos ' + (i === 0 ? 'r1' : i === 1 ? 'r2' : i === 2 ? 'r3' : '') + '">#' + (i + 1) + '</span>' +
                '<strong class="mono">@' + esc(p.username) + '</strong>' +
                '</div>' +
                '<div style="text-align:right;font-size:12px;">' +
                '<strong style="color:var(--amber);">' + p.totalWins + ' menang</strong>' +
                '<span style="color:var(--muted);"> &bull; ' + p.totalMatches + ' main (' + p.winRate + '%)</span>' +
                '</div>' +
                '</div>',
            )
            .join('');
        }

        mostActiveCache = data.mostActivePlayers || { day: [], week: [], month: [], all: [] };
        renderMostActivePlayers();

        const recent = Array.isArray(data.recentMatches) ? data.recentMatches : [];
        if (recent.length === 0) {
          $('dRecentMatches').innerHTML = '<div class="empty-mini">Belum ada riwayat match selesai.</div>';
        } else {
          $('dRecentMatches').innerHTML = recent
            .map(
              (m) =>
                '<div class="rank-item">' +
                '<div style="min-width:0;">' +
                '<div><strong class="mono">' + esc(m.roomCode) + '</strong> &bull; Juara: <strong style="color:var(--emerald);">' + esc(m.winnerUsername) + '</strong></div>' +
                '<div style="font-size:11px;color:var(--muted);margin-top:2px;">' + m.playerCount + ' pemain (' + m.humanCount + ' human) &bull; ' + m.turnNumber + ' giliran</div>' +
                '</div>' +
                '<div style="font-size:11px;color:var(--muted);white-space:nowrap;">' + esc(formatTime(m.finishedAt)) + '</div>' +
                '</div>',
            )
            .join('');
        }
      }

      function renderMostActivePlayers() {
        const list = Array.isArray(mostActiveCache[activePeriod]) ? mostActiveCache[activePeriod] : [];
        const periodLabel =
          activePeriod === 'day'
            ? '24 jam terakhir'
            : activePeriod === 'week'
              ? '7 hari terakhir'
              : activePeriod === 'month'
                ? '30 hari terakhir'
                : 'semua waktu';
        const pills = $('activePeriodPills').querySelectorAll('.seg-pill');
        pills.forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-period') === activePeriod);
        });
        if (list.length === 0) {
          $('dMostActivePlayers').innerHTML =
            '<div class="empty-mini">Belum ada aktivitas match pada periode ' + periodLabel + '.</div>';
          return;
        }
        $('dMostActivePlayers').innerHTML = list
          .map(
            (p, i) =>
              '<div class="rank-item">' +
              '<div class="row" style="gap:9px;min-width:0;">' +
              '<span class="rank-pos ' + (i === 0 ? 'r1' : i === 1 ? 'r2' : i === 2 ? 'r3' : '') + '">#' + (i + 1) + '</span>' +
              '<div><strong class="mono">@' + esc(p.username) + '</strong>' +
              (p.lastPlayedAt
                ? '<div style="font-size:11px;color:var(--muted);">Terakhir main: ' + esc(formatTime(p.lastPlayedAt)) + '</div>'
                : '') +
              '</div></div>' +
              '<div style="text-align:right;font-size:12px;">' +
              '<strong style="color:var(--sky);">' + p.matches + ' match</strong>' +
              '<span style="color:var(--muted);"> &bull; ' + p.wins + ' menang</span>' +
              '</div>' +
              '</div>',
          )
          .join('');
      }

      $('activePeriodPills').addEventListener('click', (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const p = target.getAttribute('data-period');
        if (!p) return;
        activePeriod = p;
        renderMostActivePlayers();
      });

      async function fetchDashboard(forceRefresh = false) {
        const data = await api('/dashboard' + (forceRefresh ? '?refresh=1' : ''));
        adminUsername = data.adminUsername || adminUsername;
        $('adminName').textContent = '@' + adminUsername;
        $('islandAdminSub').textContent = '@' + adminUsername;
        renderDashboard(data);
      }

      function setTab(next) {
        activeTab = next;
        $('tabDashboardBtn').classList.toggle('active', next === 'dashboard');
        $('tabAccountsBtn').classList.toggle('active', next === 'accounts');
        $('tabSavesBtn').classList.toggle('active', next === 'saves');
        $('miDashboardBtn').classList.toggle('active', next === 'dashboard');
        $('miAccountsBtn').classList.toggle('active', next === 'accounts');
        $('miSavesBtn').classList.toggle('active', next === 'saves');

        hide($('dashboardPanel'));
        hide($('accountsPanel'));
        hide($('savesPanel'));
        if (next === 'dashboard') {
          hide($('topStatsRow'));
          show($('dashboardPanel'));
          $('sectionTitle').textContent = 'Dashboard Statistik';
        } else if (next === 'saves') {
          show($('topStatsRow'));
          show($('savesPanel'));
          $('sectionTitle').textContent = 'Sesi Tersimpan';
          if (!savesLoaded) {
            void fetchSavesPage(true).catch((err) => showDashErr(err.message));
          } else {
            renderSavesTable(false);
          }
        } else {
          show($('topStatsRow'));
          show($('accountsPanel'));
          $('sectionTitle').textContent = 'Akun & Password';
          if (!accountsLoaded) {
            void fetchAccountsPage(true).catch((err) => showDashErr(err.message));
          } else {
            renderTable(false);
          }
        }
      }

      function formatBoardPreset(preset) {
        if (preset === 'jateng_56') return 'Jawa Tengah 56';
        if (preset === 'mega_56') return 'Tropical 56';
        return 'Klasik 40';
      }

      function formatTime(ms) {
        if (!ms) return '-';
        try {
          return new Date(ms).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          });
        } catch {
          return String(ms);
        }
      }

      const savesVirtual = createVirtualTable(
        $('savesTableWrap'),
        $('savesTbody'),
        64,
        'Tidak ada sesi tersimpan.',
        (s) => {
          const hostLabel = s.hostUsername ? '@' + esc(s.hostUsername) : 'Tanpa Host';
          const playerNames = (s.players || [])
            .map((p) => esc(p.name) + (p.isBot ? ' (Bot)' : ''))
            .join(', ');
          const isLive = Boolean(s.hasConnectedClient);
          const statusBadge = isLive
            ? '<span class="badge b-ok">Aktif (' + esc(s.activeRoomId || '') + ')</span>'
            : '<span class="badge b-warn">Dijeda / Tersimpan</span>';
          const actionHtml = isLive
            ? '<span style="color:var(--muted);font-size:12px;">Sedang main</span>'
            : '<button type="button" class="btn-rose btn-sm" data-del-save="' + esc(s.saveId) + '">Hapus Sesi</button>';
          return (
            '<tr class="data-row">' +
            '<td><strong class="mono">' +
            esc(s.saveId) +
            '</strong><div style="font-size:12px;color:var(--amber);margin-top:2px;">Host: ' +
            hostLabel +
            '</div></td>' +
            '<td><div><strong>' +
            esc(formatBoardPreset(s.boardPreset)) +
            '</strong> &bull; Giliran #' +
            (s.turnNumber || 1) +
            '</div><div style="font-size:12px;color:var(--muted);margin-top:2px;">' +
            (playerNames || '-') +
            '</div></td>' +
            '<td>' +
            statusBadge +
            '<div style="font-size:12px;color:var(--muted);margin-top:4px;">' +
            esc(formatTime(s.updatedAt)) +
            '</div></td>' +
            '<td>' +
            actionHtml +
            '</td>' +
            '</tr>'
          );
        }
      );

      function renderSavesTable(resetScroll = false) {
        savesVirtual.setItems(saveItems, resetScroll);
        const startIdx = (savePage - 1) * savePageSize;
        const fromNum = saveTotal === 0 ? 0 : startIdx + 1;
        const toNum = saveTotal === 0 ? 0 : startIdx + saveItems.length;
        $('savesPagerInfo').innerHTML =
          'Menampilkan <strong>' + fromNum + '&ndash;' + toNum + '</strong> dari <strong>' + saveTotal + '</strong> sesi';
        $('savesPageLabel').textContent = 'Hal ' + savePage + ' / ' + saveTotalPages;
        $('savesPrevBtn').disabled = savePage <= 1;
        $('savesNextBtn').disabled = savePage >= saveTotalPages;
      }

      async function fetchAccountsPage(resetScroll = false) {
        const qs = new URLSearchParams({
          page: String(accPage),
          limit: String(accPageSize),
          q: accQuery,
          filter: accFilter,
        });
        const accData = await api('/accounts?' + qs.toString());
        adminUsername = accData.adminUsername || adminUsername;
        $('adminName').textContent = '@' + adminUsername;
        $('islandAdminSub').textContent = '@' + adminUsername;
        accItems = Array.isArray(accData.accounts) ? accData.accounts : [];
        accTotal = Number(accData.total ?? accItems.length);
        accPage = Number(accData.page ?? accPage);
        accTotalPages = Number(accData.totalPages ?? 1);
        const st = accData.stats || { total: accTotal, noPass: 0, mustChange: 0 };
        $('statTotal').textContent = String(st.total);
        $('statNoPass').textContent = String(st.noPass);
        $('statMustChange').textContent = String(st.mustChange);
        $('tabAccCount').textContent = String(st.total);
        $('miAccCount').textContent = String(st.total);
        accountsLoaded = true;
        renderTable(resetScroll);
      }

      async function fetchSavesPage(resetScroll = false) {
        const qs = new URLSearchParams({
          page: String(savePage),
          limit: String(savePageSize),
          q: saveQuery,
          filter: saveFilter,
        });
        const saveData = await api('/saves?' + qs.toString());
        saveItems = Array.isArray(saveData.saves) ? saveData.saves : [];
        saveTotal = Number(saveData.total ?? saveItems.length);
        savePage = Number(saveData.page ?? savePage);
        saveTotalPages = Number(saveData.totalPages ?? 1);
        const st = saveData.stats || { total: saveTotal, live: 0, paused: saveTotal };
        savePausedTotal = Number(st.paused ?? 0);
        $('statSaves').textContent = String(st.total);
        $('tabSaveCount').textContent = String(st.total);
        $('miSaveCount').textContent = String(st.total);
        savesLoaded = true;
        renderSavesTable(resetScroll);
      }

      async function loadAccounts(forceRefresh = false) {
        showDashErr('');
        try {
          if (activeTab === 'dashboard') {
            await fetchDashboard(forceRefresh);
          } else if (activeTab === 'saves') {
            await fetchSavesPage(false);
          } else {
            await fetchAccountsPage(false);
          }
          hide($('loginView'));
          show($('dashView'));
          setTab(activeTab);
        } catch (err) {
          token = '';
          sessionStorage.removeItem(STORAGE_KEY);
          hide($('dashView'));
          show($('loginView'));
          showErr($('loginErr'), err.message);
        }
      }

      $('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        showErr($('loginErr'), '');
        $('loginBtn').disabled = true;
        try {
          const data = await api('/login', {
            method: 'POST',
            body: JSON.stringify({
              username: $('loginUser').value.trim(),
              password: $('loginPass').value,
            }),
          });
          token = data.authToken;
          adminUsername = data.profile.username;
          sessionStorage.setItem(STORAGE_KEY, token);
          $('loginPass').value = '';
          await loadAccounts();
        } catch (err) {
          showErr($('loginErr'), err.message);
        } finally {
          $('loginBtn').disabled = false;
        }
      });

      $('refreshBtn').addEventListener('click', () => loadAccounts(true));
      $('searchInput').addEventListener(
        'input',
        debounce(() => {
          accQuery = ($('searchInput').value || '').trim().toLowerCase();
          accPage = 1;
          void fetchAccountsPage(true).catch((err) => showDashErr(err.message));
        }, 220),
      );
      $('accFilterSelect').addEventListener('change', () => {
        accFilter = $('accFilterSelect').value || 'all';
        accPage = 1;
        void fetchAccountsPage(true).catch((err) => showDashErr(err.message));
      });
      $('accPageSizeSelect').addEventListener('change', () => {
        accPageSize = Number($('accPageSizeSelect').value) || 30;
        accPage = 1;
        void fetchAccountsPage(true).catch((err) => showDashErr(err.message));
      });
      $('accPrevBtn').addEventListener('click', () => {
        if (accPage > 1) {
          accPage -= 1;
          void fetchAccountsPage(true).catch((err) => showDashErr(err.message));
        }
      });
      $('accNextBtn').addEventListener('click', () => {
        if (accPage < accTotalPages) {
          accPage += 1;
          void fetchAccountsPage(true).catch((err) => showDashErr(err.message));
        }
      });

      $('saveSearchInput').addEventListener(
        'input',
        debounce(() => {
          saveQuery = ($('saveSearchInput').value || '').trim().toLowerCase();
          savePage = 1;
          void fetchSavesPage(true).catch((err) => showDashErr(err.message));
        }, 220),
      );
      $('saveFilterSelect').addEventListener('change', () => {
        saveFilter = $('saveFilterSelect').value || 'all';
        savePage = 1;
        void fetchSavesPage(true).catch((err) => showDashErr(err.message));
      });
      $('savePageSizeSelect').addEventListener('change', () => {
        savePageSize = Number($('savePageSizeSelect').value) || 30;
        savePage = 1;
        void fetchSavesPage(true).catch((err) => showDashErr(err.message));
      });
      $('savesPrevBtn').addEventListener('click', () => {
        if (savePage > 1) {
          savePage -= 1;
          void fetchSavesPage(true).catch((err) => showDashErr(err.message));
        }
      });
      $('savesNextBtn').addEventListener('click', () => {
        if (savePage < saveTotalPages) {
          savePage += 1;
          void fetchSavesPage(true).catch((err) => showDashErr(err.message));
        }
      });
      $('tabDashboardBtn').addEventListener('click', () => {
        setTab('dashboard');
        void fetchDashboard(false).catch((err) => showDashErr(err.message));
      });
      $('miDashboardBtn').addEventListener('click', () => {
        setTab('dashboard');
        void fetchDashboard(false).catch((err) => showDashErr(err.message));
      });
      $('tabAccountsBtn').addEventListener('click', () => setTab('accounts'));
      $('tabSavesBtn').addEventListener('click', () => setTab('saves'));
      $('miAccountsBtn').addEventListener('click', () => setTab('accounts'));
      $('miSavesBtn').addEventListener('click', () => setTab('saves'));
      $('miPassBtn').addEventListener('click', () => show($('selfPassBox')));
      $('purgeSavesBtn').addEventListener('click', async () => {
        const nonActiveCount = savePausedTotal;
        if (nonActiveCount === 0) {
          showDashOk('Tidak ada sesi non-aktif yang perlu dibersihkan.');
          return;
        }
        if (!window.confirm('Yakin hapus permanen ' + nonActiveCount + ' sesi tersimpan yang tidak sedang dimainkan?')) {
          return;
        }
        showDashErr('');
        showDashOk('');
        try {
          const res = await api('/saves', { method: 'DELETE' });
          showDashOk(
            'Berhasil menghapus ' +
              res.deletedCount +
              ' sesi tersimpan' +
              (res.skippedActive > 0 ? ' (' + res.skippedActive + ' sesi aktif dilewati).' : '.'),
          );
          await loadAccounts();
        } catch (err) {
          showDashErr(err.message);
        }
      });
      $('savesTbody').addEventListener('click', async (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const delSaveId = target.getAttribute('data-del-save');
        if (!delSaveId) return;
        if (!window.confirm('Yakin hapus permanen sesi ' + delSaveId + '?')) return;
        showDashErr('');
        showDashOk('');
        try {
          await api('/saves/' + encodeURIComponent(delSaveId), { method: 'DELETE' });
          showDashOk('Sesi ' + delSaveId + ' berhasil dihapus permanen.');
          await loadAccounts();
        } catch (err) {
          showDashErr(err.message);
        }
      });
      $('changeSelfPassBtn').addEventListener('click', () => show($('selfPassBox')));
      $('closeSelfPassBtn').addEventListener('click', () => hide($('selfPassBox')));
      $('cancelSelfPassBtn').addEventListener('click', () => hide($('selfPassBox')));
      $('selfPassBox').addEventListener('click', (e) => {
        if (e.target === $('selfPassBox')) hide($('selfPassBox'));
      });

      $('selfPassForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        showDashErr('');
        showDashOk('');
        try {
          await api('/change-password', {
            method: 'POST',
            body: JSON.stringify({
              currentPassword: $('currSelfPass').value,
              newPassword: $('newSelfPass').value,
            }),
          });
          $('currSelfPass').value = '';
          $('newSelfPass').value = '';
          hide($('selfPassBox'));
          showDashOk('Password Superadmin berhasil diperbarui!');
        } catch (err) {
          showDashErr(err.message);
        }
      });

      async function doLogout() {
        try { await api('/logout', { method: 'POST' }); } catch {}
        token = '';
        sessionStorage.removeItem(STORAGE_KEY);
        hide($('dashView'));
        show($('loginView'));
      }
      $('logoutBtn').addEventListener('click', doLogout);
      $('mobileLogoutBtn').addEventListener('click', doLogout);

      $('accTbody').addEventListener('click', async (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const resetUser = target.getAttribute('data-reset');
        const delUser = target.getAttribute('data-del');
        if (resetUser) {
          const custom = window.prompt(
            'Set password sementara untuk @' + resetUser + '\\n(Kosongkan & klik OK untuk generate acak 8 karakter):',
            ''
          );
          if (custom === null) return;
          showDashErr('');
          showDashOk('');
          try {
            const res = await api('/accounts/' + encodeURIComponent(resetUser) + '/temp-password', {
              method: 'POST',
              body: JSON.stringify({ tempPassword: custom.trim() || undefined }),
            });
            showDashOk(
              'Password sementara untuk <strong class="mono">@' + esc(res.username) +
                '</strong>: <code class="mono" style="background:#08111f;padding:3px 8px;border-radius:6px;font-size:15px;color:#fde68a;">' +
                esc(res.temporaryPassword) +
                '</code> <button type="button" id="copyTempBtn" style="margin-left:8px;padding:4px 10px;">Salin</button>' +
                '<div style="margin-top:4px;font-size:12px;opacity:0.9;">User akan otomatis diminta mengganti password saat login.</div>',
              true,
            );
            const copyBtn = $('copyTempBtn');
            if (copyBtn) {
              copyBtn.addEventListener('click', () => {
                navigator.clipboard?.writeText(res.temporaryPassword);
                copyBtn.textContent = 'Tersalin!';
              });
            }
            await loadAccounts();
          } catch (err) {
            showDashErr(err.message);
          }
        } else if (delUser) {
          if (!window.confirm('Yakin hapus permanen akun @' + delUser + '?')) return;
          showDashErr('');
          showDashOk('');
          try {
            await api('/accounts/' + encodeURIComponent(delUser), { method: 'DELETE' });
            showDashOk('Akun @' + delUser + ' berhasil dihapus permanen.');
            await loadAccounts();
          } catch (err) {
            showDashErr(err.message);
          }
        }
      });

      if (token) {
        loadAccounts();
      }
    })();
  </script>
</body>
</html>`
}
