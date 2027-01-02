import { useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { kick } from '../feel/moves'
import { sound } from '../feel/sound'
import { HELP, type Help } from './help'
import { QuestionMark } from './QuestionMark'

/* The plain buttons of the setup pages. */

/** What a setting is called, with a question mark when there is more to say about it. */
export const Name = ({ of, help = HELP[of] }: { of: string; help?: Help }) => (
  <span>
    {of}
    {help && <QuestionMark about={of} help={help} />}
  </span>
)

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
      <Name of={label} />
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
export function Choices<Value extends string | boolean | number>({ label, choices, chosen, onPick }: PickProps<Value>) {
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
export const Pick = <Value extends string | boolean | number>({ help, ...props }: PickProps<Value> & { help?: Help }) => (
  <div className="setup-line wide">
    <Name of={props.label} help={help} />
    <Choices {...props} />
  </div>
)
/** The same without its name on the screen: only the question mark is beside it. */
export const PlainPick = <Value extends string | boolean | number>(props: PickProps<Value>) => (
  <div className="setup-plain">
    <Choices {...props} />
    <QuestionMark about={props.label} />
  </div>
)

/** Something to touch, with a line below the page that says what it does. */
export function useAbout(): [ReactNode, (name: string, text: string) => { onPointerEnter: (event: PointerEvent) => void; onFocus: () => void; onClickCapture: () => void }] {
  const [about, setAbout] = useState<{ name: string; text: string } | null>(null)
  const line = (
    <p className="setup-about" aria-live="polite">
      {about && (
        <>
          <b>{about.name}</b> {about.text}
        </>
      )}
    </p>
  )
  return [line, (name, text) => {
    const show = () => setAbout({ name, text })
    return { onPointerEnter: show, onFocus: show, onClickCapture: show }
  }]
}

export interface Chip<Id> {
  id: Id
  name: string
  /** What it does, for the line below the page. */
  text: string
  picture: ReactNode
  /** It cannot be in the game as the other settings are. */
  isPointless?: boolean
}
interface ChipsProps<Id> {
  title: string
  className: string
  chips: Chip<Id>[]
  /** What is left out of the game, of these and of anything else. */
  off: readonly Id[]
  onOff: (off: Id[]) => void
  about: ReturnType<typeof useAbout>[1]
}
/** Everything of one kind, each of which can be left out of the game. */
export function Chips<Id extends string | number>({ title, className, chips, off, onOff, about }: ChipsProps<Id>) {
  const isIn = ({ id, isPointless }: Chip<Id>) => !isPointless && !off.includes(id)
  const count = chips.filter(isIn).length
  const switchAll = () => {
    const others = off.filter((id) => !chips.some((chip) => chip.id === id))
    onOff(count === 0 ? others : [...others, ...chips.map(({ id }) => id)])
    sound.coin()
  }
  return (
    <section>
      <h3>
        {title}
        <span>
          {count} of {chips.length}
        </span>
        <button onClick={switchAll}>
          All {count === 0 ? 'on' : 'off'}
          <span className="sr-only"> {title}</span>
        </button>
      </h3>
      <div className={className}>
        {chips.map((chip) => {
          const { id, name, text, picture, isPointless = false } = chip
          return (
            <button
              key={id}
              aria-pressed={isIn(chip)}
              aria-disabled={isPointless}
              aria-label={name}
              {...about(name, text)}
              onClick={(event) => {
                if (isPointless) return refuse(event.currentTarget)
                onOff(isIn(chip) ? [...off, id] : off.filter((each) => each !== id))
                sound.pick(isIn(chip) ? 1 : 4)
              }}
            >
              {picture}
            </button>
          )
        })}
      </div>
    </section>
  )
}
