import { Fragment } from 'react'
import { BY_TIER } from '../../../games/taroker/constellations'
import { RITUAL_IDS } from '../../../games/taroker/rituals'
import { TIERS } from '../../../games/taroker/settings'
import { TAROT_IDS, type TarotId } from '../../../games/taroker/state'
import { TAROTS } from '../../../games/taroker/tarots'
import { THEMED_TAROTS, THEMES } from '../../../games/taroker/themes'
import { stopShows } from '../../feel/run'
import { sound } from '../../feel/sound'
import { Panel } from '../../table/Panel'
import type { Screen } from '../../table/screen'
import { go as goTo } from '../../router'
import { KINDS } from '../setup/SkyPage'
import { tryOut, useTaroker, YOU } from '../store'
import { burdenName, ritualName, skyCard, tarotName, themeCard } from '../words'
import { setChoosingPace } from '../useChoosingBots'
import {
  atRound, ATTACKS, clearBurdens, clearRituals, endAs, giveBurden, giveRitual, giveTarot, goOnNow, nextUnder, openAltar, readyFor, receiveBurdens, rivalPlays, strikeNow, THEMED_ATTACKS, THEMED_OWN,
  withThemes, withYourHand, yourTurn,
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
const nextThemed = inTurn(THEMED_ATTACKS)
const nextOwn = inTurn(THEMED_OWN)

/** Calls up anything in Taroker. Only there while the game runs on a computer it is being built on. */
export default function TestPanel({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  const go = (change: Parameters<typeof tryOut>[0], ...then: Parameters<typeof tryOut>[0][]) => {
    onClose()
    stopShows()
    for (const each of [change, ...then]) tryOut(each)
  }
  const { players = [], settings } = useTaroker()?.state ?? {}
  const last = settings?.lastRound ?? 0
  const rounds = [...Array.from({ length: last > 0 ? Math.min(last - 1, 8) : 8 }, (_, i) => i + 1), ...(last > 0 ? [last] : [])]
  const rival = (tarot: TarotId) => go(withYourHand, (state) => rivalPlays(state, tarot), yourTurn)
  return (
    <Panel label="Test" screen={screen} onClose={onClose} className="test-panel">
      <p>Get a Tarot</p>
      <div>
        {TAROT_IDS.map((id) => (
          <button key={id} onClick={() => (sound.magic(), go((state) => yourTurn(giveTarot(state, id))))}>{tarotName(id)}</button>
        ))}
      </div>
      {THEMES.map((theme) => (
        <Fragment key={theme}>
          <p>Get a {themeCard(theme).name} Tarot</p>
          <div>
            {THEMED_TAROTS[theme].map((id) => (
              <button key={id} onClick={() => (sound.magic(), go((state) => yourTurn(giveTarot(state, id))))}>{tarotName(id)}</button>
            ))}
          </div>
        </Fragment>
      ))}
      <p>Another player plays one</p>
      <div>
        <button onClick={() => rival(nextAttack())}>On your hand</button>
        <button onClick={() => rival(nextAlone())}>By itself</button>
        <button onClick={() => rival(nextThemed())}>Themed, on your hand</button>
        <button onClick={() => rival(nextOwn())}>Themed, for themselves</button>
      </div>
      {[YOU, 1].map((seat) => (
        <Fragment key={seat}>
          <p>Themes in {seat === YOU ? 'your deck' : 'the other decks'}. A new deck is shuffled at once</p>
          <div>
            {THEMES.map((theme) => {
              const now = players[seat]?.themes ?? []
              const next = THEMES.filter((other) => now.includes(other) !== (other === theme))
              const seats = seat === YOU ? [YOU] : players.flatMap((_, other) => (other === YOU ? [] : [other]))
              return (
                <button key={theme} aria-pressed={now.includes(theme)} onClick={() => (sound.pick(2), tryOut((state) => withThemes(state, seats, next)))}>{themeCard(theme).name}</button>
              )
            })}
          </div>
        </Fragment>
      ))}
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
          <button key={id} onClick={() => go((state) => readyFor(state, id), (state) => giveRitual(state, id))}>{ritualName(id)}</button>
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
      {TIERS.map((tier) => (
        <Fragment key={tier}>
          <p>Next round under: {KINDS[tier].name}</p>
          <div>
            {BY_TIER[tier].map((id) => (
              <button key={id} onClick={() => go((state) => nextUnder(state, id))}>{skyCard(id).name}</button>
            ))}
          </div>
        </Fragment>
      ))}
      <p>Go to a round, with the chances of that round</p>
      <div>
        {rounds.map((round) => (
          <button key={round} onClick={() => go((state) => atRound(state, round))}>{round === last ? `Last (${round})` : round}</button>
        ))}
        <button onClick={() => (stopShows(), goTo({ screen: 'play', game: 'taroker', setup: 'all' }))}>Game settings</button>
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
