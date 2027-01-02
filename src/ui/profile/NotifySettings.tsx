import { useState } from 'react'
import { sound } from '../feel/sound'
import { updateSettings, useSettings } from '../settings'
import { Pick } from '../setup/controls'
import type { Help } from '../setup/help'
import { isRefused, notify, possible, useNotify, type Kind, type Outcome } from './notify'

/* New week and Friends online, in the settings. docs/PROFILES.md, "Notifications" */

const AT_HOME: Help = {
  what: 'On an iPhone or iPad, Notify needs iOS 16.4 and the game on your Home Screen. Open this page in Safari, then:',
  choices: [['1. Share', 'The square with an arrow.'], ['2. Add to Home Screen', 'Open the game from there and sign in.']],
}
const HELPS: Record<Kind, Help> = {
  week: { what: 'New weekly bounties come every Sunday.', choices: [['Notify', 'Tells you on this device, also when the game is closed.']] },
  friends: { what: 'When a friend comes online.', choices: [['In the Game', 'A small ribbon at the top.'], ['Notify', 'Also tells you on this device when the game is closed.']] },
}
const isApp = () => matchMedia('(display-mode: standalone)').matches
const SAYS: Record<Exclude<Outcome, 'done'>, () => string> = {
  refused: () => (isApp() ? 'Notifications are blocked. Allow them for Taroker in the settings of this device, then pick Notify again.' : 'Notifications are blocked. Allow them for this page in your browser, beside the address, then pick Notify again.'),
  home: () => 'First add the game to your Home Screen. The ? says how.',
  no: () => 'This browser has no notifications.',
  failed: () => 'That did not work. Try again in a moment.',
}

export function NotifySettings() {
  const { friendsOnline } = useSettings()
  const now = useNotify()
  const [said, setSaid] = useState<Exclude<Outcome, 'done'> | null>(null)
  const turn = async (kind: Kind, isOn: boolean) => {
    setSaid(null)
    const outcome = await notify(kind, isOn)
    if (outcome === 'done') return
    sound.drop()
    setSaid(outcome)
  }
  const helpFor = (kind: Kind) => (possible() === 'home' ? AT_HOME : HELPS[kind])
  const says = said ?? (isRefused() ? 'refused' : null)
  return (
    <>
      <Pick label="New week" help={helpFor('week')} choices={[['off', 'Off'], ['notify', 'Notify']]} chosen={now.week ? 'notify' : 'off'} onPick={(next) => void turn('week', next === 'notify')} />
      <Pick
        label="Friends online"
        help={helpFor('friends')}
        choices={[['off', 'Off'], ['game', 'In the Game'], ['notify', 'Notify']]}
        chosen={now.friends ? 'notify' : friendsOnline}
        onPick={(next) => {
          updateSettings({ friendsOnline: next === 'off' ? 'off' : 'game' })
          void turn('friends', next === 'notify')
        }}
      />
      {says && (
        <p className="notify-note" role="status">
          {SAYS[says]()}
        </p>
      )}
    </>
  )
}
