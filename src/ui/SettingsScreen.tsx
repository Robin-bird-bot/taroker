import { GAMES, TAROTS } from '../data'
import { Card } from './cards/Card'
import { ScreenHeader } from './ScreenHeader'
import { updateSettings, useSettings } from './settings'

export function SettingsScreen() {
  const { showCardText } = useSettings()
  return (
    <main className="screen">
      <ScreenHeader lettering="ui/settings" label="Settings" />
      <div className="settings">
        <div className="settings-list">
          <button
            className="switch"
            role="switch"
            aria-checked={showCardText}
            onClick={() => updateSettings({ showCardText: !showCardText })}
          >
            <span className="switch-label">Show card text</span>
            <span className="switch-box" aria-hidden="true">
              <span>Off</span>
              <span>On</span>
            </span>
          </button>
          <p>The short text across each tarot picture. The preview always has the full text.</p>
        </div>
        <div className="settings-cards">
          {GAMES.map((game) => {
            const tarot = TAROTS[game].find((card) => card.id === (game === 'taroker' ? 'magician' : 'devil'))!
            return <Card key={game} item={{ kind: 'tarot', id: tarot.id, tarot }} game={game} />
          })}
        </div>
      </div>
    </main>
  )
}
