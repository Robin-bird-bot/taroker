import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { nameOfDye, shadeIn, shadesOf, type Dye } from '../feel/dyes/dyes'
import { Swatch } from '../feel/dyes/Dyed'
import { sound } from '../feel/sound'
import { Choices } from '../setup/controls'
import { colorName, fromHsv, hsvToRgb, SHADES, toHsv, type Hsv } from '../table/looks'

/*
 * One of the five colours of a character: as squares in rows, each with a name, or mixed on a wheel. On top of both is the
 * colour there is now, and its code, which can be typed as well. As in design/feel/color-picker.js. Below the squares are the
 * shades of the special colours somebody owns. Those move.
 */

const PAGES = [['palette', 'Palette'], ['wheel', 'Color Wheel']] as const
type Page = (typeof PAGES)[number][0]
/** Which of the two was open last. */
let lastPage: Page = 'palette'

interface Props {
  color: string
  /** The special colour it is a shade of. */
  dye?: Dye
  /** Those whose shades can be chosen. */
  owned?: readonly Dye[]
  /** While a finger is on the wheel. Only the portrait follows, and nothing is kept yet. */
  onTry: (color: string) => void
  /** `place`: where it is in the palette, if it was taken from there. A shade of a special colour has its name behind it: `#ff9024~fiery`. */
  onTake: (color: string, place?: number) => void
}
export function ColorPicker({ color, dye, owned = [], onTry, onTake }: Props) {
  const [page, setPage] = useState(lastPage)
  const squares = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    lastPage = page
    squares.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [page])
  return (
    <>
      <div className="color-now">
        <i style={{ '--k': color } as CSSProperties}>{dye && <Swatch dye={dye} shade={color} />}</i>
        <ColorName color={color} dye={dye} />
        <Code key={color} color={color} onTake={onTake} />
      </div>
      <Choices label="How to choose" choices={PAGES} chosen={page} onPick={setPage} />
      <div className="who-scroll">
        {page === 'palette' ? (
          <div ref={squares} className="who-palette">
            {SHADES.map(([hue, shades]) => (
              <div key={hue} className="color-row" role="group" aria-label={hue}>
                {shades.map((shade) => (
                  <button
                    key={shade.color}
                    style={{ '--k': shade.color } as CSSProperties}
                    aria-label={shade.name}
                    title={shade.name}
                    aria-pressed={!dye && shade.color === color}
                    onClick={() => {
                      sound.pick(4)
                      onTake(shade.color, shade.place)
                    }}
                  />
                ))}
              </div>
            ))}
            {owned.map((each) => (
              <div key={each} className="color-row moving" role="group" aria-label={nameOfDye(each)}>
                <h4>{nameOfDye(each)}</h4>
                {shadesOf(each).map((shade) => (
                  <button
                    key={shade.name}
                    aria-label={shade.name}
                    title={shade.name}
                    aria-pressed={each === dye && shade.color === color}
                    onClick={() => {
                      sound.pick(4)
                      onTake(shadeIn(shade.color, each))
                    }}
                  >
                    <Swatch dye={each} shade={shade.color} />
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <Wheel color={color} onTry={onTry} onTake={onTake} />
        )}
      </div>
    </>
  )
}

function ColorName({ color, dye }: { color: string; dye?: Dye }) {
  const shade = dye && shadesOf(dye).find((each) => each.color === color)
  const { name, isNear } = shade ? { name: shade.name, isNear: false } : colorName(color)
  return (
    <b>
      {isNear && <small>Near </small>}
      {name}
    </b>
  )
}

/** The code of the colour. It counts as soon as it is whole. */
function Code({ color, onTake }: Pick<Props, 'color' | 'onTake'>) {
  const [typed, setTyped] = useState(color.toUpperCase())
  const withSign = `#${typed.trim().replace(/^#/, '')}`
  return (
    <input
      aria-label="Color code"
      value={typed}
      maxLength={7}
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="characters"
      aria-invalid={!/^#[0-9a-f]{0,6}$/i.test(withSign)}
      onFocus={({ currentTarget }) => currentTarget.select()}
      onBlur={() => setTyped(color.toUpperCase())}
      onChange={({ currentTarget }) => {
        const { value } = currentTarget
        setTyped(value)
        const code = `#${value.trim().replace(/^#/, '')}`.toLowerCase()
        if (!/^#[0-9a-f]{6}$/.test(code) || code === color) return
        sound.pick(4)
        onTake(code)
      }}
    />
  )
}

/** As many points across as the wheel has. They are shown enlarged, as everything else. */
const ACROSS = 72
const TURN = 2 * Math.PI
/** Black has no hue, so the wheel never gets quite that dark by itself. */
const DARKEST = 0.06
const between = (value: number) => Math.max(0, Math.min(1, value))

function Wheel({ color, onTry, onTake }: Props) {
  const [hsv, setHsv] = useState(() => toHsv(color))
  const canvas = useRef<HTMLCanvasElement>(null)
  const isDown = useRef(false)
  const wait = useRef(0)
  const now = fromHsv(hsv)
  // Another colour was chosen elsewhere. Otherwise gray would forget the hue it came from.
  useEffect(() => {
    if (!isDown.current) setHsv((before) => (fromHsv(before) === color ? before : toHsv(color)))
  }, [color])
  useEffect(() => () => clearTimeout(wait.current), [])
  const [hue, strength, brightness] = hsv
  useLayoutEffect(() => {
    const context = canvas.current!.getContext('2d')!
    const points = context.createImageData(ACROSS, ACROSS)
    for (let y = 0, i = 0; y < ACROSS; y++) {
      for (let x = 0; x < ACROSS; x++, i += 4) {
        const [right, down] = [x, y].map((at) => ((at + 0.5) / ACROSS) * 2 - 1)
        const out = Math.hypot(right, down)
        if (out <= 1) points.data.set([...hsvToRgb([(Math.atan2(down, right) / TURN + 1) % 1, Math.min(1, out * 1.03), brightness]), 255], i)
      }
    }
    context.putImageData(points, 0, 0)
  }, [brightness])

  const tries = (next: Hsv) => {
    setHsv(next)
    onTry(fromHsv(next))
  }
  const follow = ({ clientX, clientY }: PointerEvent) => {
    const { left, top, width, height } = canvas.current!.getBoundingClientRect()
    const [right, down] = [((clientX - left) / width) * 2 - 1, ((clientY - top) / height) * 2 - 1]
    tries([(Math.atan2(down, right) / TURN + 1) % 1, Math.min(1, Math.hypot(right, down)), Math.max(DARKEST, brightness)])
  }
  const letGo = () => {
    if (!isDown.current) return
    isDown.current = false
    onTake(now)
  }
  const press = (event: KeyboardEvent) => {
    const [turn, out] = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] }[event.key] ?? []
    if (turn === undefined) return
    event.preventDefault()
    event.stopPropagation()
    const next: Hsv = [(hue + turn + 1) % 1, between(strength + out!), brightness]
    tries(next)
    clearTimeout(wait.current)
    wait.current = window.setTimeout(() => onTake(fromHsv(next)), 500)
  }
  return (
    <div className="wheel-page">
      <div
        className="color-wheel"
        tabIndex={0}
        role="application"
        aria-label="Color wheel. Arrow keys change the color"
        onPointerDown={(event) => {
          event.preventDefault()
          event.currentTarget.focus({ preventScroll: true })
          event.currentTarget.setPointerCapture(event.pointerId)
          isDown.current = true
          sound.pick(2)
          follow(event)
        }}
        onPointerMove={(event) => isDown.current && follow(event)}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onKeyDown={press}
      >
        <canvas ref={canvas} className="px" width={ACROSS} height={ACROSS} />
        <i style={{ left: `${50 + Math.cos(hue * TURN) * strength * 50}%`, top: `${50 + Math.sin(hue * TURN) * strength * 50}%`, '--k': now } as CSSProperties} />
      </div>
      <input
        className="color-light"
        type="range"
        min={0}
        max={100}
        aria-label="Brightness"
        value={Math.round(brightness * 100)}
        style={{ '--hi': fromHsv([hue, strength, 1]) } as CSSProperties}
        onChange={({ currentTarget }) => tries([hue, strength, Number(currentTarget.value) / 100])}
        onPointerUp={() => onTake(now)}
        onKeyUp={() => onTake(now)}
        onBlur={() => onTake(now)}
      />
    </div>
  )
}
