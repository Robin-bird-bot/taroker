import { useLayoutEffect, useRef, useState } from 'react'
import { kick } from '../feel/moves'
import { level } from '../feel/run'
import { sound } from '../feel/sound'
import { CODE_LENGTH as CODE } from '../../online/messages'
import { goBack } from '../router'
import { Night, PageBox } from './Night'

const GREEN = '#3fc79a'

interface Props {
  /** Says what went wrong, if anything did. */
  onCode: (code: string) => Promise<string | null>
  /** A link has led here that did not work. */
  problem?: string
}

/** The boxes for a room's code. The fourth letter joins, so there is no button. */
export function Join({ onCode, problem }: Props) {
  const back = () => goBack({ screen: 'menu' })
  return (
    <Night title="Join a Room" onBack={back}>
      {() => (
        <PageBox name="Join a Room" color={GREEN} className="join" onBack={back}>
          <Boxes onCode={onCode} problem={problem} />
        </PageBox>
      )}
    </Night>
  )
}

function Boxes({ onCode, problem: first = '' }: Props) {
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState(first)
  const [isBusy, setBusy] = useState(false)
  const boxes = useRef<HTMLLabelElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const isHere = useRef(true)
  // At once, while the tap that opened this page still counts: only then does a phone bring up its keyboard.
  useLayoutEffect(() => {
    isHere.current = true
    input.current!.focus()
    return () => void (isHere.current = false)
  }, [])
  const type = async (text: string) => {
    if (isBusy) return
    const code = text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE)
    if (code === typed) return
    setTyped(code)
    setProblem('')
    sound.pick(code.length)
    if (code.length < CODE) return
    setBusy(true)
    const wrong = await onCode(code)
    if (!isHere.current) return
    setBusy(false)
    if (!wrong) return
    sound.drop()
    if (level()) kick(boxes.current, 1.06, 200)
    setProblem(wrong)
    setTyped('')
  }
  return (
    <div className="setup-page">
      <label ref={boxes} className={`code ${problem ? 'wrong' : ''} ${isBusy ? 'busy' : ''}`}>
        {Array.from({ length: CODE }, (_, i) => (
          <i key={i} className={i === typed.length ? 'on' : ''}>
            {typed[i]}
          </i>
        ))}
        <input ref={input} value={typed} onChange={(event) => void type(event.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Room code" />
      </label>
      <p className="door-note" role="status">
        {problem}
      </p>
    </div>
  )
}
