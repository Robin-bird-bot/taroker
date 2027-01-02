import type { ReactNode } from 'react'
import { PERKS, TAROTS, WAROT_ECONOMY, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '../../../data'
import { GEM_WORTHS } from '../../../games/warot/goods'
import { KNOWN_PACKS, KNOWN_PERKS, KNOWN_TAROTS, stepFrom, type Kind, type SettingKey } from '../../../games/warot/settings'
import type { PerkId, TarotId } from '../../../games/warot/state'
import { Card } from '../../cards/Card'
import { plainText } from '../../cards/PixelTarot'
import { suitName } from '../../cards/catalogue'
import { Chips, Pick, Step, useAbout, type Chip } from '../../setup/controls'
import { Gem } from '../auction/gems'
import { art } from '../pieces/art'
import { ItemCard, PackCard, packOf, SpoilCard, TomeCard } from '../pieces/Ware'
import { packSpan } from '../wareText'
import { useMode } from '../../mode'
import { choose, chosen, useChosen } from './chosen'

/* What each window opens. The names, limits and steps are in src/data/warot-economy.json. */

/** Where everyone brings a deck, that says which cards there are, and these parts of the game are always on. */
const useDecks = () => useMode('warot') === 'decks'

/** What is in brackets there, or after a colon, is for whoever reads the file. */
export const labelOf = (key: SettingKey) => WAROT_ECONOMY.settings.find((setting) => setting.key === key)!.name.replace(/ ?[(:].*/, '')

/** What some numbers are called instead. */
const SAID: Partial<Record<SettingKey, (value: number) => string>> = {
  ptime: (value) => (value ? `${value} s` : 'Off'),
  spl: (value) => (value ? `${value}` : 'Auto'),
  every: (value) => (value === 0 ? 'Everyone once' : value === 1 ? 'Each round' : `${value} rounds`),
}
function Number({ of }: { of: SettingKey }) {
  const value = useChosen()[of]
  const onStep = (by: 1 | -1) => {
    const next = stepFrom(of, chosen()[of], by)
    return next !== chosen()[of] && choose({ [of]: next })
  }
  return <Step label={labelOf(of)} shown={SAID[of]?.(value) ?? value} onStep={onStep} />
}
/** Off or on, or one of two things. */
const Switch = ({ of, names: [off, on] = ['Off', 'On'] }: { of: SettingKey; names?: [string, string] }) => (
  <Pick label={labelOf(of)} choices={[[0, off], [1, on]]} chosen={useChosen()[of]} onPick={(value) => choose({ [of]: value })} />
)
/** A page with a line at its foot that says what the thing pointed at does. */
function Listing({ children }: { children: (about: ReturnType<typeof useAbout>[1]) => ReactNode }) {
  const [line, about] = useAbout()
  return (
    <>
      <div className="setup-page tight">{children(about)}</div>
      {line}
    </>
  )
}
interface KindProps {
  kind: Kind
  title: string
  look: string
  chips: Chip<string>[]
  about: ReturnType<typeof useAbout>[1]
}
/** Everything of one kind, or of a part of it. */
function Things({ kind, title, look, chips, about }: KindProps) {
  const { off } = useChosen()
  return <Chips title={title} className={look} chips={chips} off={off[kind]} onOff={(ids) => choose({ off: { ...chosen().off, [kind]: ids } })} about={about} />
}

const IN_A_DECK: readonly SettingKey[] = ['deck', 'joke']
export function RulesPage() {
  const isDecks = useDecks()
  return (
    <div className="setup-page">
      {(['deck', 'joke', 'hand', 'mana', 'pick', 'lose', 'ptime'] as const).filter((key) => !isDecks || !IN_A_DECK.includes(key)).map((key) => (
        <Number key={key} of={key} />
      ))}
    </div>
  )
}

const TAROT_CHIPS = TAROTS.warot.filter(({ id }) => KNOWN_TAROTS.includes(id as TarotId)).map((tarot): Chip<string> => ({
  id: tarot.id, name: tarot.name, text: plainText(tarot.full), picture: <Card item={{ kind: 'tarot', id: tarot.id, tarot }} game="warot" showText={false} decorative />,
}))
export function TarotsPage() {
  const isDecks = useDecks()
  const isOn = useChosen().tar > 0 || isDecks
  return (
    <Listing>
      {(about) => (
        <>
          {!isDecks && <Switch of="tar" />}
          {isOn && (
            <>
              <Switch of="first" />
              <Number of="most" />
              {!isDecks && <Things kind="tarots" title="Tarots in the game" look="setup-cards" chips={TAROT_CHIPS} about={about} />}
            </>
          )}
        </>
      )}
    </Listing>
  )
}

const SUITS = ['swords', 'cups', 'wands', 'pentagrams'] as const
const PERK_CHIPS = SUITS.map((suit) => ({
  suit,
  chips: PERKS.filter((perk) => perk.suit === suit && KNOWN_PERKS.includes(perk.id as PerkId)).map((perk): Chip<string> => ({
    id: perk.id, name: perk.name, text: plainText(perk.full),
    picture: (
      <>
        <img className="px" src={art(`slot-${suit}`)} alt="" draggable={false} />
        <span>{perk.name}</span>
      </>
    ),
  })),
}))
export function PerksPage() {
  const { perk } = useChosen()
  return (
    <Listing>
      {(about) => (
        <>
          <Switch of="perk" />
          {perk > 0 && PERK_CHIPS.map(({ suit, chips }) => <Things key={suit} kind="perks" title={suitName(suit)} look="setup-perks" chips={chips} about={about} />)}
        </>
      )}
    </Listing>
  )
}

const SPELL_CHIPS = WAROT_SPELLS.map(({ id, name, text }): Chip<string> => ({ id, name, text, picture: <TomeCard spell={id} /> }))
export function SpellsPage() {
  const isDecks = useDecks()
  const isOn = useChosen().spell > 0 || isDecks
  return (
    <Listing>
      {(about) => (
        <>
          {!isDecks && <Switch of="spell" />}
          {isOn && (
            <>
              <Number of="slots" />
              <Number of="sblank" />
              {!isDecks && <Things kind="spells" title="Spells in the game" look="setup-cards wares" chips={SPELL_CHIPS} about={about} />}
            </>
          )}
        </>
      )}
    </Listing>
  )
}

const SPOIL_CHIPS = WAROT_SPOILS.map(({ id, name, text }): Chip<string> => ({ id, name, text, picture: <SpoilCard spoil={id} /> }))
const PACK_CHIPS = KNOWN_PACKS.map((pack): Chip<string> => ({ id: pack.id, name: pack.name, text: packSpan(pack), picture: <PackCard {...packOf(pack)} /> }))
export function AuctionPage() {
  const { auc, spo } = useChosen()
  return (
    <Listing>
      {(about) => (
        <>
          <Switch of="auc" />
          {auc > 0 && (
            <>
              <Switch of="place" names={['Table', 'War Tent']} />
              <Number of="every" />
              <Number of="lots" />
              <Switch of="min" />
              <Number of="turn" />
              <Number of="fake" />
              <div className="setup-gems">
                {GEM_WORTHS.map((gem) => (
                  <span key={gem}>
                    <Gem gem={gem} />
                    {gem}
                  </span>
                ))}
              </div>
              <Number of="g0" />
              <Number of="gw" />
              <Number of="gl" />
              <Switch of="spo" />
              {spo > 0 && (
                <>
                  <Number of="spl" />
                  <Things kind="spoils" title="Spoils in the game" look="setup-cards wares" chips={SPOIL_CHIPS} about={about} />
                </>
              )}
              <Things kind="packs" title="Packs in the game" look="setup-cards wares" chips={PACK_CHIPS} about={about} />
            </>
          )}
        </>
      )}
    </Listing>
  )
}

/** An orb is a plan with a choice. */
const ITEM_CHIPS = ([['Plans', ['plan', 'orb']], ['Banners', ['banner']], ['Battlefields', ['battlefield']]] as const).map(([title, kinds]) => ({
  title: `${title} in the game`,
  chips: WAROT_WAR_ITEMS.filter(({ kind }) => (kinds as readonly string[]).includes(kind)).map(({ id, name, text }): Chip<string> => ({ id, name, text, picture: <ItemCard item={id} /> })),
}))
export function WarItemsPage() {
  const isDecks = useDecks()
  const isOn = useChosen().field > 0 || isDecks
  return (
    <Listing>
      {(about) => (
        <>
          {!isDecks && <Switch of="field" />}
          {isOn && (
            <>
              <Number of="wstart" />
              <Number of="wper" />
              {!isDecks && ITEM_CHIPS.map(({ title, chips }) => <Things key={title} kind="warItems" title={title} look="setup-cards wares" chips={chips} about={about} />)}
            </>
          )}
        </>
      )}
    </Listing>
  )
}
