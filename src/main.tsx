import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { listenForSound } from './ui/feel/sound'
import { listenForReturn } from './ui/online'
import { beginProfile } from './ui/profile/store'
import { readTesting } from './ui/table/testing'
import './ui/theme.css'
import './ui/feel/pixels.css'

listenForSound()
listenForReturn()
readTesting()
beginProfile()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
