import type { GameState, PlayerMatchStats, PlayerTitleId } from './types'

export interface PlayerTitleDefinition {
  id: PlayerTitleId
  label: string
  emoji: string
  tagline: string
  badgeClass: string
}

export const PLAYER_TITLES: readonly PlayerTitleDefinition[] = [
  {
    id: 'tukang_palak',
    label: 'Tukang Palak',
    emoji: '💸',
    tagline: 'Hobi malak sewa paling gede dari pemain lain',
    badgeClass:
      'border-amber-200/80 bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-[0_0_10px_rgba(245,158,11,0.45)]',
  },
  {
    id: 'penghuni_penjara',
    label: 'Penghuni Penjara',
    emoji: '⛓️',
    tagline: 'Langganan keluar-masuk sel penjara',
    badgeClass:
      'border-slate-300/75 bg-gradient-to-r from-slate-700 via-zinc-800 to-slate-900 text-amber-200 shadow-inner',
  },
  {
    id: 'juragan_tanah',
    label: 'Juragan Tanah',
    emoji: '🏡',
    tagline: 'Kolektor properti terbanyak di papan',
    badgeClass:
      'border-emerald-200/80 bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-[0_0_10px_rgba(16,185,129,0.45)]',
  },
  {
    id: 'raja_kontraktor',
    label: 'Raja Kontraktor',
    emoji: '🏗️',
    tagline: 'Paling rajin bangun rumah & hotel mewah',
    badgeClass:
      'border-orange-200/80 bg-gradient-to-r from-orange-500 to-amber-600 text-white shadow-[0_0_8px_rgba(249,115,22,0.4)]',
  },
  {
    id: 'korban_palak',
    label: 'ATM Berjalan',
    emoji: '😭',
    tagline: 'Dompet jebol gara-gara sering bayar sewa',
    badgeClass:
      'border-rose-200/80 bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-[0_0_8px_rgba(244,63,94,0.4)]',
  },
  {
    id: 'makelar_licik',
    label: 'Makelar Licik',
    emoji: '🤝',
    tagline: 'Paling jago nego & tukar properti',
    badgeClass:
      'border-cyan-200/85 bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 shadow-[0_0_8px_rgba(34,211,238,0.4)]',
  },
  {
    id: 'anak_hoki',
    label: 'Anak Hoki',
    emoji: '🍀',
    tagline: 'Tangannya wangi, dadu kembar terus!',
    badgeClass:
      'border-lime-100/90 bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(132,204,22,0.45)]',
  },
  {
    id: 'korban_bangkrut',
    label: 'Bangkrut Tercepat',
    emoji: '💀',
    tagline: 'Gugur paling awal sebelum sempat kaya',
    badgeClass:
      'border-red-300/80 bg-gradient-to-r from-red-700 to-rose-900 text-red-100 shadow-[0_0_8px_rgba(220,38,38,0.45)]',
  },
  {
    id: 'sultan_tajir',
    label: 'Sultan Tajir',
    emoji: '👑',
    tagline: 'Taipan terkaya yang mendominasi papan',
    badgeClass:
      'border-yellow-100 bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_0_12px_rgba(250,204,21,0.55)]',
  },
  {
    id: 'bandar_lelang',
    label: 'Bandar Lelang',
    emoji: '🔨',
    tagline: 'Raja borong tanah di ruang lelang',
    badgeClass:
      'border-indigo-200/80 bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-[0_0_8px_rgba(99,102,241,0.45)]',
  },
  {
    id: 'tukang_sabotase',
    label: 'Tukang Sabotase',
    emoji: '😈',
    tagline: 'Paling sering main skill licik ke lawan',
    badgeClass:
      'border-fuchsia-200/80 bg-gradient-to-r from-fuchsia-600 to-purple-700 text-white shadow-[0_0_10px_rgba(192,38,211,0.5)]',
  },
  {
    id: 'turis_abadi',
    label: 'Turis Abadi',
    emoji: '🧳',
    tagline: 'Cuma numpang jalan-jalan keliling papan',
    badgeClass:
      'border-sky-200/80 bg-gradient-to-r from-sky-400 to-blue-600 text-white shadow-[0_0_8px_rgba(56,189,248,0.45)]',
  },
] as const

const TITLE_MAP: Record<PlayerTitleId, PlayerTitleDefinition> = PLAYER_TITLES.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<PlayerTitleId, PlayerTitleDefinition>,
)

export function isValidPlayerTitleId(raw: unknown): raw is PlayerTitleId {
  return typeof raw === 'string' && raw in TITLE_MAP
}

export function getPlayerTitleMeta(id: PlayerTitleId | null | undefined): PlayerTitleDefinition | null {
  if (!id) return null
  return TITLE_MAP[id] ?? null
}

export function createEmptyPlayerMatchStats(): PlayerMatchStats {
  return {
    rentCollected: 0,
    rentPaid: 0,
    timesJailed: 0,
    propertiesBought: 0,
    buildingsBuilt: 0,
    tradesCompleted: 0,
    auctionsWon: 0,
    doublesRolled: 0,
    skillsUsed: 0,
    bankruptAtTurn: null,
  }
}

export interface MatchTitleAward {
  playerId: string
  titleId: PlayerTitleId
  reason: string
}

interface TitleCandidate {
  playerId: string
  titleId: PlayerTitleId
  score: number
  reason: string
}

export function computeMatchTitles(state: GameState): Record<string, MatchTitleAward> {
  const players = state.players
  if (players.length === 0) return {}

  const statsByPlayer = state.playerStats ?? {}
  const ownedCountByPlayer: Record<string, number> = {}
  for (const p of players) ownedCountByPlayer[p.id] = 0
  for (const ownerId of Object.values(state.owners)) {
    if (ownerId && ownerId in ownedCountByPlayer) {
      ownedCountByPlayer[ownerId] += 1
    }
  }

  const getStats = (playerId: string): PlayerMatchStats =>
    statsByPlayer[playerId] ?? createEmptyPlayerMatchStats()

  const candidates: TitleCandidate[] = []

  // Earliest bankrupt player
  const bankruptPlayers = players
    .filter((p) => p.bankrupt)
    .map((p) => ({
      player: p,
      turn: getStats(p.id).bankruptAtTurn ?? state.turnNumber,
    }))
    .sort((a, b) => a.turn - b.turn)
  const earliestBankrupt = bankruptPlayers[0] ?? null

  for (const p of players) {
    const s = getStats(p.id)
    const ownedCount = Math.max(ownedCountByPlayer[p.id] ?? 0, s.propertiesBought)

    if (s.timesJailed >= 2) {
      candidates.push({
        playerId: p.id,
        titleId: 'penghuni_penjara',
        score: 80 + s.timesJailed * 18,
        reason: `${s.timesJailed}x masuk penjara`,
      })
    }

    if (s.rentCollected >= 250) {
      candidates.push({
        playerId: p.id,
        titleId: 'tukang_palak',
        score: 72 + Math.min(80, s.rentCollected / 35),
        reason: `Malak $${s.rentCollected.toLocaleString()} sewa`,
      })
    }

    if (s.rentPaid >= 250) {
      candidates.push({
        playerId: p.id,
        titleId: 'korban_palak',
        score: 68 + Math.min(75, s.rentPaid / 35),
        reason: `Bayar $${s.rentPaid.toLocaleString()} sewa`,
      })
    }

    if (s.buildingsBuilt >= 3) {
      candidates.push({
        playerId: p.id,
        titleId: 'raja_kontraktor',
        score: 70 + s.buildingsBuilt * 10,
        reason: `Bangun ${s.buildingsBuilt} rumah/hotel`,
      })
    }

    if (s.tradesCompleted >= 2) {
      candidates.push({
        playerId: p.id,
        titleId: 'makelar_licik',
        score: 74 + s.tradesCompleted * 16,
        reason: `${s.tradesCompleted}x deal trade`,
      })
    }

    if (s.auctionsWon >= 2) {
      candidates.push({
        playerId: p.id,
        titleId: 'bandar_lelang',
        score: 72 + s.auctionsWon * 15,
        reason: `Menang ${s.auctionsWon}x lelang`,
      })
    }

    if (s.skillsUsed >= 2) {
      candidates.push({
        playerId: p.id,
        titleId: 'tukang_sabotase',
        score: 68 + s.skillsUsed * 14,
        reason: `Aktifkan skill ${s.skillsUsed}x`,
      })
    }

    if (s.doublesRolled >= 3) {
      candidates.push({
        playerId: p.id,
        titleId: 'anak_hoki',
        score: 66 + s.doublesRolled * 12,
        reason: `${s.doublesRolled}x dadu kembar`,
      })
    }

    if (ownedCount >= 4) {
      candidates.push({
        playerId: p.id,
        titleId: 'juragan_tanah',
        score: 64 + ownedCount * 8,
        reason: `Koleksi ${ownedCount} properti`,
      })
    }

    if (earliestBankrupt && earliestBankrupt.player.id === p.id && players.length >= 2) {
      candidates.push({
        playerId: p.id,
        titleId: 'korban_bangkrut',
        score: 86,
        reason: `Bangkrut di giliran #${earliestBankrupt.turn}`,
      })
    }

    const isWinner =
      p.id === state.winnerId ||
      Boolean(state.config.teamMode && state.winnerTeamId && p.teamId === state.winnerTeamId)
    if (isWinner) {
      candidates.push({
        playerId: p.id,
        titleId: 'sultan_tajir',
        score: 62 + Math.min(40, Math.max(0, p.cash) / 100),
        reason: `Pemenang dengan kas $${p.cash.toLocaleString()}`,
      })
    }

    if (ownedCount <= 2 && p.laps >= 1) {
      candidates.push({
        playerId: p.id,
        titleId: 'turis_abadi',
        score: 52 + p.laps * 6,
        reason: `${p.laps} putaran, cuma ${ownedCount} properti`,
      })
    }
  }

  // Greedy assignment preferring unique funny titles across players
  candidates.sort((a, b) => b.score - a.score)
  const awards: Record<string, MatchTitleAward> = {}
  const usedTitles = new Set<PlayerTitleId>()

  for (const c of candidates) {
    if (awards[c.playerId] || usedTitles.has(c.titleId)) continue
    awards[c.playerId] = {
      playerId: c.playerId,
      titleId: c.titleId,
      reason: c.reason,
    }
    usedTitles.add(c.titleId)
  }

  // Fallback for any player who didn't match a unique high-threshold candidate
  for (const p of players) {
    if (awards[p.id]) continue
    const s = getStats(p.id)
    const ownedCount = Math.max(ownedCountByPlayer[p.id] ?? 0, s.propertiesBought)
    const isWinner =
      p.id === state.winnerId ||
      Boolean(state.config.teamMode && state.winnerTeamId && p.teamId === state.winnerTeamId)

    if (isWinner) {
      awards[p.id] = {
        playerId: p.id,
        titleId: 'sultan_tajir',
        reason: `Pemenang dengan kas $${p.cash.toLocaleString()}`,
      }
    } else if (p.bankrupt) {
      awards[p.id] = {
        playerId: p.id,
        titleId: s.rentPaid > 0 ? 'korban_palak' : 'korban_bangkrut',
        reason:
          s.rentPaid > 0
            ? `Bayar $${s.rentPaid.toLocaleString()} sewa`
            : 'Tumbang di medan monopoli',
      }
    } else if (s.timesJailed >= 1 && !usedTitles.has('penghuni_penjara')) {
      awards[p.id] = {
        playerId: p.id,
        titleId: 'penghuni_penjara',
        reason: `${s.timesJailed}x masuk penjara`,
      }
      usedTitles.add('penghuni_penjara')
    } else if (ownedCount >= 2 && !usedTitles.has('juragan_tanah')) {
      awards[p.id] = {
        playerId: p.id,
        titleId: 'juragan_tanah',
        reason: `Koleksi ${ownedCount} properti`,
      }
      usedTitles.add('juragan_tanah')
    } else {
      awards[p.id] = {
        playerId: p.id,
        titleId: 'turis_abadi',
        reason:
          p.laps > 0
            ? `Keliling ${p.laps} putaran papan`
            : 'Santai jalan-jalan di papan',
      }
    }
  }

  return awards
}

export function resolveDominantTitle(
  counts: Partial<Record<string, number>> | null | undefined,
  lastTitleId?: PlayerTitleId | null,
): PlayerTitleId | null {
  if (!counts) return null
  let bestId: PlayerTitleId | null = null
  let bestCount = 0

  for (const def of PLAYER_TITLES) {
    const count = Math.max(0, Number(counts[def.id]) || 0)
    if (count <= 0) continue
    if (count > bestCount) {
      bestCount = count
      bestId = def.id
    } else if (count === bestCount && lastTitleId && def.id === lastTitleId) {
      bestId = def.id
    }
  }

  return bestId
}

export interface TitleRecapItem {
  titleId: PlayerTitleId
  count: number
}

export function getTitleRecapSummary(
  counts: Partial<Record<string, number>> | null | undefined,
  maxItems = 3,
): TitleRecapItem[] {
  if (!counts) return []
  const items: TitleRecapItem[] = []
  for (const def of PLAYER_TITLES) {
    const count = Math.max(0, Number(counts[def.id]) || 0)
    if (count > 0) {
      items.push({ titleId: def.id, count })
    }
  }
  items.sort((a, b) => b.count - a.count)
  return items.slice(0, maxItems)
}
