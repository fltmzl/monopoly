import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  DEFAULT_DICE_SKIN,
  DICE_SKINS,
  GACHA_DICE_SKINS,
  isValidDiceSkinId,
  isValidPlayerTitleId,
  normalizeDiceSkinId,
  resolveDominantTitle,
  type DiceSkinDefinition,
  type DiceSkinId,
  type PlayerTitleId,
  type TokenShape,
} from '../src/engine'
import type {
  GachaRollResponse,
  LeaderboardEntry,
  PlayerAccountProfile,
} from '../src/multiplayer/protocol'

export class AccountStoreError extends Error {
  readonly statusCode: number
  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'AccountStoreError'
    this.statusCode = statusCode
  }
}

interface RawProfileRow {
  username_lower: string
  username: string
  password_hash: string | null
  must_change_password: number
  last_color: string | null
  last_token: string | null
  equipped_dice: string
  total_wins: number
  total_matches: number
  gacha_draws_used: number
  milestone_claims_used?: number
  last_win_at: number | null
  created_at: number
  updated_at: number
}

export interface AdminAccountSummary {
  username: string
  hasPassword: boolean
  mustChangePassword: boolean
  totalWins: number
  totalMatches: number
  unlockedCount: number
  createdAt: number
  updatedAt: number
}

export interface ValidatedUsername {
  username: string
  usernameLower: string
}

const USERNAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,18}[a-zA-Z0-9]$/

export function validateUsername(raw: unknown): ValidatedUsername {
  if (typeof raw !== 'string') {
    throw new AccountStoreError('Username wajib diisi.', 400)
  }
  const collapsed = raw.trim().replace(/\s+/g, ' ')
  if (collapsed.length < 3 || collapsed.length > 20) {
    throw new AccountStoreError('Username harus terdiri dari 3–20 karakter.', 400)
  }
  if (!USERNAME_REGEX.test(collapsed)) {
    throw new AccountStoreError(
      'Username hanya boleh huruf, angka, spasi, garis bawah (_), atau tanda hubung (-).',
      400,
    )
  }
  return {
    username: collapsed,
    usernameLower: collapsed.toLowerCase(),
  }
}

function generateAuthToken(): string {
  return randomBytes(32).toString('hex')
}

const MIN_PASSWORD_LENGTH = 6
const MAX_PASSWORD_LENGTH = 128
const TEMP_PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'

export function validatePassword(raw: unknown, label = 'Password'): string {
  if (typeof raw !== 'string') {
    throw new AccountStoreError(`${label} wajib diisi.`, 400)
  }
  const trimmed = raw.trim()
  if (trimmed.length < MIN_PASSWORD_LENGTH) {
    throw new AccountStoreError(`${label} minimal ${MIN_PASSWORD_LENGTH} karakter.`, 400)
  }
  if (trimmed.length > MAX_PASSWORD_LENGTH) {
    throw new AccountStoreError(`${label} maksimal ${MAX_PASSWORD_LENGTH} karakter.`, 400)
  }
  return trimmed
}

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(plain, salt, 64).toString('hex')
  return `scrypt$${salt}$${derived}`
}

export function verifyPassword(plain: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false
  const parts = storedHash.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hashHex] = parts
  if (!salt || !hashHex) return false
  try {
    const expected = Buffer.from(hashHex, 'hex')
    const actual = scryptSync(plain, salt, 64)
    if (expected.length !== actual.length) return false
    return timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function generateTemporaryPassword(length = 8): string {
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += TEMP_PASSWORD_CHARS[randomInt(0, TEMP_PASSWORD_CHARS.length)]
  }
  return out
}

function pickWeightedGachaSkin(pool: readonly DiceSkinDefinition[]): DiceSkinDefinition {
  const totalWeight = pool.reduce((sum, item) => sum + Math.max(1, item.gachaWeight), 0)
  let roll = randomInt(0, totalWeight)
  for (const item of pool) {
    roll -= Math.max(1, item.gachaWeight)
    if (roll < 0) return item
  }
  return pool[0]
}

export interface RecordMatchInput {
  matchId: string
  roomCode: string
  humanUsernames: string[]
  winnerUsername: string | null
  winnerUsernames?: string[]
  playerCount: number
  turnNumber: number
  playerTitles?: Record<string, PlayerTitleId>
  allowSoloDevTest?: boolean
}

export interface RecordMatchWinnerOutcome {
  username: string
  eligibleForGacha: boolean
}

export interface RecordMatchOutcome {
  recorded: boolean
  eligibleForGacha: boolean
  humanCount: number
  winnerUsername: string | null
  winnerEntries?: RecordMatchWinnerOutcome[]
}

export function createLeaderboardStore(customDbPath?: string) {
  const dbPath = customDbPath
    ? resolve(customDbPath)
    : resolve(process.cwd(), 'data', 'polyville.sqlite')
  mkdirSync(dirname(dbPath), { recursive: true })

  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA busy_timeout = 5000;')
  db.exec('PRAGMA foreign_keys = ON;')

  db.exec(`
    CREATE TABLE IF NOT EXISTS player_profiles (
      username_lower TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      last_color TEXT,
      last_token TEXT,
      equipped_dice TEXT NOT NULL DEFAULT 'classic_ivory',
      total_wins INTEGER NOT NULL DEFAULT 0,
      total_matches INTEGER NOT NULL DEFAULT 0,
      gacha_draws_used INTEGER NOT NULL DEFAULT 0,
      last_win_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      token TEXT PRIMARY KEY,
      username_lower TEXT NOT NULL REFERENCES player_profiles(username_lower) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(username_lower);

    CREATE TABLE IF NOT EXISTS player_dice_unlocks (
      username_lower TEXT NOT NULL REFERENCES player_profiles(username_lower) ON DELETE CASCADE,
      dice_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL,
      source TEXT NOT NULL,
      PRIMARY KEY (username_lower, dice_id)
    );

    CREATE TABLE IF NOT EXISTS match_history (
      match_id TEXT PRIMARY KEY,
      room_code TEXT,
      winner_username_lower TEXT,
      winner_username TEXT,
      human_count INTEGER NOT NULL,
      player_count INTEGER NOT NULL,
      turn_number INTEGER NOT NULL,
      victory_gacha_opened INTEGER NOT NULL DEFAULT 0,
      victory_gacha_dice_id TEXT,
      finished_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_team_winners (
      match_id TEXT NOT NULL,
      username_lower TEXT NOT NULL,
      gacha_opened INTEGER NOT NULL DEFAULT 0,
      gacha_dice_id TEXT,
      PRIMARY KEY (match_id, username_lower)
    );

    CREATE TABLE IF NOT EXISTS player_title_counts (
      username_lower TEXT NOT NULL REFERENCES player_profiles(username_lower) ON DELETE CASCADE,
      title_id TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      last_earned_at INTEGER NOT NULL,
      PRIMARY KEY (username_lower, title_id)
    );

    CREATE INDEX IF NOT EXISTS idx_profiles_wins
      ON player_profiles(total_wins DESC, last_win_at ASC, created_at ASC);

    CREATE INDEX IF NOT EXISTS idx_match_history_finished
      ON match_history(finished_at DESC);

    CREATE INDEX IF NOT EXISTS idx_profiles_created
      ON player_profiles(created_at DESC);

    CREATE TABLE IF NOT EXISTS match_participants (
      match_id TEXT NOT NULL,
      username_lower TEXT NOT NULL,
      username TEXT NOT NULL,
      won INTEGER NOT NULL DEFAULT 0,
      finished_at INTEGER NOT NULL,
      PRIMARY KEY (match_id, username_lower)
    );

    CREATE INDEX IF NOT EXISTS idx_match_participants_time
      ON match_participants(finished_at DESC, username_lower);

    INSERT OR IGNORE INTO match_participants (match_id, username_lower, username, won, finished_at)
      SELECT match_id, winner_username_lower, COALESCE(winner_username, winner_username_lower), 1, finished_at
      FROM match_history
      WHERE winner_username_lower IS NOT NULL AND winner_username_lower != '';

    CREATE TABLE IF NOT EXISTS friendships (
      user_a TEXT NOT NULL REFERENCES player_profiles(username_lower) ON DELETE CASCADE,
      user_b TEXT NOT NULL REFERENCES player_profiles(username_lower) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      requester_lower TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_a, user_b)
    );

    CREATE INDEX IF NOT EXISTS idx_friendships_b ON friendships(user_b, status);
  `)

  // Safe schema migration for existing SQLite databases (preserves all legacy accounts & stats)
  const existingCols = new Set(
    (
      db.prepare('PRAGMA table_info(player_profiles)').all() as { name: string }[]
    ).map((c) => c.name),
  )
  if (!existingCols.has('password_hash')) {
    db.exec('ALTER TABLE player_profiles ADD COLUMN password_hash TEXT;')
  }
  if (!existingCols.has('must_change_password')) {
    db.exec(
      'ALTER TABLE player_profiles ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;',
    )
  }
  if (!existingCols.has('milestone_claims_used')) {
    db.exec(
      'ALTER TABLE player_profiles ADD COLUMN milestone_claims_used INTEGER NOT NULL DEFAULT 0;',
    )
  }

  function getUnlockedDice(usernameLower: string): DiceSkinId[] {
    const rows = db
      .prepare(
        'SELECT dice_id FROM player_dice_unlocks WHERE username_lower = ? ORDER BY unlocked_at ASC',
      )
      .all(usernameLower) as { dice_id: string }[]
    const set = new Set<DiceSkinId>([DEFAULT_DICE_SKIN])
    for (const r of rows) {
      if (isValidDiceSkinId(r.dice_id)) {
        set.add(r.dice_id)
      }
    }
    // Preserve canonical catalog ordering for cleaner UI presentation
    return DICE_SKINS.map((s) => s.id).filter((id) => set.has(id))
  }

  function getTitleSummaryForUser(usernameLower: string): {
    dominantTitle: PlayerTitleId | null
    titleCounts: Partial<Record<PlayerTitleId, number>>
  } {
    const rows = db
      .prepare(
        `SELECT title_id, count, last_earned_at
         FROM player_title_counts
         WHERE username_lower = ?
         ORDER BY count DESC, last_earned_at DESC`,
      )
      .all(usernameLower) as {
      title_id: string
      count: number
      last_earned_at: number
    }[]

    const titleCounts: Partial<Record<PlayerTitleId, number>> = {}
    let mostRecentTitle: PlayerTitleId | null = null
    let mostRecentAt = -1

    for (const r of rows) {
      if (!isValidPlayerTitleId(r.title_id)) continue
      const c = Math.max(0, Number(r.count) || 0)
      if (c <= 0) continue
      titleCounts[r.title_id] = c
      const earnedAt = Number(r.last_earned_at) || 0
      if (earnedAt > mostRecentAt) {
        mostRecentAt = earnedAt
        mostRecentTitle = r.title_id
      }
    }

    const dominantTitle = resolveDominantTitle(titleCounts, mostRecentTitle)
    return { dominantTitle, titleCounts }
  }

  function hydrateProfile(row: RawProfileRow): PlayerAccountProfile {
    const unlockedDice = getUnlockedDice(row.username_lower)
    const equippedRaw = normalizeDiceSkinId(row.equipped_dice)
    const equippedDice = unlockedDice.includes(equippedRaw) ? equippedRaw : DEFAULT_DICE_SKIN
    const totalWins = Math.max(0, Number(row.total_wins) || 0)
    const totalMatches = Math.max(0, Number(row.total_matches) || 0)
    const gachaDrawsUsed = Math.max(0, Number(row.gacha_draws_used) || 0)
    // 1x multiplayer win = 1x gacha ticket
    const availableGachaTickets = Math.max(0, totalWins - gachaDrawsUsed)
    const milestoneClaimsUsed = Math.max(0, Number(row.milestone_claims_used) || 0)
    // Every 10 multiplayer wins grants 1x free choice of any locked dice
    const availableMilestoneDicePicks = Math.max(
      0,
      Math.floor(totalWins / 10) - milestoneClaimsUsed,
    )
    const { dominantTitle, titleCounts } = getTitleSummaryForUser(row.username_lower)

    return {
      username: row.username,
      equippedDice,
      unlockedDice,
      totalWins,
      totalMatches,
      gachaDrawsUsed,
      availableGachaTickets,
      milestoneClaimsUsed,
      availableMilestoneDicePicks,
      lastColor: row.last_color,
      lastToken: (row.last_token as TokenShape | null) ?? null,
      dominantTitle,
      titleCounts,
      hasPassword: Boolean(row.password_hash && row.password_hash.length > 0),
      mustChangePassword: Boolean(row.must_change_password),
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now(),
    }
  }

  function findRowByLower(usernameLower: string): RawProfileRow | null {
    const row = db
      .prepare('SELECT * FROM player_profiles WHERE username_lower = ?')
      .get(usernameLower) as RawProfileRow | undefined
    return row ?? null
  }

  function runInTransaction<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // ignore rollback error
      }
      throw err
    }
  }

  function registerUsername(
    rawUsername: unknown,
    rawPassword: unknown,
  ): {
    profile: PlayerAccountProfile
    authToken: string
  } {
    const { username, usernameLower } = validateUsername(rawUsername)
    const password = validatePassword(rawPassword)
    const passwordHash = hashPassword(password)
    return runInTransaction(() => {
      const existing = findRowByLower(usernameLower)
      if (existing) {
        throw new AccountStoreError(
          `Username "${existing.username}" sudah terdaftar. Silakan Login.`,
          409,
        )
      }
      const now = Date.now()
      db.prepare(
        `INSERT INTO player_profiles (
          username_lower, username, password_hash, must_change_password, equipped_dice, total_wins, total_matches, gacha_draws_used, created_at, updated_at
        ) VALUES (?, ?, ?, 0, ?, 0, 0, 0, ?, ?)`,
      ).run(usernameLower, username, passwordHash, DEFAULT_DICE_SKIN, now, now)

      db.prepare(
        `INSERT OR IGNORE INTO player_dice_unlocks (username_lower, dice_id, unlocked_at, source)
         VALUES (?, ?, ?, 'starter')`,
      ).run(usernameLower, DEFAULT_DICE_SKIN, now)

      const authToken = generateAuthToken()
      db.prepare(
        `INSERT INTO auth_tokens (token, username_lower, created_at, last_used_at)
         VALUES (?, ?, ?, ?)`,
      ).run(authToken, usernameLower, now, now)

      const row = findRowByLower(usernameLower)!
      return { profile: hydrateProfile(row), authToken }
    })
  }

  function loginWithUsername(
    rawUsername: unknown,
    rawPassword: unknown,
  ): {
    profile: PlayerAccountProfile
    authToken: string
  } {
    const { usernameLower } = validateUsername(rawUsername)
    const password = typeof rawPassword === 'string' ? rawPassword.trim() : ''
    if (!password) {
      throw new AccountStoreError('Password wajib diisi.', 400)
    }
    return runInTransaction(() => {
      const existing = findRowByLower(usernameLower)
      if (!existing) {
        throw new AccountStoreError(
          'Username belum terdaftar. Silakan pilih Daftar Baru terlebih dahulu.',
          404,
        )
      }
      if (!existing.password_hash) {
        throw new AccountStoreError(
          'Akun lama ini belum punya password. Pasang password dari perangkat yang masih login, atau minta password sementara ke admin.',
          403,
        )
      }
      if (!verifyPassword(password, existing.password_hash)) {
        throw new AccountStoreError('Username atau password salah.', 401)
      }
      const now = Date.now()
      const authToken = generateAuthToken()
      db.prepare(
        `INSERT INTO auth_tokens (token, username_lower, created_at, last_used_at)
         VALUES (?, ?, ?, ?)`,
      ).run(authToken, usernameLower, now, now)

      return { profile: hydrateProfile(existing), authToken }
    })
  }

  function setOrChangePassword(
    token: unknown,
    input: { currentPassword?: unknown; newPassword?: unknown },
  ): PlayerAccountProfile {
    const cleanToken = typeof token === 'string' ? token.trim() : ''
    const profile = getProfileByToken(cleanToken)
    if (!profile) {
      throw new AccountStoreError('Sesi akun tidak valid. Silakan login ulang.', 401)
    }
    const newPassword = validatePassword(input.newPassword, 'Password baru')
    const usernameLower = profile.username.toLowerCase()

    return runInTransaction(() => {
      const row = findRowByLower(usernameLower)
      if (!row) {
        throw new AccountStoreError('Akun tidak ditemukan.', 404)
      }
      const hasExistingPassword = Boolean(row.password_hash)
      const mustChange = Boolean(row.must_change_password)

      if (hasExistingPassword && !mustChange) {
        const curr = typeof input.currentPassword === 'string' ? input.currentPassword.trim() : ''
        if (!curr || !verifyPassword(curr, row.password_hash)) {
          throw new AccountStoreError('Password saat ini salah.', 401)
        }
      }
      if (hasExistingPassword && verifyPassword(newPassword, row.password_hash)) {
        throw new AccountStoreError(
          'Password baru harus berbeda dari password sebelumnya.',
          400,
        )
      }

      const now = Date.now()
      const newHash = hashPassword(newPassword)
      db.prepare(
        `UPDATE player_profiles
         SET password_hash = ?, must_change_password = 0, updated_at = ?
         WHERE username_lower = ?`,
      ).run(newHash, now, usernameLower)

      // Revoke other old device sessions when password is set/changed
      db.prepare(
        'DELETE FROM auth_tokens WHERE username_lower = ? AND token != ?',
      ).run(usernameLower, cleanToken)

      return hydrateProfile(findRowByLower(usernameLower)!)
    })
  }

  function ensureSuperAdminAccount(rawUsername: string, rawPassword: string): void {
    const { username, usernameLower } = validateUsername(rawUsername)
    const password = validatePassword(rawPassword)
    runInTransaction(() => {
      const existing = findRowByLower(usernameLower)
      const now = Date.now()
      if (!existing) {
        db.prepare(
          `INSERT INTO player_profiles (
            username_lower, username, password_hash, must_change_password, equipped_dice, total_wins, total_matches, gacha_draws_used, created_at, updated_at
          ) VALUES (?, ?, ?, 0, ?, 0, 0, 0, ?, ?)`,
        ).run(usernameLower, username, hashPassword(password), DEFAULT_DICE_SKIN, now, now)
        db.prepare(
          `INSERT OR IGNORE INTO player_dice_unlocks (username_lower, dice_id, unlocked_at, source)
           VALUES (?, ?, ?, 'starter')`,
        ).run(usernameLower, DEFAULT_DICE_SKIN, now)
      } else if (!existing.password_hash) {
        db.prepare(
          `UPDATE player_profiles
           SET password_hash = ?, must_change_password = 0, updated_at = ?
           WHERE username_lower = ?`,
        ).run(hashPassword(password), now, usernameLower)
      }
    })
  }

  function listAllAccountsForAdmin(): AdminAccountSummary[] {
    const rows = db
      .prepare(
        `SELECT
           p.username,
           p.password_hash,
           p.must_change_password,
           p.total_wins,
           p.total_matches,
           p.created_at,
           p.updated_at,
           (SELECT COUNT(*) FROM player_dice_unlocks u WHERE u.username_lower = p.username_lower) AS unlock_count
         FROM player_profiles p
         ORDER BY (CASE WHEN p.password_hash IS NULL OR p.password_hash = '' THEN 0 ELSE 1 END) ASC,
                  p.must_change_password DESC,
                  p.updated_at DESC`,
      )
      .all() as {
      username: string
      password_hash: string | null
      must_change_password: number
      total_wins: number
      total_matches: number
      created_at: number
      updated_at: number
      unlock_count: number
    }[]

    return rows.map((r) => ({
      username: r.username,
      hasPassword: Boolean(r.password_hash && r.password_hash.length > 0),
      mustChangePassword: Boolean(r.must_change_password),
      totalWins: Math.max(0, Number(r.total_wins) || 0),
      totalMatches: Math.max(0, Number(r.total_matches) || 0),
      unlockedCount: Math.max(1, Math.min(DICE_SKINS.length, Number(r.unlock_count) || 1)),
      createdAt: Number(r.created_at) || 0,
      updatedAt: Number(r.updated_at) || 0,
    }))
  }

  function adminSetTemporaryPassword(
    targetUsername: unknown,
    customTempPassword?: unknown,
  ): { username: string; temporaryPassword: string } {
    const { usernameLower } = validateUsername(targetUsername)
    const tempPassword =
      typeof customTempPassword === 'string' && customTempPassword.trim().length > 0
        ? validatePassword(customTempPassword, 'Password sementara')
        : generateTemporaryPassword(8)

    return runInTransaction(() => {
      const existing = findRowByLower(usernameLower)
      if (!existing) {
        throw new AccountStoreError('Akun tidak ditemukan.', 404)
      }
      const now = Date.now()
      db.prepare(
        `UPDATE player_profiles
         SET password_hash = ?, must_change_password = 1, updated_at = ?
         WHERE username_lower = ?`,
      ).run(hashPassword(tempPassword), now, usernameLower)
      // Force fresh login using the temporary password
      db.prepare('DELETE FROM auth_tokens WHERE username_lower = ?').run(usernameLower)
      return { username: existing.username, temporaryPassword: tempPassword }
    })
  }

  function adminDeleteAccount(targetUsername: unknown): { deletedUsername: string } {
    const { usernameLower } = validateUsername(targetUsername)
    return runInTransaction(() => {
      const existing = findRowByLower(usernameLower)
      if (!existing) {
        throw new AccountStoreError('Akun tidak ditemukan.', 404)
      }
      db.prepare('DELETE FROM match_team_winners WHERE username_lower = ?').run(usernameLower)
      db.prepare('DELETE FROM player_profiles WHERE username_lower = ?').run(usernameLower)
      return { deletedUsername: existing.username }
    })
  }

  function getProfileByToken(token: unknown): PlayerAccountProfile | null {
    if (typeof token !== 'string' || token.trim().length < 16) return null
    const cleanToken = token.trim()
    const tokenRow = db
      .prepare('SELECT username_lower FROM auth_tokens WHERE token = ?')
      .get(cleanToken) as { username_lower: string } | undefined
    if (!tokenRow) return null
    const row = findRowByLower(tokenRow.username_lower)
    if (!row) return null
    db.prepare('UPDATE auth_tokens SET last_used_at = ? WHERE token = ?').run(Date.now(), cleanToken)
    return hydrateProfile(row)
  }

  function getProfileByUsername(rawUsername: unknown): PlayerAccountProfile | null {
    if (typeof rawUsername !== 'string' || !rawUsername.trim()) return null
    const row = findRowByLower(rawUsername.trim().toLowerCase())
    return row ? hydrateProfile(row) : null
  }

  function logoutToken(token: unknown): boolean {
    if (typeof token !== 'string' || !token.trim()) return false
    const res = db.prepare('DELETE FROM auth_tokens WHERE token = ?').run(token.trim())
    return Number(res.changes) > 0
  }

  function deleteAccountByToken(token: unknown, confirmUsername?: unknown): { deletedUsername: string } {
    const profile = getProfileByToken(token)
    if (!profile) {
      throw new AccountStoreError('Login terlebih dahulu dengan akun yang ingin dihapus.', 401)
    }
    const cleanConfirm = typeof confirmUsername === 'string' ? confirmUsername.trim().toLowerCase() : ''
    const usernameLower = profile.username.toLowerCase()
    if (!cleanConfirm || cleanConfirm !== usernameLower) {
      throw new AccountStoreError(
        `Ketik ulang username "${profile.username}" untuk konfirmasi penghapusan akun.`,
        400,
      )
    }
    return runInTransaction(() => {
      db.prepare('DELETE FROM match_team_winners WHERE username_lower = ?').run(usernameLower)
      const res = db
        .prepare('DELETE FROM player_profiles WHERE username_lower = ?')
        .run(usernameLower)
      if (Number(res.changes) <= 0) {
        throw new AccountStoreError('Akun tidak ditemukan.', 404)
      }
      return { deletedUsername: profile.username }
    })
  }

  function syncProfileAppearance(
    token: unknown,
    patch: { color?: string; token?: TokenShape },
  ): PlayerAccountProfile | null {
    const profile = getProfileByToken(token)
    if (!profile) return null
    const now = Date.now()
    db.prepare(
      `UPDATE player_profiles
       SET last_color = COALESCE(?, last_color),
           last_token = COALESCE(?, last_token),
           updated_at = ?
       WHERE username_lower = ?`,
    ).run(
      typeof patch.color === 'string' && patch.color.trim() ? patch.color.trim() : null,
      typeof patch.token === 'string' && patch.token.trim() ? patch.token.trim() : null,
      now,
      profile.username.toLowerCase(),
    )
    const updated = findRowByLower(profile.username.toLowerCase())
    return updated ? hydrateProfile(updated) : null
  }

  function equipDiceSkin(token: unknown, rawDiceId: unknown): PlayerAccountProfile {
    const profile = getProfileByToken(token)
    if (!profile) {
      throw new AccountStoreError('Sesi akun tidak valid. Silakan login ulang.', 401)
    }
    if (!isValidDiceSkinId(rawDiceId)) {
      throw new AccountStoreError('Model dadu tidak valid.', 400)
    }
    if (!profile.unlockedDice.includes(rawDiceId)) {
      throw new AccountStoreError('Dadu ini masih terkunci! Menangkan match multiplayer dulu.', 403)
    }
    const now = Date.now()
    db.prepare(
      'UPDATE player_profiles SET equipped_dice = ?, updated_at = ? WHERE username_lower = ?',
    ).run(rawDiceId, now, profile.username.toLowerCase())
    return hydrateProfile(findRowByLower(profile.username.toLowerCase())!)
  }

  function executeGachaForUsernameLower(
    usernameLower: string,
    matchId?: string,
  ): GachaRollResponse {
    return runInTransaction(() => {
      const row = findRowByLower(usernameLower)
      if (!row) {
        throw new AccountStoreError('Profil akun tidak ditemukan.', 404)
      }

      let isTeamWinnerEntry = false
      if (matchId) {
        const teamRow = db
          .prepare(
            'SELECT gacha_opened FROM match_team_winners WHERE match_id = ? AND username_lower = ?',
          )
          .get(matchId, usernameLower) as { gacha_opened: number } | undefined
        if (teamRow) {
          isTeamWinnerEntry = true
          if (teamRow.gacha_opened) {
            throw new AccountStoreError('Gacha untuk kemenangan match ini sudah dibuka.', 409)
          }
        } else {
          const matchRow = db
            .prepare(
              'SELECT winner_username_lower, victory_gacha_opened FROM match_history WHERE match_id = ?',
            )
            .get(matchId) as
            | { winner_username_lower: string | null; victory_gacha_opened: number }
            | undefined
          if (!matchRow) {
            throw new AccountStoreError('Riwayat kemenangan match ini tidak ditemukan.', 404)
          }
          if (matchRow.winner_username_lower !== usernameLower) {
            throw new AccountStoreError('Hanya pemenang match yang berhak membuka gacha ini.', 403)
          }
          if (matchRow.victory_gacha_opened) {
            throw new AccountStoreError('Gacha untuk kemenangan match ini sudah dibuka.', 409)
          }
        }
      }

      const unlockedSet = new Set(getUnlockedDice(usernameLower))
      const availablePool = GACHA_DICE_SKINS.filter((s) => !unlockedSet.has(s.id))
      const tickets = Math.max(0, Number(row.total_wins) - Number(row.gacha_draws_used))
      if (tickets < 1 && availablePool.length > 0) {
        throw new AccountStoreError(
          'Tiket gacha belum tersedia. Menangkan match multiplayer terlebih dahulu!',
          400,
        )
      }

      const now = Date.now()
      if (availablePool.length === 0) {
        if (matchId) {
          if (isTeamWinnerEntry) {
            db.prepare(
              'UPDATE match_team_winners SET gacha_opened = 1 WHERE match_id = ? AND username_lower = ?',
            ).run(matchId, usernameLower)
          } else {
            db.prepare(
              'UPDATE match_history SET victory_gacha_opened = 1 WHERE match_id = ?',
            ).run(matchId)
          }
        }
        return {
          alreadyComplete: true,
          unlockedDiceId: null,
          profile: hydrateProfile(row),
        }
      }

      const picked = pickWeightedGachaSkin(availablePool)
      db.prepare(
        `INSERT OR IGNORE INTO player_dice_unlocks (username_lower, dice_id, unlocked_at, source)
         VALUES (?, ?, ?, 'gacha')`,
      ).run(usernameLower, picked.id, now)

      db.prepare(
        `UPDATE player_profiles
         SET gacha_draws_used = gacha_draws_used + 1, updated_at = ?
         WHERE username_lower = ?`,
      ).run(now, usernameLower)

      if (matchId) {
        if (isTeamWinnerEntry) {
          db.prepare(
            `UPDATE match_team_winners
             SET gacha_opened = 1, gacha_dice_id = ?
             WHERE match_id = ? AND username_lower = ?`,
          ).run(picked.id, matchId, usernameLower)
        } else {
          db.prepare(
            `UPDATE match_history
             SET victory_gacha_opened = 1, victory_gacha_dice_id = ?
             WHERE match_id = ?`,
          ).run(picked.id, matchId)
        }
      }

      return {
        alreadyComplete: false,
        unlockedDiceId: picked.id,
        profile: hydrateProfile(findRowByLower(usernameLower)!),
      }
    })
  }

  function rollDiceGacha(token: unknown, matchId?: string): GachaRollResponse {
    const profile = getProfileByToken(token)
    if (!profile) {
      throw new AccountStoreError('Sesi akun tidak valid. Silakan login ulang.', 401)
    }
    return executeGachaForUsernameLower(profile.username.toLowerCase(), matchId)
  }

  function rollVictoryGachaByRoom(matchId: string, winnerUsername: string): GachaRollResponse {
    const cleanLower = winnerUsername.trim().toLowerCase()
    if (!cleanLower) {
      throw new AccountStoreError('Pemenang tidak valid.', 400)
    }
    return executeGachaForUsernameLower(cleanLower, matchId)
  }

  function claimMilestoneDice(token: unknown, rawDiceId: unknown): PlayerAccountProfile {
    const profile = getProfileByToken(token)
    if (!profile) {
      throw new AccountStoreError('Sesi akun tidak valid. Silakan login ulang.', 401)
    }
    if (!isValidDiceSkinId(rawDiceId)) {
      throw new AccountStoreError('Skin dadu yang dipilih tidak valid.', 400)
    }
    const usernameLower = profile.username.toLowerCase()
    return runInTransaction(() => {
      const row = findRowByLower(usernameLower)
      if (!row) {
        throw new AccountStoreError('Akun tidak ditemukan.', 404)
      }
      const totalWins = Math.max(0, Number(row.total_wins) || 0)
      const claimsUsed = Math.max(0, Number(row.milestone_claims_used) || 0)
      const available = Math.max(0, Math.floor(totalWins / 10) - claimsUsed)
      if (available < 1) {
        const nextGoal = (Math.floor(totalWins / 10) + 1) * 10
        throw new AccountStoreError(
          `Belum cukup kemenangan multiplayer! Butuh ${nextGoal} Win untuk tukar dadu pilihanmu.`,
          400,
        )
      }
      const unlockedSet = new Set(getUnlockedDice(usernameLower))
      if (unlockedSet.has(rawDiceId)) {
        throw new AccountStoreError('Dadu ini sudah kamu miliki. Pilih dadu lain yang masih terkunci!', 409)
      }
      const now = Date.now()
      db.prepare(
        `INSERT OR IGNORE INTO player_dice_unlocks (username_lower, dice_id, unlocked_at, source)
         VALUES (?, ?, ?, 'milestone_10_wins')`,
      ).run(usernameLower, rawDiceId, now)

      db.prepare(
        `UPDATE player_profiles
         SET milestone_claims_used = COALESCE(milestone_claims_used, 0) + 1, updated_at = ?
         WHERE username_lower = ?`,
      ).run(now, usernameLower)

      return hydrateProfile(findRowByLower(usernameLower)!)
    })
  }

  function recordMultiplayerMatchResult(input: RecordMatchInput): RecordMatchOutcome {
    return runInTransaction(() => {
      const uniqueHumanLowers: string[] = []
      const seen = new Set<string>()
      for (const rawName of input.humanUsernames) {
        const lower = rawName.trim().toLowerCase()
        if (!lower || seen.has(lower)) continue
        const row = findRowByLower(lower)
        if (!row) continue
        seen.add(lower)
        uniqueHumanLowers.push(lower)
      }

      // Require >= 2 distinct registered human players (BOTs allowed as extra seats)
      const minRequiredHumans = input.allowSoloDevTest ? 1 : 2
      if (uniqueHumanLowers.length < minRequiredHumans) {
        return {
          recorded: false,
          eligibleForGacha: false,
          humanCount: uniqueHumanLowers.length,
          winnerUsername: null,
        }
      }

      const rawWinnerNames =
        input.winnerUsernames && input.winnerUsernames.length > 0
          ? input.winnerUsernames
          : input.winnerUsername
            ? [input.winnerUsername]
            : []
      const uniqueWinners: { lower: string; canonical: string }[] = []
      const seenWinnerLowers = new Set<string>()
      for (const rawW of rawWinnerNames) {
        const wRow = findRowByLower(rawW.trim().toLowerCase())
        if (!wRow || !seen.has(wRow.username_lower) || seenWinnerLowers.has(wRow.username_lower)) {
          continue
        }
        seenWinnerLowers.add(wRow.username_lower)
        uniqueWinners.push({ lower: wRow.username_lower, canonical: wRow.username })
      }
      const primaryWinnerLower = uniqueWinners[0]?.lower ?? null
      const winnerCanonicalName = uniqueWinners[0]?.canonical ?? null

      const now = Date.now()
      const insertMatch = db
        .prepare(
          `INSERT OR IGNORE INTO match_history (
            match_id, room_code, winner_username_lower, winner_username,
            human_count, player_count, turn_number, finished_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.matchId,
          input.roomCode,
          primaryWinnerLower,
          winnerCanonicalName,
          uniqueHumanLowers.length,
          Math.max(2, Math.trunc(input.playerCount)),
          Math.max(1, Math.trunc(input.turnNumber)),
          now,
        )

      if (Number(insertMatch.changes) === 0) {
        return {
          recorded: false,
          eligibleForGacha: false,
          humanCount: uniqueHumanLowers.length,
          winnerUsername: winnerCanonicalName,
        }
      }

      const updateParticipant = db.prepare(
        'UPDATE player_profiles SET total_matches = total_matches + 1, updated_at = ? WHERE username_lower = ?',
      )
      const insertParticipantLog = db.prepare(
        `INSERT INTO match_participants (match_id, username_lower, username, won, finished_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(match_id, username_lower) DO UPDATE SET
           won = CASE WHEN excluded.won = 1 THEN 1 ELSE match_participants.won END,
           finished_at = excluded.finished_at`,
      )
      const upsertTitle = db.prepare(
        `INSERT INTO player_title_counts (username_lower, title_id, count, last_earned_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(username_lower, title_id) DO UPDATE SET
           count = count + 1,
           last_earned_at = excluded.last_earned_at`,
      )
      const normalizedTitles = new Map<string, PlayerTitleId>()
      if (input.playerTitles) {
        for (const [rawUser, rawTitle] of Object.entries(input.playerTitles)) {
          const uLower = rawUser.trim().toLowerCase()
          if (uLower && isValidPlayerTitleId(rawTitle)) {
            normalizedTitles.set(uLower, rawTitle)
          }
        }
      }
      for (const lower of uniqueHumanLowers) {
        updateParticipant.run(now, lower)
        const pRow = findRowByLower(lower)
        insertParticipantLog.run(
          input.matchId,
          lower,
          pRow?.username ?? lower,
          seenWinnerLowers.has(lower) ? 1 : 0,
          now,
        )
        const earnedTitle = normalizedTitles.get(lower)
        if (earnedTitle) {
          upsertTitle.run(lower, earnedTitle, now)
        }
      }

      const winnerEntries: RecordMatchWinnerOutcome[] = []
      const updateWinner = db.prepare(
        `UPDATE player_profiles
         SET total_wins = total_wins + 1, last_win_at = ?, updated_at = ?
         WHERE username_lower = ?`,
      )
      const insertTeamWinner = db.prepare(
        `INSERT OR IGNORE INTO match_team_winners (match_id, username_lower, gacha_opened, gacha_dice_id)
         VALUES (?, ?, 0, NULL)`,
      )
      for (const w of uniqueWinners) {
        updateWinner.run(now, now, w.lower)
        if (uniqueWinners.length > 1) {
          insertTeamWinner.run(input.matchId, w.lower)
        }
        const unlockedCount = getUnlockedDice(w.lower).length
        winnerEntries.push({
          username: w.canonical,
          eligibleForGacha: unlockedCount < DICE_SKINS.length,
        })
      }

      const eligibleForGacha = winnerEntries.some((e) => e.eligibleForGacha)

      return {
        recorded: true,
        eligibleForGacha,
        humanCount: uniqueHumanLowers.length,
        winnerUsername: winnerCanonicalName,
        winnerEntries,
      }
    })
  }

  function getLeaderboard(limit = 50, excludeUsernames?: string[]): LeaderboardEntry[] {
    const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)))
    const excludedLowers = Array.from(
      new Set(
        (excludeUsernames ?? [])
          .map((u) => (typeof u === 'string' ? u.trim().toLowerCase() : ''))
          .filter(Boolean),
      ),
    )
    const whereClause =
      excludedLowers.length > 0
        ? `WHERE p.username_lower NOT IN (${excludedLowers.map(() => '?').join(', ')})`
        : ''
    const rows = db
      .prepare(
        `SELECT p.username_lower, p.username, p.total_wins, p.total_matches, p.equipped_dice, p.last_win_at,
                (SELECT COUNT(*) FROM player_dice_unlocks u WHERE u.username_lower = p.username_lower) AS unlock_count
         FROM player_profiles p
         ${whereClause}
         ORDER BY p.total_wins DESC, p.last_win_at ASC, p.created_at ASC
         LIMIT ?`,
      )
      .all(...excludedLowers, safeLimit) as {
      username_lower: string
      username: string
      total_wins: number
      total_matches: number
      equipped_dice: string
      last_win_at: number | null
      unlock_count: number
    }[]

    return rows.map((row, idx) => {
      const { dominantTitle } = getTitleSummaryForUser(row.username_lower)
      return {
        rank: idx + 1,
        username: row.username,
        totalWins: Math.max(0, Number(row.total_wins) || 0),
        totalMatches: Math.max(0, Number(row.total_matches) || 0),
        equippedDice: normalizeDiceSkinId(row.equipped_dice),
        unlockedCount: Math.max(1, Math.min(DICE_SKINS.length, Number(row.unlock_count) || 1)),
        dominantTitle,
        lastWinAt: row.last_win_at ?? null,
      }
    })
  }

  function getDashboardStats(excludeSuperAdminLower?: string) {
    const now = Date.now()
    const dayAgo = now - 24 * 60 * 60 * 1000
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000
    const monthAgo = now - 30 * 24 * 60 * 60 * 1000
    const excluded = (excludeSuperAdminLower ?? '').trim().toLowerCase()
    const userFilterSql = excluded ? 'WHERE username_lower != ?' : ''
    const userFilterArgs = excluded ? [excluded] : []

    const accRow = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN password_hash IS NULL OR password_hash = '' THEN 1 ELSE 0 END) AS no_pass,
           SUM(CASE WHEN password_hash IS NOT NULL AND password_hash != '' AND must_change_password = 1 THEN 1 ELSE 0 END) AS must_change,
           SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS new_7d,
           SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END) AS active_24h,
           COALESCE(SUM(total_wins), 0) AS sum_wins,
           COALESCE(SUM(gacha_draws_used), 0) AS sum_gacha
         FROM player_profiles ${userFilterSql}`,
      )
      .get(weekAgo, dayAgo, ...userFilterArgs) as {
      total: number
      no_pass: number | null
      must_change: number | null
      new_7d: number | null
      active_24h: number | null
      sum_wins: number | null
      sum_gacha: number | null
    }

    const matchRow = db
      .prepare(
        `SELECT
           COUNT(*) AS total_matches,
           SUM(CASE WHEN finished_at >= ? THEN 1 ELSE 0 END) AS matches_24h,
           SUM(CASE WHEN finished_at >= ? THEN 1 ELSE 0 END) AS matches_7d,
           COALESCE(ROUND(AVG(turn_number), 1), 0) AS avg_turns,
           COALESCE(ROUND(AVG(player_count), 1), 0) AS avg_players
         FROM match_history`,
      )
      .get(dayAgo, weekAgo) as {
      total_matches: number
      matches_24h: number | null
      matches_7d: number | null
      avg_turns: number | null
      avg_players: number | null
    }

    const topPlayers = db
      .prepare(
        `SELECT username, total_wins, total_matches, equipped_dice
         FROM player_profiles ${userFilterSql}
         ORDER BY total_wins DESC, total_matches DESC, created_at ASC
         LIMIT 5`,
      )
      .all(...userFilterArgs) as {
      username: string
      total_wins: number
      total_matches: number
      equipped_dice: string
    }[]

    const topDice = db
      .prepare(
        `SELECT equipped_dice AS dice_id, COUNT(*) AS count
         FROM player_profiles ${userFilterSql}
         GROUP BY equipped_dice
         ORDER BY count DESC
         LIMIT 6`,
      )
      .all(...userFilterArgs) as { dice_id: string; count: number }[]

    const recentMatches = db
      .prepare(
        `SELECT match_id, room_code, winner_username, human_count, player_count, turn_number, finished_at
         FROM match_history
         ORDER BY finished_at DESC
         LIMIT 6`,
      )
      .all() as {
      match_id: string
      room_code: string | null
      winner_username: string | null
      human_count: number
      player_count: number
      turn_number: number
      finished_at: number
    }[]

    const unlockRow = db
      .prepare('SELECT COUNT(*) AS total_unlocks FROM player_dice_unlocks')
      .get() as { total_unlocks: number }

    const activeTokensRow = db
      .prepare('SELECT COUNT(*) AS active_tokens FROM auth_tokens WHERE last_used_at >= ?')
      .get(dayAgo) as { active_tokens: number }

    const queryActiveWindow = (sinceMs: number) => {
      const exclSql = excluded ? 'AND username_lower != ?' : ''
      const args = excluded ? [sinceMs, excluded] : [sinceMs]
      const rows = db
        .prepare(
          `SELECT username, COUNT(*) AS matches, SUM(won) AS wins, MAX(finished_at) AS last_played_at
           FROM match_participants
           WHERE finished_at >= ? ${exclSql}
           GROUP BY username_lower
           ORDER BY matches DESC, wins DESC, last_played_at DESC
           LIMIT 5`,
        )
        .all(...args) as {
        username: string
        matches: number
        wins: number | null
        last_played_at: number | null
      }[]
      return rows.map((r) => ({
        username: r.username,
        matches: Number(r.matches) || 0,
        wins: Number(r.wins) || 0,
        lastPlayedAt: Number(r.last_played_at) || 0,
      }))
    }

    const mostActiveAllRows = db
      .prepare(
        `SELECT username, total_matches AS matches, total_wins AS wins, updated_at AS last_played_at
         FROM player_profiles ${userFilterSql}
         ORDER BY total_matches DESC, total_wins DESC, created_at ASC
         LIMIT 5`,
      )
      .all(...userFilterArgs) as {
      username: string
      matches: number
      wins: number
      last_played_at: number
    }[]

    const mostActivePlayers = {
      day: queryActiveWindow(dayAgo),
      week: queryActiveWindow(weekAgo),
      month: queryActiveWindow(monthAgo),
      all: mostActiveAllRows
        .filter((r) => Number(r.matches) > 0)
        .map((r) => ({
          username: r.username,
          matches: Number(r.matches) || 0,
          wins: Number(r.wins) || 0,
          lastPlayedAt: Number(r.last_played_at) || 0,
        })),
    }

    const diceNameMap = new Map(DICE_SKINS.map((s) => [s.id, { name: s.name, rarity: s.rarity }]))

    return {
      accounts: {
        total: Number(accRow?.total ?? 0),
        noPass: Number(accRow?.no_pass ?? 0),
        mustChange: Number(accRow?.must_change ?? 0),
        new7d: Number(accRow?.new_7d ?? 0),
        active24h: Number(accRow?.active_24h ?? 0),
        activeTokens24h: Number(activeTokensRow?.active_tokens ?? 0),
      },
      matches: {
        total: Number(matchRow?.total_matches ?? 0),
        last24h: Number(matchRow?.matches_24h ?? 0),
        last7d: Number(matchRow?.matches_7d ?? 0),
        avgTurns: Number(matchRow?.avg_turns ?? 0),
        avgPlayers: Number(matchRow?.avg_players ?? 0),
      },
      economy: {
        totalGachaDraws: Number(accRow?.sum_gacha ?? 0),
        totalDiceUnlocks: Number(unlockRow?.total_unlocks ?? 0),
        totalWins: Number(accRow?.sum_wins ?? 0),
        totalDiceCatalog: DICE_SKINS.length,
      },
      topPlayers: topPlayers.map((p) => ({
        username: p.username,
        totalWins: Number(p.total_wins) || 0,
        totalMatches: Number(p.total_matches) || 0,
        winRate:
          p.total_matches > 0 ? Math.round(((Number(p.total_wins) || 0) / p.total_matches) * 100) : 0,
        equippedDice: normalizeDiceSkinId(p.equipped_dice),
      })),
      mostActivePlayers,
      topDice: topDice.map((d) => {
        const id = normalizeDiceSkinId(d.dice_id)
        const meta = diceNameMap.get(id)
        return {
          diceId: id,
          name: meta?.name ?? id,
          rarity: meta?.rarity ?? 'common',
          count: Number(d.count) || 0,
        }
      }),
      recentMatches: recentMatches.map((m) => ({
        matchId: m.match_id,
        roomCode: m.room_code ?? '-',
        winnerUsername: m.winner_username ?? 'Bot / Seri',
        humanCount: Number(m.human_count) || 0,
        playerCount: Number(m.player_count) || 0,
        turnNumber: Number(m.turn_number) || 0,
        finishedAt: Number(m.finished_at) || 0,
      })),
    }
  }

  function recordMatchStartParticipants(matchId: string, humanUsernames: string[]): number {
    const cleanMatchId = (matchId ?? '').trim()
    if (!cleanMatchId || !Array.isArray(humanUsernames) || humanUsernames.length === 0) {
      return 0
    }
    const now = Date.now()
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO match_participants (match_id, username_lower, username, won, finished_at)
       VALUES (?, ?, ?, 0, ?)`,
    )
    const seen = new Set<string>()
    let inserted = 0
    for (const rawName of humanUsernames) {
      if (typeof rawName !== 'string') continue
      const lower = rawName.trim().toLowerCase()
      if (!lower || seen.has(lower)) continue
      seen.add(lower)
      const row = findRowByLower(lower)
      if (!row) continue
      const res = stmt.run(cleanMatchId, row.username_lower, row.username, now)
      if (Number(res.changes) > 0) inserted += 1
    }
    return inserted
  }

  function findUserByToken(token: string): RawProfileRow | null {
    const profile = getProfileByToken(token)
    if (!profile) return null
    return findRowByLower(profile.username.toLowerCase()) ?? null
  }

  function orderPair(aLower: string, bLower: string): [string, string] {
    return aLower < bLower ? [aLower, bLower] : [bLower, aLower]
  }

  function sendFriendRequest(token: string, rawTargetUsername: string) {
    const me = findUserByToken(token)
    if (!me) {
      throw new AccountStoreError('Login terlebih dahulu untuk menambahkan teman.', 401)
    }
    const { usernameLower: targetLower } = validateUsername(rawTargetUsername)
    if (targetLower === me.username_lower) {
      throw new AccountStoreError('Tidak bisa menambahkan diri sendiri sebagai teman.', 400)
    }
    const target = findRowByLower(targetLower)
    if (!target) {
      throw new AccountStoreError('Username tidak ditemukan.', 404)
    }

    const [userA, userB] = orderPair(me.username_lower, target.username_lower)
    const existing = db
      .prepare('SELECT status, requester_lower FROM friendships WHERE user_a = ? AND user_b = ?')
      .get(userA, userB) as { status: string; requester_lower: string } | undefined

    const now = Date.now()
    if (existing) {
      if (existing.status === 'accepted') {
        throw new AccountStoreError(`@${target.username} sudah menjadi temanmu.`, 409)
      }
      if (existing.requester_lower === me.username_lower) {
        throw new AccountStoreError(`Permintaan pertemanan ke @${target.username} masih menunggu konfirmasi.`, 409)
      }
      // Target already sent us a request -> auto-accept!
      db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE user_a = ? AND user_b = ?').run(
        'accepted',
        now,
        userA,
        userB,
      )
      return {
        status: 'accepted' as const,
        fromUsername: me.username,
        targetUsername: target.username,
        targetLower: target.username_lower,
      }
    }

    db.prepare(
      `INSERT INTO friendships (user_a, user_b, status, requester_lower, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, ?, ?)`,
    ).run(userA, userB, me.username_lower, now, now)

    return {
      status: 'pending' as const,
      fromUsername: me.username,
      fromDice: normalizeDiceSkinId(me.equipped_dice),
      fromWins: Number(me.total_wins) || 0,
      targetUsername: target.username,
      targetLower: target.username_lower,
      createdAt: now,
    }
  }

  function respondFriendRequest(token: string, rawFromUsername: string, accept: boolean) {
    const me = findUserByToken(token)
    if (!me) {
      throw new AccountStoreError('Login terlebih dahulu.', 401)
    }
    const { usernameLower: otherLower } = validateUsername(rawFromUsername)
    const other = findRowByLower(otherLower)
    if (!other) {
      throw new AccountStoreError('Username tidak ditemukan.', 404)
    }
    const [userA, userB] = orderPair(me.username_lower, other.username_lower)
    const existing = db
      .prepare('SELECT status, requester_lower FROM friendships WHERE user_a = ? AND user_b = ?')
      .get(userA, userB) as { status: string; requester_lower: string } | undefined

    if (!existing) {
      throw new AccountStoreError('Permintaan pertemanan tidak ditemukan.', 404)
    }
    if (existing.status === 'accepted') {
      return { status: 'accepted' as const, meUsername: me.username, otherUsername: other.username, otherLower: other.username_lower }
    }

    if (accept) {
      if (existing.requester_lower === me.username_lower) {
        throw new AccountStoreError('Menunggu konfirmasi dari pihak lawan.', 400)
      }
      db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE user_a = ? AND user_b = ?').run(
        'accepted',
        Date.now(),
        userA,
        userB,
      )
      return {
        status: 'accepted' as const,
        meUsername: me.username,
        otherUsername: other.username,
        otherLower: other.username_lower,
      }
    }

    db.prepare('DELETE FROM friendships WHERE user_a = ? AND user_b = ?').run(userA, userB)
    return {
      status: 'declined' as const,
      meUsername: me.username,
      otherUsername: other.username,
      otherLower: other.username_lower,
    }
  }

  function removeFriend(token: string, rawTargetUsername: string) {
    const me = findUserByToken(token)
    if (!me) {
      throw new AccountStoreError('Login terlebih dahulu.', 401)
    }
    const targetLower = rawTargetUsername.trim().toLowerCase()
    if (!targetLower) {
      throw new AccountStoreError('Username tidak valid.', 400)
    }
    const [userA, userB] = orderPair(me.username_lower, targetLower)
    db.prepare('DELETE FROM friendships WHERE user_a = ? AND user_b = ?').run(userA, userB)
    return { ok: true, removedLower: targetLower }
  }

  function areFriends(usernameALower: string, usernameBLower: string): boolean {
    const a = usernameALower.trim().toLowerCase()
    const b = usernameBLower.trim().toLowerCase()
    if (!a || !b || a === b) return false
    const [userA, userB] = orderPair(a, b)
    const row = db
      .prepare('SELECT status FROM friendships WHERE user_a = ? AND user_b = ?')
      .get(userA, userB) as { status: string } | undefined
    return row?.status === 'accepted'
  }

  function listFriendsAndRequests(token: string) {
    const me = findUserByToken(token)
    if (!me) {
      throw new AccountStoreError('Sesi login tidak valid.', 401)
    }
    const rows = db
      .prepare(
        `SELECT f.user_a, f.user_b, f.status, f.requester_lower, f.created_at, f.updated_at,
                p.username_lower, p.username, p.equipped_dice, p.total_wins, p.total_matches
         FROM friendships f
         JOIN player_profiles p
           ON p.username_lower = CASE WHEN f.user_a = ? THEN f.user_b ELSE f.user_a END
         WHERE f.user_a = ? OR f.user_b = ?
         ORDER BY f.updated_at DESC`,
      )
      .all(me.username_lower, me.username_lower, me.username_lower) as {
      status: string
      requester_lower: string
      created_at: number
      updated_at: number
      username_lower: string
      username: string
      equipped_dice: string
      total_wins: number
      total_matches: number
    }[]

    const friends: {
      usernameLower: string
      username: string
      equippedDice: DiceSkinId
      totalWins: number
      totalMatches: number
      dominantTitle: PlayerTitleId | null
      since: number
    }[] = []
    const incomingRequests: {
      username: string
      equippedDice: DiceSkinId
      totalWins: number
      createdAt: number
    }[] = []
    const outgoingRequests: {
      username: string
      equippedDice: DiceSkinId
      totalWins: number
      createdAt: number
    }[] = []

    for (const r of rows) {
      if (r.status === 'accepted') {
        const { dominantTitle } = getTitleSummaryForUser(r.username_lower)
        friends.push({
          usernameLower: r.username_lower,
          username: r.username,
          equippedDice: normalizeDiceSkinId(r.equipped_dice),
          totalWins: Number(r.total_wins) || 0,
          totalMatches: Number(r.total_matches) || 0,
          dominantTitle,
          since: Number(r.updated_at) || Number(r.created_at) || 0,
        })
      } else if (r.requester_lower === me.username_lower) {
        outgoingRequests.push({
          username: r.username,
          equippedDice: normalizeDiceSkinId(r.equipped_dice),
          totalWins: Number(r.total_wins) || 0,
          createdAt: Number(r.created_at) || 0,
        })
      } else {
        incomingRequests.push({
          username: r.username,
          equippedDice: normalizeDiceSkinId(r.equipped_dice),
          totalWins: Number(r.total_wins) || 0,
          createdAt: Number(r.created_at) || 0,
        })
      }
    }

    return {
      meUsername: me.username,
      meLower: me.username_lower,
      friends,
      incomingRequests,
      outgoingRequests,
    }
  }

  function close() {
    db.close()
  }

  return {
    dbPath,
    registerUsername,
    loginWithUsername,
    setOrChangePassword,
    ensureSuperAdminAccount,
    listAllAccountsForAdmin,
    adminSetTemporaryPassword,
    adminDeleteAccount,
    getProfileByToken,
    getProfileByUsername,
    logoutToken,
    deleteAccountByToken,
    syncProfileAppearance,
    equipDiceSkin,
    rollDiceGacha,
    claimMilestoneDice,
    rollVictoryGachaByRoom,
    recordMatchStartParticipants,
    recordMultiplayerMatchResult,
    getLeaderboard,
    getDashboardStats,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
    areFriends,
    listFriendsAndRequests,
    close,
  }
}

export const defaultLeaderboardStore = createLeaderboardStore()
