import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AtSign, BellRing, MessageCircle, Send, Sparkles, X } from 'lucide-react'
import type { ChatMessage } from '../multiplayer/protocol'
import { useGameStore } from '../store/gameStore'
import { GamePanel, GamePillButton } from './components'

const QUICK_REACTIONS = [
  { emoji: '😂', label: 'Wkwk!', text: 'Wkwk kocak!' },
  { emoji: '😈', label: 'Makan tuh!', text: 'Makan tuh sewa!' },
  { emoji: '🤡', label: 'Kena pajak!', text: 'Ciee kena pajak!' },
  { emoji: '😭', label: 'Bangkrut?', text: 'Mau bangkrut nih ye!' },
  { emoji: '🤑', label: 'Cuan!', text: 'Cuan teross bos!' },
  { emoji: '🚔', label: 'Penjara!', text: 'Met bobo di sel!' },
  { emoji: '🙏', label: 'Ampun!', text: 'Ampun bang!' },
  { emoji: '🔥', label: 'Panass!', text: 'Panas membara!' },
  { emoji: '⚡', label: 'Cekat ceket!', text: 'Cekat ceket ndang main!' },
] as const

const TAUNT_COOLDOWN_MS = 700

const ChatMessageRow = memo(function ChatMessageRow({
  msg,
  isMe,
  isMentionedMe,
}: {
  msg: ChatMessage
  isMe: boolean
  isMentionedMe: boolean
}) {
  return (
    <div
      className={`rounded-xl border px-2.5 py-1.5 ${
        isMentionedMe
          ? 'mr-2 border-amber-300/80 bg-amber-500/20 ring-1 ring-amber-300/45'
          : isMe
            ? 'ml-4 border-emerald-400/35 bg-emerald-950/60'
            : 'mr-4 border-white/10 bg-slate-900/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
        <div className="flex items-center gap-1.5">
          <span style={{ color: msg.senderColor }}>{msg.senderName}</span>
          {isMentionedMe && (
            <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[9px] font-black text-slate-950">
              DI-TAG
            </span>
          )}
        </div>
        {msg.emote && <span className="text-base leading-none">{msg.emote}</span>}
      </div>
      {msg.text && (
        <p className="mt-0.5 break-words text-[11px] font-semibold text-slate-100">{msg.text}</p>
      )}
    </div>
  )
})

const ChatMessageList = memo(function ChatMessageList({
  chatMessages,
  localPlayerId,
  open,
}: {
  chatMessages: ChatMessage[]
  localPlayerId: string | null
  open: boolean
}) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const isNearBottomRef = useRef(true)
  const prevOpenRef = useRef(false)

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    isNearBottomRef.current = distanceFromBottom < 48
  }, [])

  useEffect(() => {
    const el = scrollContainerRef.current
    const justOpened = open && !prevOpenRef.current
    prevOpenRef.current = open
    if (!el || !open) return
    if (justOpened || isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight
      isNearBottomRef.current = true
    }
  }, [chatMessages.length, open])

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      style={{
        contain: 'layout paint',
        willChange: 'scroll-position',
        transform: 'translateZ(0)',
      }}
      className="mb-2.5 flex max-h-44 min-h-24 touch-pan-y flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1 text-xs short:mb-1.5 short:max-h-20 short:min-h-14"
    >
      {chatMessages.length === 0 ? (
        <div className="my-auto py-4 text-center text-[11px] font-semibold text-slate-400">
          Belum ada pesan. Sapa atau ejek temanmu!
        </div>
      ) : (
        chatMessages.map((msg) => (
          <ChatMessageRow
            key={msg.id}
            msg={msg}
            isMe={msg.playerId === localPlayerId}
            isMentionedMe={Boolean(
              localPlayerId &&
                msg.playerId !== localPlayerId &&
                msg.mentionedPlayerIds?.includes(localPlayerId),
            )}
          />
        ))
      )}
    </div>
  )
})

function ChatInputForm({
  onSendMessage,
}: {
  onSendMessage: (text: string, mentionedPlayerIds?: string[]) => void
}) {
  const [text, setText] = useState('')
  const [showMentionPicker, setShowMentionPicker] = useState(false)
  const [taggedIds, setTaggedIds] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement | null>(null)
  const players = useGameStore((s) => s.game.players)
  const localPlayerId = useGameStore((s) => s.localPlayerId)

  const taggablePlayers = players.filter((p) => p.id !== localPlayerId && !p.bankrupt)

  const insertMention = (name: string, idsToAdd: string[]) => {
    setText((prev) => {
      const cleaned = prev.replace(/@[^\s]*$/, '')
      const prefix = cleaned && !cleaned.endsWith(' ') ? `${cleaned} ` : cleaned
      return `${prefix}@${name} `.slice(0, 140)
    })
    setTaggedIds((prev) => Array.from(new Set([...prev, ...idsToAdd])))
    setShowMentionPicker(false)
    inputRef.current?.focus()
  }

  const handleInputChange = (val: string) => {
    setText(val)
    if (/(^|\s)@[^\s]*$/.test(val)) {
      setShowMentionPicker(true)
    } else if (showMentionPicker && !val.includes('@')) {
      setShowMentionPicker(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    onSendMessage(trimmed, taggedIds.length > 0 ? taggedIds : undefined)
    setText('')
    setTaggedIds([])
    setShowMentionPicker(false)
  }

  return (
    <div className="relative">
      {showMentionPicker && taggablePlayers.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1 rounded-xl border border-amber-300/40 bg-slate-950/95 p-1.5 shadow-lg">
          <button
            type="button"
            onClick={() =>
              insertMention(
                'Semua',
                taggablePlayers.map((p) => p.id),
              )
            }
            className="cursor-pointer rounded-lg border border-amber-300/40 bg-amber-500/20 px-2 py-1 text-[10px] font-black text-amber-200 hover:bg-amber-500/30"
          >
            @Semua
          </button>
          {taggablePlayers.map((p) => (
            <button
              key={`tag-${p.id}`}
              type="button"
              onClick={() => insertMention(p.name, [p.id])}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-[10px] font-extrabold text-white hover:border-sky-400/60 hover:bg-slate-800"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: p.color }}
              />
              <span>@{p.name}</span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        {taggablePlayers.length > 0 && (
          <button
            type="button"
            onClick={() => setShowMentionPicker((v) => !v)}
            title="Tag / Mention pemain (muncul notif di HP/PC dia)"
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition ${
              showMentionPicker
                ? 'border-amber-300 bg-amber-400 text-slate-950'
                : 'border-white/20 bg-slate-900 text-amber-300 hover:border-amber-300/60'
            }`}
          >
            <AtSign className="h-3.5 w-3.5" />
          </button>
        )}
        <input
          ref={inputRef}
          type="text"
          maxLength={140}
          value={text}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="Tulis pesan atau @tag teman..."
          className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-950/90 px-2.5 py-1.5 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-sky-300/60 bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          title="Kirim pesan"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  )
}

function LiveChatToastFeed({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  const liveChatToasts = useGameStore((s) => s.liveChatToasts)
  const dismissChatToast = useGameStore((s) => s.dismissChatToast)

  if (liveChatToasts.length === 0) return null

  return (
    <div className="pointer-events-none mt-14 flex w-[min(86vw,310px)] flex-col items-start gap-2 short:mt-10 desk:mt-0 desk:w-96 desk:items-end">
      <AnimatePresence initial={false}>
        {liveChatToasts.map(({ id, msg }) => (
          <motion.button
            key={id}
            type="button"
            onClick={() => {
              dismissChatToast(id)
              onOpenDrawer()
            }}
            initial={{ opacity: 0, x: 24, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="pointer-events-auto flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-white/30 bg-slate-950/95 px-3 py-2 text-left text-white shadow-xl ring-2 ring-amber-300/35 transition hover:brightness-110 sm:gap-3 sm:px-4 sm:py-3"
            style={{ borderLeftWidth: '5px', borderLeftColor: msg.senderColor }}
          >
            <span className="shrink-0 text-2xl leading-none sm:text-3xl">{msg.emote || '💬'}</span>
            <div className="min-w-0 flex-1">
              <div
                className="truncate text-[10px] font-extrabold tracking-wide uppercase sm:text-xs"
                style={{ color: msg.senderColor }}
              >
                {msg.senderName}
              </div>
              <div className="truncate font-display text-xs font-black text-slate-50 sm:text-sm">
                {msg.text || `Mengirim reaksi ${msg.emote}`}
              </div>
            </div>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function ChatEmoteDock() {
  const [open, setOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [onCooldown, setOnCooldown] = useState(false)
  const lastSeenCountRef = useRef(0)
  const lastTauntAtRef = useRef(0)

  const chatMessages = useGameStore((s) => s.chatMessages)
  const sendChatMessage = useGameStore((s) => s.sendChatMessage)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const mentionAlert = useGameStore((s) => s.mentionAlert)
  const dismissMentionAlert = useGameStore((s) => s.dismissMentionAlert)

  useEffect(() => {
    if (open) {
      lastSeenCountRef.current = chatMessages.length
      setUnreadCount(0)
    } else if (chatMessages.length > lastSeenCountRef.current) {
      setUnreadCount(chatMessages.length - lastSeenCountRef.current)
    }
  }, [chatMessages.length, open])

  const handleQuickReaction = useCallback(
    (reaction: (typeof QUICK_REACTIONS)[number]) => {
      const now = Date.now()
      if (now - lastTauntAtRef.current < TAUNT_COOLDOWN_MS) return
      lastTauntAtRef.current = now
      setOnCooldown(true)
      setTimeout(() => setOnCooldown(false), TAUNT_COOLDOWN_MS)
      sendChatMessage(reaction.text, reaction.emoji)
    },
    [sendChatMessage],
  )

  const handleSendText = useCallback(
    (trimmed: string, mentionedPlayerIds?: string[]) => {
      sendChatMessage(trimmed, undefined, mentionedPlayerIds)
    },
    [sendChatMessage],
  )

  return (
    <>
      {/* Prominent Mention Notification Banner on the tagged player's device */}
      <AnimatePresence>
        {mentionAlert && (
          <motion.div
            key={`mention-alert-${mentionAlert.id}`}
            initial={{ opacity: 0, y: -28, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="pointer-events-auto fixed top-3 left-1/2 z-[60] w-[min(92vw,420px)] -translate-x-1/2"
          >
            <div
              onClick={() => {
                dismissMentionAlert()
                setOpen(true)
              }}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-amber-300 bg-slate-950/95 px-3.5 py-2.5 text-white shadow-[0_12px_36px_rgba(251,191,36,0.38)] backdrop-blur-md transition hover:brightness-110"
            >
              <div className="flex h-9 w-9 shrink-0 animate-bounce items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow">
                <BellRing className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black tracking-wide uppercase">
                  <span style={{ color: mentionAlert.msg.senderColor }}>
                    {mentionAlert.msg.senderName}
                  </span>
                  <span className="text-amber-300">menyebutmu di chat!</span>
                </div>
                <p className="mt-0.5 line-clamp-2 break-words font-display text-xs font-extrabold text-white sm:text-sm">
                  {mentionAlert.msg.text || `Mengirim reaksi ${mentionAlert.msg.emote}`}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  dismissMentionAlert()
                }}
                className="shrink-0 cursor-pointer rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none fixed top-2 left-2 z-30 flex flex-col items-start gap-2 hud-short-top hud-short-left desk:top-24 desk:right-5 desk:left-auto desk:items-end xl:desk:top-16">
      {/* Top Bar: Quick Taunt Strip + Chat Toggle Button */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <div className="hidden items-center gap-0.5 rounded-full border border-white/20 bg-slate-950/95 px-2 py-1 shadow-lg desk:flex">
          {QUICK_REACTIONS.slice(0, 6).map((item) => (
            <button
              key={item.emoji}
              type="button"
              disabled={onCooldown}
              onClick={() => handleQuickReaction(item)}
              title={`${item.emoji} ${item.text}`}
              className="cursor-pointer rounded-full px-1 text-base transition hover:scale-125 active:scale-95 disabled:opacity-50"
            >
              {item.emoji}
            </button>
          ))}
        </div>

        <GamePillButton
          tone="sky"
          active={open}
          onClick={() => setOpen((v) => !v)}
          title="Buka Chat & Emote Taunt Online"
          className="relative shadow-lg"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>CHAT</span>
          {unreadCount > 0 && (
            <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </GamePillButton>
      </div>

      {/* Live Toast Feed when chat drawer is closed */}
      {!open && <LiveChatToastFeed onOpenDrawer={() => setOpen(true)} />}

      {/* Full Chat & Taunt Panel (blur disabled so scrolling over 3D WebGL never stalls GPU compositor) */}
      {open && (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="pointer-events-auto w-[min(92vw,320px)] sm:w-84"
        >
          <GamePanel blur={false} className="border-2 border-sky-400/50 p-3 text-white shadow-xl short:max-h-[calc(100dvh-3.75rem)] short:overflow-y-auto short:p-2">
            <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-sky-300 uppercase">
                <MessageCircle className="h-4 w-4" />
                <span>Chat &amp; Taunt Online</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20 hover:text-white"
                aria-label="Tutup chat"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 1-Click Cheeky Taunt Grid */}
            <div className="mb-2 rounded-xl border border-white/10 bg-slate-950/75 p-1.5">
              <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-extrabold tracking-wider text-amber-300 uppercase">
                <Sparkles className="h-3 w-3" />
                <span>Reaksi &amp; Ejekan Cepat</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {QUICK_REACTIONS.map((item) => (
                  <button
                    key={item.emoji}
                    type="button"
                    disabled={onCooldown}
                    onClick={() => handleQuickReaction(item)}
                    title={item.text}
                    className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/95 px-2 py-1 text-left text-[11px] font-bold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-800 active:scale-95 disabled:opacity-50"
                  >
                    <span className="text-base leading-none">{item.emoji}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Isolated GPU-composited Messages Feed */}
            <ChatMessageList
              chatMessages={chatMessages}
              localPlayerId={localPlayerId}
              open={open}
            />

            {/* Isolated Input Row */}
            <ChatInputForm onSendMessage={handleSendText} />
          </GamePanel>
        </div>
      )}
      </div>
    </>
  )
}
