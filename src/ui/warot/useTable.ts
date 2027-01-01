import { useLayoutEffect, useRef, useState } from 'react'
import type { WarotAction } from '../../games/warot/rules'
import type { TarotId } from '../../games/warot/state'
import { sound } from '../feel/sound'
import { askFor, openTome, type Casting } from './casting'
import { thumb } from '../table/thumb'
import type { WarotSource } from './source'
import {
  aimAction, asking, attackAction, chooseAction, fitsSpell, handAction, keyInLane, nextLane, NOTHING, tableData, total, type Selection, type Side, type Spot, type TableActions, type TableData, type WarotScene,
} from './tableData'

/** Remembers what you have picked and turns taps into moves. Every layout uses this the same way. */
export function useTable(
  view: WarotScene,
  busy: boolean,
  { order, act, arrange }: Pick<WarotSource, 'order' | 'act' | 'arrange'>,
  others: Pick<TableActions, 'openPanel' | 'openTarots' | 'next' | 'leave'>,
): { data: TableData; actions: TableActions } {
  const turn = [view.round, view.phase, view.turns, view.pending?.type].join()
  const [chosen, choose] = useState({ turn, selection: NOTHING })
  // A drop puts a card down and then lets go of it, before the screen is drawn again. So the newest one is also kept here.
  const newest = useRef(NOTHING)
  const setSelection = (next: Selection) => {
    newest.current = next
    choose({ turn, selection: next })
  }
  // Whatever was picked is put back when the turn ends. The other player's opening cards change nothing.
  const isHeld = (key: string | null) => key === null || view.hand.some((held) => held.key === key)
  const { selection: last } = chosen
  const isWaiting = last.wait === null || (isHeld(last.wait.card) && handAction(view, last.wait.card, last.wait.side, last.wait.lane) !== undefined)
  const isPlanning = last.plan === null || view.actions.some(({ type }) => type === 'morph')
  const isFine = chosen.turn === turn && isPlanning && !busy && isHeld(last.hand) && isHeld(last.held) && isWaiting
  // A tome can be read at any time. It stays open until it is put back, or gone.
  const tome = last.tome && view.slots.some((slot) => slot?.key === last.tome!.tome) ? last.tome : null
  const isReading = tome !== null && !tome.isOn && !tome.isHeld
  const selection = isFine && tome === last.tome ? last : isReading ? { ...NOTHING, tome } : NOTHING
  useLayoutEffect(() => void (newest.current = selection), [selection])
  const pickOnly = (change: Partial<Selection>) => {
    const isPicked = Object.values(change).some((value) => value !== null)
    if (isPicked) sound.pick(change.lane === undefined ? 2 : 3)
    else if (selection !== NOTHING) sound.drop()
    setSelection({ ...NOTHING, ...change })
  }

  const move = (action: WarotAction | undefined) => {
    if (busy || !action) return false
    setSelection(NOTHING)
    return act(action)
  }
  const { you } = view
  const { asksDraw } = view.players[you]
  /** With a finger the card first waits in its lane. */
  const place = (card: string, side: Side, lane: number) => {
    const action = handAction(view, card, side, lane)
    if (!thumb()) return move(action)
    if (busy || !action) return false
    sound.flick()
    setSelection({ ...NOTHING, wait: { card, side, lane } })
    return true
  }
  /** Answers a Tarot or a perk that asks for a lane or a card. Anything else that is clicked meanwhile does nothing. */
  const answers = view.pending?.type === 'aim' ? aimAction : view.pending?.type === 'choice' ? chooseAction : null
  const answer = (action: WarotAction | undefined) => {
    if (action) sound.pick(4)
    else sound.drop()
    move(action)
  }

  // ---------- Spells ----------

  const ask = busy ? null : asking(view, selection)
  const casting = selection.tome
  /** Something more is known about the spell. Once nothing is left to ask it is used. */
  const goOn = (next: Casting) => {
    const slot = view.slots.find((one) => one?.key === next.tome)
    const now = slot ? askFor(slot, next) : null
    if (!now || busy) return void setSelection(NOTHING)
    if (now.what === 'nothing') {
      sound.ready(2)
      return void move({ type: 'cast', seat: you, tome: next.tome, ...now.cast })
    }
    sound.pick(4)
    setSelection({ ...NOTHING, tome: { ...next, at: now.at, isOn: true, isHeld: false } })
  }
  const closeTome = () => {
    sound.drop()
    setSelection(NOTHING)
  }
  const pickForSpell = (card: string) => {
    if (!casting || !ask || !('cards' in ask) || !ask.cards.includes(card)) return sound.drop()
    if (ask.what === 'card') {
      sound.ready(2)
      return void move({ type: 'cast', seat: you, tome: casting.tome, at: ask.at, cards: [card] })
    }
    const cards = casting.cards.includes(card) ? casting.cards.filter((one) => one !== card) : [...casting.cards, card]
    sound.pick(cards.length)
    setSelection({ ...NOTHING, tome: { ...casting, cards } })
  }
  /** What a click on a lane does while a spell is being used. False if that has nothing to do with it. */
  const tapForSpell = (side: Side, lane: number): boolean => {
    if (!casting) return false
    const seat = side === 'you' ? you : 1 - you
    if (!ask || !fitsSpell(view, ask, seat, lane)) {
      // Anywhere else puts it back. Half way through that takes the Back button.
      if (casting.isOn) sound.drop()
      else closeTome()
      return true
    }
    if (ask.what === 'many') pickForSpell(keyInLane(view, lane)!)
    else goOn({ ...casting, at: [...ask.at, { seat, lane }], isOn: true })
    return true
  }
  const answerSpell = (id: string) => {
    if (id === 'back') closeTome()
    else if (!casting || !ask) return
    else if (id === 'cast' && casting.cards.length > 0) {
      sound.ready(2)
      move({ type: 'cast', seat: you, tome: casting.tome, at: ask.at, cards: casting.cards })
    } else if (ask.what === 'mana') {
      const mana = ask.amounts.find((amount) => id === `mana-${total(amount)}`)
      sound.ready(2)
      if (mana) move({ type: 'cast', seat: you, tome: casting.tome, at: ask.at, mana })
    }
  }

  const hit = (from: number, side: Side, lane: number) => {
    // The game itself says why an attack is not allowed. Your own cards are only for the ice around them.
    const action = side === 'them' ? ({ type: 'attack', seat: you, lane: from, target: lane } as const) : attackAction(view, from, side, lane)
    return action !== null && (move(action), true)
  }

  return {
    data: tableData(view, selection, order, busy),
    actions: {
      ...others,
      arrange,
      timeUp: () => move({ type: 'placeRest', seat: you }),
      pick: (id) => {
        if (busy) return
        if (answers) return answer(answers(view, { card: id }))
        if (ask && 'cards' in ask) return pickForSpell(id)
        if (selection.plan) {
          sound.ready(2)
          return void move({ type: 'morph', seat: you, card: id })
        }
        // Put back with a finger, a card is still in focus.
        if (view.phase !== 'placing') return pickOnly(selection.hand !== id ? { hand: id } : thumb() ? { held: id } : {})
        const lane = nextLane(view, selection)
        if (lane !== null) place(id, 'you', lane)
      },
      quickPlace: (id) => {
        const lane = view.players[you].lanes.indexOf(null)
        return lane >= 0 && place(id, 'you', lane)
      },
      hold: (id) => {
        const { held, next, wait, tome: inUse, plan } = newest.current
        // Something that asks for cards is not put back because a finger looks at one.
        if (id !== held && plan === null && !(inUse && (inUse.isOn || id === null))) setSelection({ ...NOTHING, held: id, next, wait })
      },
      lift: (lane) => pickOnly({ lane }),
      tapLane: (side: Side, lane: Spot, focus = null) => {
        if (busy || typeof lane !== 'number') return
        if (answers) return answer(answers(view, { side, lane }))
        if (tapForSpell(side, lane)) return
        if (selection.plan) return pickOnly({})
        const { wait } = selection
        if (wait?.side === side && wait.lane === lane) return pickOnly({})
        const card = selection.hand ?? focus ?? wait?.card
        if (card && place(card, side, lane)) return
        if (side === 'them') {
          if (selection.lane !== null) hit(selection.lane, side, lane)
        } else if (view.players[you].lanes[lane] === null) {
          if (view.phase === 'placing' && nextLane(view, selection) !== null) pickOnly({ next: lane })
        } else if (selection.lane !== null && hit(selection.lane, side, lane)) return
        else if (view.phase === 'playing' && view.turn === you && !view.pending) pickOnly({ lane: selection.lane === lane ? null : lane })
      },
      place,
      confirm: () => selection.wait && move(handAction(view, selection.wait.card, selection.wait.side, selection.wait.lane)),
      attack: hit,
      use: (ability) => selection.lane !== null && move({ type: 'useAbility', seat: you, lane: selection.lane, ability }),
      useTarot: (id) => {
        sound.pick(2)
        move({ type: 'useTarot', seat: you, tarot: id as TarotId })
      },
      usePlan: (id) => {
        if (busy || !view.actions.some(({ type }) => type === 'morph')) return
        pickOnly({ plan: selection.plan === id ? null : id })
      },
      arm: (items) => move({ type: 'arm', seat: you, items }),
      draw: () => move({ type: 'draw', seat: you }),
      askDraw: () => {
        sound.pick(asksDraw ? 1 : 3)
        move({ type: 'askDraw', seat: you, on: !asksDraw })
      },
      openTome: (key, isHeld) => {
        const isUsable = !busy && (view.slots.find((slot) => slot?.key === key)?.casts.length ?? 0) > 0
        sound.pick(isUsable ? 4 : 1)
        setSelection({ ...NOTHING, tome: openTome(key, isHeld && isUsable) })
      },
      closeTome: () => casting && closeTome(),
      cast: () => casting && goOn({ ...casting, isOn: true }),
      answer: (id) => {
        if (casting) return answerSpell(id)
        if (selection.plan) return pickOnly({})
        sound.pick(1)
        if (id === 'seen') move({ type: 'seen', seat: you })
        else if (id === 'cancel') move({ type: 'cancel', seat: you })
        else if (id === 'skip') move({ type: 'choose', seat: you, at: null })
        else if (id === 'stay' || id === 'die') move({ type: 'tie', seat: you, choice: id })
        else if (id === 'shuffle' || id === 'keep') move({ type: 'shuffle', seat: you, yes: id === 'shuffle' })
        else if (id === 'you' || id === 'them') move({ type: 'first', seat: you, first: id === 'you' ? you : 1 - you })
      },
    },
  }
}
