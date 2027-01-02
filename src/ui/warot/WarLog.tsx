import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { isJoker, type PlayingCard } from '../../engine/cards'
import { asItem, cardName } from '../cards/catalogue'
import { Dyed } from '../feel/dyes/Dyed'
import { isRed } from '../feel/blasts'
import { updateSettings, useSettings } from '../settings'
import { screenStyle, type Screen } from '../table/screen'
import { Veil } from '../table/Veil'
import type { ChangeInfo, PerkInfo, TarotInfo } from './info'
import { art, maskOf, rankShape, SUIT_LINES } from './pieces/art'
import { Changes } from './pieces/Changes'
import { Icon } from './pieces/Look'
import { Orb } from './pieces/Mana'
import { TarotCard } from './pieces/TarotCard'
import type { LogFight, LogGroup, LogLine, LogSide } from './logData'
import './war-log.css'

/** Everything that has happened, newest at the bottom, or only the fights. In pictures, or in simple words. */
export function WarLog({ groups, screen, onClose }: { groups: LogGroup[]; screen: Screen; onClose: () => void }) {
  const { logView, simpleLog } = useSettings()
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    list.current!.scrollTop = list.current!.scrollHeight
  }, [logView, simpleLog])

  const shown = groups.flatMap((group) => {
    const items = logView === 'fights' ? group.items.filter(({ kind }) => kind === 'fight') : group.items
    return items.length > 0 || group.round !== null ? [{ ...group, items }] : []
  })
  let place = 0
  return (
    <Veil label="Log" onClose={onClose} className={screen.shape} style={screenStyle(screen)}>
      <div className="box war-log" data-inside>
        <header>
          <h2>Log</h2>
          <div className="log-views" role="group" aria-label="Show">
            {([['all', 'All'], ['fights', 'Fights']] as const).map(([view, label]) => (
              <button key={view} aria-pressed={logView === view} onClick={() => updateSettings({ logView: view })}>
                {label}
              </button>
            ))}
          </div>
          <button aria-pressed={simpleLog} onClick={() => updateSettings({ simpleLog: !simpleLog })}>
            Simple
          </button>
          <button onClick={onClose}>Close</button>
        </header>
        <div ref={list} className="log-list" tabIndex={0}>
          {shown.map((group, i) => {
            const { title, short, whose, round, items } = group
            const look = `log-group ${whose ?? ''} ${items.length > 0 && place++ % 2 ? 'other' : ''}`
            return (
              <div key={i}>
                {round !== null && <h3>Round {round}</h3>}
                {items.length > 0 &&
                  (simpleLog ? (
                    <section className={`${look} simple`}>
                      <b>{short}</b>
                      <div>
                        {items.map((item, n) => (
                          <p key={n}>{item.text}</p>
                        ))}
                      </div>
                    </section>
                  ) : (
                    <section className={look}>
                      <h4>{title}</h4>
                      {items.map((item, n) => (item.kind === 'fight' ? <Fight key={n} fight={item} /> : <Line key={n} line={item} />))}
                    </section>
                  ))}
              </div>
            )
          })}
          {place === 0 && <p className="dim">No fights yet</p>}
        </div>
      </div>
    </Veil>
  )
}

/** Only a card's number and suit, on a scrap of card. */
function Scrap({ card, isGlowing = false, isDownAgain = false }: { card: PlayingCard | null; isGlowing?: boolean; isDownAgain?: boolean }) {
  const name = card ? cardName(asItem(card)) : isDownAgain ? 'Face down again' : 'Hidden card'
  if (!card || isJoker(card)) {
    return (
      <span className={`scrap ${card ? 'joker' : 'hidden'}`} role="img" aria-label={name} title={name}>
        {card ? 'Joker' : '?'}
      </span>
    )
  }
  const shape = (picture: string, high: number, wide = high) => <i className="shape" style={{ '--m': maskOf(picture), width: `${wide.toFixed(2)}em`, height: `${high}em` } as CSSProperties} />
  return (
    <span className={`scrap ${isRed(card) ? 'is-red' : ''} ${isGlowing ? 'glowing' : ''}`} role="img" aria-label={isGlowing ? `${name}, Glowing` : name} title={name}>
      {shape(`rank-${card.rank}`, 1.25, 1.25 * rankShape(card.rank))}
      {shape(`suit-${card.suit}`, 1)}
    </span>
  )
}

const SmallTarot = ({ tarot }: { tarot: TarotInfo }) => (
  <span className="small-tarot">
    <TarotCard tarot={tarot} />
  </span>
)
const SmallPerk = ({ perk }: { perk: PerkInfo }) => (
  <span className="small-perk">
    <img className="px" src={art(`slot-${perk.suit}-on`)} alt="" />
  </span>
)

function Line({ line: { text, tarot, perk, mana, cards, isBig } }: { line: LogLine }) {
  return (
    <div className={`log-line ${isBig ? 'big' : ''}`}>
      {tarot ? <SmallTarot tarot={tarot} /> : perk && <SmallPerk perk={perk} />}
      <span>{text}</span>
      {mana?.map((color, i) => <Orb key={i} color={color} />)}
      {cards && (
        <span className="log-cards">
          {cards.map((card, i) => (
            <Scrap key={i} card={card} />
          ))}
        </span>
      )}
    </div>
  )
}

function Fight({ fight: { title, sides, result, winner, notes } }: { fight: LogFight }) {
  return (
    <div className="log-fight">
      {title && <h5>{title}</h5>}
      <div className="log-sides">
        <Fighter side={sides[0]} isAttacker />
        <div className="log-vs">vs</div>
        <Fighter side={sides[1]} />
      </div>
      <p className="log-result">
        <b className={winner ?? ''}>{result}</b>
        {notes.length > 0 && <span>{notes.join('. ')}.</span>}
      </p>
    </div>
  )
}

function Fighter({ side, isAttacker = false }: { side: LogSide; isAttacker?: boolean }) {
  const { whose, name, dye, card, isDownAgain, isGlowing, attack, defense, start, shield, changes, mana, won, lost } = side
  const isChanged = start !== null && attack !== null && defense !== null && (attack !== start || defense !== start)
  const number = (value: number | null, icon: string, label: string, isBig: boolean): ReactNode =>
    value !== null && (
      <span className={`log-number ${isBig ? 'big' : ''}`}>
        <Icon name={icon} />
        <span className="sr-only">{label}</span> {value}
      </span>
    )
  return (
    <div className={`log-side ${won ? 'won' : ''} ${lost ? 'lost' : ''}`}>
      <div className="log-who">
        <b className={whose}><Dyed by={dye}>{name}</Dyed></b>
        <span>{isAttacker ? 'Attacking' : 'Defending'}</span>
      </div>
      <div className="log-card">
        <Scrap card={card} isGlowing={isGlowing} isDownAgain={isDownAgain} />
        {isDownAgain && <small>Face down again</small>}
        {number(attack, 'i-atk', 'Attack', isAttacker)}
        {number(defense, 'i-def', 'Defense', !isAttacker)}
        {shield !== null && (
          <span className="log-number big">
            <img className="px" src={art('shield')} alt="Shield" /> {shield}
          </span>
        )}
        {isChanged && <small>from {start}</small>}
      </div>
      {(changes.length > 0 || mana.length > 0) && (
        <ul>
          {changes.map((change, i) => (
            <ChangeLine key={i} change={change} />
          ))}
          {mana.length > 0 && (
            <li className="log-mana">
              Mana
              <span>
                {mana.map((color, i) => (
                  <Orb key={i} color={color} />
                ))}
              </span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
const ChangeLine = ({ change }: { change: ChangeInfo }) => (
  <li>
    {change.tarot ? <SmallTarot tarot={change.tarot} /> : change.perk ? <SmallPerk perk={change.perk} /> : <span className="small-perk" />}
    <span className={change.perk ? 'of-suit' : ''} style={change.perk && ({ '--sc': SUIT_LINES[change.perk.suit] } as CSSProperties)}>
      {change.name}
    </span>
    <Changes change={change} />
  </li>
)
