import { GAMES, TAROTS } from '../data'
import { Card } from './cards/Card'
import { ScreenHeader } from './ScreenHeader'
import { SettingsList } from './SettingsList'

export function SettingsScreen() {
  return (
    <main className="screen">
      <ScreenHeader lettering="ui/settings" label="Settings" />
      <div className="settings">
        <div className="settings-list">
          <SettingsList />
          <p>Card text is the short text across each tarot picture. The preview always has the full text.</p>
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
