import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from 'react'
import { LONGEST_USERNAME, SHORTEST_USERNAME, typedUsername } from '../../profile/usernames'
import { PageBox } from '../door/Night'
import { kick } from '../feel/moves'
import { sound } from '../feel/sound'
import { PixelPicture } from '../table/PixelPicture'
import { inWords, isFree, isRightCode, isTrouble, recover, takeUsername, type Trouble } from './signIn'
import './profiles.css'

/*
 * The windows for usernames and passcodes, as in design/feel/profiles-friends-reports.js: a username, six candles that are lit
 * one after the other, and the recovery code. Nothing typed here is kept anywhere.
 */

const VIOLET = '#9a6cf0'
/** A small window of its own colour, before anybody has chosen a game. */
export const SmallBox = ({ name, onBack, right, children }: { name: string; onBack: () => void; right?: ReactNode; children: ReactNode }) => (
  <PageBox name={name} color={VIOLET} className="passes" onBack={onBack} right={right}>
    <div className="setup-page">{children}</div>
  </PageBox>
)
/** What went wrong, in words, counting down while somebody has to wait. */
function useTrouble(): [text: string, set: (trouble: Trouble | string | null) => void, isLocked: boolean] {
  const [trouble, set] = useState<Trouble | string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const until = trouble && typeof trouble === 'object' && trouble.no === 'locked' ? (trouble.until ?? 0) : 0
  useEffect(() => {
    if (!until) return
    setNow(Date.now())
    const timer = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= until) set(null)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return [trouble === null ? '' : typeof trouble === 'string' ? trouble : inWords(trouble, now), set, until > now]
}
const Problem = ({ children }: { children: string }) => (
  <p className="pass-problem" role="status">
    {children}
  </p>
)
const Next = ({ name = 'Next', isBusy = false, onClick }: { name?: string; isBusy?: boolean; onClick?: () => void }) => (
  <button className="pass-next" type={onClick ? 'button' : 'submit'} disabled={isBusy} onClick={onClick}>
    <b>{name}</b>
  </button>
)
/** A field with an @ or nothing in front of it. */
function Field({ input, value, onType, sign, label, isBad, most, isSecret }: { input: RefObject<HTMLInputElement | null>; value: string; onType: (text: string) => void; sign?: string; label: string; isBad: boolean; most: number; isSecret?: boolean }) {
  return (
    <label className={`pass-field ${isBad ? 'bad' : ''}`} {...(isSecret && { 'data-secret': true })}>
      {sign && <span>{sign}</span>}
      <input ref={input} value={value} onChange={({ target }) => onType(target.value)} placeholder={label} aria-label={label} maxLength={most} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" />
    </label>
  )
}

// ---------- A username ----------

interface NameProps {
  title: string
  first?: string
  onBack: () => void
  /** Going on without one. */
  onLater?: () => void
  /** Gives back what is wrong with it. */
  onName: (username: string) => Promise<Trouble | string | null>
}
export function NameBox({ title, first = '', onBack, onLater, onName }: NameProps) {
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState(first)
  const [problem, setProblem] = useTrouble()
  const [isBusy, setBusy] = useState(false)
  useEffect(() => input.current!.focus({ preventScroll: true }), [])
  const go = async () => {
    if (isBusy) return
    setBusy(true)
    const wrong = typed.length < SHORTEST_USERNAME ? ({ no: 'name' } as const) : await onName(typed)
    setBusy(false)
    setProblem(wrong)
    if (!wrong) return sound.pick(5)
    sound.drop()
    input.current?.focus()
  }
  return (
    <SmallBox name={title} onBack={onBack} right={onLater && <button className="setup-reset" onClick={() => (sound.drop(), onLater())}>Later</button>}>
      <form
        className="pass-form"
        onSubmit={(event) => {
          event.preventDefault()
          void go()
        }}
      >
        <Field input={input} value={typed} onType={(text) => (setTyped(typedUsername(text)), setProblem(null))} sign="@" label="username" isBad={problem !== ''} most={LONGEST_USERNAME} />
        <Problem>{problem}</Problem>
        <Next isBusy={isBusy} />
      </form>
    </SmallBox>
  )
}

// ---------- A passcode ----------

const LIT = ['..o..', '..o..', '.oyo.', '.oyo.', '..w..', '..k..', '.www.', '.wws.', '.wws.', '.wws.', '.wws.', 'wwwss']
const UNLIT = ['.....', '.....', '.....', '.....', '.....', '..k..', '.ddd.', '.dde.', '.dde.', '.dde.', '.dde.', 'dddee']
const WAX: Record<string, string> = { o: '#ff8a2a', y: '#ffe07c', w: '#fff3dc', s: '#d8bfa0', k: '#2a1b1b', d: '#6e6270', e: '#4c4250' }
const Candle = ({ isLit }: { isLit: boolean }) => (
  <svg className="pass-candle" viewBox="0 0 5 12" shapeRendering="crispEdges">
    {(isLit ? LIT : UNLIT).flatMap((row, y) => [...row].map((color, x) => WAX[color] && <path key={`${x} ${y}`} fill={WAX[color]} d={`M${x} ${y}h1.02v1.02h-1.02z`} />))}
  </svg>
)
const DIGITS = 6
/** So that the last candle is seen to burn. */
const BURNS = 320
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const

interface CodeProps {
  title: string
  onBack: () => void
  /** A word that was there before this one was asked for. */
  first?: string
  /** All six. Gives back what is wrong with them. */
  onCode: (passcode: string) => Promise<Trouble | string | null> | Trouble | string | null
  onForgotten?: () => void
}
export function CodeBox({ title, onBack, first, onCode, onForgotten }: CodeProps) {
  const [typed, setTyped] = useState('')
  const [problem, setProblem, isLocked] = useTrouble()
  const candles = useRef<HTMLDivElement>(null)
  const now = useRef('')
  const isBusy = useRef(false)
  useEffect(() => setProblem(first ?? null), [first])
  const press = (key: string) => {
    if (isBusy.current || isLocked) return
    if (key === 'del') {
      now.current = now.current.slice(0, -1)
      sound.drop()
      return setTyped(now.current)
    }
    setProblem(null)
    now.current += key
    setTyped(now.current)
    sound.pick(now.current.length)
    sound.flick(0.7)
    if (now.current.length < DIGITS) return
    isBusy.current = true
    setTimeout(async () => {
      const wrong = await onCode(now.current)
      now.current = ''
      isBusy.current = false
      setTyped('')
      setProblem(wrong)
      if (!wrong) return
      sound.drop()
      if (candles.current) kick(candles.current, 1.04, 160)
    }, BURNS)
  }
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element | null)?.closest?.('textarea, input')) return
    if (/^\d$/.test(event.key)) press(event.key)
    else if (event.key === 'Backspace') press('del')
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
  return (
    <SmallBox name={title} onBack={onBack}>
      <div className="pass-form" data-secret>
        <div ref={candles} className="pass-candles" role="img" aria-label={`${typed.length} of ${DIGITS} digits`}>
          {Array.from({ length: DIGITS }, (_, i) => (
            <Candle key={i} isLit={i < typed.length} />
          ))}
        </div>
        <Problem>{problem}</Problem>
        <div className="pass-pad">
          {KEYS.map((key) =>
            key === '' ? (
              <span key="gap" />
            ) : (
              <button key={key} disabled={isLocked} onClick={() => press(key)} {...(key === 'del' && { 'aria-label': 'Delete' })}>
                {key === 'del' ? <PixelPicture name="del" /> : key}
              </button>
            ),
          )}
        </div>
        {onForgotten && (
          <button className="pass-forgot" onClick={() => (sound.pick(3), onForgotten())}>
            Forgot it?
          </button>
        )}
      </div>
    </SmallBox>
  )
}
/** A new passcode, typed twice. */
export function NewCode({ onBack, onCode }: Pick<CodeProps, 'onBack' | 'onCode'>) {
  const [first, setFirst] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | undefined>()
  if (first === null)
    return (
      <CodeBox
        key="first"
        title="Pick a Passcode"
        first={problem}
        onBack={onBack}
        onCode={(passcode) => {
          sound.coin()
          setProblem(undefined)
          setFirst(passcode)
          return null
        }}
      />
    )
  return (
    <CodeBox
      key="again"
      title="Once More"
      onBack={() => setFirst(null)}
      onCode={(passcode) => {
        if (passcode === first) return onCode(passcode)
        sound.drop()
        setProblem('Those two were not the same')
        setFirst(null)
        return null
      }}
    />
  )
}

// ---------- The recovery code ----------

export const RecoveryBox = ({ code, onBack, onNext }: { code: string; onBack: () => void; onNext?: () => void }) => (
  <SmallBox name="Recovery Code" onBack={onBack}>
    <p className="recovery" data-secret>
      {code.split(' ').map((word) => (
        <span key={word}>{word}</span>
      ))}
    </p>
    <p className="pass-note">A lost passcode can be replaced with this code. Write it down somewhere safe.</p>
    {onNext && <Next name="Continue" onClick={() => (sound.coin(), onNext())} />}
  </SmallBox>
)

/** Forgotten: the recovery code, or one from Wyatt, and then a new passcode. */
export function Forgotten({ username, onBack, onDone }: { username: string; onBack: () => void; onDone: (profile: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useTrouble()
  const [isBusy, setBusy] = useState(false)
  const [isRight, setRight] = useState(false)
  const [done, setDone] = useState<{ profile: string; recovery: string } | null>(null)
  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  if (done) return <RecoveryBox code={done.recovery} onBack={() => onDone(done.profile)} onNext={() => onDone(done.profile)} />
  if (isRight)
    return (
      <NewCode
        onBack={() => setRight(false)}
        onCode={async (passcode) => {
          const reply = await recover(username, typed, passcode)
          if (isTrouble(reply)) return reply
          sound.magic()
          setDone({ profile: reply.profile.id, recovery: reply.recovery })
          return null
        }}
      />
    )
  const check = async () => {
    setBusy(true)
    const reply = await isRightCode(username, typed)
    setBusy(false)
    if (!isTrouble(reply)) return setRight(true)
    sound.drop()
    setProblem(reply)
  }
  return (
    <SmallBox name="Forgot it?" onBack={onBack}>
      <form
        className="pass-form"
        onSubmit={(event) => {
          event.preventDefault()
          void check()
        }}
      >
        <Field input={input} value={typed} onType={(text) => (setTyped(text.toUpperCase()), setProblem(null))} label="Recovery code" isBad={problem !== ''} most={40} isSecret />
        <Problem>{problem}</Problem>
        <Next isBusy={isBusy || typed.trim() === ''} />
      </form>
    </SmallBox>
  )
}

// ---------- One after the other ----------

/** A username and a passcode for a profile that has none yet, and then its recovery code. */
export function TakeUsername({ id, onBack, onLater, onDone }: { id: string; onBack: () => void; onLater?: () => void; onDone: () => void }) {
  const [username, setUsername] = useState('')
  const [isNamed, setNamed] = useState(false)
  const [recovery, setRecovery] = useState<string | null>(null)
  if (recovery) return <RecoveryBox code={recovery} onBack={onDone} onNext={onDone} />
  if (!isNamed)
    return (
      <NameBox
        title="Pick a Username"
        first={username}
        onBack={onBack}
        onLater={onLater}
        onName={async (name) => {
          const reply = await isFree(name)
          if (isTrouble(reply)) return reply
          setUsername(name)
          setNamed(true)
          return null
        }}
      />
    )
  return (
    <NewCode
      onBack={() => setNamed(false)}
      onCode={async (passcode) => {
        const reply = await takeUsername(id, username, passcode)
        if (isTrouble(reply)) {
          // Somebody was quicker.
          if (reply.no === 'taken') setNamed(false)
          return reply
        }
        sound.magic()
        setRecovery(reply.recovery)
        return null
      }}
    />
  )
}
