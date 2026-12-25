import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MessageCircle, Send, Sparkles, X } from 'lucide-react'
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
}: {
  msg: ChatMessage
  isMe: boolean
}) {
  return (
    <div
      className={`rounded-xl border px-2.5 py-1.5 ${
        isMe ? 'ml-4 border-emerald-400/35 bg-emerald-950/60' : 'mr-4 border-white/10 bg-slate-900/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
        <span style={{ color: msg.senderColor }}>{msg.senderName}</span>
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
          <ChatMessageRow key={msg.id} msg={msg} isMe={msg.playerId === localPlayerId} />
        ))
      )}
    </div>
  )
})

function ChatInputForm({ onSendMessage }: { onSendMessage: (text: string) => void }) {
  const [text, setText] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    onSendMessage(trimmed)
    setText('')
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
      <input
        type="text"
        maxLength={140}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Tulis pesan atau ejekan..."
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
    (trimmed: string) => {
      sendChatMessage(trimmed)
    },
    [sendChatMessage],
  )

  return (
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
  )
}
