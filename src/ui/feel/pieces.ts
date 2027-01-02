import type { Game } from '../../data'
import type { SkyTier } from '../../data/skies'

/*
 * All music and its files, as in docs/MUSIC.md. To replace a piece, put a file with the same name and length into
 * public/audio/music/. The files of one piece have exactly the same length and always run together, so any of them can be
 * faded in and out.
 */

/** How loud each file of a piece is. One that is left out is not even loaded. */
export type Mix = Partial<Record<Part, number>>
export type Part =
  | 'first-base' | 'first-taroker' | 'first-warot'
  | 'menu-taroker' | 'menu-warot' | 'shop-taroker' | 'shop-warot'
  | 'table-taroker' | 'table-rising' | 'table-ascended' | 'table-cosmic'
  | 'table-warot' | 'table-auction'
  | 'victory'
export type Piece = 'first' | `menu-${Game}` | `table-${Game}`

/** Every file has this much of its other end on each side, in seconds, so that going back to the start is never heard. */
export const OVERLAP = 0.25
/** How long each piece is before it starts again, in seconds, and what is heard of it. */
export const PIECES: Record<Piece, { length: number; mix: Mix }> = {
  first: { length: 48, mix: { 'first-base': 0.75, 'first-taroker': 0.26, 'first-warot': 0.34 } },
  'menu-taroker': { length: 64, mix: { 'menu-taroker': 1 } },
  'menu-warot': { length: 48, mix: { 'menu-warot': 1 } },
  'table-taroker': { length: 64, mix: { 'table-taroker': 0.8 } },
  'table-warot': { length: 320 / 7, mix: { 'table-warot': 0.85 } },
}

/** In the shop the piece of the menu goes on far away, and a tune of its own plays over it. Both files have the same length and tempo. */
export const SHOPS: Record<Game, Mix> = {
  taroker: { 'menu-taroker': 0.3, 'shop-taroker': 0.68 },
  warot: { 'menu-warot': 0.3, 'shop-warot': 0.72 },
}
/** On the first screen, the side somebody points at comes forward. */
export const SIDES: Record<Game, Mix> = {
  taroker: { 'first-base': 0.62, 'first-taroker': 0.9, 'first-warot': 0.05 },
  warot: { 'first-base': 0.62, 'first-taroker': 0.05, 'first-warot': 1.1 },
}
/**
 * At Warot's table on an auction day. Both files have the same beat, so one becomes the other in the middle of a bar. While
 * it is `ready` the second one is loaded and runs along without being heard.
 */
const UNHEARD = 0.0001
export const AUCTION: Record<'off' | 'ready' | 'on', Mix> = {
  off: PIECES['table-warot'].mix,
  ready: { 'table-warot': 0.85, 'table-auction': UNHEARD },
  on: { 'table-warot': UNHEARD, 'table-auction': 0.74 },
}
/** Files that are played once and do not go round. */
export const ONCE: Part[] = ['victory']
/** At Taroker's table: the higher the Constellation, the more of the music there is. */
const COSMIC: Mix = { 'table-taroker': 0.3, 'table-rising': 0.36, 'table-cosmic': 1.15 }
export const TIERS: Record<SkyTier, Mix> = {
  basic: PIECES['table-taroker'].mix,
  rising: { 'table-taroker': 0.7, 'table-rising': 0.62 },
  ascended: { 'table-taroker': 0.45, 'table-rising': 0.5, 'table-ascended': 0.72 },
  planet: COSMIC,
  anomaly: COSMIC,
}
