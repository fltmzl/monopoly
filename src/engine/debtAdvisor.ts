import { COLOR_GROUP_HEX, getTileById } from './boardData'
import {
  calculateTileRent,
  canMortgageProperty,
  canSellHouse,
  computeComplexValuation,
  computeInvestorSellRefund,
  getComplexInvestment,
  teamOwnsFullColorGroup,
} from './reducer'
import type { ColorGroup, GameAction, GameState } from './types'
import { gameReducer } from './reducer'

export interface LiquidationStep {
  id: string
  kind: 'mortgage' | 'sell_house' | 'sell_investment'
  action:
    | { type: 'MORTGAGE_PROPERTY'; playerId: string; tileId: number }
    | { type: 'SELL_HOUSE'; playerId: string; tileId: number }
    | { type: 'SELL_INVESTMENT_SHARE'; playerId: string; group: ColorGroup; sharePercent: number }
  tileId?: number
  group?: ColorGroup
  label: string
  reason: string
  cashGain: number
  accentColor: string
}

export interface DebtLiquidationPlan {
  shortfall: number
  totalRaised: number
  coversDebt: boolean
  summary: string
  steps: LiquidationStep[]
}

const GROUP_LABELS_ID: Record<ColorGroup, string> = {
  brown: 'Coklat',
  lightBlue: 'Biru Muda',
  pink: 'Pink',
  orange: 'Oranye',
  red: 'Merah',
  yellow: 'Kuning',
  green: 'Hijau',
  darkBlue: 'Biru Tua',
  teal: 'Tosca',
  violet: 'Ungu',
  amber: 'Amber',
}

interface CandidateStep extends LiquidationStep {
  painScore: number
}

export function recommendDebtLiquidation(
  state: GameState,
  playerId: string,
): DebtLiquidationPlan {
  const debt = state.pendingDebt
  const player = state.players.find((p) => p.id === playerId)
  if (
    state.phase !== 'awaiting_debt_settlement' ||
    !debt ||
    debt.playerId !== playerId ||
    !player
  ) {
    return {
      shortfall: 0,
      totalRaised: 0,
      coversDebt: true,
      summary: '',
      steps: [],
    }
  }

  const initialShortfall = Math.max(0, debt.amount - player.cash)
  if (initialShortfall === 0) {
    return {
      shortfall: 0,
      totalRaised: 0,
      coversDebt: true,
      summary: 'Dana sudah mencukupi untuk membayar tagihan.',
      steps: [],
    }
  }

  let sim: GameState = state
  const steps: LiquidationStep[] = []
  let totalRaised = 0
  const maxSteps = 24

  for (let iter = 0; iter < maxSteps; iter++) {
    const simPlayer = sim.players.find((p) => p.id === playerId)
    if (!simPlayer) break
    const remaining = debt.amount - simPlayer.cash
    if (remaining <= 0) break

    const candidates: CandidateStep[] = []
    const ownedIds = Object.entries(sim.owners)
      .filter(([, ownerId]) => ownerId === playerId)
      .map(([tid]) => Number(tid))

    const utilityCount = ownedIds.filter(
      (tid) => getTileById(tid, sim.config).type === 'utility',
    ).length
    const railroadCount = ownedIds.filter(
      (tid) => getTileById(tid, sim.config).type === 'railroad',
    ).length

    for (const tid of ownedIds) {
      const tile = getTileById(tid, sim.config)
      const accentColor = tile.group ? COLOR_GROUP_HEX[tile.group] : '#38bdf8'

      // 1. Mortgage candidates
      const mortCheck = canMortgageProperty(sim, playerId, tid)
      if (mortCheck.ok && mortCheck.amount > 0) {
        const isGroupComplete = Boolean(
          tile.group && teamOwnsFullColorGroup(sim, playerId, tile.group),
        )
        const currentRent = calculateTileRent(
          tile,
          sim.owners,
          7,
          sim.houses,
          sim.mortgaged,
          sim.rentBoostByPlayer,
          sim.embargoedGroups,
          simPlayer.passiveSkill,
          sim.skillRentBoostByPlayer,
          sim.rentPhase,
          sim.complexInvestors,
          isGroupComplete,
          {
            config: sim.config,
            festivalTileId: sim.festivalTileId,
            districtEconomy: sim.districtEconomy,
            monumentPrices: sim.monumentPrices,
          },
        )

        let basePain = 100 + currentRent * 0.5
        let reason = 'Bukan komplek penuh • sewa rendah'

        if (isGroupComplete) {
          basePain = 900 + currentRent * 0.8
          reason = 'Gadai lahan komplek (opsi terakhir)'
        } else if (tile.type === 'utility') {
          basePain = 120 + (utilityCount >= 2 ? 120 : 0)
          reason = 'Utilitas • komplek utama tetap aman'
        } else if (tile.type === 'railroad') {
          basePain = 180 + railroadCount * 65
          reason = 'Bandara/Stasiun • bisa ditebus lagi nanti'
        } else if (tile.type === 'toll_bridge' || tile.type === 'commercial_hub') {
          basePain = 160 + currentRent * 0.5
          reason = 'Properti tunggal • komplek aman'
        } else if (tile.type === 'monument') {
          basePain = 320 + currentRent * 0.4
          reason = 'Monumen • tidak merusak komplek'
        }

        const overshootBonus =
          mortCheck.amount >= remaining
            ? Math.max(0, 35 - Math.min(35, (mortCheck.amount - remaining) / 15))
            : 0

        candidates.push({
          id: `mort-${tid}-${iter}`,
          kind: 'mortgage',
          action: { type: 'MORTGAGE_PROPERTY', playerId, tileId: tid },
          tileId: tid,
          label: `Gadai ${tile.name}`,
          reason,
          cashGain: mortCheck.amount,
          accentColor,
          painScore: basePain - overshootBonus,
        })
      }

      // 2. Sell house / mall upgrade candidates
      const sellCheck = canSellHouse(sim, playerId, tid)
      if (sellCheck.ok && sellCheck.refund > 0) {
        const isGroupComplete = Boolean(
          tile.group && teamOwnsFullColorGroup(sim, playerId, tile.group),
        )
        const rentBefore = calculateTileRent(
          tile,
          sim.owners,
          7,
          sim.houses,
          sim.mortgaged,
          sim.rentBoostByPlayer,
          sim.embargoedGroups,
          simPlayer.passiveSkill,
          sim.skillRentBoostByPlayer,
          sim.rentPhase,
          sim.complexInvestors,
          isGroupComplete,
          {
            config: sim.config,
            festivalTileId: sim.festivalTileId,
            districtEconomy: sim.districtEconomy,
            monumentPrices: sim.monumentPrices,
          },
        )
        const simAfterHouses = { ...sim.houses, [tid]: sellCheck.nextLevel }
        const rentAfter = calculateTileRent(
          tile,
          sim.owners,
          7,
          simAfterHouses,
          sim.mortgaged,
          sim.rentBoostByPlayer,
          sim.embargoedGroups,
          simPlayer.passiveSkill,
          sim.skillRentBoostByPlayer,
          sim.rentPhase,
          sim.complexInvestors,
          isGroupComplete,
          {
            config: sim.config,
            festivalTileId: sim.festivalTileId,
            districtEconomy: sim.districtEconomy,
            monumentPrices: sim.monumentPrices,
          },
        )
        const rentLoss = Math.max(0, rentBefore - rentAfter)
        const basePain = 520 + rentLoss * 0.6 + (tile.houseCost ?? 100) * 0.3
        const overshootBonus =
          sellCheck.refund >= remaining
            ? Math.max(0, 25 - Math.min(25, (sellCheck.refund - remaining) / 15))
            : 0

        candidates.push({
          id: `house-${tid}-${iter}`,
          kind: 'sell_house',
          action: { type: 'SELL_HOUSE', playerId, tileId: tid },
          tileId: tid,
          label:
            tile.type === 'commercial_hub'
              ? `Turunkan Mall ${tile.name}`
              : `Jual 1 Bangunan ${tile.name}`,
          reason:
            tile.type === 'commercial_hub'
              ? 'Cairkan 50% biaya upgrade Mall'
              : `Komplek tetap aman (sewa -$${rentLoss.toLocaleString()})`,
          cashGain: sellCheck.refund,
          accentColor,
          painScore: basePain - overshootBonus,
        })
      }
    }

    // 3. Sell investor share candidates
    for (const grp of Object.keys(sim.complexInvestors ?? {}) as ColorGroup[]) {
      const inv = getComplexInvestment(sim, grp)
      if (!inv || inv.investorId !== playerId || inv.sharePercent <= 0) continue

      const valuation = computeComplexValuation(sim, grp)
      let chosenPct = inv.sharePercent
      // Prefer selling the smallest multiple of 20% that covers remaining shortfall
      for (let pct = 20; pct <= inv.sharePercent; pct += 20) {
        if (computeInvestorSellRefund(valuation, pct) >= remaining) {
          chosenPct = pct
          break
        }
      }
      const refund = computeInvestorSellRefund(valuation, chosenPct)
      if (refund <= 0) continue

      const basePain = inv.sharePercent < 40 ? 240 : chosenPct < inv.sharePercent ? 360 : 420
      candidates.push({
        id: `inv-${grp}-${iter}`,
        kind: 'sell_investment',
        action: {
          type: 'SELL_INVESTMENT_SHARE',
          playerId,
          group: grp,
          sharePercent: chosenPct,
        },
        group: grp,
        label: `Cairkan ${chosenPct}% Saham ${GROUP_LABELS_ID[grp] ?? grp}`,
        reason:
          chosenPct < inv.sharePercent
            ? 'Jual sebagian agar sisa saham tetap aktif'
            : 'Tanpa melepas properti milikmu',
        cashGain: refund,
        accentColor: COLOR_GROUP_HEX[grp],
        painScore: basePain,
      })
    }

    if (candidates.length === 0) break

    candidates.sort((a, b) => a.painScore - b.painScore || b.cashGain - a.cashGain)
    const best = candidates[0]
    const nextResult = gameReducer(sim, best.action as GameAction)
    if (nextResult.state === sim) break

    steps.push({
      id: best.id,
      kind: best.kind,
      action: best.action,
      tileId: best.tileId,
      group: best.group,
      label: best.label,
      reason: best.reason,
      cashGain: best.cashGain,
      accentColor: best.accentColor,
    })
    totalRaised += best.cashGain
    sim = nextResult.state
  }

  const finalCash = sim.players.find((p) => p.id === playerId)?.cash ?? player.cash
  const coversDebt = finalCash >= debt.amount

  const mortCount = steps.filter((s) => s.kind === 'mortgage').length
  const houseCount = steps.filter((s) => s.kind === 'sell_house').length
  const invCount = steps.filter((s) => s.kind === 'sell_investment').length

  const parts: string[] = []
  if (mortCount > 0) parts.push(`gadai ${mortCount} properti`)
  if (houseCount > 0) parts.push(`jual ${houseCount} bangunan`)
  if (invCount > 0) parts.push(`cairkan ${invCount} saham`)

  const summary =
    steps.length === 0
      ? 'Tidak ada aset yang bisa dijual atau digadai.'
      : coversDebt
        ? `Rekomendasi: ${parts.join(', ')} (+$${totalRaised.toLocaleString()}) untuk melunasi tagihan dengan kerugian seminimal mungkin.`
        : `Aset sendiri maksimal cair +$${totalRaised.toLocaleString()} (${parts.join(', ')}). Masih butuh Trade atau Amnesti.`

  return {
    shortfall: initialShortfall,
    totalRaised,
    coversDebt,
    summary,
    steps,
  }
}
