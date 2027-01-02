import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { TAROTS, WAROT_ECONOMY, WAROT_SPELLS, WAROT_WAR_ITEMS } from '../../../data'
import { isReady, NORMAL, SETTING_KEYS, type Kind, type SettingKey, type WarotSettings } from '../../../games/warot/settings'
import { Card } from '../../cards/Card'
import { BackButton, Night, PageBox } from '../../door/Night'
import { sound } from '../../feel/sound'
import { useMode } from '../../mode'
import { go, goBack, type Route, type WarotPage } from '../../router'
import { Windows } from '../../setup/Windows'
import type { SetupRoom } from '../../taroker/setup/Setup'
import { GEM_WORTHS } from '../../../games/warot/goods'
import { Gem } from '../auction/gems'
import { art } from '../pieces/art'
import { TomeCard } from '../pieces/Ware'
import { choose, chosen } from './chosen'
import { AuctionPage, PerksPage, RulesPage, SpellsPage, TarotsPage, WarItemsPage } from './pages'

/*
 * What is chosen before a game of Warot: a window for each part of the game over the red sky, and the page each of them
 * opens. Everything counts for every player.
 */

interface Page {
  name: string
  color: string
  /** Until this part of the game is there, so is no window for it. */
  needs?: SettingKey
  /** What can be left out of the game here, one by one. */
  kinds: Kind[]
  pictures: () => ReactNode[]
  contents: () => ReactNode
}
const turned = (by: number): CSSProperties => ({ rotate: `${by}deg` })
const picture = (name: string) => (
  <span key={name} className="setup-thing">
    <img className="px" src={art(name)} alt="" draggable={false} />
  </span>
)
const FEW_CARDS = [['swords', 'K'], ['cups', 'A'], ['pentagrams', '7']] as const
const FEW_TAROTS = [7, 4, 13, 16, 18].map((number) => TAROTS.warot.find((tarot) => tarot.number === number)!)
const FEW_SPELLS = ['summon', 'firebolt', 'icebolt', 'polymorph'].filter((id) => WAROT_SPELLS.some((spell) => spell.id === id))
const FEW_ITEMS = ['battle', 'necrosis', 'scavenge'].filter((id) => WAROT_WAR_ITEMS.some((item) => item.id === id))
const SUITS = ['swords', 'cups', 'wands', 'pentagrams']

export const PAGES: Record<WarotPage, Page> = {
  rules: {
    name: 'Game Rules', color: '#f2b632', kinds: [], contents: () => <RulesPage />,
    pictures: () => FEW_CARDS.map(([suit, rank], i) => (
      <span key={rank} className="setup-card" style={turned((i - 1) * 9)}>
        <Card item={{ kind: 'playing', id: `${suit}-${rank}`, card: { suit, rank } }} game="warot" decorative />
      </span>
    )),
  },
  tarots: {
    name: 'Tarots', color: '#d9554a', kinds: ['tarots'], contents: () => <TarotsPage />,
    pictures: () => FEW_TAROTS.map((tarot, i) => (
      <span key={tarot.id} className="setup-card" style={turned((i - 2) * 3)}>
        <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game="warot" showText={false} decorative />
      </span>
    )),
  },
  perks: { name: 'Perks', color: '#8f7bff', kinds: ['perks'], contents: () => <PerksPage />, pictures: () => SUITS.map((suit) => picture(`slot-${suit}`)) },
  spells: {
    name: 'Spells', color: '#57b25a', needs: 'spell', kinds: ['spells'], contents: () => <SpellsPage />,
    pictures: () => FEW_SPELLS.map((spell, i) => (
      <span key={spell} className="setup-card" style={turned((i - 1.5) * 4)}>
        <TomeCard spell={spell} />
      </span>
    )),
  },
  auction: { name: 'Auction', color: '#e2642e', needs: 'auc', kinds: ['spoils', 'packs'], contents: () => <AuctionPage />, pictures: () => GEM_WORTHS.map((gem) => <span key={gem} className="setup-thing"><Gem gem={gem} /></span>) },
  fields: {
    name: 'War Items', color: '#6f8fe8', needs: 'field', kinds: ['warItems'], contents: () => <WarItemsPage />,
    pictures: () => FEW_ITEMS.map((item) => <span key={item} className="setup-thing"><img className="px" src={art(`items/signs/${item}`)} alt="" draggable={false} /></span>),
  },
}
/** The windows there are by now. */
export const SHOWN = (Object.keys(PAGES) as WarotPage[]).filter((id) => !PAGES[id].needs || isReady(PAGES[id].needs))

/** Where everyone brings a deck, its cards are chosen in the editor. It takes the place of the perks, which have nothing else to choose. */
const YOUR_DECK = {
  id: 'perks' as const, name: 'Your Deck', color: '#8f7bff',
  pictures: (
    <>
      {PAGES.tarots.pictures().slice(1, 3)}
      <span className="setup-thing"><img className="px" src={art('slot-wands')} alt="" draggable={false} /></span>
      {PAGES.spells.pictures().slice(1, 2)}
      {PAGES.fields.pictures().slice(0, 1)}
    </>
  ),
}
/** Everything on a page as it comes out of the box. */
function standardOf(page: WarotPage): Partial<WarotSettings> {
  const keys = SETTING_KEYS.filter((key) => WAROT_ECONOMY.settings.some((setting) => setting.key === key && setting.tab === page))
  return Object.fromEntries(keys.map((key) => [key, NORMAL[key]]))
}

/** `page`: null for the windows. In a room only the host can change anything. */
export function Setup({ page, room }: { page: WarotPage | null; room?: SetupRoom }) {
  const all: Route = room ? { screen: 'room', id: room.id, page: 'all' } : { screen: 'play', game: 'warot', setup: 'settings' }
  const table: Route = room ? { screen: 'room', id: room.id } : { screen: 'play', game: 'warot', setup: 'all' }
  const isDecks = useMode('warot') === 'decks'
  const open = page && SHOWN.includes(page) && !(isDecks && page === 'perks') ? page : null
  const back = () => goBack(open ? all : table)
  return (
    <Night title={room ? 'Settings of this table' : 'Settings for a new game of Warot'} game="warot" onBack={back} hasRing={false} className={room && !room.isHost ? 'look' : ''}>
      {() =>
        open ? (
          <OpenPage key={open} id={open} onBack={back} />
        ) : (
          <>
            <BackButton onBack={back} />
            <Windows
              windows={SHOWN.map((id) => (isDecks && id === 'perks' ? YOUR_DECK : { id, name: PAGES[id].name, color: PAGES[id].color, pictures: PAGES[id].pictures() }))}
              onOpen={(id) => {
                sound.pick(3)
                if (isDecks && id === 'perks') return go(room ? { screen: 'room', id: room.id, page: 'decks' } : { screen: 'decks', game: 'warot' })
                go(room ? { screen: 'room', id: room.id, page: id } : { screen: 'play', game: 'warot', setup: id })
              }}
            />
          </>
        )
      }
    </Night>
  )
}

function OpenPage({ id, onBack }: { id: WarotPage; onBack: () => void }) {
  const { name, color, kinds, contents } = PAGES[id]
  /** Starting over also scrolls back to the top. */
  const [resets, setResets] = useState(0)
  const reset = () => {
    sound.coin()
    setResets(resets + 1)
    choose({ ...standardOf(id), off: { ...chosen().off, ...Object.fromEntries(kinds.map((kind) => [kind, []])) } })
  }
  return (
    <PageBox
      name={name}
      color={color}
      className={`war-setup ${id}`}
      onBack={onBack}
      right={
        <button className="setup-reset" onClick={reset}>
          Reset
        </button>
      }
    >
      <Fragment key={resets}>{contents()}</Fragment>
    </PageBox>
  )
}
