import type { MouseEvent, ReactNode } from 'react'
import { kick } from '../../feel/moves'
import { sound } from '../../feel/sound'

/* The plain buttons of the setup pages. */

/** Nothing happens, and you hear and see that. */
export function refuse(button: Element) {
  kick(button, 1.08, 150)
  sound.drop()
}

interface StepProps {
  label: string
  /** The number, or what it is called instead, such as "Off". */
  shown: ReactNode
  /** One less or one more. Says whether that was possible. */
  onStep: (by: 1 | -1) => boolean
}
/** A number with a button on each side. */
export function Step({ label, shown, onStep }: StepProps) {
  const press = (by: 1 | -1) => ({ currentTarget }: MouseEvent) => {
    if (onStep(by)) sound.pick(by > 0 ? 4 : 2)
    else refuse(currentTarget)
  }
  return (
    <div className="setup-line" role="group" aria-label={label}>
      <span>{label}</span>
      <button onClick={press(-1)} aria-label={`${label}: less`}>
        -
      </button>
      <output>{shown}</output>
      <button onClick={press(1)} aria-label={`${label}: more`}>
        +
      </button>
    </div>
  )
}

interface PickProps<Value> {
  label: string
  /** Each choice and what it is called. */
  choices: readonly (readonly [Value, string])[]
  /** Null when none of them is chosen. */
  chosen: Value | null
  onPick: (value: Value) => void
}
/** A few choices side by side, one of them picked. */
export function Choices<Value extends string | boolean>({ label, choices, chosen, onPick }: PickProps<Value>) {
  return (
    <div className="setup-choices" role="group" aria-label={label}>
      {choices.map(([value, name]) => (
        <button
          key={name}
          aria-pressed={value === chosen}
          onClick={() => {
            onPick(value)
            sound.coin()
          }}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
/** The same after its name. */
export const Pick = <Value extends string | boolean>(props: PickProps<Value>) => (
  <div className="setup-line wide">
    <span>{props.label}</span>
    <Choices {...props} />
  </div>
)
