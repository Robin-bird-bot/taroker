import { useState } from 'react'
import { cardId } from '../../engine/cards'
import { scoreHand, sortCards, type HandScore } from '../../games/taroker/hands'
import { discardAction, playAction, type TarokerView } from '../../games/taroker/rules'
import { Card } from '../cards/Card'
import { asItem, cardName } from '../cards/catalogue'
import { Wins } from './Panels'
import { jokerNotes, PlayedCards, sum } from './PlayedHand'
import { act, YOU } from './store'

/** "a Flush", but "Two Pair" and "Three of a Kind" stand alone. */
const withArticle = (hand: HandScore) => (/^(Two|Three|Four) /.test(hand.name) ? hand.name : `a ${hand.name}`)
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

interface Props {
  view: TarokerView
  /** Something is on top of the table, so nothing on it can be used. */
  covered: boolean
  onMenu: () => void
  onPlayer: (seat: number) => void
}

export function Table({ view, covered, onMenu, onPlayer }: Props) {
  const [picked, setPicked] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<'rank' | 'suit'>('rank')

  const you = view.players[YOU]
  const hand = sortCards(view.hand, sortBy)
  const chosen = hand.filter((card) => picked.includes(cardId(card)))
  const score = scoreHand(chosen)
  const yourTurn = view.phase === 'playing' && view.turn === YOU
  const canPlay = yourTurn && score !== null
  const canDiscard = yourTurn && chosen.length > 0 && you.discardsLeft > 0

  // Opponents in turn order from the top, then you at the bottom.
  const seats = [...view.players.keys()].map((i) => (YOU + 1 + i) % view.players.length)

  const move = (type: 'play' | 'discard') => {
    if (act(type === 'play' ? playAction(YOU, chosen) : discardAction(YOU, chosen))) setPicked([])
  }
  const toggle = (id: string) =>
    setPicked((before) => (before.includes(id) ? before.filter((other) => other !== id) : [...before, id]))

  return (
    <div className="table" inert={covered}>
      <div className="t-left">
        {seats.map((seat) => {
          const player = view.players[seat]
          const now = view.phase === 'playing' && view.turn === seat
          const out = !view.inRound.includes(seat)
          return (
            <button key={seat} className={`box player ${now ? 'now' : ''} ${out ? 'out' : ''}`} onClick={() => onPlayer(seat)}>
              <span className="name">{player.name}</span>
              <span className="score">{player.score}</span>
              <Wins count={player.wins} />
              <span className="dealer">{view.dealer === seat ? 'Dealer' : ''}</span>
              <span className="left-over">
                <span>
                  Hands <b>{player.handsLeft}</b>
                </span>
                <span>
                  Discards <b>{player.discardsLeft}</b>
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="t-mid">
        <LastHand view={view} />
        <p className="t-status" aria-live="polite">
          {status(view)}
        </p>
        <div className="hand" role="group" aria-label="Your hand">
          {hand.map((card) => {
            const id = cardId(card)
            const up = picked.includes(id)
            return (
              <button key={id} className={up ? 'up' : ''} aria-pressed={up} aria-label={cardName(asItem(card))} onClick={() => toggle(id)}>
                <Card item={asItem(card)} game="taroker" decorative />
              </button>
            )
          })}
        </div>
      </div>

      <div className="t-right">
        <div className="box selection">
          {chosen.length === 0 ? (
            <Prompt view={view} />
          ) : score ? (
            <>
              <span className="name">{score.name}</span>
              <span className="dim">{score.bonus ? sum(score) : 'No bonus'}</span>
              <b className="big">{score.total}</b>
              {jokerNotes(score).map((note, i) => (
                <span key={i} className="joker-note">
                  {note}
                </span>
              ))}
            </>
          ) : (
            <>
              <span className="name">Not a hand</span>
              {you.discardsLeft > 0 && <span className="dim">You can still discard {chosen.length === 1 ? 'it' : 'these'}</span>}
            </>
          )}
        </div>
        <button className="t-btn go" disabled={!canPlay} onClick={() => move('play')}>
          Play
        </button>
        <button className="t-btn" disabled={!canDiscard} onClick={() => move('discard')}>
          Discard
        </button>
        <div className="t-pair">
          <button
            className="t-btn"
            aria-label={`Sort by ${sortBy === 'rank' ? 'suit' : 'rank'}`}
            onClick={() => setSortBy(sortBy === 'rank' ? 'suit' : 'rank')}
          >
            Sort
          </button>
          <button className="t-btn" onClick={onMenu}>
            Menu
          </button>
        </div>
      </div>
    </div>
  )
}

function Prompt({ view }: { view: TarokerView }) {
  if (view.phase !== 'playing') return <span className="name">{view.tiebreak > 0 ? 'Tiebreak over' : 'Round over'}</span>
  if (view.turn === YOU) {
    return (
      <>
        <span className="name">Your turn</span>
        <span className="dim">{view.players[YOU].discardsLeft > 0 ? 'Pick cards to play or discard' : 'Pick cards to play'}</span>
      </>
    )
  }
  return <span className="name">{view.players[view.turn].name}'s turn</span>
}

/** The last hand anyone played this round, and how it scored. */
function LastHand({ view }: { view: TarokerView }) {
  const start = view.log.findLastIndex((entry) => entry.type === 'roundEnd')
  // Between rounds the hands on show are the ones just played.
  const from = view.phase === 'playing' ? start + 1 : 0
  const index = view.log.findLastIndex((entry, i) => i >= from && entry.type === 'play')
  const entry = view.log[index]
  if (entry?.type !== 'play') {
    const dealer = view.players[view.dealer].name
    return (
      <p className="t-last-line">
        {view.tiebreak > 0
          ? 'Tiebreak: one hand each, no discards'
          : `Round ${view.round}. ${view.dealer === YOU ? 'You deal and go' : `${dealer} deals and goes`} first`}
      </p>
    )
  }
  const { hand, seat } = entry
  return (
    <>
      <p className="t-last-line">
        {view.players[seat].name} played {withArticle(hand)}: {hand.bonus ? `${sum(hand)} = ` : ''}
        <b>{hand.total}</b>
      </p>
      <PlayedCards key={index} hand={hand} />
    </>
  )
}

function status(view: TarokerView): string {
  if (view.phase !== 'playing') return ''
  const last = view.log.at(-1)
  const said = last?.type === 'discard' ? `${view.players[last.seat].name} discarded ${plural(last.count, 'card')}. ` : ''
  return said + (view.turn === YOU ? 'Your turn' : `${view.players[view.turn].name} is thinking`)
}
