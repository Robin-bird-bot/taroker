import { useState, type CSSProperties, type ReactNode } from 'react'
import type { Game } from '../../data'
import { RANKS } from '../../engine/cards'
import { LANE_RANKS } from '../../games/warot/facts'
import { FEW, hitsOf, laneOf, lanesOf, rateOf, roundsOf, rowsOf, standsOut, whenOf, type Against, type Row } from '../../profile/reading'
import type { Stats as AllStats, Sum } from '../../profile/stats'
import { useDeckImages } from '../cards/looks'
import { Night, PageBox, TINTS } from '../door/Night'
import { sound } from '../feel/sound'
import { goBack } from '../router'
import { Choices } from '../setup/controls'
import { QuestionMark } from '../setup/QuestionMark'
import { PixelPicture } from '../table/PixelPicture'
import { useProfile } from './store'
import { allOfKind, Thumb, thingName } from './Thumb'
import '../door/gallery.css'
import './stats.css'

/* What somebody has done so far in one of the games. As in design/feel/stats.js. Nobody else sees it. */

type Tab = 'all' | 'tarot' | 'ritual' | 'hand' | 'perk' | 'spell' | 'item' | 'lane'
const TABS: Record<Game, readonly (readonly [Tab, string])[]> = {
  taroker: [['all', 'Overview'], ['tarot', 'Tarots'], ['ritual', 'Rituals'], ['hand', 'Hands']],
  warot: [['all', 'Overview'], ['tarot', 'Tarots'], ['perk', 'Perks'], ['spell', 'Spells'], ['item', 'Items'], ['lane', 'Lanes']],
}
/** Packs are on the page of the War items. */
const KINDS_ON: Partial<Record<Tab, readonly string[]>> = { item: ['item', 'pack'] }
const kindsOn = (tab: Tab) => KINDS_ON[tab] ?? [tab]
/** What can stand out. */
const CARDS: Record<Game, readonly string[]> = { taroker: ['tarot', 'ritual'], warot: ['tarot', 'perk', 'spell', 'item', 'pack'] }
const LANES = ['Left', 'Middle', 'Right'] as const

const percent = (share: number) => `${Math.round(share * 100)}%`
const number = (value: number) => Math.round(value).toLocaleString('en-US')

/** How often something was won, with a line at the average. */
function WinBar({ rate, average, about, isFew = false }: { rate: number; average: number; about: string; isFew?: boolean }) {
  return (
    <>
      <span className={`win-bar ${isFew ? 'few' : ''}`} role="img" aria-label={`${about}: ${percent(rate)} won`}>
        <i style={{ width: percent(rate) }} />
        <u style={{ left: percent(average) }} />
      </span>
      <b className={`win-rate ${isFew ? 'few' : ''}`} aria-hidden="true">
        {percent(rate)}
      </b>
    </>
  )
}
const AgainstPick = ({ against, onPick }: { against: Against; onPick: (against: Against) => void }) => (
  <Choices label="Against" choices={[['all', 'All'], ['people', 'People'], ['bots', 'Bots']] as const} chosen={against} onPick={onPick} />
)

// ---------- The overview ----------

function Versus({ name, picture, games: [won, lost] }: { name: string; picture: 'eye' | 'chip'; games: readonly [number, number] }) {
  return (
    <div className="stats-record">
      <h3>
        <PixelPicture name={picture} />
        {name}
      </h3>
      <p>
        <b>{won}</b> won <b>{lost}</b> lost
      </p>
      <span className="stats-bar">
        <i style={{ width: percent(won / (won + lost || 1)) }} />
      </span>
    </div>
  )
}
const Section = ({ name, children }: { name: string; children: ReactNode }) => (
  <section>
    <h3>{name}</h3>
    {children}
  </section>
)
function WonWhen({ name, rows, average }: { name: string; rows: readonly (readonly [string, Sum | undefined])[]; average: number }) {
  return (
    <Section name={name}>
      {rows.map(([what, sum]) => (
        <div key={what} className="stats-when">
          <span>{what}</span>
          {sum && sum[0] > 0 ? <WinBar rate={rateOf(sum)} average={average} about={what} isFew={sum[0] < FEW} /> : <em>No rounds yet</em>}
        </div>
      ))}
    </Section>
  )
}

function StandsOut({ game, stats }: { game: Game; stats: AllStats }) {
  const images = useDeckImages()
  const { best, worst, habit } = standsOut(stats, CARDS[game], game === 'warot' ? LANE_RANKS.length : 0)
  const name = ({ kind, id }: Row) => <b>{thingName(game, kind, id)}</b>
  const rank = habit && LANE_RANKS[habit.rank]
  const isNothing = !best && !worst && !habit
  return (
    <Section name="What stands out">
      <ul className="stats-out">
        {best && (
          <li>
            <Thumb game={game} kind={best.kind} id={best.id} />
            <p>
              {name(best)} is your strongest: you win {percent(best.rate)} of your rounds with it, against {percent(rateOf(roundsOf(stats)))} overall.
            </p>
          </li>
        )}
        {worst && (
          <li>
            <Thumb game={game} kind={worst.kind} id={worst.id} />
            <p>
              You often use {name(worst)} ({worst.used} rounds), but win only {percent(worst.rate)} of them.
            </p>
          </li>
        )}
        {habit && rank && (
          <li>
            <span className="thumb" aria-hidden="true">
              <img className="px" src={images.front('warot', rank === 'Joker' ? { joker: 1 } : { suit: 'swords', rank: RANKS.find((each) => each === rank)! })} alt="" />
            </span>
            <p>
              Your <b>{{ K: 'King', Q: 'Queen', J: 'Jack', A: 'Ace' }[rank as 'K'] ?? rank}</b> goes to the <b>{LANES[habit.lane].toLowerCase()}</b> {percent(habit.share)} of the time. A rival could notice.
            </p>
          </li>
        )}
      </ul>
      {isNothing && <p className="stats-little">After 20 rounds with the same card you can read here what works for you.</p>}
    </Section>
  )
}

function Overview({ game, stats }: { game: Game; stats: AllStats }) {
  const all = roundsOf(stats)
  const average = rateOf(all)
  const { most, sums, tournaments, highest, last, levels } = stats
  const tiles: [string, string][] = [
    [number(all[0]), 'Rounds'],
    [percent(average), 'Rounds won'],
    [number(stats.streak.best), 'Best streak'],
    ...((game === 'warot'
      ? [[`${tournaments[0]} of ${tournaments[1]}`, 'Tournaments won'], [number(sums.beaten ?? 0), 'Cards beaten'], [number(most.bid ?? 0), 'Highest bid']]
      : [[number((sums.points ?? 0) / all[0]), 'Average round'], [number(most.hand ?? 0), 'Best hand'], [number(most.game ?? 0), 'Most in one game']]) as [string, string][]),
  ]
  const when = (names: readonly (readonly [string, string])[]) => names.map(([what, name]) => [what, whenOf(stats, name)] as const)
  return (
    <div className="stats-all">
      <div className="stats-records">
        <Versus name="Against people" picture="eye" games={stats.people.games} />
        <Versus name="Against bots" picture="chip" games={stats.bots.games} />
      </div>
      <div className="stats-tiles">
        {tiles.map(([value, what]) => (
          <div key={what}>
            <b>{value}</b>
            <span>{what}</span>
          </div>
        ))}
      </div>
      {game === 'taroker' && (
        <Section name="Highest rounds">
          <ol className="stats-highest">
            {highest.map(({ points, hand, tarot }, i) => (
              <li key={i}>
                <b>{points}</b>
                <span className="stats-bar">
                  <i style={{ width: percent(points / highest[0].points) }} />
                </span>
                {tarot ? <Thumb game={game} kind="tarot" id={tarot} title={thingName(game, 'tarot', tarot)} /> : <span className="thumb" />}
                <em>{thingName(game, 'hand', hand)}</em>
              </li>
            ))}
          </ol>
        </Section>
      )}
      <StandsOut game={game} stats={stats} />
      <Section name={last.length > 1 ? `Last ${last.length} rounds` : 'Last round'}>
        <div className="stats-last" role="img" aria-label={`${last.filter(Boolean).length} of the last ${last.length} rounds won`}>
          {last.map((won, i) => (
            <i key={i} className={won ? 'won' : 'lost'} />
          ))}
        </div>
      </Section>
      <WonWhen
        name="Rounds won when"
        average={average}
        rows={
          game === 'warot'
            ? when([['You go first', 'first'], ['You go second', 'second'], ['Short rounds', 'short'], ['Long rounds', 'long']])
            : when([['You play first', 'first'], ['You play last', 'last'], ['With a Ritual', 'ritual'], ['Without one', 'noRitual']])
        }
      />
      <WonWhen name="Against bots" average={average} rows={[['Easy', levels.easy], ['Normal', levels.normal], ['Hard', levels.hard]]} />
    </div>
  )
}

// ---------- One kind of card ----------

function Rows({ game, tab, stats }: { game: Game; tab: Tab; stats: AllStats }) {
  const [order, setOrder] = useState<'used' | 'best'>('used')
  const [against, setAgainst] = useState<Against>('all')
  const kinds = kindsOn(tab)
  const rows = rowsOf(stats, kinds, against, order)
  const average = rateOf(roundsOf(stats, against))
  const isHands = tab === 'hand'
  const wasUsed = new Set(rows.map(({ kind, id }) => `${kind} ${id}`))
  const unused = isHands ? [] : kinds.flatMap((kind) => allOfKind(game, kind).flatMap((id) => (wasUsed.has(`${kind} ${id}`) ? [] : [{ kind, id }])))
  return (
    <>
      <div className="stats-controls">
        <Choices label="Order" choices={[['used', 'Most used'], ['best', 'Best win rate']] as const} chosen={order} onPick={setOrder} />
        <AgainstPick against={against} onPick={setAgainst} />
        <QuestionMark about="Win rate" />
      </div>
      {rows.length === 0 && <p className="stats-little">{isHands ? 'No hands yet.' : 'Nothing used yet.'}</p>}
      {rows.length > 0 && (
        <div className={`stats-rows ${isHands ? 'of-hands' : ''}`} role="table" aria-label={TABS[game].find(([each]) => each === tab)?.[1]}>
          <div className="stats-row head" role="row">
            <span />
            <span />
            <span role="columnheader">{isHands ? 'Played' : 'Rounds'}</span>
            <span role="columnheader">Won</span>
          </div>
          {rows.map(({ kind, id, used, rate, isFew }) => (
            <div key={`${kind} ${id}`} className="stats-row" role="row">
              {isHands ? <span /> : <Thumb game={game} kind={kind} id={id} />}
              <b role="cell">{thingName(game, kind, id)}</b>
              <span role="cell" className="stats-used">
                {used}
              </span>
              <span role="cell" className="stats-won">
                <WinBar rate={rate} average={average} about={thingName(game, kind, id)} isFew={isFew} />
              </span>
            </div>
          ))}
        </div>
      )}
      {unused.length > 0 && (
        <section className="stats-unused">
          <h3>Not used yet</h3>
          <div>
            {unused.map(({ kind, id }) => (
              <Thumb key={`${kind} ${id}`} game={game} kind={kind} id={id} title={thingName(game, kind, id)} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

// ---------- Warot's lanes ----------

const HEAT = ['#2a0d10', '#4f1512', '#7f2214', '#b53a16', '#e2642e', '#ff9a3a', '#ffd072']
const parts = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
function between(from: string, to: string, share: number) {
  const [a, b] = [parts(from), parts(to)]
  return a.map((value, i) => Math.round(value + (b[i] - value) * share))
}
/** The more often, the hotter. */
function heat(share: number) {
  const at = Math.max(0, Math.min(HEAT.length - 1.001, (share / 0.7) * (HEAT.length - 1)))
  return between(HEAT[Math.floor(at)], HEAT[Math.floor(at) + 1], at % 1)
}
/** Orange is above the average, blue is below it. */
const warmth = (above: number) => between('#4a4148', above < 0 ? '#3f9be0' : '#ff9a3a', Math.min(1, Math.abs(above) / 0.22))
/** Dark words on light fields, and light ones on dark fields. */
const painted = (color: number[]): CSSProperties => ({ background: `rgb(${color.join(' ')})`, color: color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11 > 140 ? '#1a090b' : '#fff6e6' })

function Lanes({ stats }: { stats: AllStats }) {
  const [nth, setNth] = useState(0)
  const [how, setHow] = useState<'often' | 'win'>('often')
  const [against, setAgainst] = useState<Against>('all')
  const average = rateOf(roundsOf(stats, against))
  const cell = (key: number, sum: Sum, all: number, about: string) => {
    const isFew = how === 'win' && sum[0] < FEW
    const share = all > 0 ? sum[0] / all : 0
    const text = how === 'often' ? percent(share) : sum[0] > 0 ? percent(rateOf(sum)) : '–'
    return (
      <span key={key} role="cell" className="lane-cell" aria-label={`${about}: ${how === 'often' ? text : sum[0] > 0 ? `${text} won` : 'never'}`} style={isFew ? { background: '#211417', color: '#8d7f84' } : painted(how === 'often' ? heat(share) : warmth(rateOf(sum) - average))}>
        {text}
      </span>
    )
  }
  const ranks = LANE_RANKS.map((_, rank) => lanesOf(stats, rank, nth, against))
  const totals = LANES.map((_, lane) => LANE_RANKS.reduce<Sum>((sum, _, rank) => {
    const [rounds, won] = laneOf(stats, rank, lane, nth, against)
    return [sum[0] + rounds, sum[1] + won]
  }, [0, 0]))
  const all = totals.reduce((sum, [rounds]) => sum + rounds, 0)
  const hits = hitsOf(stats, against)
  const allHits = hits.reduce((sum, each) => sum + each, 0)
  return (
    <>
      <div className="stats-controls">
        <Choices label="Which card of the round" choices={[[0, 'All'], [1, 'First'], [2, 'Second'], [3, 'Third']] as const} chosen={nth} onPick={setNth} />
        <Choices label="What to show" choices={[['often', 'How often'], ['win', 'Win rate']] as const} chosen={how} onPick={setHow} />
        <AgainstPick against={against} onPick={setAgainst} />
        <QuestionMark about="Lanes" />
      </div>
      <div className="stats-lanes">
        <div>
          <h3>{['Your cards', 'First card', 'Second card', 'Third card'][nth]}</h3>
          <div className="lanes-big" role="row">
            {LANES.map((name) => (
              <em key={name}>{name}</em>
            ))}
            {totals.map((sum, lane) => cell(lane, sum, all, LANES[lane]))}
          </div>
          <h3>Attacked first</h3>
          <div className="lanes-big hits" role="row">
            {hits.map((times, lane) => (
              <span key={lane} role="cell" className="lane-cell" aria-label={`${LANES[lane]}: ${percent(times / (allHits || 1))}`} style={painted(heat(times / (allHits || 1)))}>
                {percent(times / (allHits || 1))}
              </span>
            ))}
          </div>
        </div>
        <div className="lanes-ranks" role="table" aria-label="Cards by lane">
          <span />
          {LANES.map((name) => (
            <em key={name}>{name}</em>
          ))}
          {LANE_RANKS.map((rank, i) => (
            <div key={rank} role="row">
              <b>{rank}</b>
              {ranks[i].map((sum, lane) => cell(lane, sum, ranks[i].reduce((rounds, each) => rounds + each[0], 0), `${rank}, ${LANES[lane]}`))}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

export function Stats({ game }: { game: Game }) {
  const stats = useProfile().stats[game]
  const [tab, setTab] = useState<Tab>('all')
  const back = () => goBack({ screen: 'game', game })
  const isEmpty = roundsOf(stats)[0] === 0
  return (
    <Night title="Stats" game={game} onBack={back}>
      {() => (
        <PageBox name="Stats" color={TINTS[game]} className="stats-box" onBack={back}>
          <div className="gallery-tabs" role="tablist" aria-label="Pages">
            {TABS[game].map(([each, name]) => (
              <button
                key={each}
                role="tab"
                aria-selected={each === tab}
                onClick={() => {
                  if (each === tab) return
                  sound.pick(3)
                  setTab(each)
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div key={tab} className="setup-page stats-page" role="tabpanel">
            {isEmpty ? (
              <div className="stats-none">
                <PixelPicture name="stats" />
                <b>No rounds yet</b>
              </div>
            ) : tab === 'all' ? (
              <Overview game={game} stats={stats} />
            ) : tab === 'lane' ? (
              <Lanes stats={stats} />
            ) : (
              <Rows game={game} tab={tab} stats={stats} />
            )}
          </div>
        </PageBox>
      )}
    </Night>
  )
}
