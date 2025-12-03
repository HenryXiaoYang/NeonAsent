import { ref } from 'vue'

const API_URL = '/api'
const scores = ref([])
const loading = ref(false)

const AES_KEY = new TextEncoder().encode('Neon_Ascent#2025!!@HenryXiaoYang')
const SIGN_KEY = 'Neon_AscentSig#202@5HenryXiaoYang!'

async function aesEncrypt(data) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await crypto.subtle.importKey('raw', AES_KEY, 'AES-GCM', false, ['encrypt'])
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)
  const result = new Uint8Array(iv.length + encrypted.byteLength)
  result.set(iv)
  result.set(new Uint8Array(encrypted), iv.length)
  return btoa(String.fromCharCode(...result))
}

async function aesDecrypt(base64Data) {
  const data = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))
  const iv = data.slice(0, 12)
  const ciphertext = data.slice(12)
  const key = await crypto.subtle.importKey('raw', AES_KEY, 'AES-GCM', false, ['decrypt'])
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  return new Uint8Array(decrypted)
}

async function hmacSign(data) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SIGN_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, data)
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
}

function getFingerprint() {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  ctx.textBaseline = 'top'
  ctx.font = '14px Arial'
  ctx.fillText('NeonAscent', 2, 2)
  const canvasHash = canvas.toDataURL().slice(-50)

  const fp = [
    navigator.userAgent,
    navigator.language,
    screen.width + 'x' + screen.height,
    screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || 0,
    canvasHash
  ].join('|')

  let hash = 0
  for (let i = 0; i < fp.length; i++) {
    hash = ((hash << 5) - hash) + fp.charCodeAt(i)
    hash = hash & hash
  }
  return Math.abs(hash).toString(16)
}

export function useScoreboard() {
  async function fetchScores() {
    loading.value = true
    try {
      const res = await fetch(`${API_URL}/scores`)
      const data = await res.json()
      if (data.payload) {
        const decrypted = await aesDecrypt(data.payload)
        const jsonStr = new TextDecoder().decode(decrypted)
        scores.value = JSON.parse(jsonStr) || []
      } else {
        scores.value = []
      }
    } catch (e) {
      console.error('Failed to fetch scores:', e)
      scores.value = []
    } finally {
      loading.value = false
    }
  }

  async function submitScore(name, scoreVal, character) {
    const fingerprint = getFingerprint()
    const fpBytes = new TextEncoder().encode(fingerprint)
    const nameBytes = new TextEncoder().encode(name)
    const charBytes = new TextEncoder().encode(character)

    // Raw bytes: timestamp(8) + score(4) + fpLen(1) + fp + nameLen(1) + name + charLen(1) + char
    const totalLen = 8 + 4 + 1 + fpBytes.length + 1 + nameBytes.length + 1 + charBytes.length
    const buffer = new ArrayBuffer(totalLen)
    const view = new DataView(buffer)
    const arr = new Uint8Array(buffer)

    let offset = 0
    view.setBigUint64(offset, BigInt(Date.now()), false); offset += 8
    view.setUint32(offset, scoreVal, false); offset += 4
    view.setUint8(offset, fpBytes.length); offset += 1
    arr.set(fpBytes, offset); offset += fpBytes.length
    view.setUint8(offset, nameBytes.length); offset += 1
    arr.set(nameBytes, offset); offset += nameBytes.length
    view.setUint8(offset, charBytes.length); offset += 1
    arr.set(charBytes, offset)

    try {
      const encrypted = await aesEncrypt(arr)
      const signature = await hmacSign(arr)
      const res = await fetch(`${API_URL}/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: encrypted, sig: signature })
      })
      if (res.ok) {
        await fetchScores()
        return true
      }
    } catch (e) {
      console.error('Failed to submit score:', e)
    }
    return false
  }

  return { scores, loading, fetchScores, submitScore }
}
