import { Howl, Howler } from 'howler'
import { withAssetVersion } from '../assetUrl'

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
        0.72,
        [
          // Crisp, unmistakable high-clarity modern triple-chime (cuts right through upbeat BGM!)
          { freq: 1567.98, start: 0.0, duration: 0.09, wave: 'triangle', volume: 0.36 },
          { freq: 3135.96, start: 0.0, duration: 0.07, wave: 'sine', volume: 0.16 },
          { freq: 2093.0, start: 0.09, duration: 0.11, wave: 'triangle', volume: 0.4 },
          { freq: 1046.5, start: 0.09, duration: 0.11, wave: 'square', volume: 0.09 },
          { freq: 2637.02, start: 0.21, duration: 0.12, wave: 'triangle', volume: 0.42 },
          { freq: 2637.02, start: 0.35, duration: 0.32, wave: 'sine', volume: 0.38 },
          { freq: 1975.53, start: 0.35, duration: 0.28, wave: 'triangle', volume: 0.22 },
          { freq: 3951.07, start: 0.36, duration: 0.2, wave: 'sine', volume: 0.14 },
        ],
        1.0,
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
      src: [withAssetVersion('/audio/bg-music.mp3')],
      html5: true,
      preload: false,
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
      onloaderror: () => {
        this.bgmPlayPending = false
      },
      onplayerror: () => {
        this.bgmPlayPending = false
        this.retryBgmOnNextGesture()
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
        0.82,
        [
          // Distinct Javanese Keraton royal bell / Kemanak-Bonang high metallic call + wooden keprak knock!
          // Cuts clearly above the low-mid ambient gamelan BGM
          { freq: 920, endFreq: 380, start: 0.0, duration: 0.045, wave: 'square', volume: 0.22 },
          ...buildGamelanNote(1174.66, 0.04, 0.14, 0.32),
          { freq: 2349.32, start: 0.04, duration: 0.11, wave: 'triangle', volume: 0.18 },
          ...buildGamelanNote(1567.98, 0.16, 0.15, 0.34),
          { freq: 3135.96, start: 0.16, duration: 0.12, wave: 'sine', volume: 0.16 },
          ...buildGamelanNote(1760.0, 0.3, 0.16, 0.34),
          ...buildGamelanNote(2349.32, 0.43, 0.36, 0.36),
          { freq: 1174.66, start: 0.43, duration: 0.34, wave: 'triangle', volume: 0.22 },
        ],
        1.0,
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
      src: [withAssetVersion('/audio/keraton-gamelan.mp3')],
      html5: true,
      preload: false,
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
      onloaderror: () => {
        this.bgmPlayPending = false
      },
      onplayerror: () => {
        this.bgmPlayPending = false
        this.retryBgmOnNextGesture()
      },
    })
  }

  private bgmGestureRetryBound = false

  private resumeAudioContextIfNeeded() {
    try {
      const ctx = Howler.ctx
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
    } catch {
      // Ignore AudioContext resume errors
    }
  }

  private retryBgmOnNextGesture() {
    if (this.bgmGestureRetryBound || typeof window === 'undefined') return
    this.bgmGestureRetryBound = true
    const onGesture = () => {
      this.bgmGestureRetryBound = false
      this.resumeAudioContextIfNeeded()
      if (!this.bgmMuted && this.bgmStarted) {
        this.playActiveBgmOnce()
      }
    }
    window.addEventListener('pointerdown', onGesture, { once: true, capture: true })
    window.addEventListener('touchstart', onGesture, { once: true, capture: true })
    window.addEventListener('keydown', onGesture, { once: true, capture: true })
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
    this.resumeAudioContextIfNeeded()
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
    if (active.state() === 'unloaded') {
      active.load()
    }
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
      // On iOS Safari, switching to a brand-new HTML5 <audio> track inside React useEffect
      // may be deferred until the next user tap — arm a one-shot gesture fallback automatically.
      this.retryBgmOnNextGesture()
    }
  }

  private playKey(key: SfxKey) {
    if (this.muted) return
    this.ensureInit()
    this.resumeAudioContextIfNeeded()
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
    this.resumeAudioContextIfNeeded()
    const bank = this.theme === 'keraton' ? this.keratonSfx : this.sfx
    const h = bank.diceImpact ?? this.sfx.diceImpact
    if (!h) return
    h.volume(Math.max(0.15, Math.min(0.65, intensity * 0.6)))
    h.play()
  }

  playHop(stepIndex = 0) {
    if (this.muted) return
    this.ensureInit()
    this.resumeAudioContextIfNeeded()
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

  private duckBgmBriefly(durationMs = 820) {
    const active = this.getActiveBgm()
    if (!active || this.bgmMuted || !active.playing()) return
    const baseVol = this.theme === 'keraton' ? 0.44 : 0.28
    active.volume(baseVol * 0.22)
    window.setTimeout(() => {
      if (!this.bgmMuted && active.playing()) {
        active.volume(baseVol)
      }
    }, durationMs)
  }

  playMentionPing() {
    if (this.muted) return
    this.ensureInit()
    this.duckBgmBriefly(850)
    const bank = this.theme === 'keraton' ? this.keratonSfx : this.sfx
    ;(bank.mentionPing ?? this.sfx.mentionPing)?.play()
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([75, 40, 110])
      } catch {
        // Ignore vibrate permission errors
      }
    }
  }

  playMentionPingPreview(previewTheme: SoundTheme) {
    this.ensureInit()
    const bank = previewTheme === 'keraton' ? this.keratonSfx : this.sfx
    const h = bank.mentionPing ?? this.sfx.mentionPing
    if (!h) return
    const wasGloballyMuted = this.muted && this.bgmMuted
    if (wasGloballyMuted) {
      Howler.mute(false)
    }
    h.mute(false)
    this.duckBgmBriefly(850)
    h.stop()
    h.play()
    if (wasGloballyMuted) {
      window.setTimeout(() => {
        if (this.muted && this.bgmMuted) {
          Howler.mute(true)
        }
      }, 900)
    }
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

  /**
   * Signature Hisoka Bungee Gum elastic snap + Shu razor playing-card slice SFX.
   */
  playHisokaBungeeGum() {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime

      // 1. Elastic Bungee Gum stretch-snap (rubber + gum twang)
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(175, now)
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.14)
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.34)
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.5)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.24, now + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.6)

      // 2. Razor playing-card "SHING!" metallic harmonic
      const slice = ctx.createOscillator()
      const sliceGain = ctx.createGain()
      slice.type = 'sawtooth'
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(2400, now + 0.08)
      filter.frequency.exponentialRampToValueAtTime(5200, now + 0.24)
      filter.Q.value = 5
      slice.frequency.setValueAtTime(1180, now + 0.08)
      slice.frequency.exponentialRampToValueAtTime(2760, now + 0.25)
      sliceGain.gain.setValueAtTime(0.001, now + 0.08)
      sliceGain.gain.linearRampToValueAtTime(0.14, now + 0.12)
      sliceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36)
      slice.connect(filter)
      filter.connect(sliceGain)
      sliceGain.connect(ctx.destination)
      slice.start(now + 0.08)
      slice.stop(now + 0.38)

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 800)
    } catch {
      // Ignore Web Audio errors on restricted autoplay contexts
    }
  }

  /**
   * Subtle ascending Nen energy pulse played while Hisoka player is holding roll power.
   */
  playHisokaChargePulse(power: number) {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const p = Math.max(0, Math.min(1, power))

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      const baseFreq = 120 + p * 260
      osc.frequency.setValueAtTime(baseFreq, now)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.14)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.08 + p * 0.08, now + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.18)

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 320)
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Signature Killua Zoldyck Kanmuru (Godspeed) + Narukami Thunderbolt electric burst SFX.
   */
  playKilluaGodspeedBurst() {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime

      // 1. High-voltage lightning crackle (bandpass filtered noise burst)
      const bufSize = Math.floor(ctx.sampleRate * 0.42)
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
      const ch = noiseBuf.getChannelData(0)
      for (let i = 0; i < bufSize; i += 1) {
        const env = Math.pow(1 - i / bufSize, 1.8)
        const spike = i % 37 < 5 ? 1.5 : 0.7
        ch[i] = (Math.random() * 2 - 1) * env * spike
      }
      const noise = ctx.createBufferSource()
      noise.buffer = noiseBuf
      const hp = ctx.createBiquadFilter()
      hp.type = 'bandpass'
      hp.frequency.setValueAtTime(3400, now)
      hp.frequency.exponentialRampToValueAtTime(950, now + 0.36)
      hp.Q.value = 1.6
      const noiseGain = ctx.createGain()
      noiseGain.gain.setValueAtTime(0.32, now)
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)
      noise.connect(hp)
      hp.connect(noiseGain)
      noiseGain.connect(ctx.destination)
      noise.start(now)

      // 2. Deep Narukami thunderbolt bass punch
      const sub = ctx.createOscillator()
      const subGain = ctx.createGain()
      sub.type = 'triangle'
      sub.frequency.setValueAtTime(145, now)
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.34)
      subGain.gain.setValueAtTime(0.001, now)
      subGain.gain.linearRampToValueAtTime(0.28, now + 0.015)
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44)
      sub.connect(subGain)
      subGain.connect(ctx.destination)
      sub.start(now)
      sub.stop(now + 0.46)

      // 3. Electric Godspeed arc zip (sharp sawtooth sweep)
      const zap = ctx.createOscillator()
      const zapFilter = ctx.createBiquadFilter()
      const zapGain = ctx.createGain()
      zap.type = 'sawtooth'
      zap.frequency.setValueAtTime(1850, now + 0.03)
      zap.frequency.exponentialRampToValueAtTime(3800, now + 0.11)
      zap.frequency.exponentialRampToValueAtTime(760, now + 0.28)
      zapFilter.type = 'bandpass'
      zapFilter.frequency.setValueAtTime(2600, now + 0.03)
      zapFilter.Q.value = 3.2
      zapGain.gain.setValueAtTime(0.001, now + 0.03)
      zapGain.gain.linearRampToValueAtTime(0.16, now + 0.05)
      zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32)
      zap.connect(zapFilter)
      zapFilter.connect(zapGain)
      zapGain.connect(ctx.destination)
      zap.start(now + 0.03)
      zap.stop(now + 0.34)

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 750)
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * High-voltage electric crackle pulse played while Killua player is charging Kanmuru.
   */
  playKilluaChargePulse(power: number) {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const p = Math.max(0, Math.min(1, power))

      // Crisp electric zap harmonic
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      const freq = 520 + p * 1180
      osc.frequency.setValueAtTime(freq, now)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.48, now + 0.08)
      osc.frequency.exponentialRampToValueAtTime(freq * 0.82, now + 0.14)
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(1600 + p * 2200, now)
      filter.Q.value = 4
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.075 + p * 0.085, now + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.16)

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 300)
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Shimmering celestial harp & starlight chime burst for Mythic Magic Moon dice.
   */
  playMagicMoonBurst() {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const notes = [587.33, 739.99, 880, 1174.66, 1479.98] // D5 F#5 A5 D6 F#6 celestial arpeggio

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.055
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, start)
        gain.gain.setValueAtTime(0.001, start)
        gain.gain.linearRampToValueAtTime(0.14, start + 0.025)
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(start)
        osc.stop(start + 0.58)
      })

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 1000)
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Ethereal lunar resonance pulse while Magic Moon player is holding roll power.
   */
  playMagicMoonChargePulse(power: number) {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const p = Math.max(0, Math.min(1, power))

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      const freq = 330 + p * 440
      osc.frequency.setValueAtTime(freq, now)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.16)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.065 + p * 0.075, now + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.2)

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 340)
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * VIP Casino Card dice burst: crisp poker-chip clink cascade + golden jackpot chord.
   */
  playCardCasinoBurst() {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime

      // Crisp metallic poker chip clinks + royal chord
      const clinks = [1318.5, 1568, 1975.5, 2093, 2637]
      clinks.forEach((freq, idx) => {
        const start = now + idx * 0.048
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine'
        osc.frequency.setValueAtTime(freq, start)
        gain.gain.setValueAtTime(0.001, start)
        gain.gain.linearRampToValueAtTime(0.13, start + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(start)
        osc.stop(start + 0.35)
      })

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 850)
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Crisp roulette / card-riffle tick while Card (Casino VIP) player holds roll power.
   */
  playCardCasinoChargePulse(power: number) {
    if (this.muted) return
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const p = Math.max(0, Math.min(1, power))

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      const freq = 520 + p * 680
      osc.frequency.setValueAtTime(freq, now)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.4, now + 0.05)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.05 + p * 0.05, now + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.07)

      window.setTimeout(() => {
        void ctx.close().catch(() => {})
      }, 220)
    } catch {
      // Ignore Web Audio errors
    }
  }
}

export const soundFX = new SoundManager()
