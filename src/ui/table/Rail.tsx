import type { ReactNode } from 'react'
import type { Game } from '../../data'
import { asset } from '../assets'
import './table.css'

/** The table itself: a pixel rail with corner pieces, and a thin inlaid line inside it. The art is from tools/table_rail.py. */
export function Rail({ game, children }: { game: Game; children?: ReactNode }) {
  return (
    <div className="rail" style={{ borderImageSource: `url("${asset(`art/table/${game}-rail.png`)}")` }}>
      <div className="inlay" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      {children}
    </div>
  )
}
