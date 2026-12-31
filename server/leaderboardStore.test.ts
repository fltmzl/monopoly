import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_DICE_SKIN, DICE_SKINS, GACHA_DICE_SKINS } from '../src/engine'
import {
  isDecoyProbePath,
  isSuspiciousCrawlerOrScanner,
} from './adminPortal'
import {
  AccountStoreError,
  createLeaderboardStore,
  hashPassword,
  verifyPassword,
} from './leaderboardStore'

describe('SQLite Leaderboard, Auth & Dice Gacha Store', () => {
  it('registers unique usernames, supports multi-device username login, and rejects duplicates', () => {
    const dir = mkdtempSync(join(tmpdir(), 'monopoly-lb-auth-'))
    const store = createLeaderboardStore(join(dir, 'test.sqlite'))
    try {
      const reg = store.registerUsername('  SuperAdmin  ', 'secret123')
      expect(reg.profile.username).toBe('SuperAdmin')
      expect(reg.profile.hasPassword).toBe(true)
      expect(reg.profile.mustChangePassword).toBe(false)
      expect(reg.profile.equippedDice).toBe(DEFAULT_DICE_SKIN)
      expect(reg.profile.unlockedDice).toEqual([DEFAULT_DICE_SKIN])
      expect(reg.profile.totalWins).toBe(0)
      expect(reg.profile.availableGachaTickets).toBe(0)

      // Duplicate username (case-insensitive) fails cleanly
      expect(() => store.registerUsername('superadmin', 'other123')).toThrowError(AccountStoreError)

      // Wrong password fails cleanly
      expect(() => store.loginWithUsername('superadmin', 'wrongpass')).toThrowError(AccountStoreError)

      // Session auto-restores by token
      const restored = store.getProfileByToken(reg.authToken)
      expect(restored?.username).toBe('SuperAdmin')

      // Login from a second device issues another token without invalidating first device
      const device2 = store.loginWithUsername('superadmin', 'secret123')
      expect(device2.profile.username).toBe('SuperAdmin')
      expect(device2.authToken).not.toBe(reg.authToken)
      expect(store.getProfileByToken(reg.authToken)?.username).toBe('SuperAdmin')
      expect(store.getProfileByToken(device2.authToken)?.username).toBe('SuperAdmin')

      // Logging out device 1 keeps device 2 signed in
      expect(store.logoutToken(reg.authToken)).toBe(true)
      expect(store.getProfileByToken(reg.authToken)).toBeNull()
      expect(store.getProfileByToken(device2.authToken)?.username).toBe('SuperAdmin')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('requires >=2 human players (bots allowed), grants 1 gacha per win without duplicates across all 10 gacha dice, and ranks by total wins', () => {
    const dir = mkdtempSync(join(tmpdir(), 'monopoly-lb-gacha-'))
    const store = createLeaderboardStore(join(dir, 'test.sqlite'))
    try {
      const p1 = store.registerUsername('Aliye', 'pass1234')
      const p2 = store.registerUsername('Najla', 'pass1234')

      // Solo human vs bots -> NOT recorded on leaderboard or gacha
      const soloRes = store.recordMultiplayerMatchResult({
        matchId: 'match-solo-1',
        roomCode: 'AAA111',
        humanUsernames: ['Aliye', 'Aliye'], // duplicate username / solo
        winnerUsername: 'Aliye',
        playerCount: 4,
        turnNumber: 22,
      })
      expect(soloRes.recorded).toBe(false)
      expect(store.getProfileByToken(p1.authToken)?.totalWins).toBe(0)

      // Match 1: 2 humans + bots -> Aliye wins & earns 1 gacha ticket immediately!
      const m1 = store.recordMultiplayerMatchResult({
        matchId: 'match-multi-1',
        roomCode: 'BBB222',
        humanUsernames: ['Aliye', 'Najla'],
        winnerUsername: 'Aliye',
        playerCount: 4,
        turnNumber: 35,
      })
      expect(m1.recorded).toBe(true)
      expect(m1.eligibleForGacha).toBe(true)

      // Idempotent duplicate match_id ignored
      const m1Dup = store.recordMultiplayerMatchResult({
        matchId: 'match-multi-1',
        roomCode: 'BBB222',
        humanUsernames: ['Aliye', 'Najla'],
        winnerUsername: 'Aliye',
        playerCount: 4,
        turnNumber: 35,
      })
      expect(m1Dup.recorded).toBe(false)

      const aliyeAfter1 = store.getProfileByToken(p1.authToken)!
      expect(aliyeAfter1.totalWins).toBe(1)
      expect(aliyeAfter1.totalMatches).toBe(1)
      expect(aliyeAfter1.availableGachaTickets).toBe(1)

      // Najla cannot open Aliye's match gacha
      expect(() => store.rollDiceGacha(p2.authToken, 'match-multi-1')).toThrowError(AccountStoreError)

      // Aliye opens her victory gacha -> unlocks 1 of 10 gacha dice and can equip it
      const gacha1 = store.rollVictoryGachaByRoom('match-multi-1', 'Aliye')
      expect(gacha1.alreadyComplete).toBe(false)
      expect(gacha1.unlockedDiceId).not.toBeNull()
      expect(gacha1.profile.availableGachaTickets).toBe(0)
      expect(gacha1.profile.unlockedDice.length).toBe(2) // starter + 1 gacha

      // Cannot open the same match gacha twice
      expect(() => store.rollVictoryGachaByRoom('match-multi-1', 'Aliye')).toThrowError(AccountStoreError)

      // Equip unlocked die succeeds; equipping locked die fails
      const equipped = store.equipDiceSkin(p1.authToken, gacha1.unlockedDiceId)
      expect(equipped.equippedDice).toBe(gacha1.unlockedDiceId)
      const stillLocked = GACHA_DICE_SKINS.find((d) => !equipped.unlockedDice.includes(d.id))!
      expect(() => store.equipDiceSkin(p1.authToken, stillLocked.id)).toThrowError(AccountStoreError)

      // Win remaining multiplayer matches -> unlocks all remaining gacha dice without duplicates!
      const totalGacha = GACHA_DICE_SKINS.length
      for (let i = 2; i <= totalGacha; i += 1) {
        const res = store.recordMultiplayerMatchResult({
          matchId: `match-multi-${i}`,
          roomCode: 'CCC333',
          humanUsernames: ['Aliye', 'Najla'],
          winnerUsername: 'Aliye',
          playerCount: 2,
          turnNumber: 30 + i,
        })
        expect(res.recorded).toBe(true)
        const roll = store.rollVictoryGachaByRoom(`match-multi-${i}`, 'Aliye')
        expect(roll.alreadyComplete).toBe(false)
      }

      const completeProfile = store.getProfileByToken(p1.authToken)!
      expect(completeProfile.totalWins).toBe(totalGacha)
      expect(completeProfile.unlockedDice.length).toBe(DICE_SKINS.length)

      // Next win handles alreadyComplete cleanly
      const extraMatchNumber = totalGacha + 1
      store.recordMultiplayerMatchResult({
        matchId: `match-multi-${extraMatchNumber}`,
        roomCode: 'CCC333',
        humanUsernames: ['Aliye', 'Najla'],
        winnerUsername: 'Aliye',
        playerCount: 2,
        turnNumber: 45,
      })
      const extraRoll = store.rollVictoryGachaByRoom(`match-multi-${extraMatchNumber}`, 'Aliye')
      expect(extraRoll.alreadyComplete).toBe(true)
      expect(extraRoll.unlockedDiceId).toBeNull()

      // Najla wins 2 matches -> Leaderboard ranks strictly by totalWins DESC
      store.recordMultiplayerMatchResult({
        matchId: 'match-najla-1',
        roomCode: 'DDD444',
        humanUsernames: ['Aliye', 'Najla'],
        winnerUsername: 'Najla',
        playerCount: 3,
        turnNumber: 28,
      })
      store.recordMultiplayerMatchResult({
        matchId: 'match-najla-2',
        roomCode: 'DDD444',
        humanUsernames: ['Aliye', 'Najla'],
        winnerUsername: 'Najla',
        playerCount: 3,
        turnNumber: 32,
      })

      const leaderboard = store.getLeaderboard(10)
      expect(leaderboard).toHaveLength(2)
      expect(leaderboard[0].username).toBe('Aliye')
      expect(leaderboard[0].rank).toBe(1)
      expect(leaderboard[0].totalWins).toBe(extraMatchNumber)
      expect(leaderboard[0].unlockedCount).toBe(DICE_SKINS.length)
      expect(leaderboard[1].username).toBe('Najla')
      expect(leaderboard[1].rank).toBe(2)
      expect(leaderboard[1].totalWins).toBe(2)

      // Team match: Aliye & Najla win together vs Budi -> BOTH gain win & roll individual victory gacha
      store.registerUsername('Budi', 'pass1234')
      const teamOutcome = store.recordMultiplayerMatchResult({
        matchId: 'match-team-1',
        roomCode: 'TEAM01',
        humanUsernames: ['Aliye', 'Najla', 'Budi'],
        winnerUsername: 'Aliye',
        winnerUsernames: ['Aliye', 'Najla'],
        playerCount: 3,
        turnNumber: 25,
      })
      expect(teamOutcome.recorded).toBe(true)
      expect(teamOutcome.winnerEntries).toHaveLength(2)

      // Budi (losing team) cannot open team victory gacha; Najla can open her own team victory gacha!
      expect(() => store.rollVictoryGachaByRoom('match-team-1', 'Budi')).toThrowError(
        AccountStoreError,
      )
      const najlaGacha = store.rollVictoryGachaByRoom('match-team-1', 'Najla')
      expect(najlaGacha.alreadyComplete).toBe(false)
      expect(najlaGacha.unlockedDiceId).not.toBeNull()
      expect(() => store.rollVictoryGachaByRoom('match-team-1', 'Najla')).toThrowError(
        AccountStoreError,
      )
      // Aliye already owns all dice -> her slot resolves cleanly as alreadyComplete
      const aliyeTeamGacha = store.rollVictoryGachaByRoom('match-team-1', 'Aliye')
      expect(aliyeTeamGacha.alreadyComplete).toBe(true)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('tracks career funny titles and dynamically updates dominant title by frequency', () => {
    const dir = mkdtempSync(join(tmpdir(), 'polyville-titles-'))
    const store = createLeaderboardStore(join(dir, 'test.sqlite'))
    try {
      store.registerUsername('Raka', 'pass1234')
      store.registerUsername('Dina', 'pass1234')

      store.recordMultiplayerMatchResult({
        matchId: 'title-match-1',
        roomCode: 'TTL1',
        humanUsernames: ['Raka', 'Dina'],
        winnerUsername: 'Raka',
        playerCount: 2,
        turnNumber: 20,
        playerTitles: {
          Raka: 'tukang_palak',
          Dina: 'penghuni_penjara',
        },
      })

      expect(store.getProfileByUsername('Raka')?.dominantTitle).toBe('tukang_palak')
      expect(store.getProfileByUsername('Dina')?.dominantTitle).toBe('penghuni_penjara')

      // Raka gets penghuni_penjara twice -> dominant title shifts dynamically!
      store.recordMultiplayerMatchResult({
        matchId: 'title-match-2',
        roomCode: 'TTL2',
        humanUsernames: ['Raka', 'Dina'],
        winnerUsername: 'Dina',
        playerCount: 2,
        turnNumber: 22,
        playerTitles: {
          Raka: 'penghuni_penjara',
          Dina: 'sultan_tajir',
        },
      })
      store.recordMultiplayerMatchResult({
        matchId: 'title-match-3',
        roomCode: 'TTL3',
        humanUsernames: ['Raka', 'Dina'],
        winnerUsername: 'Dina',
        playerCount: 2,
        turnNumber: 25,
        playerTitles: {
          Raka: 'penghuni_penjara',
          Dina: 'sultan_tajir',
        },
      })

      const raka = store.getProfileByUsername('Raka')
      expect(raka?.dominantTitle).toBe('penghuni_penjara')
      expect(raka?.titleCounts?.penghuni_penjara).toBe(2)
      expect(raka?.titleCounts?.tukang_palak).toBe(1)

      const leaderboard = store.getLeaderboard(10)
      const dinaRow = leaderboard.find((e) => e.username === 'Dina')
      const rakaRow = leaderboard.find((e) => e.username === 'Raka')
      expect(dinaRow?.dominantTitle).toBe('sultan_tajir')
      expect(rakaRow?.dominantTitle).toBe('penghuni_penjara')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('deletes account permanently only when logged in with matching username confirmation', () => {
    const dir = mkdtempSync(join(tmpdir(), 'monopoly-lb-del-'))
    const store = createLeaderboardStore(join(dir, 'test.sqlite'))
    try {
      const acc = store.registerUsername('TempUser', 'pass1234')
      const device2 = store.loginWithUsername('tempuser', 'pass1234')

      // Must be logged in
      expect(() => store.deleteAccountByToken('', 'TempUser')).toThrowError(AccountStoreError)
      expect(() => store.deleteAccountByToken('invalid-token-123456', 'TempUser')).toThrowError(
        AccountStoreError,
      )

      // Must confirm matching username
      expect(() => store.deleteAccountByToken(acc.authToken, '')).toThrowError(AccountStoreError)
      expect(() => store.deleteAccountByToken(acc.authToken, 'OtherUser')).toThrowError(
        AccountStoreError,
      )

      // Valid deletion removes profile, tokens, and leaderboard entry
      const res = store.deleteAccountByToken(acc.authToken, 'tempuser')
      expect(res.deletedUsername).toBe('TempUser')
      expect(store.getProfileByToken(acc.authToken)).toBeNull()
      expect(store.getProfileByToken(device2.authToken)).toBeNull()
      expect(store.getProfileByUsername('TempUser')).toBeNull()
      expect(store.getLeaderboard(20).some((e) => e.username === 'TempUser')).toBe(false)

      // Username can be registered again cleanly
      const reReg = store.registerUsername('TempUser', 'newpass123')
      expect(reReg.profile.username).toBe('TempUser')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('hashes passwords with scrypt, supports superadmin temp password reset & forced password change, and blocks crawlers/scanners', () => {
    const hashed = hashPassword('MyPass!2026')
    expect(hashed.startsWith('scrypt$')).toBe(true)
    expect(verifyPassword('MyPass!2026', hashed)).toBe(true)
    expect(verifyPassword('WrongPass', hashed)).toBe(false)

    // Anti-crawler & decoy probe checks
    expect(isSuspiciousCrawlerOrScanner({ headers: { 'user-agent': 'sqlmap/1.7' } } as never)).toBe(true)
    expect(isSuspiciousCrawlerOrScanner({ headers: { 'user-agent': 'Googlebot/2.1' } } as never)).toBe(true)
    expect(
      isSuspiciousCrawlerOrScanner({
        headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0' },
      } as never),
    ).toBe(false)
    expect(isDecoyProbePath('/superadmin')).toBe(true)
    expect(isDecoyProbePath('/wp-admin/login.php')).toBe(true)
    expect(isDecoyProbePath('/.env')).toBe(true)
    expect(isDecoyProbePath('/pv-a4cc29102997629aca19')).toBe(false)

    const dir = mkdtempSync(join(tmpdir(), 'monopoly-lb-admin-'))
    const store = createLeaderboardStore(join(dir, 'test.sqlite'))
    try {
      store.ensureSuperAdminAccount('sa_test999', 'AdminPass123')
      const user = store.registerUsername('LegacyPlayer', 'oldpass123')

      // Superadmin can be excluded from leaderboard
      const lbExcluded = store.getLeaderboard(20, ['sa_test999'])
      expect(lbExcluded.some((e) => e.username === 'sa_test999')).toBe(false)
      expect(lbExcluded.some((e) => e.username === 'LegacyPlayer')).toBe(true)

      // Admin sets temporary password -> revokes old tokens & forces password change
      const reset = store.adminSetTemporaryPassword('LegacyPlayer')
      expect(reset.temporaryPassword.length).toBeGreaterThanOrEqual(8)
      expect(store.getProfileByToken(user.authToken)).toBeNull()

      // User logs in with temporary password -> mustChangePassword = true
      const loggedIn = store.loginWithUsername('LegacyPlayer', reset.temporaryPassword)
      expect(loggedIn.profile.mustChangePassword).toBe(true)
      expect(loggedIn.profile.hasPassword).toBe(true)

      // User sets new private password -> mustChangePassword cleared
      const updated = store.setOrChangePassword(loggedIn.authToken, {
        newPassword: 'BrandNewPassword99',
      })
      expect(updated.mustChangePassword).toBe(false)

      // Old temp password no longer works; new password works
      expect(() => store.loginWithUsername('LegacyPlayer', reset.temporaryPassword)).toThrowError(
        AccountStoreError,
      )
      const relogin = store.loginWithUsername('LegacyPlayer', 'BrandNewPassword99')
      expect(relogin.profile.username).toBe('LegacyPlayer')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('grants 1 free chosen dice pick every 10 multiplayer wins and prevents duplicate claims', () => {
    const dir = mkdtempSync(join(tmpdir(), 'monopoly-lb-milestone-'))
    const store = createLeaderboardStore(join(dir, 'test.sqlite'))
    try {
      const p1 = store.registerUsername('KilluaFan', 'pass1234')
      store.registerUsername('GonFan', 'pass1234')

      for (let i = 1; i <= 9; i += 1) {
        store.recordMultiplayerMatchResult({
          matchId: `ms-match-${i}`,
          roomCode: 'MS01',
          humanUsernames: ['KilluaFan', 'GonFan'],
          winnerUsername: 'KilluaFan',
          playerCount: 2,
          turnNumber: 20,
        })
      }

      expect(store.getProfileByToken(p1.authToken)?.availableMilestoneDicePicks).toBe(0)
      expect(() => store.claimMilestoneDice(p1.authToken, 'killua')).toThrowError(AccountStoreError)

      // 10th multiplayer win unlocks 1x milestone pick
      store.recordMultiplayerMatchResult({
        matchId: 'ms-match-10',
        roomCode: 'MS01',
        humanUsernames: ['KilluaFan', 'GonFan'],
        winnerUsername: 'KilluaFan',
        playerCount: 2,
        turnNumber: 20,
      })
      expect(store.getProfileByToken(p1.authToken)?.availableMilestoneDicePicks).toBe(1)

      // Claiming already-owned starter dice fails without consuming ticket
      expect(() => store.claimMilestoneDice(p1.authToken, 'classic_ivory')).toThrowError(
        AccountStoreError,
      )

      // Claiming chosen locked Mythic dice succeeds & consumes 1 milestone pick
      const afterClaim = store.claimMilestoneDice(p1.authToken, 'killua')
      expect(afterClaim.unlockedDice).toContain('killua')
      expect(afterClaim.availableMilestoneDicePicks).toBe(0)
      expect(afterClaim.milestoneClaimsUsed).toBe(1)
      // Regular gacha tickets remain intact (10)
      expect(afterClaim.availableGachaTickets).toBe(10)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
