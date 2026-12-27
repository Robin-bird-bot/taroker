import { isJoker, RANKS, type PlayingCard } from '../../engine/cards'
import { shake } from './moves'
import { burst, ring, scatter, WHITE } from './particles'
import { later } from './run'
import { sound } from './sound'
import type { Spot } from './stage'

/* A card destroyed. 2 to 5 puff, 6 to 10 crack, face cards go off like a cannon. An Ace rings like glass, a Joker laughs. */

const RED = '#c51108'
export const isRed = (card: PlayingCard) => (isJoker(card) ? card.joker === 1 : card.suit === 'pentagrams' || card.suit === 'swords')
/** 2 to 13, in the order the cards feel heavier. An Ace is 1 and a Joker 0. */
const step = (card: PlayingCard) => (isJoker(card) ? 0 : card.rank === 'A' ? 1 : RANKS.indexOf(card.rank) + 1)
/** How heavy a card feels, from 0 to 1. Only for the show. */
export const heft = (card: PlayingCard) => (isJoker(card) ? 0 : card.rank === 'A' ? 0.85 : (step(card) - 2) / 11)
export const inkOf = (card: PlayingCard) => (isRed(card) ? RED : '#5a5363')

/** `wide` is how wide the card is on screen. */
export function blowUp(card: PlayingCard, at: Spot, wide: number) {
  const value = step(card)
  const ink = isRed(card) ? RED : '#3a3542'
  const base = [WHITE, WHITE, ink]
  const spread = wide * 0.7
  const mark = isJoker(card) ? null : card.suit
  if (value === 0) {
    sound.joker()
    burst(at, { n: 22, colors: [WHITE, RED, '#f2b632'], speed: 1.8, up: 1.6, life: 40, spread })
  } else if (value === 1) {
    sound.ace()
    shake(2.4)
    ring(at, WHITE, 52, 2)
    ring(at, '#7fd6c2', 34)
    burst(at, { n: 70, colors: [WHITE, '#7fd6c2', '#cfc8dc', ink], speed: 4, up: 1.4, life: 44, size: 2, spread })
  } else if (value < 6) {
    sound.puff(value - 2)
    burst(at, { n: 12 + value * 4, colors: base, speed: 1.3 + value * 0.12, up: 0.8, life: 24 + value, size: 2, spread })
  } else if (value < 11) {
    const power = value - 6
    sound.crack(power)
    shake(1 + power * 0.3)
    ring(at, WHITE, 22 + power * 5)
    burst(at, { n: 44 + power * 9, colors: base, speed: 2.7 + power * 0.2, up: 1.2, mark, life: 38 + power * 2, size: 3, spread })
  } else {
    const power = value - 10
    sound.boom(power)
    shake(3 + power * 0.9)
    ring(at, WHITE, 60 + power * 16, 3)
    ring(at, '#ff7f32', 40 + power * 10, 4)
    burst(at, { n: 120 + power * 25, colors: [...base, '#ff7f32', '#f2b632'], speed: 4.4 + power * 0.6, up: 1.8, mark, life: 58 + power * 8, size: 5, spread })
    burst(at, { n: 4 + power * 4, colors: ['#f2b632'], speed: 3, up: 3.4, mark: 'crown', life: 80 })
    later(110, () => {
      ring(at, '#ff4f3a', 80 + power * 20, 2)
      burst(at, { n: 50, colors: ['#ff7f32', '#ff4f3a', '#6b6474'], speed: 2.6, up: 0.6, life: 60, size: 4, spread: wide * 1.4 })
    })
    if (power > 1) later(230, () => burst([at[0] + (Math.random() - 0.5) * wide, at[1]], { n: 40, colors: ['#f2b632', '#ff7f32'], speed: 3, life: 40, size: 3 }))
  }
}

/** The bigger pieces thrown out with it, to be gathered on the pile. */
export const piecesOf = (card: PlayingCard, at: Spot, wide: number) => scatter(at, wide, isJoker(card) ? 0.35 : heft(card), inkOf(card))

/** A Joker going off when it is used. */
export function poof(at: Spot, wide: number) {
  sound.poof()
  shake(2.6)
  ring(at, WHITE, 70, 3)
  ring(at, RED, 46, 2)
  burst(at, { n: 60, colors: [WHITE, '#cfc8dc', WHITE, '#8d8699'], speed: 2.6, up: 0.8, life: 38, size: 5, spread: wide * 1.3, g: -0.01 })
  burst(at, { n: 34, colors: [RED, '#f2b632'], speed: 4, up: 1.4, mark: 'any', life: 52, size: 3 })
}
