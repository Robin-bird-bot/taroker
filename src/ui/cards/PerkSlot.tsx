import type { Slot } from '../../data'
import { PIPS } from './pips'

/** One row of touching pixels. A hair over one pixel tall, so no gaps show between rows. */
const run = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y}h${width}v${height * 1.02}h-${width}z`

const DIAMOND = { outer: '', inner: '' }
for (let y = 0; y < 17; y++) {
  const half = y <= 8 ? y : 16 - y
  DIAMOND.outer += run(8 - half, y, 2 * half + 1, 1)
  if (half > 0) DIAMOND.inner += run(9 - half, y, 2 * half - 1, 1)
}

/** The 13-pixel suit symbol, drawn at half size in the middle of the diamond. */
const symbol = (slot: Slot) =>
  PIPS[slot]
    .flatMap((row, y) => [...row.matchAll(/#+/g)].map((m) => run(5.25 + m.index / 2, 5.25 + y / 2, m[0].length / 2, 0.5)))
    .join('')

/** A Warot perk slot: a stepped diamond holding the suit it accepts, or a question mark for any suit. */
export function PerkSlot({ slot, line }: { slot: Slot; line: string }) {
  return (
    <svg className="perk-slot" viewBox="0 0 17 17" shapeRendering="crispEdges" aria-hidden="true">
      <path fill={line} d={DIAMOND.outer} />
      <path fill="#fbf1de" d={DIAMOND.inner} />
      <path fill="#17131c" d={symbol(slot)} />
    </svg>
  )
}
