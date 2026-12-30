import { useScreenShape } from './table/screen'
import { FanSize } from './table/FanSize'
import { sound } from './feel/sound'
import { CHOICES, updateSettings, useSettings, type Settings } from './settings'

const LABELS = { effects: 'Effects', speed: 'Speed' } as const
const capital = (word: string) => word[0].toUpperCase() + word.slice(1)

function Choice({ name }: { name: keyof typeof LABELS }) {
  const now = useSettings()[name]
  return (
    <div className="setting" role="group" aria-label={LABELS[name]}>
      <span className="switch-label">{LABELS[name]}</span>
      <span className="setting-choices">
        {CHOICES[name].map((choice) => (
          <button
            key={choice}
            aria-pressed={now === choice}
            onClick={() => {
              updateSettings({ [name]: choice } as Partial<Settings>)
              sound.pick(3)
            }}
          >
            {capital(choice)}
          </button>
        ))}
      </span>
    </div>
  )
}

function Volume({ name, label }: { name: 'music' | 'sound'; label: string }) {
  const now = useSettings()[name]
  return (
    <div className="setting">
      <label className="fan-size">
        <span>{label}</span>
        <input type="range" min={0} max={100} step={5} value={now} onChange={(event) => (updateSettings({ [name]: Number(event.target.value) }), name === 'sound' && sound.pick(3))} />
      </label>
    </div>
  )
}

/** Every setting. On its own screen, and in the menu during a game. */
export function SettingsList() {
  const { showCardText } = useSettings()
  const shape = useScreenShape()
  return (
    <>
      <Volume name="music" label="Music" />
      <Volume name="sound" label="Sounds" />
      <Choice name="effects" />
      <Choice name="speed" />
      <div className="setting">
        <FanSize shape={shape} />
      </div>
      <button className="switch" role="switch" aria-checked={showCardText} onClick={() => updateSettings({ showCardText: !showCardText })}>
        <span className="switch-label">Show card text</span>
        <span className="switch-box" aria-hidden="true">
          <span>Off</span>
          <span>On</span>
        </span>
      </button>
    </>
  )
}
