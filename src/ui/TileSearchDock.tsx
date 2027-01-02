import { useEffect, useMemo, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MapPin, Search, X } from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  filterBoardTiles,
  getBoardPreset,
  getBoardTiles,
  getTileTypeLabel,
  isOwnableTile,
  type Tile,
} from '../engine'
import { useGameStore } from '../store/gameStore'
import { GamePanel } from './components'

function getTileBadgeColor(tile: Tile): string {
  if (tile.group) return COLOR_GROUP_HEX[tile.group]
  switch (tile.type) {
    case 'railroad':
      return '#a855f7'
    case 'utility':
      return '#06b6d4'
    case 'toll_bridge':
      return '#0f766e'
    case 'commercial_hub':
      return '#be185d'
    case 'monument':
      return '#b45309'
    case 'tax':
      return '#e11d48'
    case 'chance':
      return '#16a34a'
    case 'community_chest':
      return '#dc2626'
    case 'go':
      return '#f59e0b'
    case 'jail':
    case 'go_to_jail':
      return '#475569'
    case 'free_parking':
      return '#10b981'
    default:
      return '#0ea5e9'
  }
}

export function TileSearchDock() {
  const tileSearchOpen = useGameStore((s) => s.tileSearchOpen)
  const tileSearchQuery = useGameStore((s) => s.tileSearchQuery)
  const tileSearchFilter = useGameStore((s) => s.tileSearchFilter)
  const setTileSearchOpen = useGameStore((s) => s.setTileSearchOpen)
  const setTileSearchQuery = useGameStore((s) => s.setTileSearchQuery)
  const setTileSearchFilter = useGameStore((s) => s.setTileSearchFilter)
  const selectedTileId = useGameStore((s) => s.selectedTileId)
  const setSelectedTileId = useGameStore((s) => s.setSelectedTileId)
  const config = useGameStore((s) => s.game.config)
  const owners = useGameStore((s) => s.game.owners)
  const mortgaged = useGameStore((s) => s.game.mortgaged)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isSpectating = useGameStore((s) => s.isSpectating)

  const inputRef = useRef<HTMLInputElement>(null)

  const boardPreset = getBoardPreset(config)
  const boardTiles = useMemo(() => getBoardTiles(boardPreset), [boardPreset])

  const myPlayerId = isSpectating
    ? null
    : playMode === 'online'
      ? localPlayerId
      : (players[currentPlayerIndex]?.id ?? null)

  const myMortgagedCount = useMemo(() => {
    if (!myPlayerId) return 0
    return boardTiles.filter(
      (tile) => owners[tile.id] === myPlayerId && Boolean(mortgaged[tile.id]),
    ).length
  }, [boardTiles, owners, mortgaged, myPlayerId])

  useEffect(() => {
    if (tileSearchFilter === 'mortgaged' && myMortgagedCount === 0) {
      setTileSearchFilter('all')
    }
  }, [tileSearchFilter, myMortgagedCount, setTileSearchFilter])

  const playerById = useMemo(() => {
    const map: Record<string, { name: string; color: string }> = {}
    for (const p of players) {
      map[p.id] = { name: p.name, color: p.color }
    }
    return map
  }, [players])

  const queryMatchedTiles = useMemo(
    () => filterBoardTiles(boardTiles, tileSearchQuery),
    [boardTiles, tileSearchQuery],
  )

  const displayedTiles = useMemo(() => {
    if (tileSearchFilter === 'all') return queryMatchedTiles
    if (tileSearchFilter === 'mortgaged') {
      if (!myPlayerId) return []
      return queryMatchedTiles.filter(
        (tile) => owners[tile.id] === myPlayerId && Boolean(mortgaged[tile.id]),
      )
    }
    return queryMatchedTiles.filter((tile) => {
      if (!isOwnableTile(tile)) return false
      const hasOwner = Boolean(owners[tile.id])
      return tileSearchFilter === 'owned' ? hasOwner : !hasOwner
    })
  }, [queryMatchedTiles, tileSearchFilter, owners, mortgaged, myPlayerId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setTileSearchOpen(!tileSearchOpen)
      } else if (e.key === 'Escape' && tileSearchOpen) {
        setTileSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [tileSearchOpen, setTileSearchOpen])

  useEffect(() => {
    if (!tileSearchOpen) return
    const id = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 60)
    return () => window.clearTimeout(id)
  }, [tileSearchOpen])

  const hasQuery = tileSearchQuery.trim().length > 0
  const hasMapHighlight =
    hasQuery || (tileSearchFilter === 'mortgaged' && myMortgagedCount > 0)

  return (
    <AnimatePresence>
      {tileSearchOpen && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.97 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-auto fixed inset-x-2 top-[3.1rem] z-40 mx-auto w-auto max-w-md short:inset-x-auto short:top-[2.85rem] short:right-2 short:mx-0 short:w-[min(86vw,21rem)] hud-short-right desk:inset-x-auto desk:top-16 desk:right-4 desk:mx-0 desk:w-[22.5rem]"
        >
          <GamePanel className="overflow-hidden border-2 border-white/25 bg-slate-950/95 p-2.5 text-white shadow-2xl backdrop-blur-md sm:p-3">
            {/* Search Input Bar */}
            <div className="flex items-center gap-2">
              <div className="relative flex flex-1 items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-amber-300" />
                <input
                  ref={inputRef}
                  type="text"
                  value={tileSearchQuery}
                  onChange={(e) => setTileSearchQuery(e.target.value)}
                  placeholder="Cari petak, warna, bandara, pajak..."
                  className="w-full rounded-xl border border-white/20 bg-slate-900/90 py-1.5 pr-8 pl-8 text-xs font-bold text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
                {hasQuery && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => {
                      setTileSearchQuery('')
                      inputRef.current?.focus()
                    }}
                    className="absolute right-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-300 transition hover:bg-white/20 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-label="Tutup pencarian petak"
                onClick={() => setTileSearchOpen(false)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-300 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter Pills & Highlight Legend */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'unowned', label: 'Bebas' },
                    { id: 'owned', label: 'Dimiliki' },
                  ] as const
                ).map((tab) => {
                  const active = tileSearchFilter === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTileSearchFilter(tab.id)}
                      className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-extrabold transition ${
                        active
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
                {myMortgagedCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTileSearchFilter(
                        tileSearchFilter === 'mortgaged' ? 'all' : 'mortgaged',
                      )
                    }
                    className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[11px] font-extrabold transition ${
                      tileSearchFilter === 'mortgaged'
                        ? 'border-rose-300 bg-rose-500 text-white shadow'
                        : 'border-rose-400/45 bg-rose-500/20 text-rose-200 hover:bg-rose-500/35'
                    }`}
                  >
                    Tergadai ({myMortgagedCount})
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                {hasMapHighlight && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/50 bg-orange-500/20 px-2 py-0.5 text-[10px] font-extrabold text-orange-300">
                    <span className="h-2 w-2 rounded-full bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.9)]" />
                    Ditandai di peta
                  </span>
                )}
                <span className="text-slate-400">{displayedTiles.length} petak</span>
              </div>
            </div>

            {/* Results List */}
            <div className="mt-2 max-h-[38dvh] space-y-1 overflow-y-auto pr-0.5 short:max-h-[46dvh] desk:max-h-[calc(100dvh-16rem)]">
              {displayedTiles.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/60 px-3 py-4 text-center text-xs font-bold text-slate-400">
                  Tidak ada petak yang cocok dengan &ldquo;{tileSearchQuery}&rdquo;.
                </div>
              ) : (
                displayedTiles.map((tile) => {
                  const ownerId = owners[tile.id]
                  const owner = ownerId ? playerById[ownerId] : null
                  const isMortgaged = Boolean(mortgaged[tile.id])
                  const isSelected = selectedTileId === tile.id
                  const badgeColor = getTileBadgeColor(tile)
                  const ownable = isOwnableTile(tile)

                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => setSelectedTileId(tile.id)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                        isSelected
                          ? 'border-yellow-300 bg-yellow-400/15 shadow-[0_0_0_1px_rgba(253,224,71,0.35)]'
                          : hasMapHighlight
                            ? 'border-orange-400/35 bg-orange-950/25 hover:border-orange-300/70 hover:bg-orange-950/45'
                            : 'border-white/10 bg-slate-900/75 hover:border-white/25 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-6 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-black text-white shadow-inner"
                          style={{ backgroundColor: badgeColor }}
                        >
                          #{tile.id}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-white">
                            {tile.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400">
                            <span>{getTileTypeLabel(tile.type)}</span>
                            {ownable && tile.price !== undefined && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-300">
                                  ${tile.price.toLocaleString()}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {ownable ? (
                          owner ? (
                            <span className="inline-flex max-w-[5.5rem] items-center gap-1 rounded-full border border-white/15 bg-slate-950/80 px-2 py-0.5 text-[10px] font-extrabold text-slate-200">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: owner.color }}
                              />
                              <span className="truncate">
                                {isMortgaged ? 'Hipotek' : owner.name}
                              </span>
                            </span>
                          ) : (
                            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                              Bebas
                            </span>
                          )
                        ) : (
                          <MapPin className="h-3.5 w-3.5 text-slate-500" />
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </GamePanel>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
