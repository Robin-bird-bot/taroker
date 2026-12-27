import { fitCanvas } from './canvas'
import { kick, shake } from './moves'
import { burst, ring, shot, spark, WHITE } from './particles'
import { begin, drop, frames, later, mix, move, nap, prop } from './run'
import { dot, fadeOut, FLOWER, halo, HEART, noise, NOTES, onCanvas, pictureSize, pictureSource, sprite, within } from './shapes'
import { sound } from './sound'
import { middle, stage } from './stage'

/*
 * What a Tarot looks like as it changes some cards, wherever they lie. Both games use these: Taroker on a played
 * hand, Warot on the cards in play.
 */

export interface ChangedCards {
  /** The pictures of the cards. */
  cards: HTMLElement[]
  /** What each card gains or loses. */
  changes: number[]
  /** What Strength blows off the table. */
  others: HTMLElement[]
}

/** A row of cards on screen, from its first card to its last. */
export function spanOf(cards: HTMLElement[]) {
  const boxes = cards.map((card) => card.getBoundingClientRect())
  const left = Math.min(...boxes.map((box) => box.left))
  const right = Math.max(...boxes.map((box) => box.right))
  const { top, bottom, height, width } = boxes[0]
  return { left, right, top, bottom, height, card: width, width: right - left, x: (left + right) / 2, y: top + height / 2 }
}
/** Every card that gains or loses something. */
export const changed = ({ cards, changes }: ChangedCards) => cards.map((card, i) => ({ card, change: changes[i] ?? 0, i })).filter(({ change }) => change !== 0)
export const pick = <T>(list: readonly T[], i: number) => list[i % list.length]

export const onCards = {
  // Flowers open on the Queens, and thorned vines drag the number cards down.
  async empress(on: ChangedCards) {
    sound.bloom()
    const petals = ['#ff6f9c', '#ffd66b', '#ff9b6a', WHITE, '#ff6f9c']
    const spots = [[0.06, 0.1], [0.94, 0.18], [0.9, 0.92], [0.1, 0.86], [0.5, -0.02]]
    for (const { card, change, i } of changed(on)) {
      if (change > 0) {
        const size = within(card).w > 30 ? 2 : 1
        shot(1150, (cx, k) =>
          spots.forEach(([a, b], n) => {
            const grown = Math.min(1, Math.max(0, k * 5 - n * 0.5))
            if (!grown || (k > 0.9 && Math.floor(k * 50) % 2)) return
            const { x, y } = within(card, a, b)
            if (grown < 0.6) return dot(cx, x, y, 3 * size, petals[n])
            sprite(cx, FLOWER, x, y, petals[n], '#5b1030', size)
            dot(cx, x, y, 3 * size, n % 2 ? '#e3190f' : '#ffd66b')
          }),
        )
        continue
      }
      shot(1050, (cx, k) => {
        const { x, y, w, h } = within(card, 0.5, 1)
        const grown = k < 0.4 ? k / 0.4 : k > 0.8 ? (1 - k) * 5 : 1
        for (let vine = 0; vine < 3; vine++) {
          const long = h * (0.5 + 0.16 * ((vine * 2 + i) % 3)) * grown
          const at = (j: number) => x + (vine - 1) * w * 0.32 + Math.sin(j * 0.24 + vine * 2 + i) * 2.6
          for (let j = 0; j < long; j++) {
            dot(cx, at(j) + 1, y + 4 - j, 3, '#0d2b12')
            dot(cx, at(j), y + 4 - j, 2, '#3f9a4a')
          }
          // Thorns, longer near the stem.
          for (let j = 6; j < long - 2; j += 12) {
            const side = Math.floor(j / 12) % 2 ? 1 : -1
            for (const edge of [1, 0]) {
              for (let n = 0; n < 5; n++) {
                cx.fillStyle = edge ? '#0d2b12' : n > 2 ? '#ff6a58' : n ? '#e8f5c8' : '#7ee06a'
                cx.fillRect(Math.round(at(j)) + side * (2 + n) - edge, Math.round(y + 4 - j) - Math.floor(n * 0.7) - edge, 1 + edge * 2, Math.max(1, 3 - Math.ceil(n * 0.6)) + edge * 2)
              }
            }
          }
          if (long > 8) {
            dot(cx, at(long), y + 3 - long, 3, '#0d2b12')
            dot(cx, at(long), y + 3 - long, 1, '#7ee06a')
          }
        }
      })
      const { u } = stage
      move(card, [{ translate: '0 0' }, { translate: '0 0', offset: 0.38 }, { translate: `0 ${u}px`, offset: 0.6 }, { translate: `0 ${1.2 * u}px`, offset: 0.82 }, { translate: '0 0' }], 1000)
    }
    if (on.changes.some((change) => change < 0)) later(380, () => sound.drag())
    await nap(620)
  },

  // A crown drops on each King.
  async emperor(on: ChangedCards) {
    for (const { card, change, i } of changed(on)) {
      if (change <= 0) continue
      const { left, top, width } = card.getBoundingClientRect()
      const crown = prop('kings-crown', document.body, 'img') as HTMLImageElement
      crown.src = pictureSource('crown')
      crown.alt = ''
      crown.style.cssText = `width:${width * 0.62}px;left:${left + width * 0.19}px;top:${top - width * 0.34}px`
      move(
        crown,
        [
          { transform: `translateY(${-16 * stage.u}px) rotate(-14deg)`, opacity: 0, easing: 'cubic-bezier(.6,0,1,.7)' },
          { transform: 'translateY(6%) scale(1.1,.85)', opacity: 1, offset: 0.6 },
          { transform: 'translateY(-7%)', opacity: 1, offset: 0.8 },
          { transform: 'none', opacity: 1 },
        ],
        330,
      )
      later(1500, () => drop(crown))
      await nap(200)
      sound.crownlet(i)
      burst([left + width / 2, top], { n: 14, colors: ['#f2b632', '#ffe68f', WHITE], speed: 2, up: 1, life: 26, spread: width * 0.5 })
      kick(card, 1.1)
      await nap(90)
    }
  },

  // Hearts drift in and burst on the Pentagrams.
  async lovers(on: ChangedCards) {
    sound.hearts()
    for (const { card, i } of changed(on)) {
      for (let n = 0; n < 4; n++) {
        const angle = n * 1.57 + i
        later(n * 55, () =>
          shot(520, (cx, k) => {
            const { x, y } = within(card)
            const far = (34 + n * 5) * (1 - k * k)
            sprite(cx, HEART, x + Math.cos(angle + k * 2.4) * far, y + Math.sin(angle + k * 2.4) * far * 0.8, n % 2 ? '#ff6f9c' : '#d2313b', '#3a0a18', k > 0.8 ? 2 : 1)
          }),
        )
      }
      later(600, () => {
        ring(middle(card), '#ff6f9c', 26)
        burst(middle(card), { n: 16, colors: ['#ff6f9c', '#ffd1dc', '#e3190f'], speed: 2, up: 1, life: 28 })
      })
    }
    await nap(640)
  },

  // A chariot wheel rolls across and jolts every Cup it passes over.
  async chariot(on: ChangedCards) {
    const { cards, changes } = on
    fitCanvas()
    const [first, last] = [within(cards[0], 0, 1), within(cards[cards.length - 1], 1, 1)]
    const radius = Math.max(9, first.h * 0.3)
    const [x0, x1] = [first.x - radius * 2.4, last.x + radius * 2.4]
    const y = first.y - radius * 0.55
    const long = 780
    sound.roll(long / 1000)
    shot(long, (cx, k) => {
      const x = mix(x0, x1, k)
      const turned = (x - x0) / radius
      for (const [edge, color] of [[2, '#0a0810'], [0, '#f2b632']] as const) {
        const count = Math.ceil(radius * 7)
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2
          dot(cx, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 3 + edge, color)
        }
        for (let spoke = 0; spoke < 6; spoke++) {
          const angle = turned + (spoke * Math.PI) / 3
          for (let far = 2; far < radius; far += 1.2) dot(cx, x + Math.cos(angle) * far, y + Math.sin(angle) * far, 1.4 + edge, edge ? color : '#fbe6b8')
        }
        dot(cx, x, y, 5 + edge, color)
      }
      if (Math.random() < 0.7) spark(x - radius, y + radius, -0.6 - Math.random(), -Math.random() * 0.8, { life: 18, color: '#a29cb0' })
    })
    cards.forEach((card, i) => {
      const { u } = stage
      later((long * (within(card).x - x0)) / (x1 - x0), () => {
        move(card, [{ translate: '0 0' }, { translate: `0 ${-1.1 * u}px`, offset: 0.4 }, { translate: '0 0' }], 190)
        sound.clack(i)
        if (changes[i]) burst([middle(card)[0], card.getBoundingClientRect().bottom], { n: 12, colors: ['#4a90ff', WHITE], speed: 2, up: 1.2, life: 24 })
      })
    })
    await nap(long + 40)
  },

  // A lion's face comes up in the middle of the cards. His eyes catch fire, he roars, and whatever is in `others` is blown off.
  async strength({ cards, others }: ChangedCards) {
    const { u } = stage
    const box = spanOf(cards)
    const [wide, high] = pictureSize('lion')
    const scale = Math.max(1, Math.round(Math.max(box.height * 1.3, 15 * u) / high))
    const [w, h] = [wide * scale, high * scale]
    const lion = prop('lion')
    const [calm, lit] = (['lion', 'lion-lit'] as const).map((name) => Object.assign(document.createElement('img'), { src: pictureSource(name), alt: '' }))
    lion.append(calm, lit)
    lion.style.cssText = `width:${w}px;height:${h}px;left:${Math.round(box.x - w / 2)}px;top:${Math.round(Math.max(4, box.y - h / 2))}px`
    lit.style.visibility = 'hidden'
    sound.growl()
    burst([box.x, box.y], { n: 22, colors: ['#fdc81c', '#ff8a18', '#982103'], speed: 2.2, up: 0.4, life: 28, size: 3, spread: w * 0.5 })
    move(lion, [{ opacity: 0, scale: 0.45 }, { opacity: 1, scale: 1.05, offset: 0.75 }, { opacity: 1, scale: 1 }], 280, { easing: 'steps(8)' })
    await nap(400)

    calm.style.visibility = 'hidden'
    lit.style.visibility = ''
    sound.kindle()
    const eyes = [0.392, 0.608]
    const lasts = 1330
    shot(lasts, (cx, k) => {
      if (!lion.isConnected) return
      const seconds = (k * lasts) / 1000
      const grown = Math.min(1, seconds * 6) * (k > 0.82 ? (1 - k) / 0.18 : 1)
      if (grown <= 0) return
      eyes.forEach((across, n) => {
        const { x, y, w: face } = within(lion, across, 0.35)
        halo(cx, x, y, face * (0.24 + 0.05 * Math.sin(seconds * 21 + n)), '#fff2b0', 0.75 * grown)
        const long = face * (0.55 + 0.12 * Math.sin(seconds * 17 + n * 2)) * grown
        for (let d = 0; d < long; d++) {
          const near = 1 - d / long
          const sway = x + Math.sin(d * 0.22 - seconds * 16 + n * 2) * 1.3 * (d / long)
          const thick = Math.max(1, Math.round(face * 0.05 * near * near + near * 2))
          cx.globalAlpha = 0.35 + 0.6 * near
          dot(cx, sway, y - d, thick + 2, '#fdc81c')
          cx.globalAlpha = Math.min(1, 0.5 + near)
          dot(cx, sway, y - d, thick, '#fff2b0')
        }
        cx.globalAlpha = 1
      })
    })
    for (const across of eyes) burst([box.x - w / 2 + w * across, box.y - h * 0.15], { n: 9, colors: ['#fff2b0', '#fdc81c'], speed: 1.8, up: 1.6, life: 26 })
    await nap(300)

    // He draws back and roars.
    move(lion, [{ scale: 1 }, { scale: 0.9 }], 120, { easing: 'steps(3)', fill: 'forwards' })
    await nap(125)
    sound.roar()
    shake(4.5)
    const jitter = (k: number) => `${Math.round((Math.random() - 0.5) * scale * 3 * (1 - k))}px`
    move(lion, frames((k) => ({ scale: 0.9 + 0.36 * Math.min(1, k * 6) - 0.08 * k, translate: `${jitter(k)} ${jitter(k)}` }), 30), 760, { fill: 'forwards' })
    for (let i = 0; i < 4; i++) later(i * 95, () => ring([box.x, box.y + h * 0.08], pick(['#fffaf0', '#fdc81c', '#ff8a18'], i), 50 + i * 30, 3))
    later(720, () => begin(fadeOut(lion, 230)))
    others.forEach((other, i) => {
      move(other, [{ transform: 'none', opacity: 1 }, { transform: `translate(${(24 + i * 9) * u}px,${-(9 + i * 7) * u}px) rotate(${190 + i * 70}deg)`, opacity: 0 }], 520, { fill: 'forwards', easing: 'ease-out' })
    })
    cards.forEach((card, i) => {
      const side = i % 2 ? 0.5 : -0.5
      move(card, [{ translate: '0 0' }, { translate: `${side * u}px 0` }, { translate: `${-side * u}px 0` }, { translate: '0 0' }], 130, { iterations: 5 })
    })
    await nap(960)
  },

  // Everything goes dark but his lantern, and the card counts twice in its light.
  async hermit({ cards: [card] }: ChangedCards) {
    const [x, y] = middle(card)
    const reach = card.getBoundingClientRect().height * 0.95
    const light = prop('lantern')
    const shine = (far: number) => light.style.setProperty('--r', `${far}px`)
    light.style.setProperty('--x', `${x}px`)
    light.style.setProperty('--y', `${y}px`)
    shine(reach)
    sound.lamp()
    move(light, [{ opacity: 0 }, { opacity: 1 }], 260, { easing: 'steps(6)' })
    await nap(420)
    for (const far of [1.07, 1, 1.07]) {
      shine(reach * far)
      await nap(90)
    }
    move(card, [{ filter: 'brightness(1)', scale: 1 }, { filter: 'brightness(1.5)', scale: 1.14, offset: 0.4 }, { filter: 'brightness(1)', scale: 1 }], 420)
    sound.crownlet(2)
    burst([x, y], { n: 20, colors: ['#fe9928', '#fff6d8'], speed: 2.2, up: 0.8, life: 34 })
    ring([x, y], '#fe9928', 34)
    later(520, () => begin(fadeOut(light, 260)))
    await nap(160)
  },
}

/** Smoothly changing numbers from 0 to 1, for flames. */
export function smoke(x: number, y: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [a, b] = [x - i, y - j].map((k) => k * k * (3 - 2 * k))
  const at = (p: number, q: number) => noise(p + q * 57.3)
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
}

/** Notes of music drift up from a spot. */
export function playNotes(from: [number, number], count: number) {
  const colors = ['#f9aa00', '#fddcc4', '#1c96c0']
  const [x0, y0] = onCanvas(from)
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.3
    const far = (20 + Math.random() * 24) * Math.max(1, stage.u / 9)
    const start = Math.random() * 6
    later(i * 70, () =>
      shot(1050, (cx, k) => {
        if (k > 0.78 && Math.floor(k * 40) % 2) return
        const out = 1 - (1 - k) ** 2
        sprite(cx, NOTES[i % 2], x0 + Math.cos(angle) * far * out + Math.sin(k * 9 + start) * 3, y0 + Math.sin(angle) * far * out - k * 8, colors[i % 3], '#0e2633')
      }),
    )
  }
}

/** The Devil's fire, from the embers to the tips. */
export const HELLFIRE = ['#23400a', '#3f6d08', '#6b9406', '#a9c40a', '#ffc40c', '#ffe27a', '#ff7a1a', '#d60409']
