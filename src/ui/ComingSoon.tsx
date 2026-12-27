import { GAME_INFO, type Game } from '../data'
import { Card } from './cards/Card'
import { Lettering } from './Lettering'
import { go, goBack } from './router'

export function ComingSoon({ game }: { game: Game }) {
  return (
    <main className={`soon ${game}`}>
      <Card item={{ kind: 'back', id: 'back', of: 'tarots' }} game={game} decorative />
      <div className="soon-text">
        <Lettering as="h1" parts={['ui/coming-soon']} label="Coming soon" />
        <p>{GAME_INFO[game].name} cannot be played yet. You can look through its cards.</p>
        <div className="row">
          <button className="btn btn-main" onClick={() => go({ screen: 'cards', game, set: 'tarots' })}>
            See the cards
          </button>
          <button className="btn" onClick={() => goBack({ screen: 'menu' })}>
            Back
          </button>
        </div>
      </div>
    </main>
  )
}
