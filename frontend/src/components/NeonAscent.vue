<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useAudio } from '../composables/useAudio'
import { useScoreboard } from '../composables/useScoreboard'
import { Player, Platform, PowerUp, Chaser, LaserTurret, Projectile, Particle, playerControls, getWhimsicalDeathMessage } from '../game/engine'

const audio = useAudio()
const { scores, fetchScores, submitScore } = useScoreboard()

const canvas = ref(null)
const previewCanvas = ref(null)
let ctx = null
let previewCtx = null

const screen = ref('charSelect')
const selectedCharacter = ref('Edmund')
const gameMode = ref('1P')
const score = ref(0)
const highScore = ref(parseInt(localStorage.getItem('neonAscentHighScore') || '0'))
const deathMessage = ref('')
const goTitle = ref('')
const showWarning = ref(false)
const showBoostTimer = ref(false)
const playerName = ref('')

const defaultColors = { body: '#00ffff', hat: '#111111', accent: '#ff00ff' }
const customColors = ref(JSON.parse(localStorage.getItem('customColors')) || { ...defaultColors })

let players = []
let platforms = []
let powerups = []
let particles = []
let turrets = []
let projectiles = []
let chaser = null
let bgElements = []
let gameLoopId = null
let gameRunning = false
let gameStartTime = 0
let frames = 0
let currentHue = 240
const keys = {}

const CANVAS_WIDTH = 600
const CANVAS_HEIGHT = 800

onMounted(() => {
  ctx = canvas.value.getContext('2d')
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  fetchScores()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  if (gameLoopId) cancelAnimationFrame(gameLoopId)
})

function onKeyDown(e) { keys[e.code] = true }
function onKeyUp(e) { keys[e.code] = false }

function selectCharacter(char) {
  selectedCharacter.value = char
  screen.value = 'start'
}

function startGame(mode) {
  audio.init()
  audio.startMusic()
  gameMode.value = mode
  screen.value = 'game'
  initGame()
}

function openCustomize() {
  screen.value = 'customize'
  setTimeout(() => {
    previewCtx = previewCanvas.value?.getContext('2d')
    drawPreview()
  }, 0)
}

function saveColors() {
  localStorage.setItem('customColors', JSON.stringify(customColors.value))
  drawPreview()
}

function backToCharSelect() {
  saveColors()
  screen.value = 'charSelect'
}

function drawPreview() {
  if (!previewCtx) return
  previewCtx.clearRect(0, 0, 100, 100)
  const bodyC = selectedCharacter.value === 'Edmund' ? customColors.value.body : customColors.value.accent
  const accentC = selectedCharacter.value === 'Edmund' ? customColors.value.accent : customColors.value.body
  const hatC = customColors.value.hat
  const x = 34, y = 34, w = 32, h = 32
  previewCtx.shadowBlur = 10; previewCtx.shadowColor = bodyC
  previewCtx.fillStyle = bodyC; previewCtx.fillRect(x, y, w, h)
  previewCtx.shadowBlur = 0
  previewCtx.fillStyle = hatC
  previewCtx.fillRect(x - 4, y - 6, w + 8, 6)
  previewCtx.fillRect(x + 4, y - 24, w - 8, 18)
  previewCtx.fillStyle = accentC
  previewCtx.fillRect(x + 4, y - 12, w - 8, 4)
  previewCtx.fillStyle = '#000'
  previewCtx.fillRect(x + 18, y + 8, 12, 6)
  previewCtx.fillStyle = '#fff'
  previewCtx.fillRect(x + 26, y + 9, 2, 2)
  previewCtx.fillStyle = hatC
  previewCtx.fillRect(x + 6, y + 32, 6, 6)
  previewCtx.fillRect(x + 20, y + 32, 6, 6)
}

function initGame() {
  gameRunning = true
  players = []
  if (gameMode.value === '1P') {
    players.push(new Player(1, 284, selectedCharacter.value, customColors.value))
  } else {
    players.push(new Player(1, 400, selectedCharacter.value, customColors.value))
    players.push(new Player(2, 200, selectedCharacter.value, customColors.value))
  }
  platforms = [new Platform(0, 750, 600, 'normal')]
  powerups = []
  particles = []
  turrets = []
  projectiles = []
  score.value = 0
  frames = 0
  gameStartTime = Date.now()
  chaser = new Chaser(gameStartTime, CANVAS_WIDTH)
  showWarning.value = false
  showBoostTimer.value = false
  audio.setTempo(audio.baseTempo)
  bgElements = []
  for (let i = 0; i < 10; i++) {
    bgElements.push({ x: Math.random() * CANVAS_WIDTH, y: Math.random() * CANVAS_HEIGHT, w: 20 + Math.random() * 40, h: 100 + Math.random() * 300 })
  }
  generatePlatforms(700, 0)
  if (gameLoopId) cancelAnimationFrame(gameLoopId)
  gameLoop()
}

function generatePlatforms(startY, endY) {
  let y = startY
  const highestPlatform = platforms.length > 0 ? platforms.reduce((min, p) => p.y < min.y ? p : min, platforms[0]) : { x: CANVAS_WIDTH/2, y: startY }
  let lastX = highestPlatform.x
  while (y > endY) {
    const diffFactor = Math.min(score.value / 3000, 1.0)
    const minGap = 70 + (diffFactor * 20)
    const maxGap = 90 + (diffFactor * 20)
    y -= minGap + Math.random() * (maxGap - minGap)
    const minW = 100 - (diffFactor * 50)
    const maxW = 180 - (diffFactor * 80)
    const w = minW + Math.random() * (maxW - minW)
    const maxReachX = 200
    const minX = Math.max(0, lastX - maxReachX)
    const maxX = Math.min(CANVAS_WIDTH - w, lastX + maxReachX)
    const x = minX + Math.random() * (maxX - minX)
    lastX = x
    spawnPlatform(x, y, w, diffFactor)
    if (Math.random() < 0.4) {
      const x2 = Math.random() * (CANVAS_WIDTH - w)
      if (Math.abs(x2 - x) > w + 20) spawnPlatform(x2, y - (Math.random()*40 - 20), w, diffFactor)
    }
    if (score.value > 400 && Math.random() > 0.94 - (diffFactor * 0.05)) {
      turrets.push(new LaserTurret(y - 50, score.value))
    }
  }
}

function spawnPlatform(x, y, w, diffFactor) {
  let type = 'normal'
  const rand = Math.random()
  if (score.value > 200 && rand > 0.8 - (diffFactor * 0.4)) type = 'moving'
  if (score.value > 100 && rand > 0.9 - (diffFactor * 0.2)) type = 'breaking'
  const p = new Platform(x, y, w, type, score.value)
  if (score.value > 300 && type !== 'breaking' && Math.random() < (diffFactor * 0.4)) {
    p.hasSpikes = true
    p.spikeCount = Math.floor(Math.random() * 2) + 1
    const maxSpikes = Math.floor(w / 20)
    p.spikeCount = Math.min(p.spikeCount, maxSpikes)
    p.spikeIndex = Math.floor(Math.random() * (maxSpikes - p.spikeCount))
  }
  platforms.push(p)
  if (type !== 'breaking' && !p.hasSpikes && Math.random() < 0.05) {
    powerups.push(new PowerUp(p.x + p.w/2 - 12, p.y - 30))
  }
}

function killPlayer(player, cause) {
  if (player.isDead) return
  player.isDead = true
  player.deathCause = cause
  audio.sfxDie()
}

function gameOver(title, cause) {
  gameRunning = false
  if (gameLoopId) cancelAnimationFrame(gameLoopId)
  goTitle.value = title
  let actualCause = cause
  if (gameMode.value === '1P' && players[0].deathCause) actualCause = players[0].deathCause
  deathMessage.value = getWhimsicalDeathMessage(actualCause, selectedCharacter.value)
  screen.value = 'gameOver'
  showWarning.value = false
  showBoostTimer.value = false
  if (score.value > highScore.value) {
    highScore.value = score.value
    localStorage.setItem('neonAscentHighScore', highScore.value)
  }
}

async function handleSubmitScore() {
  if (!playerName.value.trim()) return
  await submitScore(playerName.value.trim(), score.value, selectedCharacter.value)
  screen.value = 'scoreboard'
}

function update() {
  frames++
  const activePlayers = players.filter(p => !p.isDead)
  if (activePlayers.length === 0 && gameMode.value === '1P') { gameOver("SYSTEM FAILURE", "Fall"); return }
  if (gameMode.value === '2P') {
    if (activePlayers.length === 1) { gameOver(`${activePlayers[0].id === 1 ? selectedCharacter.value.toUpperCase() : "PLAYER 2"} WINS!`, "Win"); return }
    if (activePlayers.length === 0) { gameOver("DRAW - BOTH ELIMINATED", "Draw"); return }
  }
  players.forEach(p => p.update(keys, gameMode.value, playerControls, audio, particles))
  chaser.update(score.value, CANVAS_HEIGHT)
  showWarning.value = chaser.active
  powerups.forEach(p => p.update())
  let highestY = CANVAS_HEIGHT
  if (activePlayers.length > 0) highestY = Math.min(...activePlayers.map(p => p.y))
  const targetY = CANVAS_HEIGHT * 0.4
  if (highestY < targetY) {
    const diff = targetY - highestY
    players.forEach(p => p.y += diff)
    platforms.forEach(p => p.y += diff)
    turrets.forEach(t => t.y += diff)
    projectiles.forEach(p => p.y += diff)
    particles.forEach(p => p.y += diff)
    powerups.forEach(p => { p.y += diff; p.baseY += diff; p.collectedBy = [] })
    chaser.y += diff
    bgElements.forEach(bg => bg.y += diff * 0.5)
    score.value += Math.floor(diff / 5)
    platforms = platforms.filter(p => p.y < CANVAS_HEIGHT + 100)
    turrets = turrets.filter(t => t.y < CANVAS_HEIGHT + 100)
    powerups = powerups.filter(p => p.y < CANVAS_HEIGHT + 100)
    const highestPlat = Math.min(...platforms.map(p => p.y))
    if (highestPlat > 50) generatePlatforms(highestPlat, -100)
  }
  currentHue = (240 + Math.floor(score.value / 50) * 45) % 360
  platforms.forEach(p => {
    p.update(CANVAS_WIDTH, audio, particles)
    players.forEach(player => {
      if (player.isDead) return
      if (p.type === 'breaking' && p.isBroken) return
      if (p.hasSpikes) {
        const spikeXStart = p.x + (p.spikeIndex * 20)
        const spikeXEnd = spikeXStart + (p.spikeCount * 20)
        if (player.x + player.w > spikeXStart + 5 && player.x < spikeXEnd - 5 && player.y + player.h > p.y - 10 && player.y + player.h < p.y + 10) {
          killPlayer(player, "Spike")
        }
      }
      if (player.vy > 0 && player.x + player.w > p.x && player.x < p.x + p.w && player.y + player.h > p.y && player.y + player.h < p.y + p.h + 10) {
        player.grounded = true
        player.vy = 0
        player.y = p.y - player.h
        if (p.type === 'moving') player.x += p.dir * p.speed
        if (p.type === 'breaking' && !p.isBroken) p.isBreaking = true
      }
    })
  })
  powerups.forEach(p => {
    players.forEach(player => {
      if (!player.isDead && !p.collectedBy.includes(player.id) && player.x < p.x + p.w && player.x + player.w > p.x && player.y < p.y + p.h && player.y + player.h > p.y) {
        player.activateBoost(audio, particles)
        p.collectedBy.push(player.id)
        audio.setTempo(audio.baseTempo * 2)
        showBoostTimer.value = true
      }
    })
  })
  const anyBoosted = players.some(p => !p.isDead && p.boostTimer > 0)
  if (!anyBoosted && showBoostTimer.value) {
    audio.setTempo(audio.baseTempo)
    showBoostTimer.value = false
  }
  turrets.forEach(t => t.update(projectiles, audio))
  projectiles = projectiles.filter(p => {
    p.update(particles, CANVAS_WIDTH)
    players.forEach(player => {
      if (!player.isDead && player.x < p.x + p.w && player.x + player.w > p.x && player.y < p.y + p.h && player.y + player.h > p.y) {
        killPlayer(player, "Laser")
      }
    })
    return p.active
  })
  if (chaser.active) {
    players.forEach(player => {
      if (!player.isDead && player.y + player.h > chaser.y + 50) killPlayer(player, "Glitch")
    })
  }
  players.forEach(player => {
    if (!player.isDead && player.y > CANVAS_HEIGHT) killPlayer(player, "Fall")
  })
  particles = particles.filter(p => { p.update(); return p.life > 0 })
}

function draw() {
  ctx.fillStyle = `hsl(${currentHue}, 60%, 8%)`
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
  bgElements.forEach(bg => {
    if (bg.y > CANVAS_HEIGHT) bg.y = -bg.h
    ctx.fillStyle = 'rgba(10, 10, 20, 0.8)'
    ctx.fillRect(bg.x, bg.y, bg.w, bg.h)
    ctx.fillStyle = 'rgba(0, 255, 255, 0.3)'
    if (Math.random() > 0.95) ctx.fillRect(bg.x + 5, bg.y + 10 + Math.random()*50, 5, 5)
  })
  ctx.fillStyle = 'rgba(0, 255, 0, 0.1)'
  for (let i = 0; i < 20; i++) {
    let rx = (frames * 10 + i * 50) % CANVAS_WIDTH
    let ry = (frames * 5 + i * 100) % CANVAS_HEIGHT
    ctx.fillText(String.fromCharCode(0x30A0 + Math.random()*96), rx, ry)
  }
  ctx.strokeStyle = `hsla(${currentHue}, 100%, 50%, 0.15)`
  const offset = Math.floor(frames) % 50
  for (let i = 0; i < CANVAS_WIDTH; i += 50) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,CANVAS_HEIGHT); ctx.stroke() }
  for (let i = offset; i < CANVAS_HEIGHT; i += 50) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(CANVAS_WIDTH,i); ctx.stroke() }
  platforms.forEach(p => p.draw(ctx))
  turrets.forEach(t => t.draw(ctx, frames))
  projectiles.forEach(p => p.draw(ctx))
  powerups.forEach(p => p.draw(ctx))
  players.forEach(p => p.draw(ctx, frames))
  chaser.draw(ctx, canvas.value, frames)
  particles.forEach(p => p.draw(ctx))
}

function gameLoop() {
  if (!gameRunning) return
  update()
  draw()
  if (gameRunning) gameLoopId = requestAnimationFrame(gameLoop)
}
</script>

<template>
  <div class="game-container">
    <canvas ref="canvas" width="600" height="800"></canvas>
    <div v-if="screen === 'game'" class="ui-layer">
      <div class="stats-panel">
        <div class="hud-text">HEIGHT: {{ score }}m</div>
        <div class="hud-text">BEST: {{ highScore }}m</div>
      </div>
      <div class="message-container">
        <div v-if="showWarning" class="warning-msg">⚠ CHASER DETECTED ⚠</div>
        <div v-if="showBoostTimer" class="boost-timer">⚡ BOOST ACTIVE ⚡</div>
      </div>
    </div>
    <div v-if="screen === 'charSelect'" class="overlay">
      <h1>NEON<br>ASCENT</h1>
      <p>CHOOSE YOUR CLIMBER</p>
      <div class="btn-group">
        <button @click="selectCharacter('Edmund')">EDMUND</button>
        <button @click="selectCharacter('Margaret')">MARGARET</button>
      </div>
    </div>
    <div v-if="screen === 'start'" class="overlay">
      <h1>NEON<br>ASCENT</h1>
      <p>HELP {{ selectedCharacter.toUpperCase() }} CLIMB.<br>OUTRUN THE GLITCH.</p>
      <div class="btn-group vertical">
        <button @click="startGame('1P')">1 PLAYER</button>
        <button @click="startGame('2P')">2 PLAYERS</button>
        <button class="accent" @click="openCustomize">CUSTOMIZE</button>
        <button @click="screen = 'scoreboard'; fetchScores()">SCOREBOARD</button>
      </div>
      <p class="hint">1P: Arrows OR WASD | 2P: P1 Arrows vs P2 WASD</p>
      <button @click="screen = 'charSelect'">BACK</button>
    </div>
    <div v-if="screen === 'customize'" class="overlay">
      <h1>CUSTOMIZER</h1>
      <canvas ref="previewCanvas" width="100" height="100" class="preview"></canvas>
      <p class="hint">{{ selectedCharacter.toUpperCase() }} PREVIEW</p>
      <div class="color-options">
        <div class="color-opt"><label>BODY</label><input type="color" v-model="customColors.body" @input="saveColors"></div>
        <div class="color-opt"><label>HAT</label><input type="color" v-model="customColors.hat" @input="saveColors"></div>
        <div class="color-opt"><label>ACCENT</label><input type="color" v-model="customColors.accent" @input="saveColors"></div>
      </div>
      <button @click="backToCharSelect">BACK</button>
    </div>
    <div v-if="screen === 'gameOver'" class="overlay">
      <h1>{{ goTitle }}</h1>
      <p>{{ deathMessage }}</p>
      <p>FINAL HEIGHT: {{ score }}m</p>
      <input v-model="playerName" placeholder="ENTER NAME" class="name-input" maxlength="12">
      <div class="btn-group vertical">
        <button @click="handleSubmitScore" :disabled="!playerName.trim()">SUBMIT SCORE</button>
        <button @click="screen = 'start'">MAIN MENU</button>
      </div>
    </div>
    <div v-if="screen === 'scoreboard'" class="overlay">
      <h1>SCOREBOARD</h1>
      <div class="scoreboard">
        <div v-for="(s, i) in scores.slice(0, 10)" :key="i" class="score-row">
          <span>{{ i + 1 }}.</span><span class="name">{{ s.name }}</span><span>{{ s.score }}m</span>
        </div>
        <p v-if="scores.length === 0">No scores yet!</p>
      </div>
      <button @click="screen = 'start'">BACK</button>
    </div>
  </div>
</template>

<style scoped>
.game-container { position: relative; box-shadow: 0 0 50px rgba(0, 255, 255, 0.2); }
canvas { background: linear-gradient(180deg, #020205 0%, #0a0a1a 100%); display: block; border: 2px solid #333; }
.preview { border: 2px solid #fff; background: #000; box-shadow: 0 0 10px #f0f; border-radius: 5px; margin-bottom: 10px; }
.ui-layer { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; padding: 20px; box-sizing: border-box; }
.stats-panel { position: absolute; top: 20px; left: 20px; display: flex; flex-direction: column; gap: 15px; }
.hud-text { color: #0ff; text-shadow: 2px 2px 0px #f0f; font-size: 16px; }
.message-container { position: absolute; top: 100px; left: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.warning-msg { color: #f00; text-shadow: 2px 2px 0px #000; animation: flash 0.5s infinite; }
.boost-timer { color: #ff0; text-shadow: 2px 2px 0px #f00; font-size: 20px; }
.overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.85); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 10; backdrop-filter: blur(5px); }
h1 { color: #f0f; text-shadow: 4px 4px 0 #0ff; margin-bottom: 20px; font-size: 32px; text-align: center; line-height: 1.5; }
p { color: #fff; margin-bottom: 20px; font-size: 12px; line-height: 1.6; text-align: center; }
.btn-group { display: flex; gap: 20px; }
.btn-group.vertical { flex-direction: column; }
button { background: #0ff; color: #000; border: none; padding: 15px 30px; font-family: 'Press Start 2P', monospace; font-size: 14px; cursor: pointer; box-shadow: 4px 4px 0 #f0f; transition: transform 0.1s; }
button:active { transform: translate(2px, 2px); box-shadow: 2px 2px 0 #f0f; }
button:hover { background: #fff; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
button.accent { background: #f0f; box-shadow: 4px 4px 0 #0ff; }
.hint { margin-top: 20px; color: #888; font-size: 10px; }
.color-options { display: flex; gap: 30px; margin-bottom: 20px; }
.color-opt { display: flex; flex-direction: column; align-items: center; color: #0ff; }
.color-opt label { margin-bottom: 10px; font-size: 12px; }
.color-opt input { width: 80px; height: 40px; border: 4px solid #fff; padding: 0; background: none; cursor: pointer; box-shadow: 0 0 10px #f0f; }
.name-input { background: #000; border: 2px solid #0ff; color: #0ff; padding: 10px 20px; font-family: 'Press Start 2P', monospace; font-size: 12px; margin-bottom: 20px; text-align: center; }
.scoreboard { margin-bottom: 20px; min-width: 300px; }
.score-row { display: flex; justify-content: space-between; color: #0ff; padding: 8px 0; border-bottom: 1px solid #333; font-size: 12px; }
.score-row .name { flex: 1; text-align: left; margin-left: 10px; }
@keyframes flash { 0% { opacity: 1; } 50% { opacity: 0; } 100% { opacity: 1; } }
</style>
