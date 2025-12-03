// Game Classes
export class Particle {
  constructor(x, y, color) {
    this.x = x; this.y = y
    this.size = Math.random() * 3 + 1
    this.speedX = Math.random() * 4 - 2
    this.speedY = Math.random() * 4 - 2
    this.life = 1.0
    this.color = color
  }
  update() {
    this.x += this.speedX
    this.y += this.speedY
    this.life -= 0.05
  }
  draw(ctx) {
    ctx.globalAlpha = this.life
    ctx.fillStyle = this.color
    ctx.fillRect(this.x, this.y, this.size, this.size)
    ctx.globalAlpha = 1.0
  }
}

export class PowerUp {
  constructor(x, y) {
    this.x = x; this.y = y
    this.w = 24; this.h = 24
    this.floatOffset = Math.random() * Math.PI * 2
    this.baseY = y
    this.collectedBy = []
  }
  update() {
    this.floatOffset += 0.1
    this.y = this.baseY + Math.sin(this.floatOffset) * 5
  }
  draw(ctx) {
    ctx.shadowBlur = 15; ctx.shadowColor = '#ff0'
    ctx.fillStyle = '#ff0'; ctx.fillRect(this.x, this.y, this.w, this.h)
    ctx.fillStyle = '#000'; ctx.font = '16px sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('⚡', this.x + this.w/2, this.y + this.h/2 + 1)
    ctx.shadowBlur = 0
  }
}

export class Chaser {
  constructor(gameStartTime, canvasWidth) {
    this.y = 750
    this.x = 0
    this.width = canvasWidth
    this.height = 800
    this.active = false
    this.speed = 1.0
    this.gameStartTime = gameStartTime
  }
  update(score, canvasHeight) {
    if (!this.active && Date.now() - this.gameStartTime > 5000) {
      this.active = true
    }
    if (this.active) {
      const targetSpeed = 0.5 + (score * 0.001)
      this.speed = Math.min(targetSpeed, 2.5)
      this.y -= this.speed
    }
  }
  draw(ctx, canvas, frames) {
    if (!this.active) return
    const time = Date.now() / 100
    ctx.fillStyle = 'rgba(255, 0, 0, 0.8)'
    ctx.fillRect(0, this.y, canvas.width, canvas.height + 1000)
    ctx.fillStyle = '#f00'
    for (let i = 0; i < canvas.width; i += 20) {
      const h = Math.sin(time + i) * 20 + Math.random() * 30
      ctx.fillRect(i, this.y - h, 20, h)
    }
    ctx.fillStyle = '#000'
    if (this.y < canvas.height + 100) {
      ctx.fillRect(150 + Math.random()*10, this.y + 100, 50, 50)
      ctx.fillRect(400 + Math.random()*10, this.y + 100, 50, 50)
      ctx.fillRect(200, this.y + 200 + Math.random()*20, 200, 50)
    }
  }
}

export class Platform {
  constructor(x, y, w, type = 'normal', score = 0) {
    this.x = x; this.y = y; this.w = w; this.h = 16
    this.type = type
    this.dir = Math.random() > 0.5 ? 1 : -1
    this.speed = 1 + Math.random() * 2
    this.hasSpikes = false
    this.spikeCount = 0
    this.spikeIndex = 0
    if (this.type === 'breaking') {
      this.maxTime = Math.max(30, 120 - (score * 0.2))
      this.timer = this.maxTime
      this.isBreaking = false
      this.isBroken = false
      this.brokenTimer = 0
      this.brokenDuration = 30
    }
  }
  update(canvasWidth, audio, particles) {
    if (this.type === 'moving') {
      this.x += this.dir * this.speed
      if (this.x <= 0 || this.x + this.w >= canvasWidth) this.dir *= -1
    }
    if (this.type === 'breaking') {
      if (this.isBreaking) {
        this.timer--
        if (this.timer <= 0) {
          this.isBroken = true
          this.isBreaking = false
          this.brokenTimer = this.brokenDuration
          audio.sfxBreak()
          for (let i = 0; i < 10; i++) particles.push(new Particle(this.x + Math.random()*this.w, this.y, '#fff'))
        }
      } else if (this.isBroken) {
        this.brokenTimer--
        if (this.brokenTimer <= 0) {
          this.isBroken = false
          this.timer = this.maxTime
        }
      }
    }
  }
  draw(ctx) {
    if (this.isBroken) return
    ctx.shadowBlur = 10
    if (this.type === 'breaking') {
      const ratio = this.timer / this.maxTime
      ctx.fillStyle = `rgb(255, ${255 * ratio}, ${255 * ratio})`
      ctx.shadowColor = '#fff'
    } else if (this.type === 'moving') {
      ctx.fillStyle = '#f0f'
      ctx.shadowColor = '#f0f'
    } else {
      ctx.fillStyle = '#0f0'
      ctx.shadowColor = '#0f0'
    }
    ctx.fillRect(this.x, this.y, this.w, this.h)
    ctx.shadowBlur = 0
    ctx.fillStyle = '#000'
    ctx.fillRect(this.x + 2, this.y + 2, this.w - 4, this.h - 4)
    if (this.hasSpikes) {
      ctx.fillStyle = '#f00'
      const spikeXStart = this.x + (this.spikeIndex * 20)
      for (let i = 0; i < this.spikeCount; i++) {
        ctx.beginPath()
        ctx.moveTo(spikeXStart + i*20, this.y)
        ctx.lineTo(spikeXStart + i*20 + 10, this.y - 10)
        ctx.lineTo(spikeXStart + i*20 + 20, this.y)
        ctx.fill()
      }
    }
  }
}

export class LaserTurret {
  constructor(y, score) {
    this.y = y
    this.side = Math.random() > 0.5 ? 'left' : 'right'
    this.w = 30; this.h = 30
    this.x = this.side === 'left' ? 0 : 600 - this.w
    this.timer = 0
    this.interval = Math.max(60, 90 - Math.floor(score / 100))
    this.offset = Math.floor(Math.random() * 100)
  }
  update(projectiles, audio) {
    this.timer++
    if ((this.timer + this.offset) % this.interval === 0) {
      const dir = this.side === 'left' ? 1 : -1
      projectiles.push(new Projectile(this.x + (dir*30), this.y + 12, dir))
      audio.sfxLaserShoot()
    }
  }
  draw(ctx, frames) {
    ctx.fillStyle = '#555'
    ctx.fillRect(this.x, this.y, this.w, this.h)
    const charge = (this.timer + this.offset) % this.interval
    if (charge > this.interval - 20) {
      ctx.fillStyle = (Math.floor(frames/3)%2===0) ? '#fff' : '#f00'
    } else {
      ctx.fillStyle = '#800'
    }
    if (this.side === 'left') ctx.fillRect(this.x + 20, this.y + 10, 10, 10)
    else ctx.fillRect(this.x, this.y + 10, 10, 10)
  }
}

export class Projectile {
  constructor(x, y, dir) {
    this.x = x; this.y = y; this.dir = dir
    this.w = 40; this.h = 6
    this.speed = 9
    this.active = true
  }
  update(particles, canvasWidth) {
    this.x += this.dir * this.speed
    if (this.x < -100 || this.x > canvasWidth + 100) this.active = false
    if (Math.random() > 0.5) particles.push(new Particle(this.x, this.y, '#f00'))
  }
  draw(ctx) {
    ctx.shadowBlur = 10; ctx.shadowColor = '#f00'
    ctx.fillStyle = '#f00'
    ctx.fillRect(this.x, this.y, this.w, this.h)
    ctx.shadowBlur = 0
  }
}

export class Player {
  constructor(id, xStart, selectedCharacter, customColors) {
    this.id = id
    this.w = 32; this.h = 32
    this.x = xStart
    this.y = 710
    this.vx = 0; this.vy = 0
    this.speed = 6
    this.baseJumpForce = -13
    this.boostJumpForce = -20
    this.jumpForce = this.baseJumpForce
    this.gravity = 0.6
    this.friction = 0.8
    this.grounded = false
    this.facingRight = true
    this.boostTimer = 0
    this.isDead = false
    this.deathCause = null
    this.setColors(selectedCharacter, customColors)
  }
  setColors(selectedCharacter, customColors) {
    if (this.id === 1) {
      if (selectedCharacter === 'Edmund') {
        this.bodyColor = customColors.body
        this.accentColor = customColors.accent
      } else {
        this.bodyColor = customColors.accent
        this.accentColor = customColors.body
      }
    } else {
      if (selectedCharacter === 'Edmund') {
        this.bodyColor = customColors.accent
        this.accentColor = customColors.body
      } else {
        this.bodyColor = customColors.body
        this.accentColor = customColors.accent
      }
    }
    this.hatColor = customColors.hat
  }
  update(keys, gameMode, playerControls, audio, particles) {
    if (this.isDead) return
    if (this.boostTimer > 0) {
      this.boostTimer--
      this.jumpForce = this.boostJumpForce
    } else {
      this.jumpForce = this.baseJumpForce
    }
    const controls = gameMode === '1P' ? playerControls[1] : playerControls[this.id]
    const moveLeft = controls.left.some(k => keys[k])
    const moveRight = controls.right.some(k => keys[k])
    const jump = controls.jump.some(k => keys[k])
    if (moveRight) { this.vx += 1; this.facingRight = true }
    else if (moveLeft) { this.vx -= 1; this.facingRight = false }
    else { this.vx *= this.friction }
    if (this.vx > this.speed) this.vx = this.speed
    if (this.vx < -this.speed) this.vx = -this.speed
    if (jump && this.grounded) {
      this.vy = this.jumpForce
      this.grounded = false
      audio.sfxJump()
      const pColor = this.boostTimer > 0 ? '#ff0' : this.bodyColor
      for (let i = 0; i < 5; i++) particles.push(new Particle(this.x + 16, this.y + 32, pColor))
    }
    this.vy += this.gravity
    this.x += this.vx
    this.y += this.vy
    if (this.x + this.w < 0) this.x = 600
    if (this.x > 600) this.x = -this.w
    this.grounded = false
  }
  draw(ctx, frames) {
    if (this.isDead) return
    const x = Math.round(this.x)
    const y = Math.round(this.y)
    const mainColor = this.boostTimer > 0 ? '#ff0' : this.bodyColor
    ctx.shadowBlur = 10; ctx.shadowColor = mainColor
    ctx.fillStyle = mainColor; ctx.fillRect(x, y, this.w, this.h)
    ctx.shadowBlur = 0
    ctx.fillStyle = this.hatColor
    ctx.fillRect(x - 4, y - 6, this.w + 8, 6)
    ctx.fillRect(x + 4, y - 24, this.w - 8, 18)
    ctx.fillStyle = this.accentColor
    ctx.fillRect(x + 4, y - 12, this.w - 8, 4)
    ctx.fillStyle = '#000'
    const eyeX = this.facingRight ? x + 18 : x + 6
    ctx.fillRect(eyeX, y + 8, 12, 6)
    ctx.fillStyle = '#fff'; ctx.fillRect(eyeX + (this.facingRight?8:2), y + 9, 2, 2)
    ctx.fillStyle = this.hatColor
    if (!this.grounded) {
      ctx.fillRect(x + 4, y + 30, 6, 8); ctx.fillRect(x + 22, y + 26, 6, 8)
    } else if (Math.abs(this.vx) > 0.5) {
      const offset = Math.sin(frames * 0.5) * 6
      ctx.fillRect(x + 6, y + 32 + offset, 6, 6); ctx.fillRect(x + 20, y + 32 - offset, 6, 6)
    } else {
      ctx.fillRect(x + 6, y + 32, 6, 6); ctx.fillRect(x + 20, y + 32, 6, 6)
    }
  }
  activateBoost(audio, particles) {
    this.boostTimer = 300
    audio.sfxBoost()
    for (let i = 0; i < 20; i++) particles.push(new Particle(this.x + 16, this.y + 16, '#ff0'))
  }
}

export const playerControls = {
  1: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], jump: ['Space', 'ArrowUp', 'KeyW'] },
  2: { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'] }
}

export function getWhimsicalDeathMessage(cause, name) {
  const msgs = {
    "Fall": [`${name} decided to inspect the void up close.`, `Gravity: 1, ${name}: 0.`, `${name} forgot they couldn't fly.`],
    "Spike": [`${name} became a shish kebab.`, `${name} found a sharp new friend.`, `Pointy things are not for hugging, ${name}.`],
    "Laser": [`${name} is now extra crispy.`, `${name} tried to catch a photon.`, `${name} has been vaporized for science.`],
    "Glitch": [`${name} was deleted by the system.`, `404: ${name} Not Found.`, `${name} has been archived.`],
    "Win": [`${name} reigns supreme!`, `${name} climbs to glory!`],
    "Draw": ["Everyone fell. Good job.", "Mutually Assured Destruction."]
  }
  const options = msgs[cause] || [`${name} has ceased to function.`]
  return options[Math.floor(Math.random() * options.length)]
}
