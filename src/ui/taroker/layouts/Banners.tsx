import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useSettings } from '../../settings'
import type { Screen } from '../../table/screen'
import { thumb } from '../../table/thumb'
import { litUp, putOut, unroll } from '../effects/banners'
import { lookedAt, type OnLook } from '../looking'
import { burdenArt } from '../pieces'
import type { BannerData, TableActions } from '../tableData'
import { bannerLayout } from './bannerPlaces'
import type { Box } from './altarPlaces'
import './banners.css'

const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
const boxStyle = ({ x, y, wide, high }: Box): CSSProperties => ({ left: u(x), top: u(y), width: u(wide), height: u(high) })

/** Five banners at the start of a game, one for each theme. The lit ones put their Tarots in your deck. */
export function Banners({ banners, screen, ready, actions, onLook }: { banners: BannerData; screen: Screen; ready: boolean; actions: Pick<TableActions, 'chooseThemes'>; onLook: OnLook }) {
  const [chosen, setChosen] = useState(banners.chosen)
  const layout = bannerLayout(screen, banners.themes.length)
  const isStill = useSettings().effects === 'off'
  const whole = useRef<HTMLDivElement>(null)
  useEffect(() => void unroll(whole.current!), [])
  return (
    <div ref={whole} className={`banners ${isStill ? 'still' : ''}`} role="group" aria-label="Choose the themes for your Tarot deck">
      {banners.themes.map((theme, i) => {
        const isOn = chosen.includes(theme.id)
        const { onClick, ...look } = lookedAt({ theme }, onLook)
        return (
          <button
            key={theme.id}
            className="banner"
            data-theme={theme.id}
            aria-pressed={isOn}
            style={{ ...boxStyle(layout.banners[i]), '--c': theme.color } as CSSProperties}
            {...look}
            onClick={(event) => {
              if (!ready) return
              setChosen(isOn ? chosen.filter((id) => id !== theme.id) : [...chosen, theme.id])
              if (isOn) putOut()
              else litUp(theme.id, event.currentTarget, theme.color)
              if (thumb()) onClick(event)
            }}
          >
            <i className="banner-figure" style={{ backgroundImage: `url("${burdenArt(`figure-${theme.id}`)}")` }} />
            <b>{theme.name}</b>
            <span>{theme.burden}</span>
          </button>
        )
      })}
      <button className="tb blue banners-begin" style={boxStyle(layout.begin)} onClick={() => ready && actions.chooseThemes(chosen)}>
        Begin
      </button>
    </div>
  )
}
