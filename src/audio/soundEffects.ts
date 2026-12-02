class SoundManager {
  private ctx: AudioContext | null = null
  private muted = false

  setMuted(muted: boolean) {
    this.muted = muted
  }

  isMuted(): boolean {
    return this.muted
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.getContext()
    if (!ctx) return
    const now = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
    }

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(volume, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  playDiceRoll() {
    const delays = [0, 0.07, 0.14, 0.22, 0.31]
    delays.forEach((d, idx) => {
      this.tone(240 + idx * 35, 0.055, 'triangle', 0.1, d, 140)
    })
  }

  playHop(stepIndex = 0) {
    const base = 360 + Math.min(stepIndex, 10) * 28
    this.tone(base, 0.08, 'sine', 0.11, 0, base * 1.25)
  }

  playCoinGain() {
    this.tone(880, 0.12, 'triangle', 0.12, 0)
    this.tone(1318.5, 0.22, 'triangle', 0.13, 0.08)
  }

  playCoinLoss() {
    this.tone(330, 0.14, 'sawtooth', 0.07, 0, 210)
    this.tone(220, 0.18, 'triangle', 0.09, 0.09, 150)
  }

  playBuyProperty() {
    this.tone(523.25, 0.09, 'triangle', 0.12, 0)
    this.tone(659.25, 0.09, 'triangle', 0.12, 0.07)
    this.tone(783.99, 0.2, 'triangle', 0.14, 0.14)
  }

  playDouble() {
    this.tone(587.33, 0.09, 'sine', 0.12, 0)
    this.tone(783.99, 0.09, 'sine', 0.12, 0.08)
    this.tone(1046.5, 0.22, 'sine', 0.14, 0.16)
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((n, idx) => {
      this.tone(n, 0.28, 'triangle', 0.14, idx * 0.1)
    })
  }
}

export const soundFX = new SoundManager()
