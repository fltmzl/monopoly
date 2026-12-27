import { useState } from 'react'
import {
  Check,
  Clock,
  DoorOpen,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { getPlayerTitleMeta } from '../engine'
import { useGameStore } from '../store/gameStore'
import {
  AuthAccountCard,
  DiceMiniSwatch,
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
} from './components'

function formatPresetLabel(preset?: string): string {
  if (preset === 'jateng_56') return 'Jawa Tengah 56'
  if (preset === 'mega_56') return 'Tropical 56'
  return 'Klasik 40'
}

export function FriendsModal() {
  const open = useGameStore((s) => s.friendsOpen)
  const setOpen = useGameStore((s) => s.setFriendsOpen)
  const accountProfile = useGameStore((s) => s.accountProfile)
  const friendsLoading = useGameStore((s) => s.friendsLoading)
  const friendsError = useGameStore((s) => s.friendsError)
  const clearFriendsError = useGameStore((s) => s.clearFriendsError)
  const friendsList = useGameStore((s) => s.friendsList)
  const incomingRequests = useGameStore((s) => s.incomingFriendRequests)
  const outgoingRequests = useGameStore((s) => s.outgoingFriendRequests)
  const incomingRoomInvites = useGameStore((s) => s.incomingRoomInvites)
  const onlineRoomId = useGameStore((s) => s.onlineRoomId)
  const onlineRoomStatus = useGameStore((s) => s.onlineRoomStatus)

  const refreshFriendsOverview = useGameStore((s) => s.refreshFriendsOverview)
  const sendFriendRequest = useGameStore((s) => s.sendFriendRequest)
  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest)
  const removeFriend = useGameStore((s) => s.removeFriend)
  const sendRoomInvite = useGameStore((s) => s.sendRoomInvite)
  const acceptRoomInvite = useGameStore((s) => s.acceptRoomInvite)
  const dismissRoomInvite = useGameStore((s) => s.dismissRoomInvite)

  const [targetUsername, setTargetUsername] = useState('')
  const [sendingReq, setSendingReq] = useState(false)
  const [invitedUsers, setInvitedUsers] = useState<Record<string, boolean>>({})

  const canInviteToRoom = Boolean(onlineRoomId && onlineRoomStatus === 'waiting')

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = targetUsername.trim()
    if (!clean || sendingReq) return
    setSendingReq(true)
    const ok = await sendFriendRequest(clean)
    setSendingReq(false)
    if (ok) setTargetUsername('')
  }

  const handleInviteFriend = async (username: string) => {
    const ok = await sendRoomInvite(username)
    if (ok) {
      setInvitedUsers((curr) => ({ ...curr, [username]: true }))
      window.setTimeout(() => {
        setInvitedUsers((curr) => {
          const next = { ...curr }
          delete next[username]
          return next
        })
      }, 3000)
    }
  }

  const onlineFriends = friendsList.filter((f) => f.online)
  const offlineFriends = friendsList.filter((f) => !f.online)
  const orderedFriends = [...onlineFriends, ...offlineFriends]

  return (
    <GameModal
      open={open}
      maxWidthClass="max-w-xl"
      zIndexClass="z-50"
      onBackdropClick={() => setOpen(false)}
    >
      <GamePanel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-4 py-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-extrabold text-white sm:text-lg">
                Teman &amp; Undangan Room
              </h2>
              <p className="truncate text-[11px] font-semibold text-slate-300">
                Tambah teman &amp; undang langsung ke room online secara real-time.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {accountProfile && (
              <button
                type="button"
                onClick={() => void refreshFriendsOverview()}
                disabled={friendsLoading}
                title="Segarkan daftar teman"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-800/80 text-slate-200 transition hover:border-sky-300 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${friendsLoading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-800/80 text-slate-200 transition hover:border-rose-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <AuthAccountCard />

          {accountProfile && (
            <>
              {friendsError && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/50 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200">
                  <span>{friendsError}</span>
                  <button
                    type="button"
                    onClick={clearFriendsError}
                    className="cursor-pointer rounded-full p-1 hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Add Friend Form */}
              <form
                onSubmit={(e) => void handleAddFriend(e)}
                className="flex items-center gap-2 rounded-2xl border border-white/12 bg-slate-950/65 p-2.5"
              >
                <UserPlus className="ml-1 h-4 w-4 shrink-0 text-emerald-300" />
                <input
                  type="text"
                  value={targetUsername}
                  onChange={(e) => setTargetUsername(e.target.value)}
                  placeholder="Masukkan username teman..."
                  maxLength={20}
                  className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white outline-none placeholder:text-slate-400"
                />
                <GameButton
                  type="submit"
                  variant="green"
                  size="sm"
                  disabled={!targetUsername.trim() || sendingReq}
                >
                  {sendingReq ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <UserPlus className="mr-1 h-3.5 w-3.5" />
                      Tambah
                    </>
                  )}
                </GameButton>
              </form>

              {/* Incoming Room Invites */}
              {incomingRoomInvites.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-amber-400/45 bg-amber-950/25 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-extrabold tracking-wide text-amber-300 uppercase">
                      Undangan Room Masuk ({incomingRoomInvites.length})
                    </span>
                  </div>
                  {incomingRoomInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white">
                          @{inv.fromUsername}{' '}
                          <span className="font-semibold text-amber-200">mengundangmu main!</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-300">
                          Room <span className="font-mono text-sky-300">{inv.roomId}</span> •{' '}
                          {formatPresetLabel(inv.boardPreset)}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <GameButton
                          variant="gold"
                          size="sm"
                          onClick={() => void acceptRoomInvite(inv)}
                        >
                          <DoorOpen className="mr-1 h-3.5 w-3.5" />
                          Gabung
                        </GameButton>
                        <button
                          type="button"
                          onClick={() => void dismissRoomInvite(inv.id)}
                          className="cursor-pointer rounded-lg border border-white/15 bg-slate-800/80 px-2 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Incoming Friend Requests */}
              {incomingRequests.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-sky-400/40 bg-sky-950/25 p-3">
                  <div className="font-display text-xs font-extrabold tracking-wide text-sky-300 uppercase">
                    Permintaan Pertemanan ({incomingRequests.length})
                  </div>
                  {incomingRequests.map((req) => (
                    <div
                      key={req.username}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <DiceMiniSwatch skinId={req.equippedDice} className="h-6 w-6" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-white">
                            @{req.username}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-400">
                            {req.totalWins} menang
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <GameButton
                          variant="green"
                          size="sm"
                          onClick={() => void respondFriendRequest(req.username, true)}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" />
                          Terima
                        </GameButton>
                        <button
                          type="button"
                          onClick={() => void respondFriendRequest(req.username, false)}
                          className="cursor-pointer rounded-lg border border-white/15 bg-slate-800/80 px-2 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-950/60"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Friends List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="font-display text-xs font-extrabold tracking-wide text-slate-300 uppercase">
                    Daftar Teman ({friendsList.length})
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-300">
                    {onlineFriends.length} Online
                  </span>
                </div>

                {orderedFriends.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-slate-950/40 px-4 py-6 text-center text-xs font-semibold text-slate-400">
                    Belum ada teman. Tambahkan username temanmu di atas untuk langsung main bareng!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {orderedFriends.map((friend) => {
                      const titleMeta = getPlayerTitleMeta(friend.dominantTitle)
                      const isInvited = Boolean(invitedUsers[friend.username])
                      return (
                        <div
                          key={friend.username}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-slate-950/70 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="relative shrink-0">
                              <DiceMiniSwatch skinId={friend.equippedDice} className="h-7 w-7" />
                              <span
                                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-slate-950 ${
                                  friend.online ? 'bg-emerald-400' : 'bg-slate-500'
                                }`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-display text-xs font-extrabold text-white">
                                  @{friend.username}
                                </span>
                                {titleMeta && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-black ${titleMeta.badgeClass}`}
                                  >
                                    {titleMeta.emoji} {titleMeta.label}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold">
                                {friend.online ? (
                                  friend.roomId ? (
                                    <span className="text-sky-300">
                                      Di Room {friend.roomId}
                                    </span>
                                  ) : (
                                    <span className="text-emerald-300">Online di Lobi</span>
                                  )
                                ) : (
                                  <span className="text-slate-400">Offline</span>
                                )}
                                <span className="text-slate-600">•</span>
                                <span className="text-slate-400">{friend.totalWins} menang</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {canInviteToRoom && (
                              <GameButton
                                variant={isInvited ? 'green' : 'blue'}
                                size="sm"
                                disabled={isInvited || friend.roomId === onlineRoomId}
                                onClick={() => void handleInviteFriend(friend.username)}
                              >
                                {friend.roomId === onlineRoomId ? (
                                  <>
                                    <UserCheck className="mr-1 h-3.5 w-3.5" />
                                    Di Room
                                  </>
                                ) : isInvited ? (
                                  <>
                                    <Check className="mr-1 h-3.5 w-3.5" />
                                    Terkirim
                                  </>
                                ) : (
                                  <>
                                    <Send className="mr-1 h-3.5 w-3.5" />
                                    Undang
                                  </>
                                )}
                              </GameButton>
                            )}
                            <button
                              type="button"
                              title="Hapus teman"
                              onClick={() => {
                                if (window.confirm(`Hapus @${friend.username} dari daftar teman?`)) {
                                  void removeFriend(friend.username)
                                }
                              }}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-400 transition hover:border-rose-400/50 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Outgoing Requests */}
              {outgoingRequests.length > 0 && (
                <div className="space-y-1.5 rounded-2xl border border-white/10 bg-slate-950/45 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    Menunggu Konfirmasi ({outgoingRequests.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {outgoingRequests.map((req) => (
                      <GameBadge
                        key={req.username}
                        tone="dark"
                        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px]"
                      >
                        <span>@{req.username}</span>
                        <button
                          type="button"
                          title="Batalkan permintaan"
                          onClick={() => void respondFriendRequest(req.username, false)}
                          className="cursor-pointer text-slate-400 hover:text-rose-300"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </GameBadge>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </GamePanel>
    </GameModal>
  )
}
