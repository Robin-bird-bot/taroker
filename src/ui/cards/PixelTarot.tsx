import type { CSSProperties } from 'react'
import { LETTERING_WIDTHS } from '../../data'
import { asset } from '../assets'
import type { TarotFaceProps } from './looks'
import { PerkSlot } from './PerkSlot'
import './pixel-tarot.css'

/** Alagard has no true minus sign or curly apostrophe. Numbers also stay on the same line as the word before. */
export const plainText = (text: string) =>
  text
    .replace(/\u2212/g, '-')
    .replace(/\u2019/g, "'")
    .replace(/ (?=[+\-\d])/g, '\u00a0')

/** The tarot card from design/card-lab.html: a 100 x 165 grid where 1cqw is one card pixel. */
export function PixelTarot({ tarot, game, showText }: TarotFaceProps) {
  const title = `${game}/${tarot.id}`
  const width = LETTERING_WIDTHS[title]
  const mask = `url("${asset(`art/lettering/${title}.svg`)}")`
  const style = {
    '--panel': tarot.colors.panel,
    '--line': tarot.colors.line,
    '--ink': tarot.colors.ink,
    '--tw': width,
    '--k': Math.min(0.42, 94 / width), // long names shrink to fit
  } as CSSProperties

  return (
    <div className={`pixel-tarot ${game}`} style={style}>
      <div className="pt-face">
        <img className="pt-art" src={asset(tarot.art)} alt="" draggable={false} />
        {showText && <div className="pt-band">{plainText(tarot.short)}</div>}
        {tarot.perkSlots.length > 0 && (
          <div className="pt-slots">
            {tarot.perkSlots.map((slot, i) => (
              <PerkSlot key={i} slot={slot} line={tarot.colors.line} />
            ))}
          </div>
        )}
        <div className="pt-rule" />
        <div className="pt-name" style={{ maskImage: mask }} />
      </div>
    </div>
  )
}
