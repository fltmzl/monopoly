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
      --bg: #08111f;
      --card: #0f1d32;
      --card-2: #142642;
      --border: rgba(255,255,255,0.12);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --amber: #fbbf24;
      --emerald: #34d399;
      --sky: #38bdf8;
      --rose: #fb7185;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: radial-gradient(circle at top, #13284a 0%, var(--bg) 55%);
      color: var(--text);
      padding: 20px;
    }
    .wrap { max-width: 960px; margin: 0 auto; }
    .card {
      background: rgba(15, 29, 50, 0.92);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 20px;
      box-shadow: 0 20px 40px rgba(0,0,0,0.4);
    }
    h1 { margin: 0 0 6px; font-size: 20px; color: var(--amber); }
    p.sub { margin: 0; font-size: 13px; color: var(--muted); }
    .row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .between { justify-content: space-between; }
    input {
      background: #08111f;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      color: var(--text);
      font-size: 14px;
      outline: none;
    }
    input:focus { border-color: var(--sky); }
    button {
      cursor: pointer;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 14px;
      font-weight: 700;
      font-size: 13px;
      background: var(--card-2);
      color: var(--text);
      transition: opacity 0.15s, transform 0.1s;
    }
    button:hover { opacity: 0.92; }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary { background: #2563eb; border-color: #60a5fa; color: #fff; }
    .btn-amber { background: #d97706; border-color: #fbbf24; color: #fff; }
    .btn-rose { background: #be123c; border-color: #fb7185; color: #fff; }
    .btn-emerald { background: #059669; border-color: #34d399; color: #fff; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin: 16px 0; }
    .stat { background: #0a1628; border: 1px solid var(--border); border-radius: 12px; padding: 12px; }
    .stat .num { font-size: 22px; font-weight: 800; }
    .stat .lbl { font-size: 12px; color: var(--muted); }
    .alert {
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 13px;
      font-weight: 600;
      margin: 12px 0;
    }
    .alert-err { background: rgba(190,18,60,0.22); border: 1px solid rgba(251,113,133,0.5); color: #fecdd3; }
    .alert-ok { background: rgba(5,150,105,0.22); border: 1px solid rgba(52,211,153,0.5); color: #a7f3d0; }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 8px;
      border-radius: 999px;
    }
    .b-warn { background: rgba(245,158,11,0.2); color: #fde68a; border: 1px solid rgba(245,158,11,0.5); }
    .b-sky { background: rgba(56,189,248,0.2); color: #bae6fd; border: 1px solid rgba(56,189,248,0.5); }
    .b-ok { background: rgba(16,185,129,0.2); color: #a7f3d0; border: 1px solid rgba(16,185,129,0.5); }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .hidden { display: none !important; }
    .login-box { max-width: 400px; margin: 10vh auto 0; }
    .stack { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
    @media (max-width: 640px) {
      table, thead, tbody, tr, td { display: block; }
      thead { display: none; }
      tr { border: 1px solid var(--border); border-radius: 12px; padding: 10px; margin-bottom: 10px; background: #0a1628; }
      td { border: none; padding: 4px 0; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div id="loginView" class="card login-box">
      <h1>Portal Manajemen Akun</h1>
      <p class="sub">Masuk menggunakan akun Superadmin untuk mengatur password sementara user lama.</p>
      <div id="loginErr" class="alert alert-err hidden"></div>
      <form id="loginForm" class="stack">
        <input id="loginUser" type="text" placeholder="Username Superadmin" autocomplete="username" required />
        <input id="loginPass" type="password" placeholder="Password" autocomplete="current-password" required />
        <button id="loginBtn" type="submit" class="btn-primary">Masuk Portal</button>
      </form>
    </div>

    <div id="dashView" class="card hidden">
      <div class="row between">
        <div>
          <h1>Manajemen Akun &amp; Password</h1>
          <p class="sub">Login sebagai <strong id="adminName" class="mono"></strong></p>
        </div>
        <div class="row">
          <button id="refreshBtn" type="button">Segarkan</button>
          <button id="changeSelfPassBtn" type="button" class="btn-amber">Ganti Password Admin</button>
          <button id="logoutBtn" type="button" class="btn-rose">Keluar</button>
        </div>
      </div>

      <div id="dashErr" class="alert alert-err hidden"></div>
      <div id="dashOk" class="alert alert-ok hidden"></div>

      <div id="selfPassBox" class="card hidden" style="margin-top:12px;background:#0a1628;">
        <div class="row between" style="margin-bottom:8px;">
          <strong>Ganti Password Superadmin</strong>
          <button id="closeSelfPassBtn" type="button">Tutup</button>
        </div>
        <form id="selfPassForm" class="row">
          <input id="currSelfPass" type="password" placeholder="Password saat ini" required />
          <input id="newSelfPass" type="password" placeholder="Password baru (min 6)" minlength="6" required />
          <button type="submit" class="btn-emerald">Simpan Password</button>
        </form>
      </div>

      <div class="stats">
        <div class="stat"><div id="statTotal" class="num">0</div><div class="lbl">Total Akun</div></div>
        <div class="stat"><div id="statNoPass" class="num" style="color:var(--amber)">0</div><div class="lbl">Belum Ada Password</div></div>
        <div class="stat"><div id="statMustChange" class="num" style="color:var(--sky)">0</div><div class="lbl">Wajib Ganti Password</div></div>
        <div class="stat"><div id="statSaves" class="num" style="color:var(--emerald)">0</div><div class="lbl">Sesi Tersimpan</div></div>
      </div>

      <div class="row" style="margin-bottom:14px;">
        <button id="tabAccountsBtn" type="button" class="btn-primary">Akun (<span id="tabAccCount">0</span>)</button>
        <button id="tabSavesBtn" type="button">Sesi Tersimpan (<span id="tabSaveCount">0</span>)</button>
      </div>

      <div id="accountsPanel">
        <div class="row between">
          <input id="searchInput" type="search" placeholder="Cari username..." style="flex:1;min-width:200px;" />
        </div>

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

      <div id="savesPanel" class="hidden">
        <div class="row between">
          <input id="saveSearchInput" type="search" placeholder="Cari host, save ID, atau nama pemain..." style="flex:1;min-width:200px;" />
          <button id="purgeSavesBtn" type="button" class="btn-rose">Hapus Semua Sesi Non-Aktif</button>
        </div>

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
    </div>
  </div>

  <script>
    (() => {
      const BASE = window.location.pathname.replace(/\\/+$/, '');
      const STORAGE_KEY = 'pv_sa_session_v1';
      let token = sessionStorage.getItem(STORAGE_KEY) || '';
      let adminUsername = '';
      let allAccounts = [];
      let allSaves = [];
      let activeTab = 'accounts';

      const $ = (id) => document.getElementById(id);
      const show = (el) => el.classList.remove('hidden');
      const hide = (el) => el.classList.add('hidden');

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

      function renderTable() {
        const q = ($('searchInput').value || '').trim().toLowerCase();
        const filtered = q
          ? allAccounts.filter((a) => a.username.toLowerCase().includes(q))
          : allAccounts;
        const tbody = $('accTbody');
        if (filtered.length === 0) {
          tbody.innerHTML = '<tr><td colspan="4" style="color:var(--muted);text-align:center;padding:20px;">Tidak ada akun ditemukan.</td></tr>';
          return;
        }
        tbody.innerHTML = filtered.map((a) => {
          const isSelf = a.username.toLowerCase() === adminUsername.toLowerCase();
          const badge = !a.hasPassword
            ? '<span class="badge b-warn">Belum Ada Password</span>'
            : a.mustChangePassword
              ? '<span class="badge b-sky">Wajib Ganti</span>'
              : '<span class="badge b-ok">Aman</span>';
          const actions = isSelf
            ? '<span style="color:var(--muted);font-size:12px;">(Akun ini)</span>'
            : '<div class="row">' +
                '<button type="button" class="btn-amber" data-reset="' + esc(a.username) + '">Set / Reset Password</button>' +
                '<button type="button" class="btn-rose" data-del="' + esc(a.username) + '">Hapus</button>' +
              '</div>';
          return '<tr>' +
            '<td><strong class="mono">@' + esc(a.username) + '</strong>' + (isSelf ? ' <span class="badge b-ok">ADMIN</span>' : '') + '</td>' +
            '<td>' + badge + '</td>' +
            '<td>' + a.totalWins + ' menang &bull; ' + a.totalMatches + ' main &bull; ' + a.unlockedCount + ' dadu</td>' +
            '<td>' + actions + '</td>' +
          '</tr>';
        }).join('');
      }

      function setTab(next) {
        activeTab = next;
        if (next === 'saves') {
          hide($('accountsPanel'));
          show($('savesPanel'));
          $('tabAccountsBtn').className = '';
          $('tabSavesBtn').className = 'btn-primary';
        } else {
          show($('accountsPanel'));
          hide($('savesPanel'));
          $('tabAccountsBtn').className = 'btn-primary';
          $('tabSavesBtn').className = '';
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

      function renderSavesTable() {
        const q = ($('saveSearchInput').value || '').trim().toLowerCase();
        const filtered = q
          ? allSaves.filter((s) => {
              const playersText = (s.players || []).map((p) => p.name || '').join(' ');
              const hay = [s.saveId, s.hostUsername || '', s.roomCodeOrigin || '', playersText]
                .join(' ')
                .toLowerCase();
              return hay.includes(q);
            })
          : allSaves;
        const tbody = $('savesTbody');
        if (filtered.length === 0) {
          tbody.innerHTML =
            '<tr><td colspan="4" style="color:var(--muted);text-align:center;padding:20px;">Tidak ada sesi tersimpan.</td></tr>';
          return;
        }
        tbody.innerHTML = filtered
          .map((s) => {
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
              : '<button type="button" class="btn-rose" data-del-save="' + esc(s.saveId) + '">Hapus Sesi</button>';
            return (
              '<tr>' +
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
          })
          .join('');
      }

      async function loadAccounts() {
        showErr($('dashErr'), '');
        try {
          const [accData, saveData] = await Promise.all([api('/accounts'), api('/saves')]);
          adminUsername = accData.adminUsername || adminUsername;
          $('adminName').textContent = '@' + adminUsername;
          allAccounts = Array.isArray(accData.accounts) ? accData.accounts : [];
          allSaves = Array.isArray(saveData.saves) ? saveData.saves : [];
          $('statTotal').textContent = String(allAccounts.length);
          $('statNoPass').textContent = String(allAccounts.filter((a) => !a.hasPassword).length);
          $('statMustChange').textContent = String(allAccounts.filter((a) => a.mustChangePassword).length);
          $('statSaves').textContent = String(allSaves.length);
          $('tabAccCount').textContent = String(allAccounts.length);
          $('tabSaveCount').textContent = String(allSaves.length);
          hide($('loginView'));
          show($('dashView'));
          renderTable();
          renderSavesTable();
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

      $('refreshBtn').addEventListener('click', () => loadAccounts());
      $('searchInput').addEventListener('input', () => renderTable());
      $('saveSearchInput').addEventListener('input', () => renderSavesTable());
      $('tabAccountsBtn').addEventListener('click', () => setTab('accounts'));
      $('tabSavesBtn').addEventListener('click', () => setTab('saves'));
      $('purgeSavesBtn').addEventListener('click', async () => {
        const nonActiveCount = allSaves.filter((s) => !s.hasConnectedClient).length;
        if (nonActiveCount === 0) {
          $('dashOk').textContent = 'Tidak ada sesi non-aktif yang perlu dibersihkan.';
          show($('dashOk'));
          return;
        }
        if (!window.confirm('Yakin hapus permanen ' + nonActiveCount + ' sesi tersimpan yang tidak sedang dimainkan?')) {
          return;
        }
        showErr($('dashErr'), '');
        hide($('dashOk'));
        try {
          const res = await api('/saves', { method: 'DELETE' });
          $('dashOk').textContent =
            'Berhasil menghapus ' +
            res.deletedCount +
            ' sesi tersimpan' +
            (res.skippedActive > 0 ? ' (' + res.skippedActive + ' sesi aktif dilewati).' : '.');
          show($('dashOk'));
          await loadAccounts();
        } catch (err) {
          showErr($('dashErr'), err.message);
        }
      });
      $('savesTbody').addEventListener('click', async (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const delSaveId = target.getAttribute('data-del-save');
        if (!delSaveId) return;
        if (!window.confirm('Yakin hapus permanen sesi ' + delSaveId + '?')) return;
        showErr($('dashErr'), '');
        hide($('dashOk'));
        try {
          await api('/saves/' + encodeURIComponent(delSaveId), { method: 'DELETE' });
          $('dashOk').textContent = 'Sesi ' + delSaveId + ' berhasil dihapus permanen.';
          show($('dashOk'));
          await loadAccounts();
        } catch (err) {
          showErr($('dashErr'), err.message);
        }
      });
      $('changeSelfPassBtn').addEventListener('click', () => show($('selfPassBox')));
      $('closeSelfPassBtn').addEventListener('click', () => hide($('selfPassBox')));

      $('selfPassForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        showErr($('dashErr'), '');
        hide($('dashOk'));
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
          $('dashOk').textContent = 'Password Superadmin berhasil diperbarui!';
          show($('dashOk'));
        } catch (err) {
          showErr($('dashErr'), err.message);
        }
      });

      $('logoutBtn').addEventListener('click', async () => {
        try { await api('/logout', { method: 'POST' }); } catch {}
        token = '';
        sessionStorage.removeItem(STORAGE_KEY);
        hide($('dashView'));
        show($('loginView'));
      });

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
          showErr($('dashErr'), '');
          hide($('dashOk'));
          try {
            const res = await api('/accounts/' + encodeURIComponent(resetUser) + '/temp-password', {
              method: 'POST',
              body: JSON.stringify({ tempPassword: custom.trim() || undefined }),
            });
            $('dashOk').innerHTML =
              'Password sementara untuk <strong class="mono">@' + esc(res.username) +
              '</strong>: <code class="mono" style="background:#08111f;padding:3px 8px;border-radius:6px;font-size:15px;color:#fde68a;">' +
              esc(res.temporaryPassword) +
              '</code> <button type="button" id="copyTempBtn" style="margin-left:8px;padding:4px 10px;">Salin</button>' +
              '<div style="margin-top:4px;font-size:12px;opacity:0.9;">User akan otomatis diminta mengganti password saat login.</div>';
            show($('dashOk'));
            const copyBtn = $('copyTempBtn');
            if (copyBtn) {
              copyBtn.addEventListener('click', () => {
                navigator.clipboard?.writeText(res.temporaryPassword);
                copyBtn.textContent = 'Tersalin!';
              });
            }
            await loadAccounts();
          } catch (err) {
            showErr($('dashErr'), err.message);
          }
        } else if (delUser) {
          if (!window.confirm('Yakin hapus permanen akun @' + delUser + '?')) return;
          showErr($('dashErr'), '');
          hide($('dashOk'));
          try {
            await api('/accounts/' + encodeURIComponent(delUser), { method: 'DELETE' });
            $('dashOk').textContent = 'Akun @' + delUser + ' berhasil dihapus permanen.';
            show($('dashOk'));
            await loadAccounts();
          } catch (err) {
            showErr($('dashErr'), err.message);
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
