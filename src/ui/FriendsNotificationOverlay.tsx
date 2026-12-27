import { AnimatePresence, motion } from 'motion/react'
import { Check, DoorOpen, UserCheck, UserPlus, X } from 'lucide-react'
import { useGameStore } from '../store/gameStore'

function formatBoardLabel(preset?: string): string {
  if (preset === 'jateng_56') return 'Jawa Tengah 56'
  if (preset === 'mega_56') return 'Tropical 56'
  return 'Klasik 40'
}

export function FriendsNotificationOverlay() {
  const accountProfile = useGameStore((s) => s.accountProfile)
  const friendsOpen = useGameStore((s) => s.friendsOpen)
  const incomingRequests = useGameStore((s) => s.incomingFriendRequests)
  const incomingRoomInvites = useGameStore((s) => s.incomingRoomInvites)
  const friendAcceptedNotice = useGameStore((s) => s.friendAcceptedNotice)

  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest)
  const acceptRoomInvite = useGameStore((s) => s.acceptRoomInvite)
  const dismissRoomInvite = useGameStore((s) => s.dismissRoomInvite)
  const dismissFriendAcceptedNotice = useGameStore((s) => s.dismissFriendAcceptedNotice)

  if (!accountProfile || friendsOpen) return null

  const latestInvite = incomingRoomInvites[0] ?? null
  const latestRequest = !latestInvite ? (incomingRequests[0] ?? null) : null

  return (
    <div className="pointer-events-none fixed top-3 right-3 left-3 z-[65] flex flex-col items-end gap-2 sm:left-auto sm:w-[340px]">
      <AnimatePresence>
        {latestInvite && (
          <motion.div
            key={`inv-${latestInvite.id}`}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            className="pointer-events-auto w-full rounded-2xl border-2 border-amber-300/80 bg-slate-950/95 p-3 text-white shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
                  <DoorOpen className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-extrabold text-amber-300">
                    Undangan Room dari @{latestInvite.fromUsername}
                  </div>
                  <div className="truncate text-[11px] font-semibold text-slate-300">
                    Room <span className="font-mono text-sky-300">{latestInvite.roomId}</span> •{' '}
                    {formatBoardLabel(latestInvite.boardPreset)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void dismissRoomInvite(latestInvite.id)}
                className="cursor-pointer rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void acceptRoomInvite(latestInvite)}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-3 py-1.5 font-display text-xs font-black text-slate-950 shadow hover:brightness-105"
              >
                <DoorOpen className="h-3.5 w-3.5" />
                Gabung Room
              </button>
              <button
                type="button"
                onClick={() => void dismissRoomInvite(latestInvite.id)}
                className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
              >
                Nanti
              </button>
            </div>
          </motion.div>
        )}

        {latestRequest && (
          <motion.div
            key={`freq-${latestRequest.username}`}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            className="pointer-events-auto w-full rounded-2xl border-2 border-emerald-400/75 bg-slate-950/95 p-3 text-white shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-extrabold text-emerald-300">
                    Permintaan Pertemanan
                  </div>
                  <div className="truncate text-[11px] font-semibold text-slate-200">
                    <span className="font-bold text-white">@{latestRequest.username}</span> ingin berteman denganmu
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void respondFriendRequest(latestRequest.username, false)}
                className="cursor-pointer rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void respondFriendRequest(latestRequest.username, true)}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 px-3 py-1.5 font-display text-xs font-black text-slate-950 shadow hover:brightness-105"
              >
                <Check className="h-3.5 w-3.5" />
                Terima
              </button>
              <button
                type="button"
                onClick={() => void respondFriendRequest(latestRequest.username, false)}
                className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-950/60"
              >
                Tolak
              </button>
            </div>
          </motion.div>
        )}

        {friendAcceptedNotice && (
          <motion.div
            key="facc"
            initial={{ opacity: 0, y: -12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl border border-emerald-400/60 bg-emerald-950/90 px-3 py-2.5 text-xs font-bold text-emerald-100 shadow-xl backdrop-blur-md"
          >
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>{friendAcceptedNotice}</span>
            </div>
            <button
              type="button"
              onClick={dismissFriendAcceptedNotice}
              className="cursor-pointer rounded-full p-1 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
