import { Camera, FastForward, Home, Monitor, Music, Settings, Volume2, VolumeX, X } from 'lucide-react'
import { useGameStore } from '../store/gameStore'
import type { CameraMode, GraphicsQuality } from '../store/gameStore'
import { GameButton, GameModal, GamePanel } from './components'

const QUALITY_OPTIONS: { value: GraphicsQuality; label: string; desc: string }[] = [
  { value: 'low', label: 'Rendah', desc: 'Tanpa bayangan & DPR 1x (FPS maksimal)' },
  { value: 'medium', label: 'Sedang', desc: 'Bayangan 1024px & DPR 1.5x (Seimbang)' },
  { value: 'high', label: 'Tinggi', desc: 'Bayangan tajam 2048px & DPR 2x' },
]

const CAMERA_OPTIONS: { value: CameraMode; label: string }[] = [
  { value: 'free', label: 'Bebas' },
  { value: 'tpp', label: 'TPP' },
  { value: 'action', label: 'Fokus Aksi' },
  { value: 'iso', label: 'Isometrik' },
]

export function SettingsModal() {
  const open = useGameStore((s) => s.settingsModalOpen)
  const setOpen = useGameStore((s) => s.setSettingsModalOpen)
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const setCameraMode = useGameStore((s) => s.setCameraMode)
  const soundMuted = useGameStore((s) => s.soundMuted)
  const toggleSound = useGameStore((s) => s.toggleSound)
  const bgmMuted = useGameStore((s) => s.bgmMuted)
  const toggleBgm = useGameStore((s) => s.toggleBgm)
  const screen = useGameStore((s) => s.screen)
  const playMode = useGameStore((s) => s.playMode)
  const returnToLobby = useGameStore((s) => s.returnToLobby)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)

  return (
    <GameModal
      open={open}
      maxWidthClass="max-w-md short:max-w-[44rem]"
      zIndexClass="z-50"
      onBackdropClick={() => setOpen(false)}
    >
      <GamePanel className="space-y-4 p-5 text-white short:space-y-2.5 short:p-3.5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 short:pb-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow short:h-8 short:w-8">
              <Settings className="h-5 w-5 short:h-4 short:w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white short:text-base">Pengaturan Game</h2>
              <p className="text-[0.6875rem] font-semibold text-slate-300">
                Sesuaikan grafis, kecepatan animasi, dan audio.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 short:grid short:grid-cols-2 short:gap-2.5 short:space-y-0">
          {/* Graphics Quality */}
          <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 short:p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-sky-200 uppercase">
              <Monitor className="h-4 w-4 text-sky-300" />
              <span>Kualitas Grafis 3D</span>
            </div>
            <div className="grid grid-cols-3 gap-2 short:gap-1.5">
              {QUALITY_OPTIONS.map((opt) => {
                const active = graphicsQuality === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setGraphicsQuality(opt.value)}
                    className={`cursor-pointer rounded-xl border-2 px-2 py-2 font-display text-xs font-bold transition short:py-1.5 ${
                      active
                        ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                        : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
            <p className="text-[0.6875rem] font-semibold text-slate-400">
              {QUALITY_OPTIONS.find((q) => q.value === graphicsQuality)?.desc}
            </p>
          </div>

          {/* Animation Speed & Camera */}
          <div className="grid grid-cols-2 gap-3 short:gap-2">
            <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3 short:p-2.5">
              <div className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold text-amber-200 uppercase">
                <FastForward className="h-3.5 w-3.5 text-amber-300" />
                <span>Kecepatan</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 short:grid-cols-1">
                {([1, 2] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setAnimationSpeed(spd)}
                    className={`cursor-pointer rounded-xl border py-1.5 font-display text-xs font-extrabold transition short:py-1 ${
                      animationSpeed === spd
                        ? 'border-emerald-300 bg-emerald-500 text-slate-950 shadow'
                        : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {spd}x {spd === 2 ? 'Cepat' : 'Normal'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3 short:p-2.5">
              <div className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold text-sky-200 uppercase">
                <Camera className="h-3.5 w-3.5 text-sky-300" />
                <span>Kamera</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {CAMERA_OPTIONS.map((cam) => (
                  <button
                    key={cam.value}
                    type="button"
                    onClick={() => setCameraMode(cam.value)}
                    className={`cursor-pointer rounded-lg border py-1.5 text-[0.625rem] font-extrabold transition short:py-1 ${
                      cameraMode === cam.value
                        ? 'border-sky-300 bg-sky-400 text-slate-950 shadow'
                        : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Audio Controls */}
          <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 short:col-span-2 short:flex short:items-center short:justify-between short:gap-3 short:space-y-0 short:p-2.5">
            <div className="shrink-0 text-xs font-extrabold tracking-wider text-emerald-200 uppercase">
              Audio &amp; Musik
            </div>
            <div className="grid grid-cols-2 gap-2 short:flex-1">
              <button
                type="button"
                onClick={toggleBgm}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition short:py-1.5 ${
                  !bgmMuted
                    ? 'border-emerald-300/70 bg-emerald-500/20 text-emerald-200'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                <Music className="h-4 w-4" />
                <span>Musik BGM: {bgmMuted ? 'Mati' : 'Nyala'}</span>
              </button>

              <button
                type="button"
                onClick={toggleSound}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition short:py-1.5 ${
                  !soundMuted
                    ? 'border-sky-300/70 bg-sky-500/20 text-sky-200'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                {soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>Efek SFX: {soundMuted ? 'Mati' : 'Nyala'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className={screen === 'playing' ? 'space-y-2.5 short:grid short:grid-cols-2 short:gap-2.5 short:space-y-0' : ''}>
          <GameButton variant="slate" size="md" className="w-full" onClick={() => setOpen(false)}>
            TUTUP PENGATURAN
          </GameButton>

          {screen === 'playing' && (
            <div className="border-t border-white/10 pt-3 short:border-t-0 short:pt-0">
              <GameButton
                variant="red"
                size="md"
                className="w-full"
                onClick={() => {
                  setOpen(false)
                  if (playMode === 'online') {
                    void leaveOnlineRoom()
                  } else {
                    returnToLobby()
                  }
                }}
              >
                <Home className="h-4 w-4" />
                <span>{playMode === 'online' ? 'KELUAR DARI ROOM' : 'KEMBALI KE LOBI'}</span>
              </GameButton>
            </div>
          )}
        </div>
      </GamePanel>
    </GameModal>
  )
}
