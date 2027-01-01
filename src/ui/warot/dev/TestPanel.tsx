import { Fragment } from 'react'
import { flushSync } from 'react-dom'
import { PERKS, WAROT_SPELLS, WAROT_WAR_ITEMS } from '../../../data'
import { KNOWN_PERKS, KNOWN_TAROTS } from '../../../games/warot/settings'
import { stopShows } from '../../feel/run'
import { sound } from '../../feel/sound'
import { Panel } from '../../table/Panel'
import type { Screen } from '../../table/screen'
import { tarotName } from '../info'
import { act, RIVAL, tryOut, YOU } from '../store'
import { card, endRound, fullMana, picks, shieldAll, tryFight, tryItem, tryJoker, tryPerk, trySpell, tryTarot, tryTwo, tryTwoBack, twoPerks, yourTurn, type Try } from './tries'
import '../../table/test-panel.css'

const FIGHTS = [
  ['3 hits 2', card('3', 'cups'), card('2', 'wands')],
  ['6 hits 9', card('6', 'swords'), card('9', 'cups')],
  ['10 hits 7', card('10', 'pentagrams'), card('7', 'wands')],
  ['King hits 2', card('K', 'swords'), card('2', 'cups')],
  ['King hits Queen', card('K', 'cups'), card('Q', 'pentagrams')],
  ['Ace hits King', card('A', 'wands'), card('K', 'swords')],
  ['A tie', card('8', 'wands'), card('8', 'cups')],
] as const

/** Calls up anything in Warot. Only there while the game runs on a computer it is being built on. */
export default function TestPanel({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  const go = ({ before, moves }: Try) => {
    stopShows()
    let ready: Parameters<typeof before>[0] | null = null
    // The table shows the position first, and then plays the move out from there.
    flushSync(() => {
      onClose()
      tryOut((state) => (ready = before(state)))
    })
    if (ready && moves) for (const move of moves(ready)) act(move)
  }
  const put = (before: Try['before']) => go({ before })
  return (
    <Panel label="Test" screen={screen} onClose={onClose} className="test-panel">
      <p>Get a Tarot, and see what it does</p>
      <div>
        {KNOWN_TAROTS.map((id) => (
          <button key={id} onClick={() => (sound.magic(), go(tryTarot(id)))}>{tarotName(id)}</button>
        ))}
      </div>
      <p>Get a perk, on a card in play or in your hand</p>
      <div>
        {KNOWN_PERKS.map((id) => (
          <button key={id} onClick={() => (sound.magic(), go(tryPerk(id)))}>{PERKS.find((perk) => perk.id === id)!.name}</button>
        ))}
      </div>
      {([['A spell for you', YOU], ['A spell from the other side', RIVAL]] as const).map(([title, seat]) => (
        <Fragment key={seat}>
          <p>{title}</p>
          <div>
            {WAROT_SPELLS.map(({ id, name }) => (
              <button key={id} onClick={() => go(trySpell(id, seat))}>{name}</button>
            ))}
          </div>
        </Fragment>
      ))}
      {([['A War item for you, as a round begins', YOU], ['A War item from the other side', RIVAL]] as const).map(([title, seat]) => (
        <Fragment key={seat}>
          <p>{title}</p>
          <div>
            {WAROT_WAR_ITEMS.map(({ id, name }) => (
              <button key={id} onClick={() => go(tryItem(id, seat))}>{name}</button>
            ))}
          </div>
        </Fragment>
      ))}
      <p>Attack</p>
      <div>
        {FIGHTS.map(([name, mine, theirs]) => (
          <button key={name} onClick={() => go(tryFight(mine, theirs))}>{name}</button>
        ))}
        <button onClick={() => go(tryJoker)}>Use a Joker</button>
        <button onClick={() => go(tryTwo)}>Use a 2</button>
        <button onClick={() => go(tryTwoBack)}>A 2 turns back</button>
      </div>
      <p>More</p>
      <div>
        <button onClick={() => put((state) => fullMana(yourTurn(state)))}>Fill mana</button>
        <button onClick={() => put(shieldAll)}>Shield everything</button>
        <button onClick={() => put(picks(true))}>Winner picks</button>
        <button onClick={() => put(picks(false))}>Loser picks</button>
        <button onClick={() => put(twoPerks)}>Two perks, one number</button>
      </div>
      <p>Endings</p>
      <div>
        {([['Round won', true, false], ['Round lost', false, false], ['Victory', true, true], ['Defeat', false, true]] as const).map(([name, won, isGame]) => (
          <button key={name} onClick={() => put(endRound(won, isGame))}>{name}</button>
        ))}
      </div>
    </Panel>
  )
}
