import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { level } from '../feel/run'
import { shopSound } from '../feel/shopSounds'
import { sound } from '../feel/sound'

/** What whoever sells says. A new object is said anew. */
export interface Words {
  /** What it is about, such as the name of a pack. */
  name?: string
  text: string
}

/** The speech bubble. It is typed out letter by letter, and as large as it will be from the beginning. */
export function Says({ words, isMachine, onTalk, children }: { words: Words; isMachine: boolean; onTalk: (ms: number) => void; children?: ReactNode }) {
  const { name = '', text } = words
  // Some words in the lines are leaning: <i>Yawn</i>.
  const parts = [{ text: name, as: 'name' }, ...text.split(/<\/?i>/).map((part, i) => ({ text: part, as: i % 2 ? 'leaning' : '' }))].filter((part) => part.text)
  const letters = parts.flatMap((part) => [...part.text])
  const [typed, setTyped] = useState<{ words: Words; count: number }>({ words, count: 0 })
  const count = typed.words === words ? typed.count : 0
  const begin = useEffectEvent(() => {
    const each = isMachine ? 31 : 24
    if (!level() || letters.length === 0) return setTyped({ words, count: letters.length })
    onTalk(letters.length * each + 150)
    let at = 0
    const timer = setInterval(() => {
      at++
      setTyped({ words, count: at })
      if (isMachine) shopSound.oracleSays(letters[at - 1], at, letters.length)
      else if (at % 4 === 1) sound.tick(3 + (at % 5))
      if (at >= letters.length) clearInterval(timer)
    }, each)
    return () => clearInterval(timer)
  })
  useEffect(() => begin(), [words])
  if (letters.length === 0) return null
  let before = 0
  return (
    <div className="shop-says">
      <p className="sr-only" role="status">
        {parts.map((part) => part.text).join(' ')}
      </p>
      <p aria-hidden="true">
        {parts.map(({ text: part, as }, i) => {
          const shown = Math.max(0, count - before)
          before += [...part].length
          const all = (
            <>
              {[...part].slice(0, shown).join('')}
              <span className="unsaid">{[...part].slice(shown).join('')}</span>
            </>
          )
          return as === 'name' ? <b key={i}>{all}</b> : as ? <i key={i}>{all}</i> : <span key={i}>{all}</span>
        })}
      </p>
      {children}
    </div>
  )
}
