import { CONSTELLATION_IDS } from '../../../games/taroker/constellations'
import { RITUAL_IDS } from '../../../games/taroker/rituals'
import { TAROT_IDS, type TarotId } from '../../../games/taroker/state'
import { TAROTS } from '../../../games/taroker/tarots'
import { THEMES } from '../../../games/taroker/themes'
import { stopShows } from '../../feel/run'
import { sound } from '../../feel/sound'
import { Panel } from '../../table/Panel'
import type { Screen } from '../../table/screen'
import { tryOut } from '../store'
import { burdenName, ritualName, skyCard, tarotName } from '../words'
import { setChoosingPace } from '../useChoosingBots'
import {
  ATTACKS, clearBurdens, clearRituals, endAs, giveBurden, giveRitual, giveTarot, goOnNow, nextUnder, openAltar, receiveBurdens, rivalPlays, strikeNow, withYourHand, yourTurn,
} from './tries'
import '../../table/test-panel.css'

const ALONE = TAROT_IDS.filter((id) => ['alone', 'player'].includes(TAROTS[id].play))
/** Goes through a list, one each time. */
const inTurn = (list: TarotId[]) => {
  let i = 0
  return () => list[i++ % list.length]
}
const nextAttack = inTurn(ATTACKS)
const nextAlone = inTurn(ALONE)

/** Calls up anything in Taroker. Only there while the game runs on a computer it is being built on. */
export default function TestPanel({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  const go = (change: Parameters<typeof tryOut>[0], ...then: Parameters<typeof tryOut>[0][]) => {
    onClose()
    stopShows()
    for (const each of [change, ...then]) tryOut(each)
  }
  const rival = (tarot: TarotId) => go(withYourHand, (state) => rivalPlays(state, tarot), yourTurn)
  return (
    <Panel label="Test" screen={screen} onClose={onClose} className="test-panel">
      <p>Get a Tarot</p>
      <div>
        {TAROT_IDS.map((id) => (
          <button key={id} onClick={() => (sound.magic(), go((state) => yourTurn(giveTarot(state, id))))}>{tarotName(id)}</button>
        ))}
      </div>
      <p>Another player plays one</p>
      <div>
        <button onClick={() => rival(nextAttack())}>On your hand</button>
        <button onClick={() => rival(nextAlone())}>By itself</button>
      </div>
      <p>Rituals</p>
      <div>
        {([['Open the altar', null], ['Altar, others ready first', 'before'], ['Altar, others ready last', 'after']] as const).map(([name, pace]) => (
          <button key={name} onClick={() => (setChoosingPace(pace), go(openAltar))}>{name}</button>
        ))}
        <button onClick={() => go(clearRituals)}>Clear Rituals</button>
      </div>
      <p>Get a Ritual</p>
      <div>
        {RITUAL_IDS.map((id) => (
          <button key={id} onClick={() => go((state) => giveRitual(state, id))}>{ritualName(id)}</button>
        ))}
      </div>
      <p>Get a Burden</p>
      <div>
        {THEMES.map((id) => (
          <button key={id} onClick={() => go((state) => giveBurden(state, id))}>{burdenName(id)}</button>
        ))}
        <button onClick={() => go(receiveBurdens)}>After a round</button>
        <button onClick={() => go(clearBurdens)}>Clear Burdens</button>
      </div>
      <p>It does something to your hand now</p>
      <div>
        {THEMES.map((id) => (
          <button key={id} onClick={() => go((state) => strikeNow(state, id))}>{burdenName(id)}</button>
        ))}
        <button onClick={() => go(goOnNow)}>Next turn</button>
      </div>
      <p>Next round under</p>
      <div>
        {CONSTELLATION_IDS.map((id) => (
          <button key={id} onClick={() => go((state) => nextUnder(state, id))}>{skyCard(id).name}</button>
        ))}
      </div>
      <p>Endings</p>
      <div>
        {([['Round won', true, false], ['Round lost', false, false], ['Victory', true, true], ['Defeat', false, true]] as const).map(([name, won, isGame]) => (
          <button key={name} onClick={() => go((state) => endAs(state, won, isGame))}>{name}</button>
        ))}
      </div>
    </Panel>
  )
}
