import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { TAROTS } from '../../data'
import { CHARACTERS, COLOR_NAMES, type Person } from '../../engine/people'
import { sound } from '../feel/sound'
import { colorsOf, mainColorOf, nearestColor, PALETTE, placesOf, SCHEME_NAMES, slotsOf } from '../table/looks'
import { paintedPart } from '../table/painted'
import { changePerson, COLORS, useMyPeople } from '../table/people'
import { Portrait, Sitter } from '../table/Portrait'
import type { Screen } from '../table/screen'
import { settings } from '../settings'
import { Choices } from '../taroker/setup/controls'

/** How high the one you are choosing is, in u. */
const TALL = { computer: 22.43, sideways: 17.25, upright: 22.43 }
/** On an upright phone they stay on top while the colours scroll below them. */
const TALL_ON_TOP = 17.25

const PAGES = [['characters', 'Character'], ['schemes', 'Schemes'], ['colors', 'Colors']] as const
type Page = (typeof PAGES)[number][0]
/** The eight that go with a name, without the Reaper's. */
const PLAYERS = COLORS.slice(0, COLOR_NAMES.length)
const PARTS = ['First', 'Second', 'Third', 'Fourth', 'Fifth']

interface Props {
  /** 0 is you, and then the computer players. */
  index: number
  screen: Screen
  /** Above it, such as the field for a name. A phone only has room for it on the first page. */
  children?: ReactNode
}
/** Which character someone is, the colour of their name, and what they wear. */
export function WhoPicker({ index, screen, children }: Props) {
  const person = useMyPeople()[index]
  const { character, wears } = person
  const [page, setPage] = useState<Page>('characters')
  const [chosenSlot, setSlot] = useState(0)
  const slot = Math.min(chosenSlot, slotsOf(character) - 1)
  const box = useRef<HTMLDivElement>(null)
  const change = (what: Partial<Person>) => changePerson(index, what)
  /** Colours of their own. The first one takes the nearest player colour along. */
  const wear = (what: Person['wears'], main?: string) => change({ wears: what, ...(main && { color: nearestColor(main, PLAYERS) }) })
  const flash = (which: number) => flashPart(box.current?.querySelector('.who-now .folk'), character, which)

  useLayoutEffect(() => void (box.current!.closest('.setup-page')!.scrollTop = 0), [page])
  // Which part it is that a colour changes.
  useEffect(() => {
    if (page === 'colors') flash(slot)
  }, [page])

  const isOnTop = screen.shape === 'upright' && page !== 'characters'
  const colors = colorsOf(person)
  return (
    <>
      {(page === 'characters' || screen.shape === 'computer') && children}
      <div ref={box} className={`who-picker ${page}`} style={{ '--c': COLORS[person.color] } as CSSProperties}>
        <div className="who-now">
          <span className="seat-edge">
            <Sitter key={character} person={person} tall={isOnTop ? TALL_ON_TOP : TALL[screen.shape]} u={screen.u} />
          </span>
          <b>{TAROTS.taroker[character].name.replace(/^The /, '')}</b>
          <div className="who-colors" role="group" aria-label="Color">
            {COLOR_NAMES.map((name, i) => (
              <button key={name} style={{ '--k': COLORS[i] } as CSSProperties} aria-label={name} aria-pressed={i === person.color} onClick={() => (sound.pick(3), change({ color: i }))} />
            ))}
          </div>
          <Choices
            label="At the table"
            choices={[[false, 'Player Color'], [true, 'Card Colors']] as const}
            chosen={wears === undefined ? person.inCardColors : null}
            onPick={(inCardColors) => change({ inCardColors, wears: undefined })}
          />
        </div>
        <div className="who-page">
          <div className="setup-choices who-tabs" role="group" aria-label="What to change">
            {PAGES.map(([id, name]) => (
              <button key={id} aria-pressed={id === page} onClick={() => (sound.pick(3), setPage(id))}>
                {name}
              </button>
            ))}
          </div>
          {page === 'characters' && (
            <div className="who-all" role="group" aria-label="Character">
              {Array.from({ length: CHARACTERS }, (_, each) => (
                <button key={each} aria-label={TAROTS.taroker[each].name} aria-pressed={each === character} onClick={() => (sound.pick(3), change({ character: each }))}>
                  <Portrait person={{ character: each, color: person.color, wears }} />
                </button>
              ))}
            </div>
          )}
          {page === 'schemes' && (
            <div className="who-all who-schemes" role="group" aria-label="Schemes">
              {SCHEME_NAMES.map((name, scheme) => (
                <button key={name} aria-pressed={wears === scheme} onClick={() => (sound.magic(), wear(scheme, mainColorOf(scheme)))}>
                  <span>
                    <Portrait person={{ character, color: person.color, wears: scheme }} />
                  </span>
                  <b>{name}</b>
                </button>
              ))}
            </div>
          )}
          {page === 'colors' && (
            <>
              <div className="who-parts" role="group" aria-label="Part">
                {colors.slice(0, slotsOf(character)).map((color, i) => (
                  <button
                    key={i}
                    style={{ '--k': color } as CSSProperties}
                    aria-label={`${PARTS[i]} color`}
                    aria-pressed={i === slot}
                    onClick={() => {
                      sound.pick(2)
                      setSlot(i)
                      flash(i)
                    }}
                  />
                ))}
                <button className="who-reset" disabled={wears === undefined} onClick={() => (sound.coin(), change({ wears: undefined, inCardColors: false }))}>
                  Reset
                </button>
              </div>
              <div className="who-palette" role="group" aria-label="Palette">
                {PALETTE.flatMap(([name, shades], hue) =>
                  shades.map((color, shade) => (
                    <button
                      key={color}
                      style={{ '--k': color } as CSSProperties}
                      aria-label={`${name} ${shade + 1}`}
                      aria-pressed={color === colors[slot]}
                      onClick={() => {
                        sound.pick(4)
                        wear(placesOf(person).with(slot, hue * shades.length + shade), slot === 0 ? color : undefined)
                      }}
                    />
                  )),
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** That part of the portrait turns white, twice. */
function flashPart(folk: Element | null | undefined, character: number, slot: number) {
  const picture = folk && paintedPart(character, slot)
  if (!picture || settings().effects === 'off') return
  folk.parentElement!.querySelector('.flash')?.remove()
  const white = document.createElement('div')
  white.className = 'folk flash'
  white.style.setProperty('--sheet', `url("${picture}")`)
  white.append(...Array.from({ length: 4 }, () => document.createElement('i')))
  folk.after(white)
  // Its parts move together with those below it.
  ;[...white.children].forEach((part, i) => {
    const moves = part.getAnimations()[0]
    if (moves) moves.startTime = folk.children[i].getAnimations()[0]?.startTime ?? null
  })
  white.animate([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 520, easing: 'steps(8)' }).onfinish = () => white.remove()
}
