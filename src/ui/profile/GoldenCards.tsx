import { GAME_INFO, GAMES, type Game } from '../../data'
import { idIn, kindIn, type CardKey } from '../../profile/cards'
import { NewMark } from '../door/NewMark'
import { sound } from '../feel/sound'
import { cardName, CardPicture } from './deckCards'
import { GOLDEN } from './gold'
import { tellServer, useProfile } from './store'
import './golden.css'

/*
 * Every Tarot somebody has won in gold. A click puts the gold on that card, and another one takes it off. It is not part of a
 * deck: it is seen wherever they have the card, and the others see it too. More looks for cards will be chosen here as well.
 */

/** What a card has to be called in `looks.own`. */
const START = `${GOLDEN}:`
export function GoldenCards({ game }: { game: Game }) {
  const { looks } = useProfile()
  const all = looks.own.filter((look) => look.startsWith(START)).map((look) => look.slice(START.length) as CardKey)
  const groups = [game, ...GAMES.filter((other) => other !== game)]
    .map((of) => ({ of, cards: all.filter((key) => kindIn(key) === (of === 'warot' ? 'wtarot' : 'tarot')) }))
    .filter(({ cards }) => cards.length > 0)
  const put = (key: CardKey, isOn: boolean) => {
    sound.pick(4)
    if (isOn) {
      sound.coin()
      sound.star(3, 5)
    }
    tellServer({ do: 'wear', card: key, look: isOn ? GOLDEN : null })
  }
  return (
    <div className="golden-cards who-scroll">
      {groups.length === 0 && <p>No Golden Tarots yet</p>}
      {groups.map(({ of, cards }) => (
        <section key={of} aria-label={`Golden Tarots in ${GAME_INFO[of].name}`}>
          <h3>
            Golden Tarots
            {groups.length > 1 && <small>{GAME_INFO[of].name}</small>}
          </h3>
          <div>
            {cards.map((key) => {
              const isOn = looks.worn[key] === GOLDEN
              return (
                <button key={key} data-card={idIn(key)} aria-pressed={isOn} onClick={() => put(key, !isOn)}>
                  <CardPicture game={of} of={key} isGolden={isOn} />
                  <b>{cardName(key).replace(/^The /, '')}</b>
                  {looks.fresh.includes(START + key) && <NewMark />}
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
