import { useState, type CSSProperties } from 'react'
import { movesByRound, oddsIn } from '../../../games/taroker/odds'
import { TIERS, type SkyLevel, type SkySettings, type SkyWay, type Tier } from '../../../games/taroker/settings'
import { sound } from '../../feel/sound'
import { PlainPick, refuse } from '../../setup/controls'
import { choose, useChosen } from './chosen'

const WAYS: [SkyWay, string][] = [['set', 'Set'], ['increasing', 'Increasing'], ['ascending', 'Ascending'], ['mixed', 'Mixed']]
const LEVELS: [SkyLevel, string][] = [['calm', 'Calm'], ['normal', 'Normal'], ['wild', 'Wild'], ['chaos', 'Chaos']]
export const KINDS: Record<Tier, { name: string; color: string }> = {
  basic: { name: 'Basic', color: '#5b78c8' },
  rising: { name: 'Rising', color: '#e8b04a' },
  ascended: { name: 'Ascended', color: '#d9554a' },
  planet: { name: 'Planets', color: '#9a5fe0' },
  anomaly: { name: 'Anomalies', color: '#3fc79a' },
}
/** From this round on nothing changes any more, or hardly. */
const ROUNDS = 6
const percent = (chance: number) => (chance > 0 && chance < 1 ? '<1%' : `${Math.round(chance)}%`)

/** How often each kind of Constellation comes. Plain on purpose. */
export function SkyPage() {
  const { sky } = useChosen().settings
  const { way, level, kinds, own } = sky
  const [round, setRound] = useState(1)
  const [isAdvanced, setAdvanced] = useState(own !== null)
  const odds = oddsIn(sky, round)
  const change = (part: Partial<SkySettings>) => choose({ sky: { ...sky, ...part } })
  /** Picking from one of the two rows ends your own odds. */
  const pick = (part: Partial<SkySettings>) => {
    change({ ...part, own: null })
    setAdvanced(false)
  }
  const inColor = (tier: Tier) => ({ '--c': KINDS[tier].color }) as CSSProperties
  return (
    <div className="setup-page setup-sky">
      <PlainPick label="How the chances move" choices={WAYS} chosen={own ? null : way} onPick={(picked) => pick({ way: picked })} />
      <PlainPick label="How wild the sky is" choices={LEVELS} chosen={own ? null : level} onPick={(picked) => pick({ level: picked })} />
      {!isAdvanced && (
        <div className={`setup-rounds ${movesByRound(sky) ? '' : 'off'}`} role="group" aria-label="Round">
          <span>Round</span>
          {Array.from({ length: ROUNDS }, (_, i) => i + 1).map((each) => (
            <button
              key={each}
              aria-pressed={each === round}
              onClick={() => {
                setRound(each)
                sound.pick(each)
              }}
            >
              {each}
            </button>
          ))}
        </div>
      )}
      <div className="setup-odds" aria-hidden="true">
        {TIERS.map((tier, i) => (
          <i key={tier} style={{ ...inColor(tier), width: `${odds[i]}%` }} />
        ))}
      </div>
      <div className="setup-kinds">
        {TIERS.map((tier, i) => {
          const isOn = kinds.includes(tier)
          return (
            <button
              key={tier}
              aria-pressed={isOn}
              style={inColor(tier)}
              onClick={(event) => {
                // One kind always stays on.
                if (!change({ kinds: isOn ? kinds.filter((kind) => kind !== tier) : TIERS.filter((kind) => kind === tier || kinds.includes(kind)) })) return refuse(event.currentTarget)
                sound.pick(i)
              }}
            >
              <i />
              <span>{KINDS[tier].name}</span>
              <b>{isOn ? percent(odds[i]) : 'Off'}</b>
            </button>
          )
        })}
      </div>
      <button
        className="setup-advanced"
        aria-pressed={isAdvanced}
        onClick={() => {
          setAdvanced(!isAdvanced)
          sound.pick(2)
        }}
      >
        Advanced
      </button>
      {isAdvanced && (
        <div className="setup-own">
          {TIERS.map((tier, i) => (
            <label key={tier} className="fan-size" style={{ '--hot': KINDS[tier].color } as CSSProperties}>
              <span>{KINDS[tier].name}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={own ? own[i] : Math.round(odds[i])}
                onChange={({ target }) => {
                  change({ own: (own ?? odds.map(Math.round)).map((share, at) => (at === i ? Number(target.value) : share)) })
                  sound.tick(Number(target.value) / 10)
                }}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
