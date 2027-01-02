import type { Letter, Reply } from './account'
import { MOST_ASKS } from './account'
import { asked, completed, isForeseeable, newProfile, type Answer, type Ask, type Profile } from './profile'
import type { Chance, Drawn } from './packs'

/*
 * The device's side of a profile, as plain data and plain code: a copy of it, and everything the server has not heard of yet.
 * What the device shows is the copy with all of that on top, so that it looks the same with and without a connection.
 */

/** Something to ask for, with a name of its own, so that whoever asked can be told. */
export interface Wish {
  key: string
  ask: Ask
}
export interface Sent extends Wish {
  n: number
  /** The pack it would have bought, if it only stands for a visit now. */
  pack?: string
}
export interface Kept {
  id: string
  /** From before A 1.0, until the cookie has come. */
  secret?: string
  /** The server knows it, and this device may use it. */
  isKnown?: true
  device: string
  /** The last number that was given to a request. */
  n: number
  copy: Profile
  /** On their way, with their numbers. They stay as they are until there is an answer, however often it takes. */
  sent: Sent[]
  /** Not sent yet. */
  queue: Wish[]
  /** A pack that was bought just as the connection broke, so nobody has seen it opened. */
  missed?: { pack: string; drawn: Drawn[] }
}
export const newKept = (id: string, device: string, now: number, day: number): Kept => ({ id, device, n: 0, copy: newProfile(now, day), sent: [], queue: [] })

/** The profile as the device shows it. */
export function shown({ copy, sent, queue }: Kept, now: number, day: number): Profile {
  const asks: Ask[] = [...[...sent, ...queue].map(({ ask }) => ask).filter(isForeseeable), { do: 'hello', day }]
  return asks.reduce((profile, ask) => asked(profile, ask, { now, chance: () => 0, from: 'device' })[0], copy)
}
/** Puts something into the queue, and says what will come of it. Two visits in a row are one. */
export function wished(kept: Kept, wish: Wish, now: number, day: number): [Kept, Answer] {
  const { ask } = wish
  const answer = isForeseeable(ask) ? asked(shown(kept, now, day), ask, { now, chance: () => 0, from: 'device' })[1] : {}
  const last = kept.queue.at(-1)?.ask
  if (ask.do === 'hello' && last?.do === 'hello' && last.day === ask.day) return [kept, answer]
  // Of the same decks, or the same colour, only the last word counts.
  const isLastWord = (ask.do === 'decks' && last?.do === 'decks' && last.game === ask.game) || (ask.do === 'color' && last?.do === 'color')
  return [{ ...kept, queue: [...(isLastWord ? kept.queue.slice(0, -1) : kept.queue), wish] }, answer]
}

/** What is to be sent now. What is on its way already goes first, and nothing is added to it: its answer may just have been lost. */
export function packed(kept: Kept): [Kept, Letter] {
  let now = kept
  if (kept.sent.length === 0 && kept.queue.length > 0) {
    const sent = kept.queue.slice(0, MOST_ASKS).map((wish, i) => ({ ...wish, n: kept.n + i + 1 }))
    now = { ...kept, sent, n: kept.n + sent.length, queue: kept.queue.slice(sent.length) }
  }
  return [now, { id: now.id, ...(now.secret !== undefined && { secret: now.secret }), device: now.device, asks: now.sent.map(({ n, ask }) => [n, ask]) }]
}
/** The answer has come. `known`: the names of those somebody here is still waiting for. */
export function arrived(kept: Kept, { answers, profile }: Reply, isAwaited: (key: string) => boolean): [Kept, { key: string; answer: Answer }[]] {
  const done = kept.sent.flatMap(({ n, key }) => answers.flatMap(([number, answer]) => (number === n ? [{ key, answer }] : [])))
  // What can still be chosen is in the profile anyway.
  const lost = kept.sent.flatMap(({ key, ask, pack = ask.do === 'buy' ? ask.pack : undefined }) => {
    const answer = done.find((each) => each.key === key)?.answer
    return pack && answer?.drawn && !answer.keep && !isAwaited(key) ? [{ pack, drawn: answer.drawn }] : []
  })
  // A server that is still older than this page does not know everything yet.
  return [{ ...kept, copy: completed(profile), sent: [], ...(lost.length > 0 && { missed: lost.at(-1) }) }, done]
}

/**
 * There was no answer. Everything that was played waits for the next time. But nothing is bought later, when nobody expects it
 * any more: it becomes a mere visit with the same number. If the server had done it already, that is the answer that comes then.
 */
export function failed(kept: Kept): [Kept, given: string[]] {
  const isWaiting = ({ ask }: Wish) => !isForeseeable(ask)
  const given = [...kept.sent, ...kept.queue].filter(isWaiting).map(({ key }) => key)
  if (given.length === 0) return [kept, given]
  const sent = kept.sent.map((wish): Sent => {
    if (!isWaiting(wish)) return wish
    const { ask } = wish
    return { ...wish, ask: { do: 'hello', day: 'day' in ask ? ask.day : kept.copy.board.day }, ...(ask.do === 'buy' && { pack: ask.pack }) }
  })
  return [{ ...kept, sent, queue: kept.queue.filter((wish) => !isWaiting(wish)) }, given]
}

/** Where there is no server, such as while the app is being built, the device answers by itself. */
export function alone(kept: Kept, now: number, chance: Chance): [Kept, { key: string; answer: Answer }[]] {
  let { copy } = kept
  const done = [...kept.sent, ...kept.queue].map(({ key, ask }) => {
    const [profile, answer] = asked(copy, ask, { now, chance, from: 'device' })
    copy = profile
    return { key, answer }
  })
  return [{ ...kept, copy, sent: [], queue: [] }, done]
}
