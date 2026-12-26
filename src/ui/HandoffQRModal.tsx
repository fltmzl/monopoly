import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, Loader2, MonitorSmartphone, QrCode, RefreshCw, Smartphone, X } from 'lucide-react'
import { useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel } from './components'

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000))
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function HandoffQRModal() {
  const handoffModalOpen = useGameStore((s) => s.handoffModalOpen)
  const handoffTokenInfo = useGameStore((s) => s.handoffTokenInfo)
  const handoffLoading = useGameStore((s) => s.handoffLoading)
  const handoffError = useGameStore((s) => s.handoffError)
  const closeHandoffQrModal = useGameStore((s) => s.closeHandoffQrModal)
  const refreshHandoffQrToken = useGameStore((s) => s.refreshHandoffQrToken)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const players = useGameStore((s) => s.game.players)
  const onlineSeats = useGameStore((s) => s.onlineSeats)

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const handoffUrl = useMemo(() => {
    if (!handoffTokenInfo || typeof window === 'undefined') return ''
    const url = new URL(window.location.href)
    url.search = ''
    url.hash = ''
    url.searchParams.set('handoffRoom', handoffTokenInfo.roomId)
    url.searchParams.set('handoffToken', handoffTokenInfo.handoffToken)
    return url.toString()
  }, [handoffTokenInfo])

  useEffect(() => {
    if (!handoffModalOpen || !handoffUrl) {
      setQrDataUrl(null)
      return
    }
    let cancelled = false
    void QRCode.toDataURL(handoffUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [handoffModalOpen, handoffUrl])

  useEffect(() => {
    if (!handoffModalOpen || !handoffTokenInfo) return
    setNowMs(Date.now())
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [handoffModalOpen, handoffTokenInfo])

  if (playMode !== 'online' || !localPlayerId) return null

  const activeSeat = onlineSeats.find((s) => s.playerId === localPlayerId)
  const activePlayer = players.find((p) => p.id === localPlayerId)
  const seatName = activeSeat?.name ?? activePlayer?.name ?? 'Pemain'
  const seatColor = activeSeat?.color ?? activePlayer?.color ?? '#38bdf8'

  const remainingMs = handoffTokenInfo ? Math.max(0, handoffTokenInfo.expiresAt - nowMs) : 0
  const isExpired = Boolean(handoffTokenInfo && remainingMs <= 0)
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

  const handleCopyUrl = () => {
    if (!handoffUrl) return
    void navigator.clipboard?.writeText(handoffUrl)
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 1800)
  }

  return (
    <GameModal
      open={handoffModalOpen}
      maxWidthClass="max-w-sm"
      zIndexClass="z-50"
      onBackdropClick={closeHandoffQrModal}
    >
      <GamePanel glow="gold" className="flex min-h-0 flex-1 flex-col overflow-hidden border-2 border-amber-300/75 p-0 text-center text-white">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-950/85 px-4 py-3 text-left sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-extrabold text-amber-300 sm:text-lg">
                Pindah Bermain ke HP
              </h2>
              <p className="truncate text-[11px] font-semibold text-slate-300">
                Scan QR untuk lanjut pakai kursi{' '}
                <strong style={{ color: seatColor }}>{seatName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeHandoffQrModal}
            aria-label="Tutup popup QR"
            className="shrink-0 cursor-pointer rounded-xl border border-white/15 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-5">
        {/* QR Code Box */}
        <div className="mx-auto flex h-56 w-56 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white p-2 shadow-xl">
          {handoffLoading ? (
            <div className="flex flex-col items-center gap-2 text-slate-600">
              <Loader2 className="h-7 w-7 animate-spin text-amber-600" />
              <span className="text-xs font-bold">Membuat kode QR...</span>
            </div>
          ) : handoffError || !qrDataUrl ? (
            <div className="flex flex-col items-center gap-2 p-2 text-center text-slate-700">
              <span className="text-xs font-extrabold text-rose-600">Gagal Membuat QR</span>
              <span className="text-[11px] leading-snug font-semibold text-slate-600">
                {handoffError ?? 'Coba klik QR BARU untuk memuat ulang.'}
              </span>
              <GameButton variant="gold" size="sm" onClick={refreshHandoffQrToken}>
                <RefreshCw className="h-3.5 w-3.5" />
                COBA LAGI
              </GameButton>
            </div>
          ) : (
            <div className="relative flex h-full w-full items-center justify-center">
              <img
                src={qrDataUrl}
                alt="QR Code Pindah Perangkat"
                className={`h-full w-full object-contain ${isExpired ? 'opacity-25 blur-[1px]' : ''}`}
              />
              {isExpired && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/75 p-3 text-white">
                  <span className="text-xs font-extrabold text-rose-300">QR Kedaluwarsa</span>
                  <GameButton variant="gold" size="sm" onClick={refreshHandoffQrToken}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    BUAT ULANG
                  </GameButton>
                </div>
              )}
            </div>
          )}
        </div>

        {handoffTokenInfo && (
          <div className="mt-3 flex items-center justify-center gap-2 text-xs font-bold">
            <span className="rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1 font-mono text-amber-300">
              Room {handoffTokenInfo.roomId}
            </span>
            <span
              className={`rounded-lg border px-2.5 py-1 ${
                isExpired
                  ? 'border-rose-400/50 bg-rose-950/50 text-rose-300'
                  : 'border-emerald-400/40 bg-emerald-950/45 text-emerald-300'
              }`}
            >
              {isExpired ? 'Habis' : `Aktif ${formatCountdown(remainingMs)}`}
            </span>
          </div>
        )}

        {isLocalhost && (
          <div className="mt-2.5 rounded-xl border border-amber-400/45 bg-amber-950/45 px-3 py-2 text-[11px] font-semibold text-amber-200">
            Saat ini dibuka di <strong>localhost</strong>. Untuk scan dari HP, buka aplikasi lewat
            domain HTTPS / IP jaringan yang sama.
          </div>
        )}

        <p className="mt-2.5 text-[11px] leading-relaxed font-semibold text-slate-300">
          Saat kembali ke perangkat ini nanti, cukup klik{' '}
          <strong className="text-amber-300">Ambil Kembali &amp; Lanjut di Sini</strong> untuk
          melanjutkan permainan dari posisi terakhir.
        </p>

        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <GameButton
            variant="blue"
            size="sm"
            disabled={!handoffUrl || isExpired}
            onClick={handleCopyUrl}
          >
            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedLink ? 'TERSALIN' : 'SALIN LINK'}
          </GameButton>
          <GameButton variant="slate" size="sm" onClick={refreshHandoffQrToken}>
            <RefreshCw className="h-3.5 w-3.5" />
            QR BARU
          </GameButton>
        </div>
        </div>
      </GamePanel>
    </GameModal>
  )
}

export function DeviceHandedOffOverlay() {
  const notice = useGameStore((s) => s.deviceHandedOffNotice)
  const onlineConnecting = useGameStore((s) => s.onlineConnecting)
  const reclaimHandedOffSession = useGameStore((s) => s.reclaimHandedOffSession)
  const dismissDeviceHandedOffNotice = useGameStore((s) => s.dismissDeviceHandedOffNotice)

  return (
    <GameModal open={Boolean(notice)} maxWidthClass="max-w-md" zIndexClass="z-50">
      {notice && (
        <GamePanel glow="gold" className="border-2 border-sky-400/70 p-5 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-300/60 bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow-lg">
            <MonitorSmartphone className="h-6 w-6" />
          </div>

          <h2 className="font-display text-xl font-extrabold text-amber-300">
            Dimainkan di Perangkat Lain
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed font-semibold text-slate-200">
            {notice.message} Kursi{' '}
            <strong className="text-white">{notice.playerName}</strong> di Room{' '}
            <span className="font-mono font-extrabold text-amber-300">{notice.roomId}</span> saat
            ini aktif di perangkat tersebut.
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <GameButton
              variant="gold"
              size="md"
              className="w-full"
              disabled={onlineConnecting}
              onClick={() => void reclaimHandedOffSession(notice.roomId)}
            >
              {onlineConnecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Smartphone className="h-4 w-4" />
              )}
              AMBIL KEMBALI &amp; LANJUT DI SINI
            </GameButton>
            <GameButton
              variant="slate"
              size="sm"
              className="w-full"
              onClick={dismissDeviceHandedOffNotice}
            >
              KEMBALI KE LOBI
            </GameButton>
          </div>
        </GamePanel>
      )}
    </GameModal>
  )
}
