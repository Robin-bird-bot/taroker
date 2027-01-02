import type { Shape } from '../table/screen'

/* Where everything in the shop's tent is, in pixels of the screen. */

/** The sheets of those who sell: how large one picture is, and the row where the counter begins. */
export const KEEPER = { width: 176, height: 160, edge: 130 }

export interface ShopPlaces {
  width: number
  height: number
  shape: Shape
  /** One square of the picture. The same for the tent and for whoever sells, and always whole pixels of the screen. */
  pixel: number
  /** The back edge of the counter, and how deep the counter is. */
  counter: number
  deep: number
  /** The middle of whoever sells. */
  keeper: number
  /** Where the shelves begin. */
  shelves: number
}

export function placesIn(width: number, height: number, shape: Shape, u: number, density: number): ShopPlaces {
  const [isUpright, isSideways] = [shape === 'upright', shape === 'sideways']
  const counter = Math.round(height * (isUpright ? 0.418 : isSideways ? 0.74 : 0.725))
  const top = (isUpright ? 15.5 : isSideways ? 6.5 : 8) * u
  const room = Math.min((counter - top) / (KEEPER.edge - 3), (width * (isUpright ? 1 : isSideways ? 0.5 : 0.52)) / 162)
  const pixel = Math.max(1, Math.floor(room * density + 0.001) / density)
  return {
    width, height, shape, pixel, counter,
    deep: Math.round(24 * pixel),
    keeper: Math.round(width * (isUpright ? 0.5 : isSideways ? 0.245 : 0.252)),
    shelves: isUpright ? 0 : width * (isSideways ? 0.47 : 0.478),
  }
}
