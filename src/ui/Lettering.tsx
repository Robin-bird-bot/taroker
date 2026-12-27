import type { CSSProperties } from 'react'
import { LETTERING_ROWS, LETTERING_WIDTHS } from '../data'
import { asset } from './assets'

/** The space between two words, in lettering pixels. The same gap tools/lettering.py leaves. */
const WORD_GAP = 6

interface Props {
  /** Lettering files to join, such as ["playing/7", "playing/cups"] for "7 of Cups". */
  parts: string[]
  /** The same words as plain text, for screen readers. */
  label: string
  as?: 'h1' | 'h2' | 'p' | 'span'
  className?: string
}

/** Most Wave lettering. Takes the text colour around it. Height comes from `--h`; long words shrink to fit. */
export function Lettering({ parts, label, as: Tag = 'span', className = '' }: Props) {
  const total = parts.reduce((sum, part) => sum + LETTERING_WIDTHS[part], WORD_GAP * (parts.length - 1))
  return (
    <Tag className={`lettering ${className}`}>
      <span className="sr-only">{label}</span>
      <span
        className="lettering-line"
        aria-hidden="true"
        style={{ '--total': total, '--rows': LETTERING_ROWS, '--gap': WORD_GAP } as CSSProperties}
      >
        {parts.map((part) => {
          const image = `url("${asset(`art/lettering/${part}.svg`)}")`
          return <i key={part} style={{ '--w': LETTERING_WIDTHS[part], maskImage: image } as CSSProperties} />
        })}
      </span>
    </Tag>
  )
}
