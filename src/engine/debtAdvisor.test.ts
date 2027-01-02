import { describe, expect, it } from 'vitest'
import { createInitialGameState, gameReducer, recommendDebtLiquidation } from './index'

describe('recommendDebtLiquidation', () => {
  it('prefers mortgaging non-monopoly properties before selling monopoly houses', () => {
    let state = createInitialGameState([
      { id: 'p1', name: 'Debtor', color: '#ef4444', token: 'crown', isBot: false },
      { id: 'p2', name: 'Creditor', color: '#3b82f6', token: 'rocket', isBot: false },
    ])

    // Give p1 a complete brown monopoly (tiles 1 & 3) with houses, plus standalone non-monopoly tile 6 (Oriental Ave, mortgage $50)
    state = {
      ...state,
      phase: 'awaiting_debt_settlement',
      owners: { 1: 'p1', 3: 'p1', 6: 'p1' },
      houses: { 1: 2, 3: 2 },
      players: state.players.map((p) =>
        p.id === 'p1' ? { ...p, cash: 10 } : p,
      ),
      pendingDebt: {
        playerId: 'p1',
        creditorId: 'p2',
        amount: 55,
        tileId: 39,
        taxTileId: null,
        reasonLabel: 'Sewa ke Creditor',
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }

    const plan = recommendDebtLiquidation(state, 'p1')
    expect(plan.coversDebt).toBe(true)
    expect(plan.steps.length).toBe(1)
    expect(plan.steps[0].kind).toBe('mortgage')
    expect(plan.steps[0].tileId).toBe(6)
  })

  it('recommends legal even-build house sales when non-monopoly assets are insufficient', () => {
    let state = createInitialGameState([
      { id: 'p1', name: 'Debtor', color: '#ef4444', token: 'crown', isBot: false },
      { id: 'p2', name: 'Creditor', color: '#3b82f6', token: 'rocket', isBot: false },
    ])

    // Give p1 brown monopoly (1 & 3) with 2 houses on tile 1 and 1 house on tile 3
    state = {
      ...state,
      phase: 'awaiting_debt_settlement',
      owners: { 1: 'p1', 3: 'p1' },
      houses: { 1: 2, 3: 1 },
      players: state.players.map((p) =>
        p.id === 'p1' ? { ...p, cash: 0 } : p,
      ),
      pendingDebt: {
        playerId: 'p1',
        creditorId: 'p2',
        amount: 50,
        tileId: 39,
        taxTileId: null,
        reasonLabel: 'Sewa ke Creditor',
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }

    const plan = recommendDebtLiquidation(state, 'p1')
    expect(plan.coversDebt).toBe(true)
    expect(plan.steps.length).toBeGreaterThanOrEqual(1)

    // Execute every step via gameReducer and verify debt can now be paid
    let sim = state
    for (const step of plan.steps) {
      const res = gameReducer(sim, step.action)
      expect(res.state).not.toBe(sim)
      sim = res.state
    }
    const p1After = sim.players.find((p) => p.id === 'p1')!
    expect(p1After.cash).toBeGreaterThanOrEqual(50)
  })
})
