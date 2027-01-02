import { useEffect } from 'react'
import { UPDATES, VERSION, type Game, type News } from '../../data'
import { sound } from '../feel/sound'
import { useIsOld } from '../newest'
import { tellServer, useProfile } from '../profile/store'
import { go, goBack } from '../router'
import { PixelPicture } from '../table/PixelPicture'
import { Night, PageBox, TINTS } from './Night'
import './news.css'

/** The version, top left in the menus. A click opens what is new in it, and an arrow points at it until somebody has looked. */
export function VersionTag({ game }: { game?: Game }) {
  const { seen } = useProfile()
  if (useIsOld()) {
    return (
      <div className="version">
        <button className="version-tag" onClick={() => location.reload()}>
          <b>New version</b>
          <span>Click to load it</span>
        </button>
      </div>
    )
  }
  const { name } = UPDATES[0]
  return (
    <div className="version">
      <button className="version-tag" aria-label={`Version ${VERSION}, ${name}: what is new`} onClick={() => (sound.pick(3), go({ screen: 'news', ...(game && { game }) }))}>
        <b>{VERSION}</b>
        <span>{name}</span>
      </button>
      {seen !== VERSION && (
        <i className="version-new">
          <PixelPicture name="more" />
        </i>
      )}
    </div>
  )
}

const Sections = ({ sections }: { sections: News[] }) =>
  sections.map(({ title, lines }) => (
    <section key={title}>
      <h3>{title}</h3>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  ))

/** Everything that has changed, the newest first. */
export function WhatIsNew({ game }: { game?: Game }) {
  const back = () => goBack(game ? { screen: 'game', game } : { screen: 'menu' })
  const { seen } = useProfile()
  useEffect(() => {
    if (seen !== VERSION) tellServer({ do: 'seen', version: VERSION })
  }, [])
  return (
    <Night title="What is new" game={game ?? null} onBack={back}>
      {() => (
        <PageBox name="What Is New" color={TINTS[game ?? 'taroker']} className="news" onBack={back}>
          <div className="setup-page">
            {UPDATES.map(({ version, name, date, sections, minor }) => (
              <article key={version}>
                {minor.map((each) => (
                  <div key={each.version}>
                    <p className="news-small">
                      <b>{each.version}</b>
                      <i>{each.date}</i>
                    </p>
                    <Sections sections={each.sections} />
                  </div>
                ))}
                <header>
                  <h2>{name}</h2>
                  <b>{version}</b>
                  <i>{date}</i>
                </header>
                <Sections sections={sections} />
              </article>
            ))}
          </div>
        </PageBox>
      )}
    </Night>
  )
}
