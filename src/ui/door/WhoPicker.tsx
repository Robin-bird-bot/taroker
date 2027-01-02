import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { BOT_CHARACTERS, TAROTS, type Game } from '../../data'
import { CHARACTERS, COLOR_NAMES, type Person } from '../../engine/people'
import { dyeFor, dyeOf, idOf, isChampion, nameOfDye, shadeFrom } from '../feel/dyes/dyes'
import { Banner, Dyed, Swatch, useMotion } from '../feel/dyes/Dyed'
import { dyeClass } from '../feel/dyes/wardrobe'
import { sound } from '../feel/sound'
import { GoldenCards } from '../profile/GoldenCards'
import { tellServer, useProfile } from '../profile/store'
import { useChosenBots } from '../table/bots'
import { colorName, colorsOf, mainColorOf, nearestColor, SCHEME_NAMES, slotsOf, wornBy } from '../table/looks'
import { paintedParts } from '../table/painted'
import { changePerson, COLORS, useMyPeople } from '../table/people'
import { Portrait, Sitter } from '../table/Portrait'
import type { Screen } from '../table/screen'
import { settings } from '../settings'
import { Choices } from '../setup/controls'
import { ColorPicker } from './ColorPicker'
import { NewMark } from './NewMark'

/** How high the one you are choosing is, in u. */
const TALL = { computer: 22.43, sideways: 13.3, upright: 17.25 }

const PAGES = [['characters', 'Character'], ['schemes', 'Schemes'], ['colors', 'Colors'], ['cards', 'Cards']] as const
type Page = (typeof PAGES)[number][0]
const EVERYBODY = Array.from({ length: CHARACTERS }, (_, character) => character)
/** The eight that go with a name, without the Reaper's. */
const PLAYERS = COLORS.slice(0, COLOR_NAMES.length)
const PARTS = ['First', 'Second', 'Third', 'Fourth', 'Fifth']

interface Props {
  /** Whose Tarots come first under Cards. */
  game: Game
  /** 0 is you, and then the computer players. */
  index: number
  screen: Screen
  /** Above it, such as the field for a name. A phone only has room for it on the first page. */
  children?: ReactNode
}
/** Which character someone is, the colour of their name, and what they wear. */
export function WhoPicker({ game, index, screen, children }: Props) {
  const chosen = useMyPeople()[index]
  const { character, wears } = chosen
  const bot = useChosenBots('taroker', index).at(-1)
  /** You can be anybody. A computer player is one of those of its difficulty. */
  const all = index === 0 ? EVERYBODY : BOT_CHARACTERS[bot!.level]
  /** A colour that is being tried on the wheel. */
  const [tried, setTried] = useState<string | null>(null)
  const [chosenPage, setPage] = useState<Page>('characters')
  const page = chosenPage === 'cards' && index !== 0 ? 'characters' : chosenPage
  const [chosenSlot, setSlot] = useState(0)
  const slot = Math.min(chosenSlot, slotsOf(character) - 1)
  const box = useRef<HTMLDivElement>(null)
  const change = (what: Partial<Person>) => changePerson(index, what)
  /** Colours of their own. The first one takes the nearest player colour along. */
  const wear = (what: Person['wears'], main?: string) => change({ wears: what, ...(main && { color: nearestColor(main, PLAYERS) }) })
  /** The Champion goes along with the player's colour. Every other one is taken off for it. */
  const pickColor = (color: number) => {
    sound.pick(3)
    change({ color })
    if (dye && !isChampion(dye)) tellServer({ do: 'color', color: null })
  }
  /** What moves on this part of them. */
  const dyeIn = (which: number) => {
    const worn = typeof wears === 'object' ? wears[which] : undefined
    return typeof worn === 'string' ? shadeFrom(worn, chosen.color).dye : undefined
  }
  const flash = (which: number) => flashPart(box.current?.querySelector('.who-now .folk'), character, which)

  useLayoutEffect(() => void (box.current!.querySelector('.who-scroll')!.scrollTop = 0), [page])
  // Which part it is that a colour changes.
  useEffect(() => {
    if (page === 'colors') flash(slot)
  }, [page])

  const profile = useProfile()
  const moves = useMotion()
  /** The special colours that are theirs. Computer players have none. */
  const owned = index === 0 ? profile.colors.map((id) => dyeFor(id, chosen.color)) : []
  const dye = dyeOf(chosen)
  const putOn = (color: string | null) => {
    sound.pick(3)
    tellServer({ do: 'color', color })
  }
  const person = tried ? { ...chosen, wears: wornBy(chosen).with(slot, tried) } : chosen
  const colors = colorsOf(person)
  return (
    <>
      {(page === 'characters' || screen.shape === 'computer') && children}
      <div ref={box} className={`who-picker ${page}`} style={{ '--c': COLORS[person.color] } as CSSProperties}>
        <div className="who-now">
          <span className="seat-edge">
            <Sitter key={character} person={person} tall={TALL[screen.shape]} u={screen.u} around />
          </span>
          <b><Dyed by={dye}>{TAROTS.taroker[character].name.replace(/^The /, '')}</Dyed></b>
          <div className="who-colors" role="group" aria-label="Color">
            {COLOR_NAMES.map((name, i) => (
              <button key={name} style={{ '--k': COLORS[i] } as CSSProperties} aria-label={name} aria-pressed={i === person.color && (!dye || isChampion(dye))} onClick={() => pickColor(i)} />
            ))}
            {owned.map((each) => (
              <button key={idOf(each)} className="moving" aria-label={nameOfDye(each)} title={nameOfDye(each)} aria-pressed={each === dye} onClick={() => putOn(each === dye ? null : idOf(each))}>
                <Swatch dye={each} />
              </button>
            ))}
          </div>
          <Choices
            label="At the table"
            choices={[[false, 'Player Color'], [true, 'Card Colors']] as const}
            chosen={wears === undefined ? person.inCardColors : null}
            onPick={(inCardColors) => change({ inCardColors, wears: undefined })}
          />
          <span className="who-pictures">
            <span className={`who-frame ${dye && moves ? `framed ${dyeClass(dye)}` : ''}`}>
              <Portrait person={person} />
            </span>
            {dye && <Banner person={chosen} />}
          </span>
        </div>
        <div className="who-page">
          <div className="setup-choices who-tabs" role="group" aria-label="What to change">
            {PAGES.filter(([id]) => id !== 'cards' || index === 0).map(([id, name]) => (
              <button key={id} aria-pressed={id === page} onClick={() => (sound.pick(3), setPage(id))}>
                {name}
                {id === 'cards' && profile.looks.fresh.length > 0 && <NewMark />}
              </button>
            ))}
          </div>
          {page === 'cards' && <GoldenCards game={game} />}
          {page === 'characters' && (
            <div className="who-all who-scroll" role="group" aria-label="Character">
              {all.map((each) => (
                <button key={each} aria-label={TAROTS.taroker[each].name} aria-pressed={each === character} onClick={() => (sound.pick(3), change({ character: each }))}>
                  <Portrait person={{ character: each, color: person.color, wears }} />
                </button>
              ))}
            </div>
          )}
          {page === 'schemes' && (
            <div className="who-all who-schemes who-scroll" role="group" aria-label="Schemes">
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
                    className={dyeIn(i) ? 'moving' : ''}
                    style={{ '--k': color } as CSSProperties}
                    aria-label={`${PARTS[i]} color, ${colorName(color).name}`}
                    aria-pressed={i === slot}
                    onClick={() => {
                      sound.pick(2)
                      setSlot(i)
                      flash(i)
                    }}
                  >
                    {dyeIn(i) && <Swatch dye={dyeIn(i)!} shade={color} />}
                  </button>
                ))}
                <button className="who-reset" disabled={wears === undefined} onClick={() => (sound.coin(), change({ wears: undefined, inCardColors: false }))}>
                  Reset
                </button>
              </div>
              <ColorPicker
                key={slot}
                color={colors[slot]}
                dye={tried ? undefined : dyeIn(slot)}
                owned={owned}
                onTry={setTried}
                onTake={(color, place) => {
                  setTried(null)
                  wear(wornBy(chosen).with(slot, place ?? color), slot === 0 && !color.endsWith('~champion') ? color.slice(0, 7) : undefined)
                }}
              />
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** That part of the portrait turns white, twice. */
function flashPart(folk: Element | null | undefined, character: number, slot: number) {
  const picture = folk && paintedParts(character, [slot])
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
