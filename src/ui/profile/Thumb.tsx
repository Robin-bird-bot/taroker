import type { CSSProperties } from 'react'
import { PERKS, RITUALS, TAROTS, THEMED_TAROTS, WAROT_PACKS, WAROT_SPELLS, WAROT_WAR_ITEMS, type Game } from '../../data'
import { HAND, type HandId } from '../../games/taroker/hands'
import { asset } from '../assets'
import { LivePicture } from '../feel/LivePicture'
import { squareArt } from '../taroker/layouts/Rituals'
import { fieldFilm } from '../warot/fields/films'
import { art } from '../warot/pieces/art'
import { packPictures, packOf } from '../warot/pieces/Ware'
import './thumb.css'

/*
 * Anything a player can own or use, as a small picture, and what it is called. By its kind as in the stats: `tarot`, `ritual`,
 * `hand`, `perk`, `spell`, `item` and `pack`. Tarots look the same in both games, but their names are looked up in each.
 */

const named = <Each extends { id: string | number; name: string }>(all: readonly Each[]) => new Map(all.map((each) => [String(each.id), each]))
const TAROT = { taroker: named([...TAROTS.taroker, ...THEMED_TAROTS]), warot: named(TAROTS.warot) }
const [RITUAL, PERK, SPELL, ITEM, PACK] = [named(RITUALS), named(PERKS), named(WAROT_SPELLS), named(WAROT_WAR_ITEMS), named(WAROT_PACKS)]

/** What it is called. Something that is not in the game any more goes by its id. */
export function thingName(game: Game, kind: string, id: string): string {
  if (kind === 'tarot') return TAROT[game].get(id)?.name ?? id
  if (kind === 'hand') return HAND[id as HandId]?.name ?? id
  if (kind === 'pack') return PACK.has(id) ? `${PACK.get(id)!.name} Pack` : id
  return ({ ritual: RITUAL, perk: PERK, spell: SPELL, item: ITEM }[kind] as Map<string, { name: string }> | undefined)?.get(id)?.name ?? id
}
/** All there is of a kind, in the order of the gallery. */
export const allOfKind = (game: Game, kind: string): string[] =>
  kind === 'tarot' ? TAROTS[game].map(({ id }) => id) : [...({ ritual: RITUAL, perk: PERK, spell: SPELL, item: ITEM, pack: PACK }[kind]?.keys() ?? [])]

const Picture = ({ src, isSmooth }: { src: string; isSmooth?: boolean }) => <img className={isSmooth ? '' : 'px'} src={src} alt="" draggable={false} loading="lazy" />
function Inside({ game, kind, id }: { game: Game; kind: string; id: string }) {
  switch (kind) {
    case 'tarot':
      return <Picture src={asset(TAROT[game].get(id)?.art ?? '')} />
    case 'ritual': {
      const ritual = RITUAL.get(id)
      return ritual ? (
        <span className="thumb-square px" style={{ backgroundImage: squareArt(ritual.type) }}>
          <Picture src={asset(`art/${ritual.art}`)} />
        </span>
      ) : null
    }
    case 'perk':
      return <Picture src={art(`slot-${PERK.get(id)?.suit}-on`)} />
    case 'spell':
      return <Picture src={art(`spells/c-${id}`)} />
    case 'item':
      return ITEM.get(id)?.kind === 'battlefield' ? <LivePicture kind={fieldFilm(id)} className="thumb-field" /> : <Picture src={art(`items/${id}`)} />
    case 'pack':
      return PACK.has(id) ? <Picture src={packPictures(packOf(PACK.get(id)!))[0]} /> : null
    default:
      return null
  }
}
export const Thumb = ({ game, kind, id, title, style }: { game: Game; kind: string; id: string; title?: string; style?: CSSProperties }) => (
  <span className={`thumb of-${kind}`} title={title} style={style} aria-hidden="true">
    <Inside game={game} kind={kind} id={id} />
  </span>
)
