import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createInitialGameState, gameReducer, normalizeGameState } from '../src/engine'
import {
  createSaveStore,
  isUserAuthorizedForSave,
  isUserHostOfSave,
  normalizeSavedSessionPayload,
  sanitizeSaveId,
  toSavedSessionSummary,
} from './saveStore'

const TEST_PLAYERS = [
  { id: 'p1', name: 'Andi', isBot: false, color: '#ef4444', token: 'crown' as const },
  { id: 'p2', name: 'Budi', isBot: false, color: '#38bdf8', token: 'rocket' as const },
]

describe('Server SaveStore & Session Resume Persistence', () => {
  it('sanitizes saveId and rejects path traversal attempts', () => {
    expect(sanitizeSaveId('save-ab12-xyz')).toBe('save-ab12-xyz')
    expect(sanitizeSaveId('../../etc/passwd')).toBeNull()
    expect(sanitizeSaveId('bad/id')).toBeNull()
    expect(sanitizeSaveId('ab')).toBeNull()
  })

  it('writes, loads, lists, and deletes saved sessions while filtering game_over', () => {
    const dir = mkdtempSync(join(tmpdir(), 'monopoly-save-test-'))
    try {
      const store = createSaveStore(dir)
      const initial = createInitialGameState(TEST_PLAYERS, {
        config: {
          rollForOrder: false,
          firstRoundSafe: false,
          countryBuyFirst: false,
          skillsEnabled: false,
        },
      })
      const moved = gameReducer(initial, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] })
      const bought = gameReducer(moved.state, { type: 'BUY_PROPERTY', playerId: 'p1', tileId: 3 })

      const activeSave = normalizeSavedSessionPayload(
        {
          saveId: 'save-active-1',
          roomCodeOrigin: 'AB12CD',
          pauseReason: 'manual_host',
          maxPlayers: 4,
          gameConfig: bought.state.config,
          gameState: bought.state,
          updatedAt: 2000,
          seatBindings: [
            {
              seatIndex: 0,
              playerId: 'p1',
              name: 'Andi',
              color: '#ef4444',
              token: 'crown',
              wasBot: false,
              resumeKey: 'key-andi-111',
              cash: bought.state.players[0].cash,
              propertyCount: 1,
              bankrupt: false,
            },
            {
              seatIndex: 1,
              playerId: 'p2',
              name: 'Budi',
              color: '#38bdf8',
              token: 'rocket',
              wasBot: false,
              resumeKey: 'key-budi-222',
              cash: bought.state.players[1].cash,
              propertyCount: 0,
              bankrupt: false,
            },
          ],
        },
        'save-active-1',
      )!

      store.writeSave(activeSave)

      const finishedSave = normalizeSavedSessionPayload(
        {
          saveId: 'save-finished-2',
          roomCodeOrigin: 'ZZ99AA',
          pauseReason: 'autosave',
          maxPlayers: 2,
          gameConfig: bought.state.config,
          gameState: { ...bought.state, phase: 'game_over', winnerId: 'p1' },
          updatedAt: 3000,
        },
        'save-finished-2',
      )!
      store.writeSave(finishedSave)

      const loaded = store.loadSave('save-active-1')
      expect(loaded).not.toBeNull()
      expect(loaded?.gameState.owners[3]).toBe('p1')
      expect(loaded?.seatBindings[0].resumeKey).toBe('key-andi-111')
      expect(loaded?.seatBindings[0].propertyCount).toBe(1)

      const list = store.listSaves()
      expect(list).toHaveLength(1)
      expect(list[0].saveId).toBe('save-active-1')
      expect(list[0].pauseReason).toBe('manual_host')

      expect(store.deleteSave('save-active-1')).toBe(true)
      expect(store.loadSave('save-active-1')).toBeNull()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('normalizes sparse seatBindings and repairs inconsistent pending phases/card stacks', () => {
    const initial = createInitialGameState(TEST_PLAYERS, {
      config: { rollForOrder: false, firstRoundSafe: false, countryBuyFirst: false },
    })

    const repaired = normalizeGameState({
      ...initial,
      phase: 'awaiting_card_reveal',
      pendingDrawnCard: null,
      chanceOrder: [],
      players: initial.players.map((p, idx) =>
        idx === 0
          ? { ...p, heldAngelCards: [{ deck: 'chance', cardIndex: 14 }] }
          : p,
      ),
    })

    expect(repaired.phase).toBe('awaiting_end_turn')
    expect(repaired.chanceOrder.length).toBeGreaterThan(0)
    expect(repaired.chanceOrder).not.toContain(14)

    const payload = normalizeSavedSessionPayload({
      saveId: 'save-sparse-seat',
      maxPlayers: 2,
      gameConfig: initial.config,
      gameState: initial,
      seatBindings: [
        {
          seatIndex: 0,
          playerId: 'p1',
          name: 'Andi',
          color: '#ef4444',
          token: 'crown',
          wasBot: false,
          resumeKey: 'k1',
          cash: 1500,
          propertyCount: 0,
          bankrupt: false,
        },
        {
          seatIndex: 3,
          playerId: 'p2',
          name: 'Budi',
          color: '#38bdf8',
          token: 'rocket',
          wasBot: false,
          resumeKey: 'k2',
          cash: 1500,
          propertyCount: 0,
          bankrupt: false,
        },
      ],
    })!

    expect(payload.maxPlayers).toBe(4)
    expect(payload.seatBindings.map((b) => b.seatIndex)).toEqual([0, 3])
  })

  it('enforces save visibility for participants and host-only delete ownership', () => {
    const initial = createInitialGameState(TEST_PLAYERS, {
      config: { rollForOrder: false, firstRoundSafe: false, countryBuyFirst: false },
    })

    // Legacy save without explicit hostUsername falls back to first human participant (Andi)
    const legacyPayload = normalizeSavedSessionPayload({
      saveId: 'save-legacy-host',
      roomCodeOrigin: 'YTEX5Z',
      gameConfig: initial.config,
      gameState: initial,
    })!
    const summary = toSavedSessionSummary(legacyPayload)

    expect(legacyPayload.hostUsername).toBe('Andi')
    expect(summary.hostUsername).toBe('Andi')

    // Visibility: participants can see, outsiders & logged-out users cannot
    expect(isUserAuthorizedForSave('andi', summary)).toBe(true)
    expect(isUserAuthorizedForSave('BUDI', summary)).toBe(true)
    expect(isUserAuthorizedForSave('JBECKZ', summary)).toBe(false)
    expect(isUserAuthorizedForSave('', summary)).toBe(false)
    expect(isUserAuthorizedForSave(null, summary)).toBe(false)

    // Delete permission: only host (Andi) can delete, not participant Budi or outsider JBECKZ
    expect(isUserHostOfSave('andi', legacyPayload)).toBe(true)
    expect(isUserHostOfSave('Budi', legacyPayload)).toBe(false)
    expect(isUserHostOfSave('JBECKZ', legacyPayload)).toBe(false)
    expect(isUserHostOfSave(null, legacyPayload)).toBe(false)
  })
})
