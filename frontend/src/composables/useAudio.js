import { ref } from 'vue'

const ctx = ref(null)
const isPlaying = ref(false)
const baseTempo = 140
let currentTempo = 140
let nextNoteTime = 0
let noteIndex = 0
let timerID = null
const scale = [146.83, 174.61, 196.00, 220.00, 261.63, 293.66, 349.23, 392.00]

export function useAudio() {
  function init() {
    if (!ctx.value) {
      ctx.value = new (window.AudioContext || window.webkitAudioContext)()
    }
    if (ctx.value.state === 'suspended') ctx.value.resume()
  }

  function setTempo(bpm) { currentTempo = bpm }

  function playOsc(freq, type, time, dur, vol) {
    if (!ctx.value) return
    const osc = ctx.value.createOscillator()
    const gain = ctx.value.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, time)
    gain.gain.setValueAtTime(vol, time)
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur)
    osc.connect(gain)
    gain.connect(ctx.value.destination)
    osc.start(time)
    osc.stop(time + dur)
  }

  function playNoise(time, duration, vol) {
    if (!ctx.value) return
    const bufferSize = ctx.value.sampleRate * duration
    const buffer = ctx.value.createBuffer(1, bufferSize, ctx.value.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.value.createBufferSource()
    noise.buffer = buffer
    const gain = ctx.value.createGain()
    gain.gain.setValueAtTime(vol, time)
    gain.gain.exponentialRampToValueAtTime(0.01, time + duration)
    noise.connect(gain)
    gain.connect(ctx.value.destination)
    noise.start(time)
  }

  function playTone(freq, type, duration, vol = 0.1) {
    if (!ctx.value) return
    const osc = ctx.value.createOscillator()
    const gain = ctx.value.createGain()
    osc.type = type
    osc.frequency.value = freq
    gain.gain.setValueAtTime(vol, ctx.value.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.value.currentTime + duration)
    osc.connect(gain)
    gain.connect(ctx.value.destination)
    osc.start()
    osc.stop(ctx.value.currentTime + duration)
  }

  function scheduler() {
    if (nextNoteTime < ctx.value.currentTime - 0.5) nextNoteTime = ctx.value.currentTime
    const secondsPerBeat = 60.0 / currentTempo
    while (nextNoteTime < ctx.value.currentTime + 0.1) {
      scheduleNote(noteIndex, nextNoteTime)
      nextNoteTime += secondsPerBeat / 4
      noteIndex++
    }
    if (isPlaying.value) timerID = setTimeout(() => scheduler(), 25)
  }

  function scheduleNote(index, time) {
    if (index % 8 === 0 || index % 8 === 3 || index % 8 === 6) {
      playOsc(80, 'sawtooth', time, 0.2, 0.2)
    }
    if (Math.random() > 0.5) {
      const rNote = scale[index % scale.length]
      playOsc(rNote * (Math.random() > 0.5 ? 2 : 1), 'square', time, 0.1, 0.05)
    }
    if (index % 2 === 0) playNoise(time, 0.03, 0.02)
  }

  function startMusic() {
    if (isPlaying.value) return
    if (ctx.value && ctx.value.state === 'suspended') ctx.value.resume()
    isPlaying.value = true
    nextNoteTime = ctx.value.currentTime + 0.1
    scheduler()
  }

  function stopMusic() {
    isPlaying.value = false
    if (timerID) clearTimeout(timerID)
  }

  const sfxJump = () => playTone(300, 'square', 0.1, 0.1)
  const sfxBoost = () => {
    playTone(600, 'square', 0.1, 0.2)
    setTimeout(() => playTone(800, 'square', 0.3, 0.2), 100)
  }
  const sfxBreak = () => playNoise(ctx.value.currentTime, 0.1, 0.1)
  const sfxLaserShoot = () => playTone(800, 'sawtooth', 0.1, 0.05)
  const sfxDie = () => { if (ctx.value) playNoise(ctx.value.currentTime, 0.2, 0.3) }

  return {
    init, setTempo, startMusic, stopMusic, baseTempo,
    sfxJump, sfxBoost, sfxBreak, sfxLaserShoot, sfxDie
  }
}
