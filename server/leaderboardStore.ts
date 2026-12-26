import { randomBytes, randomInt } from 'node:crypto'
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
  last_color: string | null
  last_token: string | null
  equipped_dice: string
  total_wins: number
  total_matches: number
  gacha_draws_used: number
  last_win_at: number | null
  created_at: number
  updated_at: number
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
  `)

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
    const { dominantTitle, titleCounts } = getTitleSummaryForUser(row.username_lower)

    return {
      username: row.username,
      equippedDice,
      unlockedDice,
      totalWins,
      totalMatches,
      gachaDrawsUsed,
      availableGachaTickets,
      lastColor: row.last_color,
      lastToken: (row.last_token as TokenShape | null) ?? null,
      dominantTitle,
      titleCounts,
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

  function registerUsername(rawUsername: unknown): {
    profile: PlayerAccountProfile
    authToken: string
  } {
    const { username, usernameLower } = validateUsername(rawUsername)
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
          username_lower, username, equipped_dice, total_wins, total_matches, gacha_draws_used, created_at, updated_at
        ) VALUES (?, ?, ?, 0, 0, 0, ?, ?)`,
      ).run(usernameLower, username, DEFAULT_DICE_SKIN, now, now)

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

  function loginWithUsername(rawUsername: unknown): {
    profile: PlayerAccountProfile
    authToken: string
  } {
    const { usernameLower } = validateUsername(rawUsername)
    return runInTransaction(() => {
      const existing = findRowByLower(usernameLower)
      if (!existing) {
        throw new AccountStoreError(
          'Username belum terdaftar. Silakan pilih Daftar Baru terlebih dahulu.',
          404,
        )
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

  function getLeaderboard(limit = 50): LeaderboardEntry[] {
    const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)))
    const rows = db
      .prepare(
        `SELECT p.username_lower, p.username, p.total_wins, p.total_matches, p.equipped_dice, p.last_win_at,
                (SELECT COUNT(*) FROM player_dice_unlocks u WHERE u.username_lower = p.username_lower) AS unlock_count
         FROM player_profiles p
         ORDER BY p.total_wins DESC, p.last_win_at ASC, p.created_at ASC
         LIMIT ?`,
      )
      .all(safeLimit) as {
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

  function close() {
    db.close()
  }

  return {
    dbPath,
    registerUsername,
    loginWithUsername,
    getProfileByToken,
    getProfileByUsername,
    logoutToken,
    deleteAccountByToken,
    syncProfileAppearance,
    equipDiceSkin,
    rollDiceGacha,
    rollVictoryGachaByRoom,
    recordMultiplayerMatchResult,
    getLeaderboard,
    close,
  }
}

export const defaultLeaderboardStore = createLeaderboardStore()
