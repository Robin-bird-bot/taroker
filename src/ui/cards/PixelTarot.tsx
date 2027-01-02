import type { CSSProperties } from 'react'
import { LETTERING_WIDTHS } from '../../data'
import { asset } from '../assets'
import type { TarotFaceProps } from './looks'
import { GOLDEN, goldColor, useGold } from '../profile/gold'
import { PerkSlot } from './PerkSlot'
import { useLook } from './worn'
import '../feel/themed.css'
import './pixel-tarot.css'

/** Alagard has no true minus sign or curly apostrophe. Numbers also stay on the same line as the word before. */
export const plainText = (text: string) =>
  text
    .replace(/\u2212/g, '-')
    .replace(/\u2019/g, "'")
    .replace(/ (?=[+\-\d])/g, '\u00a0')

type Colors = Pick<TarotFaceProps['tarot']['colors'], 'panel' | 'line' | 'ink'>
const inGold = ({ panel, line, ink }: Colors): Colors => ({ panel: goldColor(panel), line: goldColor(line), ink: goldColor(ink) })

/** The tarot card from design/card-lab.html: a 100 x 165 grid where 1cqw is one card pixel. */
export function PixelTarot({ tarot, game, showText, owner }: TarotFaceProps) {
  const isGolden = useLook(game, tarot.id, owner) === GOLDEN
  const art = useGold(asset(tarot.art), isGolden)
  const { panel, line, ink } = isGolden ? inGold(tarot.colors) : tarot.colors
  if (tarot.themed) return <ThemedTarot tarot={tarot} showText={showText} art={art} colors={{ panel, line, ink }} />
  const title = `${game}/${tarot.id}`
  const width = LETTERING_WIDTHS[title]
  const mask = `url("${asset(`art/lettering/${title}.svg`)}")`
  const style = {
    '--panel': panel,
    '--line': line,
    '--ink': ink,
    '--tw': width,
    '--k': Math.min(0.42, 94 / width), // long names shrink to fit
  } as CSSProperties

  return (
    <div className={`pixel-tarot ${game}`} style={style}>
      <div className="pt-face">
        <img className="pt-art" src={art} alt="" draggable={false} />
        {showText && <div className="pt-band">{plainText(tarot.short)}</div>}
        {tarot.perkSlots.length > 0 && (
          <div className="pt-slots">
            {tarot.perkSlots.map((slot, i) => (
              <PerkSlot key={i} slot={slot} line={line} />
            ))}
          </div>
        )}
        <div className="pt-rule" />
        <div className="pt-name" style={{ maskImage: mask }} />
      </div>
    </div>
  )
}

/** Where something shines on the Celestial cards, in card pixels. */
const GLARES: Record<string, [number, number][]> = {
  'celestial-justice': [[46, 58]],
  'celestial-magician': [[39, 49]],
  'celestial-hermit': [[22, 100], [47, 68]],
  'celestial-moon': [[50, 50]],
  'celestial-star': [[50, 59]],
  'celestial-empress': [[34, 41]],
  'celestial-judgement': [[49, 38]],
  'celestial-fool': [[44, 48]],
}
const GLARE = { width: 132, height: 76 }
/** How large the letters of a name are, in hundredths of the card's width. A long one is smaller, so that it stays inside the edge. */
const nameSize = (name: string) => Math.min(11, 164 / name.length)
const themedPicture = (name: string) => asset(`art/themed/${name}.png`)

/** One of the 40 themed Tarots. Its picture fills the card, with a moving layer over it, and its name is written on it. */
function ThemedTarot({ tarot, showText, art, colors: { panel, line, ink } }: Omit<TarotFaceProps, 'game'> & { art: string; colors: Colors }) {
  const { theme, burden, stacks } = tarot.themed!
  return (
    <div className="pixel-tarot themed" style={{ '--panel': panel, '--line': line, '--ink': ink } as CSSProperties}>
      <div className="pt-face">
        <img className="pt-whole" src={art} alt="" draggable={false} />
        {(GLARES[tarot.id] ?? []).map(([x, y]) => (
          <i key={x} className="themed-glare" style={{ left: `${x - GLARE.width / 2 + 0.5}cqw`, top: `${y - GLARE.height / 2 + 0.5}cqw`, backgroundImage: `url("${themedPicture('move-glare')}")` }} />
        ))}
        <i className={`themed-move ${theme}`} style={{ backgroundImage: `url("${themedPicture(`move-${theme}`)}")` }} />
        {showText && (
          <div className="pt-band">
            {plainText(tarot.short)}
            <em>
              {burden} x{stacks}
            </em>
          </div>
        )}
        <div className="pt-written" style={{ '--name': `${nameSize(tarot.name).toFixed(2)}cqw` } as CSSProperties}>{tarot.name}</div>
      </div>
    </div>
  )
}
