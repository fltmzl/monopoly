import { Howl, Howler } from 'howler'
import bgMusicUrl from './bg-music.mp3'

const SAMPLE_RATE = 22050

interface NoteStep {
  freq: number
  start: number
  duration: number
  wave?: 'sine' | 'triangle' | 'square' | 'sawtooth'
  volume?: number
  endFreq?: number
}

function sampleWave(type: NoteStep['wave'], phase: number): number {
  const p = phase - Math.floor(phase)
  switch (type) {
    case 'triangle':
      return 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25))
    case 'square':
      return p < 0.5 ? 0.7 : -0.7
    case 'sawtooth':
      return 2 * p - 1
    default:
      return Math.sin(phase * Math.PI * 2)
  }
}

function encodeWavDataUri(totalSeconds: number, steps: NoteStep[]): string {
  const numSamples = Math.max(1, Math.floor(totalSeconds * SAMPLE_RATE))
  const samples = new Float32Array(numSamples)

  for (const step of steps) {
    const startIdx = Math.max(0, Math.floor(step.start * SAMPLE_RATE))
    const endIdx = Math.min(numSamples, Math.floor((step.start + step.duration) * SAMPLE_RATE))
    const vol = step.volume ?? 0.28
    const len = Math.max(1, endIdx - startIdx)
    let phase = 0

    for (let i = startIdx; i < endIdx; i += 1) {
      const localT = (i - startIdx) / len
      const freq =
        step.endFreq !== undefined
          ? step.freq + (step.endFreq - step.freq) * localT
          : step.freq
      phase += freq / SAMPLE_RATE

      const attack = Math.min(1, (i - startIdx) / (SAMPLE_RATE * 0.012))
      const release = Math.pow(1 - localT, 1.45)
      samples[i] += sampleWave(step.wave, phase) * vol * attack * release
    }
  }

  const buffer = new ArrayBuffer(44 + numSamples * 2)
  const view = new DataView(buffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + numSamples * 2, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, numSamples * 2, true)

  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-0.95, Math.min(0.95, samples[i]))
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true)
  }

  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 8192
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return `data:audio/wav;base64,${btoa(binary)}`
}

type SfxKey =
  | 'diceRoll'
  | 'diceImpact'
  | 'coinGain'
  | 'coinLoss'
  | 'cashRegister'
  | 'heavyRentLoss'
  | 'buyProperty'
  | 'double'
  | 'win'
  | 'duelWin'
  | 'cardDraw'
  | 'buildHouse'
  | 'buildHotel'
  | 'auctionBid'
  | 'uiDeny'
  | 'chatPop'
  | 'mentionPing'
  | 'taunt'
  | 'turnAlert'
  | 'diceMorph'
  | 'planeFlight'
  | 'planeTouchdown'

export type SoundTheme = 'default' | 'keraton'

// Authentic Javanese Pelog pentatonic scale frequencies (Hz) for Gamelan Keraton Jogja!
const PELOG_NOTES = [293.66, 311.13, 392.0, 440.0, 523.25, 587.33, 622.25, 783.99, 880.0]

function buildGamelanNote(
  freq: number,
  start: number,
  duration: number,
  volume = 0.22,
): NoteStep[] {
  // Dual-detuned bronze "ombak" shimmer + warm metallic overtone characteristic of Javanese Gamelan!
  return [
    { freq, start, duration, wave: 'sine', volume },
    { freq: freq * 1.006, start, duration: duration * 0.92, wave: 'sine', volume: volume * 0.72 },
    { freq: freq * 2.01, start, duration: duration * 0.42, wave: 'triangle', volume: volume * 0.24 },
  ]
}

class SoundManager {
  private muted = false
  private bgmMuted = false
  private bgmStarted = false
  private bgmPlayPending = false
  private initialized = false
  private theme: SoundTheme = 'default'
  private lastSocialSfxAt = 0
  private sfx: Partial<Record<SfxKey, Howl>> = {}
  private keratonSfx: Partial<Record<SfxKey, Howl>> = {}
  private hopSfx: Howl[] = []
  private keratonHopSfx: Howl[] = []
  private bgm: Howl | null = null
  private keratonBgm: Howl | null = null

  private ensureInit() {
    if (this.initialized || typeof window === 'undefined' || typeof btoa === 'undefined') return
    this.initialized = true

    const makeHowl = (totalSec: number, steps: NoteStep[], volume = 0.65) =>
      new Howl({
        src: [encodeWavDataUri(totalSec, steps)],
        format: ['wav'],
        volume,
      })

    this.sfx = {
      diceRoll: makeHowl(0.45, [
        { freq: 240, endFreq: 130, start: 0, duration: 0.06, wave: 'triangle', volume: 0.28 },
        { freq: 290, endFreq: 150, start: 0.07, duration: 0.06, wave: 'triangle', volume: 0.28 },
        { freq: 260, endFreq: 140, start: 0.15, duration: 0.06, wave: 'triangle', volume: 0.25 },
        { freq: 310, endFreq: 160, start: 0.23, duration: 0.06, wave: 'triangle', volume: 0.24 },
        { freq: 210, endFreq: 110, start: 0.32, duration: 0.08, wave: 'triangle', volume: 0.22 },
      ]),
      diceImpact: makeHowl(0.08, [
        { freq: 220, endFreq: 105, start: 0, duration: 0.055, wave: 'triangle', volume: 0.24 },
      ]),
      coinGain: makeHowl(0.32, [
        { freq: 880, start: 0, duration: 0.12, wave: 'triangle', volume: 0.28 },
        { freq: 1318.5, start: 0.08, duration: 0.22, wave: 'triangle', volume: 0.3 },
      ]),
      coinLoss: makeHowl(0.32, [
        { freq: 340, endFreq: 210, start: 0, duration: 0.14, wave: 'sawtooth', volume: 0.18 },
        { freq: 220, endFreq: 145, start: 0.1, duration: 0.2, wave: 'triangle', volume: 0.24 },
      ]),
      cashRegister: makeHowl(0.42, [
        { freq: 1174.66, start: 0, duration: 0.08, wave: 'triangle', volume: 0.28 },
        { freq: 1567.98, start: 0.07, duration: 0.1, wave: 'sine', volume: 0.32 },
        { freq: 2093.0, start: 0.16, duration: 0.24, wave: 'sine', volume: 0.34 },
      ]),
      heavyRentLoss: makeHowl(0.46, [
        { freq: 240, endFreq: 130, start: 0, duration: 0.16, wave: 'sawtooth', volume: 0.24 },
        { freq: 170, endFreq: 95, start: 0.13, duration: 0.28, wave: 'sawtooth', volume: 0.26 },
      ]),
      buyProperty: makeHowl(0.38, [
        { freq: 523.25, start: 0, duration: 0.1, wave: 'triangle', volume: 0.26 },
        { freq: 659.25, start: 0.08, duration: 0.1, wave: 'triangle', volume: 0.26 },
        { freq: 783.99, start: 0.16, duration: 0.2, wave: 'triangle', volume: 0.3 },
      ]),
      double: makeHowl(0.42, [
        { freq: 587.33, start: 0, duration: 0.1, wave: 'sine', volume: 0.28 },
        { freq: 783.99, start: 0.08, duration: 0.1, wave: 'sine', volume: 0.28 },
        { freq: 1046.5, start: 0.16, duration: 0.24, wave: 'sine', volume: 0.32 },
      ]),
      win: makeHowl(0.75, [
        { freq: 523.25, start: 0, duration: 0.24, wave: 'triangle', volume: 0.28 },
        { freq: 659.25, start: 0.11, duration: 0.24, wave: 'triangle', volume: 0.28 },
        { freq: 783.99, start: 0.22, duration: 0.24, wave: 'triangle', volume: 0.28 },
        { freq: 1046.5, start: 0.34, duration: 0.36, wave: 'triangle', volume: 0.34 },
      ]),
      cardDraw: makeHowl(0.28, [
        { freq: 440, endFreq: 660, start: 0, duration: 0.11, wave: 'sine', volume: 0.26 },
        { freq: 880, start: 0.1, duration: 0.16, wave: 'triangle', volume: 0.26 },
      ]),
      buildHouse: makeHowl(0.3, [
        { freq: 392, start: 0, duration: 0.09, wave: 'triangle', volume: 0.28 },
        { freq: 587.33, start: 0.08, duration: 0.18, wave: 'triangle', volume: 0.3 },
      ]),
      buildHotel: makeHowl(0.5, [
        { freq: 523.25, start: 0, duration: 0.11, wave: 'triangle', volume: 0.28 },
        { freq: 659.25, start: 0.09, duration: 0.11, wave: 'triangle', volume: 0.28 },
        { freq: 783.99, start: 0.18, duration: 0.11, wave: 'triangle', volume: 0.28 },
        { freq: 1046.5, start: 0.27, duration: 0.22, wave: 'sine', volume: 0.32 },
      ]),
      auctionBid: makeHowl(0.2, [
        { freq: 740, start: 0, duration: 0.07, wave: 'triangle', volume: 0.25 },
        { freq: 987.77, start: 0.06, duration: 0.12, wave: 'triangle', volume: 0.26 },
      ]),
      uiDeny: makeHowl(0.24, [
        { freq: 240, endFreq: 170, start: 0, duration: 0.18, wave: 'triangle', volume: 0.24 },
      ]),
      chatPop: makeHowl(0.18, [
        { freq: 620, endFreq: 960, start: 0, duration: 0.07, wave: 'sine', volume: 0.22 },
        { freq: 880, endFreq: 1180, start: 0.06, duration: 0.1, wave: 'sine', volume: 0.2 },
      ]),
      mentionPing: makeHowl(
        0.52,
        [
          { freq: 880, start: 0, duration: 0.14, wave: 'sine', volume: 0.3 },
          { freq: 1318.51, start: 0.11, duration: 0.28, wave: 'sine', volume: 0.34 },
          { freq: 1760, start: 0.12, duration: 0.22, wave: 'triangle', volume: 0.14 },
        ],
        0.85,
      ),
      taunt: makeHowl(0.28, [
        { freq: 520, endFreq: 780, start: 0, duration: 0.08, wave: 'triangle', volume: 0.24 },
        { freq: 720, endFreq: 450, start: 0.08, duration: 0.09, wave: 'triangle', volume: 0.22 },
        { freq: 560, endFreq: 690, start: 0.17, duration: 0.09, wave: 'triangle', volume: 0.22 },
      ]),
      turnAlert: makeHowl(
        0.52,
        [
          { freq: 880, start: 0, duration: 0.12, wave: 'sine', volume: 0.34 },
          { freq: 1174.66, start: 0.09, duration: 0.14, wave: 'triangle', volume: 0.32 },
          { freq: 1567.98, start: 0.19, duration: 0.3, wave: 'sine', volume: 0.36 },
        ],
        0.78,
      ),
      diceMorph: makeHowl(
        0.48,
        [
          { freq: 1318.51, start: 0, duration: 0.09, wave: 'sine', volume: 0.24 },
          { freq: 1760.0, start: 0.07, duration: 0.1, wave: 'sine', volume: 0.28 },
          { freq: 2349.32, start: 0.15, duration: 0.28, wave: 'triangle', volume: 0.26 },
        ],
        0.65,
      ),
      planeFlight: makeHowl(
        1.1,
        [
          { freq: 92, endFreq: 215, start: 0, duration: 0.85, wave: 'sawtooth', volume: 0.14 },
          { freq: 138, endFreq: 320, start: 0.05, duration: 0.9, wave: 'triangle', volume: 0.16 },
          { freq: 523.25, endFreq: 783.99, start: 0.12, duration: 0.35, wave: 'sine', volume: 0.18 },
        ],
        0.62,
      ),
      planeTouchdown: makeHowl(
        0.75,
        [
          { freq: 210, endFreq: 86, start: 0, duration: 0.45, wave: 'triangle', volume: 0.18 },
          { freq: 587.33, start: 0.16, duration: 0.16, wave: 'sine', volume: 0.2 },
          { freq: 783.99, start: 0.28, duration: 0.36, wave: 'sine', volume: 0.22 },
        ],
        0.64,
      ),
    }

    this.hopSfx = Array.from({ length: 11 }, (_, idx) => {
      const base = 360 + idx * 28
      return makeHowl(0.11, [
        { freq: base, endFreq: base * 1.25, start: 0, duration: 0.09, wave: 'sine', volume: 0.26 },
      ])
    })

    this.bgm = new Howl({
      src: [bgMusicUrl],
      html5: true,
      loop: true,
      volume: 0.28,
      mute: this.bgmMuted,
      onplay: () => {
        this.bgmPlayPending = false
        if (this.bgmMuted || this.theme !== 'default') {
          this.bgm?.mute(true)
          this.bgm?.stop()
        }
      },
      onstop: () => {
        this.bgmPlayPending = false
      },
      onplayerror: () => {
        this.bgmPlayPending = false
      },
    })

    // Authentic Javanese Keraton Jogja Gamelan SFX & Looping Pelog BGM!
    this.keratonSfx = {
      diceRoll: makeHowl(0.46, [
        // Kendang wooden hand-drum rolls
        { freq: 185, endFreq: 115, start: 0, duration: 0.07, wave: 'triangle', volume: 0.3 },
        { freq: 245, endFreq: 160, start: 0.08, duration: 0.06, wave: 'triangle', volume: 0.28 },
        { freq: 195, endFreq: 120, start: 0.16, duration: 0.07, wave: 'triangle', volume: 0.28 },
        { freq: 265, endFreq: 170, start: 0.24, duration: 0.06, wave: 'triangle', volume: 0.26 },
        ...buildGamelanNote(392.0, 0.31, 0.14, 0.2),
      ]),
      diceImpact: makeHowl(0.11, [
        { freq: 170, endFreq: 95, start: 0, duration: 0.08, wave: 'triangle', volume: 0.28 },
      ]),
      coinGain: makeHowl(0.42, [
        ...buildGamelanNote(587.33, 0, 0.18, 0.22),
        ...buildGamelanNote(783.99, 0.09, 0.3, 0.24),
      ]),
      coinLoss: makeHowl(0.42, [
        ...buildGamelanNote(311.13, 0, 0.18, 0.22),
        ...buildGamelanNote(220.0, 0.1, 0.3, 0.24),
      ]),
      cashRegister: makeHowl(0.55, [
        ...buildGamelanNote(440.0, 0, 0.16, 0.2),
        ...buildGamelanNote(587.33, 0.09, 0.18, 0.22),
        ...buildGamelanNote(880.0, 0.18, 0.34, 0.24),
      ]),
      heavyRentLoss: makeHowl(0.7, [
        { freq: 110.0, endFreq: 102.0, start: 0, duration: 0.65, wave: 'sine', volume: 0.3 },
        ...buildGamelanNote(220.0, 0.06, 0.5, 0.2),
      ]),
      buyProperty: makeHowl(0.54, [
        ...buildGamelanNote(293.66, 0, 0.18, 0.22),
        ...buildGamelanNote(392.0, 0.09, 0.2, 0.22),
        ...buildGamelanNote(587.33, 0.18, 0.34, 0.25),
      ]),
      double: makeHowl(0.56, [
        ...buildGamelanNote(440.0, 0, 0.16, 0.22),
        ...buildGamelanNote(587.33, 0.09, 0.18, 0.22),
        ...buildGamelanNote(880.0, 0.18, 0.35, 0.26),
      ]),
      win: makeHowl(1.25, [
        { freq: 110.0, start: 0, duration: 1.2, wave: 'sine', volume: 0.28 },
        ...buildGamelanNote(293.66, 0.05, 0.3, 0.2),
        ...buildGamelanNote(392.0, 0.18, 0.3, 0.22),
        ...buildGamelanNote(523.25, 0.32, 0.32, 0.24),
        ...buildGamelanNote(587.33, 0.48, 0.68, 0.28),
      ]),
      cardDraw: makeHowl(0.38, [
        ...buildGamelanNote(523.25, 0, 0.16, 0.22),
        ...buildGamelanNote(622.25, 0.1, 0.24, 0.22),
      ]),
      buildHouse: makeHowl(0.42, [
        ...buildGamelanNote(392.0, 0, 0.16, 0.22),
        ...buildGamelanNote(523.25, 0.1, 0.28, 0.24),
      ]),
      buildHotel: makeHowl(0.85, [
        { freq: 110.0, start: 0, duration: 0.8, wave: 'sine', volume: 0.26 },
        ...buildGamelanNote(392.0, 0.05, 0.22, 0.22),
        ...buildGamelanNote(523.25, 0.16, 0.24, 0.22),
        ...buildGamelanNote(783.99, 0.28, 0.5, 0.25),
      ]),
      auctionBid: makeHowl(0.28, [
        ...buildGamelanNote(587.33, 0, 0.12, 0.22),
        ...buildGamelanNote(783.99, 0.07, 0.18, 0.22),
      ]),
      uiDeny: makeHowl(0.28, [
        { freq: 165, endFreq: 120, start: 0, duration: 0.22, wave: 'triangle', volume: 0.24 },
      ]),
      chatPop: makeHowl(0.22, [
        ...buildGamelanNote(622.25, 0, 0.18, 0.18),
      ]),
      mentionPing: makeHowl(
        0.55,
        [
          ...buildGamelanNote(659.25, 0, 0.16, 0.28),
          ...buildGamelanNote(987.77, 0.12, 0.35, 0.32),
        ],
        0.85,
      ),
      taunt: makeHowl(0.35, [
        ...buildGamelanNote(440.0, 0, 0.12, 0.2),
        ...buildGamelanNote(311.13, 0.1, 0.12, 0.2),
        ...buildGamelanNote(587.33, 0.2, 0.14, 0.2),
      ]),
      turnAlert: makeHowl(
        0.65,
        [
          { freq: 146.83, start: 0, duration: 0.58, wave: 'sine', volume: 0.24 },
          ...buildGamelanNote(440.0, 0.06, 0.24, 0.24),
          ...buildGamelanNote(587.33, 0.18, 0.42, 0.26),
        ],
        0.78,
      ),
      diceMorph: makeHowl(
        0.54,
        [
          ...buildGamelanNote(587.33, 0, 0.16, 0.2),
          ...buildGamelanNote(783.99, 0.1, 0.18, 0.22),
          ...buildGamelanNote(880.0, 0.2, 0.3, 0.24),
        ],
        0.65,
      ),
      planeFlight: makeHowl(
        1.1,
        [
          { freq: 92, endFreq: 215, start: 0, duration: 0.85, wave: 'sawtooth', volume: 0.13 },
          ...buildGamelanNote(587.33, 0.12, 0.25, 0.18),
          ...buildGamelanNote(783.99, 0.32, 0.4, 0.2),
        ],
        0.62,
      ),
      planeTouchdown: makeHowl(
        0.75,
        [
          { freq: 210, endFreq: 86, start: 0, duration: 0.45, wave: 'triangle', volume: 0.17 },
          ...buildGamelanNote(523.25, 0.18, 0.24, 0.18),
          ...buildGamelanNote(783.99, 0.3, 0.36, 0.2),
        ],
        0.64,
      ),
      duelWin: makeHowl(
        0.95,
        [
          { freq: 146.83, start: 0, duration: 0.88, wave: 'sine', volume: 0.26 },
          ...buildGamelanNote(523.25, 0.0, 0.16, 0.26),
          ...buildGamelanNote(659.25, 0.1, 0.16, 0.26),
          ...buildGamelanNote(783.99, 0.2, 0.22, 0.28),
          ...buildGamelanNote(1046.5, 0.32, 0.56, 0.32),
        ],
        0.82,
      ),
    }

    this.keratonHopSfx = Array.from({ length: 11 }, (_, idx) => {
      const freq = PELOG_NOTES[idx % PELOG_NOTES.length] ?? 293.66
      return makeHowl(0.16, buildGamelanNote(freq, 0, 0.14, 0.22), 0.58)
    })

    this.keratonBgm = new Howl({
      src: ['/audio/keraton-gamelan.ogg'],
      format: ['ogg'],
      loop: true,
      volume: 0.44,
      mute: this.bgmMuted,
      onplay: () => {
        this.bgmPlayPending = false
        if (this.bgmMuted || this.theme !== 'keraton') {
          this.keratonBgm?.mute(true)
          this.keratonBgm?.stop()
        }
      },
      onstop: () => {
        this.bgmPlayPending = false
      },
      onplayerror: () => {
        this.bgmPlayPending = false
      },
    })
  }

  private getActiveBgm(): Howl | null {
    return this.theme === 'keraton' ? this.keratonBgm : this.bgm
  }

  private stopAllBgm(muteTracks = false) {
    this.bgmPlayPending = false
    if (muteTracks) {
      this.bgm?.mute(true)
      this.keratonBgm?.mute(true)
    }
    this.bgm?.stop()
    this.keratonBgm?.stop()
  }

  private playActiveBgmOnce() {
    if (this.bgmMuted) return
    const active = this.getActiveBgm()
    const inactive = this.theme === 'keraton' ? this.bgm : this.keratonBgm
    if (inactive) {
      inactive.mute(true)
      inactive.stop()
    }
    if (!active) return
    if (active.playing() || this.bgmPlayPending) return
    active.mute(false)
    this.bgmPlayPending = true
    active.play()
  }

  setTheme(nextTheme: SoundTheme) {
    if (this.theme === nextTheme) return
    const prevBgm = this.getActiveBgm()
    const wasPlaying = Boolean(prevBgm?.playing())
    this.theme = nextTheme
    if (!this.initialized) return
    // Always stop both tracks first so map audio can never leak or overlap when exiting a match
    this.stopAllBgm(this.bgmMuted)
    if ((this.bgmStarted || wasPlaying) && !this.bgmMuted) {
      this.playActiveBgmOnce()
    }
  }

  private playKey(key: SfxKey) {
    if (this.muted) return
    this.ensureInit()
    const bank = this.theme === 'keraton' ? this.keratonSfx : this.sfx
    ;(bank[key] ?? this.sfx[key])?.play()
  }

  setMuted(muted: boolean) {
    this.muted = muted
    Howler.mute(muted && this.bgmMuted)
    if (this.initialized) {
      const allSfx: (Howl | undefined)[] = [
        ...Object.values(this.sfx),
        ...Object.values(this.keratonSfx),
        ...this.hopSfx,
        ...this.keratonHopSfx,
      ]
      for (const h of allSfx) {
        if (!h) continue
        h.mute(muted)
        if (muted && h.playing()) {
          h.stop()
        }
      }
    }
  }

  isMuted(): boolean {
    return this.muted
  }

  setBgmMuted(muted: boolean) {
    this.bgmMuted = muted
    Howler.mute(this.muted && this.bgmMuted)
    if (!this.initialized) return
    if (muted) {
      this.stopAllBgm(true)
    } else {
      this.bgm?.mute(false)
      this.keratonBgm?.mute(false)
      if (this.bgmStarted) {
        this.playActiveBgmOnce()
      }
    }
  }

  isBgmMuted(): boolean {
    return this.bgmMuted
  }

  startBgm() {
    this.ensureInit()
    this.bgmStarted = true
    if (this.bgmMuted) {
      this.stopAllBgm(true)
      return
    }
    this.playActiveBgmOnce()
  }

  playDiceRoll() {
    this.playKey('diceRoll')
  }

  playDiceImpact(intensity = 0.7) {
    if (this.muted) return
    this.ensureInit()
    const bank = this.theme === 'keraton' ? this.keratonSfx : this.sfx
    const h = bank.diceImpact ?? this.sfx.diceImpact
    if (!h) return
    h.volume(Math.max(0.15, Math.min(0.65, intensity * 0.6)))
    h.play()
  }

  playHop(stepIndex = 0) {
    if (this.muted) return
    this.ensureInit()
    const hops = this.theme === 'keraton' ? this.keratonHopSfx : this.hopSfx
    const idx = Math.max(0, Math.min(hops.length - 1, stepIndex))
    hops[idx]?.play()
  }

  playCoinGain() {
    this.playKey('coinGain')
  }

  playCoinLoss() {
    this.playKey('coinLoss')
  }

  playCashRegister() {
    this.playKey('cashRegister')
  }

  playHeavyRentLoss() {
    this.playKey('heavyRentLoss')
  }

  playBuyProperty() {
    this.playKey('buyProperty')
  }

  playDouble() {
    this.playKey('double')
  }

  playWin() {
    this.playKey('win')
  }

  playDuelWin() {
    this.playKey('duelWin')
  }

  playCardDraw() {
    this.playKey('cardDraw')
  }

  playBuildHouse(isHotel: boolean) {
    this.playKey(isHotel ? 'buildHotel' : 'buildHouse')
  }

  playAuctionBid() {
    this.playKey('auctionBid')
  }

  playUiDeny() {
    this.playKey('uiDeny')
  }

  playChatPop() {
    const now = Date.now()
    if (now - this.lastSocialSfxAt < 1200) return
    this.lastSocialSfxAt = now
    this.playKey('chatPop')
  }

  playMentionPing() {
    this.playKey('mentionPing')
  }

  playTaunt() {
    const now = Date.now()
    if (now - this.lastSocialSfxAt < 1200) return
    this.lastSocialSfxAt = now
    this.playKey('taunt')
  }

  playTurnAlert() {
    this.playKey('turnAlert')
  }

  playDiceMorph() {
    this.playKey('diceMorph')
  }

  playPlaneFlight() {
    this.playKey('planeFlight')
  }

  playPlaneTouchdown() {
    this.playKey('planeTouchdown')
  }
}

export const soundFX = new SoundManager()
