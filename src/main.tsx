import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { listenForSound } from './ui/feel/sound'
import { listenForReturn } from './ui/online'
import { beginFace } from './ui/profile/face'
import { beginFriends } from './ui/profile/befriend'
import { beginNotify } from './ui/profile/notify'
import { beginProfile } from './ui/profile/store'
import { listenForReports } from './ui/report/keys'
import { beginOutbox } from './ui/report/outbox'
import './ui/theme.css'
import './ui/feel/pixels.css'

listenForSound()
listenForReports()
listenForReturn()
beginProfile()
beginFace()
beginFriends()
beginNotify()
beginOutbox()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
