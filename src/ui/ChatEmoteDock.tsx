import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MessageCircle, Send, Smile, X } from 'lucide-react'
import { useGameStore } from '../store/gameStore'
import { GamePanel, GamePillButton } from './components'

const QUICK_EMOTES = ['😎', '🤑', '🔥', '😅', '👏', '😭']

export function ChatEmoteDock() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [unreadCount, setUnreadCount] = useState(0)
  const lastSeenCountRef = useRef(0)
  const listEndRef = useRef<HTMLDivElement | null>(null)

  const chatMessages = useGameStore((s) => s.chatMessages)
  const sendChatMessage = useGameStore((s) => s.sendChatMessage)
  const localPlayerId = useGameStore((s) => s.localPlayerId)

  useEffect(() => {
    if (open) {
      lastSeenCountRef.current = chatMessages.length
      setUnreadCount(0)
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    } else if (chatMessages.length > lastSeenCountRef.current) {
      setUnreadCount(chatMessages.length - lastSeenCountRef.current)
    }
  }, [chatMessages.length, open])

  const handleSend = () => {
    const trimmed = text.trim()
    if (!trimmed) return
    sendChatMessage(trimmed)
    setText('')
  }

  const handleQuickEmote = (emote: string) => {
    sendChatMessage('', emote)
  }

  return (
    <div className="pointer-events-none fixed right-3 bottom-32 z-20 flex flex-col items-end gap-2 sm:right-5 sm:bottom-36">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="pointer-events-auto w-72 sm:w-80"
          >
            <GamePanel className="overflow-hidden border-2 border-sky-400/45 p-3 text-white shadow-2xl">
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                <div className="flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-sky-300 uppercase">
                  <MessageCircle className="h-4 w-4" />
                  <span>Chat & Emote</span>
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

              {/* Quick Emote Bar */}
              <div className="mb-2 flex items-center justify-between gap-1 rounded-xl border border-white/10 bg-slate-950/65 px-2 py-1.5">
                <Smile className="h-4 w-4 shrink-0 text-amber-300" />
                <div className="flex flex-1 items-center justify-around gap-1">
                  {QUICK_EMOTES.map((emote) => (
                    <button
                      key={emote}
                      type="button"
                      onClick={() => handleQuickEmote(emote)}
                      title={`Kirim emote ${emote}`}
                      className="cursor-pointer rounded-lg px-1.5 py-0.5 text-base transition hover:scale-125 hover:bg-white/10 active:scale-95"
                    >
                      {emote}
                    </button>
                  ))}
                </div>
              </div>

              {/* Messages Feed */}
              <div className="mb-2.5 flex max-h-44 min-h-24 flex-col gap-1.5 overflow-y-auto pr-1 text-xs">
                {chatMessages.length === 0 ? (
                  <div className="my-auto py-4 text-center text-[11px] font-semibold text-slate-400">
                    Belum ada pesan. Sapa temanmu atau kirim emote!
                  </div>
                ) : (
                  chatMessages.map((msg) => {
                    const isMe = msg.playerId === localPlayerId
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl border px-2.5 py-1.5 ${
                          isMe
                            ? 'ml-4 border-emerald-400/35 bg-emerald-950/45'
                            : 'mr-4 border-white/10 bg-slate-900/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
                          <span style={{ color: msg.senderColor }}>{msg.senderName}</span>
                          {msg.emote && <span className="text-sm leading-none">{msg.emote}</span>}
                        </div>
                        {msg.text && (
                          <p className="mt-0.5 break-words text-[11px] font-semibold text-slate-100">
                            {msg.text}
                          </p>
                        )}
                      </div>
                    )
                  })
                )}
                <div ref={listEndRef} />
              </div>

              {/* Input Row */}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleSend()
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  maxLength={140}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Tulis pesan singkat..."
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
            </GamePanel>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Emote Strip + Chat Toggle Button */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <div className="hidden items-center gap-0.5 rounded-full border border-white/20 bg-slate-950/85 px-2 py-1 shadow-lg backdrop-blur-md sm:flex">
          {QUICK_EMOTES.slice(0, 4).map((emote) => (
            <button
              key={emote}
              type="button"
              onClick={() => handleQuickEmote(emote)}
              title={`Emote cepat ${emote}`}
              className="cursor-pointer rounded-full px-1 text-sm transition hover:scale-125 active:scale-95"
            >
              {emote}
            </button>
          ))}
        </div>

        <GamePillButton
          tone="sky"
          active={open}
          onClick={() => setOpen((v) => !v)}
          title="Buka Chat & Emote Online"
          className="relative"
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
    </div>
  )
}
