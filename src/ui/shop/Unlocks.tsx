import type { Game } from '../../data'
import { NAME_COLORS, nameColorOf, tasksOf, type NameColor } from '../../profile/colors'
import type { Profile } from '../../profile/profile'
import { Banner, Dyed } from '../feel/dyes/Dyed'
import { dyeFor } from '../feel/dyes/dyes'
import { Tickets } from '../profile/Tickets'
import { PixelPicture } from '../table/PixelPicture'
import type { Words } from './Says'

/* The special name colors in the shop, under Unlocks: what has to be done for each, how far somebody is, and the price. */

/** What a game sells: its own first, then those of both, and the prizes for Ranked at the end. */
export const colorsIn = (game: Game): NameColor[] =>
  [game, 'both', 'ranked'].flatMap((where) => NAME_COLORS.filter(({ earnedIn }) => earnedIn === where).sort((one, other) => (one.price ?? 0) - (other.price ?? 0)))
const isDone = (color: NameColor, profile: Profile, game: Game) => color.price !== null && tasksOf(color, profile, game).every(({ done, times }) => done >= times)
/** Whether somebody could have it for its price right now. */
export const isForSale = (color: NameColor, profile: Profile, game: Game) => !profile.colors.includes(color.id) && isDone(color, profile, game)

const number = (count: number) => count.toLocaleString('en-US')
/** What is said about a colour that is not theirs yet. */
export function aboutColor(id: string, profile: Profile, game: Game): Words {
  const color = nameColorOf(id)!
  const { name, price, earnedIn } = color
  if (price === null) return { name, text: 'A prize for Ranked. It is not for sale.' }
  if (isDone(color, profile, game)) return { name, text: 'Your name, frame and victory banner, and nine shades for your character.' }
  const far = tasksOf(color, profile, game).map(({ done, times }) => `${number(done)} of ${number(times)}`)
  const all = far.length > 1 ? `${far.slice(0, -1).join(', ')} and ${far.at(-1)}` : far[0]
  return { name, text: `You are at ${all}. ${earnedIn === 'both' ? '' : 'Only Hard bots count. '}Then it is yours for ${number(price)}.` }
}

interface Props {
  game: Game
  profile: Profile
  /** The colour they play in. The Champion takes it. */
  playing: number
  picked: string | null
  onPick: (id: string) => void
}

export function Unlocks({ game, profile, playing, picked, onPick }: Props) {
  return (
    <div className="shop-unlocks">
      <h3>Name Colors</h3>
      {colorsIn(game).map((color) => {
        const { id, name, price } = color
        const isOwned = profile.colors.includes(id)
        const isReady = !isOwned && isDone(color, profile, game)
        return (
          <button key={id} className={`unlock ${picked === id ? 'on' : ''} ${isReady ? 'ready' : ''}`} data-color={id} aria-pressed={picked === id} onClick={() => onPick(id)}>
            <Banner person={{ special: id, color: playing }} />
            <span className="unlock-tasks">
              <b>
                <Dyed by={dyeFor(id, playing)}>{name}</Dyed>
              </b>
              {price === null && <small>Earned in Ranked</small>}
              {tasksOf(color, profile, game).map(({ text, times, done }) => {
                const full = isOwned ? times : done
                return (
                  <span key={text}>
                    <small>{text}</small>
                    <span className="unlock-bar" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={times} aria-valuenow={full}>
                      <i style={{ width: `${(100 * full) / times}%` }} />
                    </span>
                  </span>
                )
              })}
            </span>
            {isOwned ? <PixelPicture name="check" label="Yours" /> : isReady ? <Tickets count={price!} isDear={price! > profile.tickets} /> : <PixelPicture name="lock" label="Locked" />}
          </button>
        )
      })}
    </div>
  )
}
