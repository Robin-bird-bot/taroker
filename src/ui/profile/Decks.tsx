import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { Game } from '../../data'
import { PARTS, type CardKey, type Kind } from '../../profile/cards'
import { cardsIn, emptied, filled, isReady, LONGEST_NAME, MOST_DECKS, problemIn, REGULAR_EACH, sizeOf, startDeck, strengthOf, themedIn, whyNot, withCard, type Deck, type DeckBox, type Has } from '../../profile/decks'
import { decksOf } from '../../profile/brings'
import { copiesOf } from '../../profile/profile'
import { Night, PageBox, TINTS } from '../door/Night'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { cardName, CardPicture, cardText, FILTERS, limitText, PART_NAMES, perkIsFor, problemText, refusalText, SORTED, STRENGTH_TEXT, suitOf } from './deckCards'
import { GOLDEN } from './gold'
import { sendNow, tellServer, tellSoon, useProfile } from './store'
import { Star } from '../table/Star'
import './decks.css'

/*
 * The deck editor: as many decks as you like for each game. Above is what is in the deck, below what you own, and between them
 * the card you have chosen. The overview shows all parts at once.
 */

type Tab = Kind | 'all'
/** What is open when you come back: for each game its own. */
const tabs: Record<Game, Tab> = { taroker: 'all', warot: 'all' }

interface Table {
  game: Game
  deck: Deck
  has: Has
  /** Whether a golden picture of it has been won, and whether it is switched on. */
  golden: (key: CardKey) => 'on' | 'off' | null
}

export function Decks({ game, onBack }: { game: Game; onBack: () => void }) {
  const profile = useProfile()
  const box = decksOf(profile, game)
  const deck = box.decks[box.at] ?? box.decks[0]
  const has: Has = (key) => copiesOf(profile, key)
  const golden = (key: CardKey) => (profile.looks.worn[key] === GOLDEN ? 'on' : profile.looks.own.includes(`${GOLDEN}:${key}`) ? 'off' : null)
  const table: Table = { game, deck, has, golden }
  const [tab, setTab] = useState(tabs[game])
  const [isNaming, setNaming] = useState(false)
  // What was changed last waits a moment before it is sent. Nobody has to wait for that.
  useEffect(() => () => void sendNow(), [])

  const keep = (next: DeckBox) => void tellSoon({ do: 'decks', game, box: next })
  const change = (next: Deck) => keep({ ...box, decks: box.decks.with(box.at, next) })
  const open = (next: Tab) => {
    sound.pick(3)
    setTab((tabs[game] = next))
  }
  return (
    <Night title="Your decks" game={game} onBack={onBack}>
      {() => (
        <PageBox name="Decks" color={TINTS[game]} className="decks" onBack={onBack} right={<span />}>
          <DeckList
            box={box}
            isReadyDeck={(each) => isReady(game, each, has)}
            isNaming={isNaming}
            onNaming={setNaming}
            onKeep={keep}
            onNew={() => {
              keep({ at: box.decks.length, decks: [...box.decks, startDeck(game, `Deck ${box.decks.length + 1}`)] })
              setNaming(true)
            }}
          />
          <nav className="deck-tabs" role="tablist" aria-label="Parts of the deck">
            <button role="tab" aria-selected={tab === 'all'} onClick={() => open('all')}>
              Overview
            </button>
            {PARTS[game].map((kind) => (
              <button key={kind} role="tab" aria-selected={tab === kind} className={problemIn(game, deck, kind, has) ? 'bad' : ''} onClick={() => open(kind)}>
                {PART_NAMES[kind][0]}
                <em>{sizeOf(deck, kind)}</em>
              </button>
            ))}
          </nav>
          {tab === 'all' ? <Overview key={`${box.at}`} table={table} onOpen={open} /> : <Part key={`${tab} ${box.at}`} kind={tab} table={table} onChange={change} />}
        </PageBox>
      )}
    </Night>
  )
}

// ---------- All decks ----------

interface DeckListProps {
  box: DeckBox
  isReadyDeck: (deck: Deck) => boolean
  isNaming: boolean
  onNaming: (isNaming: boolean) => void
  onKeep: (box: DeckBox) => void
  onNew: () => void
}
function DeckList({ box, isReadyDeck, isNaming, onNaming, onKeep, onNew }: DeckListProps) {
  const { at, decks } = box
  /** Delete asks once more, until something else is done. */
  const [isSure, setSure] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => void list.current?.querySelector('[aria-pressed="true"], input')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), [at, decks.length, isNaming])
  const isFull = decks.length >= MOST_DECKS
  const copy = () => {
    const { name, cards } = decks[at]
    sound.riffle(0)
    onKeep({ at: decks.length, decks: [...decks, { name: `${name} Copy`.slice(0, LONGEST_NAME).trim(), cards }] })
  }
  const remove = () => {
    if (!isSure) {
      sound.pick(2)
      return setSure(true)
    }
    sound.drop()
    onKeep({ at: Math.max(0, at - 1), decks: decks.filter((_, i) => i !== at) })
    setSure(false)
  }
  return (
    <div className="deck-list" onClickCapture={({ target }) => isSure && !(target as Element).closest('.deck-sure') && setSure(false)}>
      <div ref={list} className="deck-names">
        {decks.map((deck, i) =>
          i === at && isNaming ? (
            <NameBox key={i} name={deck.name} onDone={(name) => (onNaming(false), name !== null && onKeep({ at, decks: decks.with(at, { ...deck, name: name || `Deck ${at + 1}` }) }))} />
          ) : (
            <button key={i} aria-pressed={i === at} onClick={() => (sound.pick(3), onNaming(false), onKeep({ at: i, decks }))}>
              {deck.name || `Deck ${i + 1}`}
              {!isReadyDeck(deck) && <em aria-label="Not ready">!</em>}
            </button>
          ),
        )}
        {!isFull && (
          <button className="deck-new" onClick={() => (sound.riffle(0), onNew())}>
            + New
          </button>
        )}
      </div>
      <div className="deck-does">
        <button onClick={() => (sound.pick(3), onNaming(true))}>Rename</button>
        <button onClick={copy} disabled={isFull}>
          Copy
        </button>
        <button onClick={remove} disabled={decks.length < 2} className={isSure ? 'deck-sure' : ''}>
          {isSure ? 'Really?' : 'Delete'}
        </button>
      </div>
    </div>
  )
}
/** `onDone` gets the name, or null if it stays as it was. */
function NameBox({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const [typed, setTyped] = useState(name)
  const isDone = useRef(false)
  const done = (what: string | null) => {
    if (isDone.current) return
    isDone.current = true
    onDone(what)
  }
  const onKey = (event: KeyboardEvent) => {
    // Escape only ends the typing here, and does not leave the page.
    event.nativeEvent.stopPropagation()
    event.stopPropagation()
    if (event.key === 'Enter') done(typed.trim())
    if (event.key === 'Escape') done(null)
  }
  return (
    <input
      autoFocus
      onFocus={({ target }) => target.select()}
      value={typed}
      maxLength={LONGEST_NAME}
      autoComplete="off"
      spellCheck={false}
      aria-label="Name of the deck"
      onChange={({ target }) => setTyped(target.value)}
      onKeyDown={onKey}
      onBlur={() => done(typed.trim())}
    />
  )
}

// ---------- The card that is read ----------

const Name = ({ of: key }: { of: CardKey }) => (
  <b>
    {cardName(key)}
    {key.startsWith('perk:') && <i className={`deck-for ${suitOf(key)}`}>{perkIsFor(key)}</i>}
  </b>
)
function Reading({ table: { game, golden }, of: key, note, children }: { table: Table; of: CardKey; note?: string | null; children?: ReactNode }) {
  return (
    <>
      <div className={`deck-seen of-${key.slice(0, key.indexOf(':'))}`}>
        <CardPicture game={game} of={key} isGolden={golden(key) === 'on'} />
      </div>
      <div className="deck-words">
        <Name of={key} />
        <p>{note ? <em>{note}</em> : cardText(game, key)}</p>
      </div>
      {children}
    </>
  )
}

// ---------- The overview ----------

function Overview({ table, onOpen }: { table: Table; onOpen: (kind: Kind) => void }) {
  const { game, deck, has, golden } = table
  const [read, setRead] = useState<CardKey | null>(null)
  const canPoint = matchMedia('(hover: hover)').matches
  const onPoint = ({ target }: PointerEvent | React.MouseEvent) => {
    const key = (target as Element).closest<HTMLElement>('[data-card]')?.dataset.card
    if (key) setRead(key as CardKey)
  }
  return (
    <>
      <div className="deck-all" onPointerOver={(event) => event.pointerType === 'mouse' && onPoint(event)} onClick={onPoint}>
        {PARTS[game].map((kind) => {
          const problem = problemIn(game, deck, kind, has)
          const cards = cardsIn(deck, kind)
          const copies = new Map(cards)
          return (
            <section key={kind} aria-label={PART_NAMES[kind][0]}>
              <button className="deck-part" onClick={() => onOpen(kind)}>
                <b>{PART_NAMES[kind][0]}</b>
                <span>{sizeOf(deck, kind)}</span>
                <em className={problem ? 'bad' : ''}>{problem ? problemText(kind, problem) : 'Ready'}</em>
                <i>Edit</i>
              </button>
              <div className={`deck-few of-${kind}`}>
                {SORTED[kind].filter((key) => copies.has(key)).map((key) => (
                  <span key={key} className="deck-small" data-card={key} role="img" aria-label={`${cardName(key)}${copies.get(key)! > 1 ? `, ${copies.get(key)}` : ''}`}>
                    <CardPicture game={game} of={key} isGolden={golden(key) === 'on'} />
                    {kind === 'perk' && <span className="deck-called">{cardName(key)}</span>}
                    {copies.get(key)! > 1 && <em>x{copies.get(key)}</em>}
                  </span>
                ))}
                {cards.length === 0 && <p className="deck-none">Empty</p>}
              </div>
            </section>
          )
        })}
      </div>
      <div className="deck-read" aria-live="polite">
        {read ? <Reading table={table} of={read} /> : <p className="deck-hint">{canPoint ? 'Point at' : 'Tap'} a card to read it.</p>}
      </div>
    </>
  )
}

// ---------- One part ----------

function Part({ kind, table, onChange }: { kind: Kind; table: Table; onChange: (deck: Deck) => void }) {
  const { game, deck, has, golden } = table
  const [chosen, setChosen] = useState<CardKey | null>(null)
  /** What the mouse points at is read as long as nothing is chosen. */
  const [pointed, setPointed] = useState<CardKey | null>(null)
  /** Why the last card could not go in. */
  const [note, setNote] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('All')
  const above = useRef<HTMLDivElement>(null)
  const problem = problemIn(game, deck, kind, has)
  const copies = (key: CardKey) => deck.cards[key] ?? 0
  const read = chosen ?? pointed

  const choose = (key: CardKey) => {
    sound.pick(3)
    setNote(null)
    setChosen(chosen === key ? null : key)
  }
  const add = (key: CardKey) => {
    setChosen(key)
    const refusal = whyNot(game, deck, key, has)
    setNote(refusal && refusalText(game, key, refusal, has(key)))
    if (refusal) return sound.drop()
    sound.land(0.6)
    onChange(withCard(deck, key, 1))
    requestAnimationFrame(() => {
      const card = above.current?.querySelector<HTMLElement>(`[data-card="${key}"]`)
      card?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      if (card && level()) move(card, [{ scale: 0.7 }, { scale: 1.1 }, { scale: 1 }], 170, { easing: 'steps(5)' })
    })
  }
  const take = (key: CardKey) => {
    setChosen(key)
    setNote(null)
    if (copies(key) === 0) return sound.drop()
    sound.flick(0.8)
    onChange(withCard(deck, key, -1))
  }
  const gild = (key: CardKey) => {
    const isOn = golden(key) === 'on'
    sound.pick(4)
    if (!isOn) (sound.coin(), sound.star(3, 5))
    tellServer({ do: 'wear', card: key, look: isOn ? null : GOLDEN })
  }
  const fill = () => {
    sound.riffle(0)
    setNote(null)
    onChange(filled(game, deck, kind, has, Math.random))
  }
  const empty = () => {
    sound.drop()
    setNote(null)
    onChange(emptied(deck, kind))
  }

  const within: Record<string, (key: CardKey) => boolean> = {
    All: (key) => has(key) > 0,
    'Not in Deck': (key) => has(key) > copies(key),
    ...Object.fromEntries(FILTERS[kind].map(({ name, fits }) => [name, fits])),
  }
  const inDeck = SORTED[kind].filter((key) => copies(key) > 0)
  const shown = SORTED[kind].filter(within[filter])
  const card = (key: CardKey, isAbove: boolean) => {
    const isOn = chosen === key
    const owned = has(key)
    const look = golden(key)
    return (
      <div key={key} className={`deck-card of-${kind} ${isOn ? 'on' : ''} ${isAbove || copies(key) > 0 ? '' : 'out'} ${owned > 0 ? '' : 'none'}`} data-card={key}>
        <button className="deck-pick" aria-pressed={isOn} aria-label={`${cardName(key)}, ${copies(key)} in the deck`} onClick={() => choose(key)}>
          <CardPicture game={game} of={key} isGolden={look === 'on'} />
          {kind === 'perk' && <span className="deck-called">{cardName(key)}</span>}
          {look && <i className="deck-star"><Star on /></i>}
        </button>
        {(!isAbove || copies(key) > 1) && <span className="deck-count">{isAbove ? `x${copies(key)}` : `${copies(key)}/${owned}`}</span>}
        {isOn && (
          <button className={`deck-quick ${isAbove ? 'less' : ''}`} aria-label={isAbove ? 'Take one out' : 'Add one'} onClick={() => (isAbove ? take(key) : add(key))}>
            {isAbove ? '-' : '+'}
          </button>
        )}
      </div>
    )
  }
  const onPoint = (event: PointerEvent) => {
    const key = event.pointerType === 'mouse' && (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card
    if (key && !chosen) setPointed(key as CardKey)
  }
  const themed = themedIn(deck)
  return (
    <div className="deck-parts" onPointerOver={onPoint}>
      <section className="deck-above" aria-label="In the deck">
        <h3>
          {deck.name}
          <div className="deck-sums">
            <span>
              <b>{sizeOf(deck, kind)}</b> {limitText(game, kind)}
            </span>
            {kind === 'tarot' && (
              <span>
                <b>{themed}</b> Alternate{themed === 1 ? '' : 's'}, up to {Math.floor((sizeOf(deck, kind) - themed) / REGULAR_EACH)}
              </span>
            )}
            {kind === 'card' && game === 'warot' && (
              <span>
                <b>{strengthOf(deck)}</b> {STRENGTH_TEXT}
              </span>
            )}
            <span className={problem ? 'bad' : 'good'}>{problem ? problemText(kind, problem) : 'Ready'}</span>
          </div>
        </h3>
        <div ref={above} className={`deck-grid of-${kind}`}>
          {inDeck.map((key) => card(key, true))}
          {inDeck.length === 0 && <p className="deck-none">This part of the deck is empty.</p>}
        </div>
      </section>
      <div className="deck-read" aria-live="polite">
        {read ? (
          <Reading table={table} of={read} note={note}>
            <div className="deck-change">
              <button className="less" disabled={copies(read) === 0} aria-label="Take one out" onClick={() => take(read)}>
                -
              </button>
              <span>
                <b>{copies(read)}</b>
                <small>of {has(read)}</small>
              </span>
              <button aria-disabled={whyNot(game, deck, read, has) !== null} aria-label="Add one" onClick={() => add(read)}>
                +
              </button>
            </div>
            {golden(read) && (
              <button className="deck-golden" aria-label="Golden" aria-pressed={golden(read) === 'on'} onClick={() => gild(read)}>
                <Star on={golden(read) === 'on'} />
                <span>Golden</span>
              </button>
            )}
          </Reading>
        ) : (
          <p className="deck-hint">Pick a card to add it or take it out.</p>
        )}
      </div>
      <section className="deck-below" aria-label={`Your ${PART_NAMES[kind][0]}`}>
        <h3>
          <span>Your {PART_NAMES[kind][0]}</span>
          <div className="deck-filters">
            {Object.keys(within).map((name) => (
              <button key={name} aria-pressed={filter === name} onClick={() => (sound.pick(3), setFilter(name))}>
                {name}
              </button>
            ))}
            <button onClick={fill}>Fill</button>
            <button onClick={empty}>Empty</button>
          </div>
        </h3>
        <div className={`deck-grid of-${kind}`} style={{ '--many': shown.length } as CSSProperties}>
          {shown.map((key) => card(key, false))}
          {shown.length === 0 && <p className="deck-none">Nothing here.</p>}
        </div>
      </section>
    </div>
  )
}
