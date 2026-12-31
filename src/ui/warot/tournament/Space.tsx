import { useRef, useState, type ReactNode } from 'react'
import { EmberSpace } from '../../door/Backdrop'
import { useStage } from '../../feel/stage'
import { MenuPanel } from '../../table/MenuPanel'
import { screenStyle, useScreen, type Screen } from '../../table/screen'

interface Props {
  /** The next screen is already sliding in over it. */
  isLeft?: boolean
  onNewGame?: () => void
  onLeave: () => void
  children: (screen: Screen, onMenu: () => void, isCovered: boolean) => ReactNode
}

/** Warot's red space with something else in it than a table, and the menu. */
export function Space({ isLeft = false, onNewGame, onLeave, children }: Props) {
  const [box, screen] = useScreen()
  const [isOpen, setOpen] = useState(false)
  const isCovered = isOpen || isLeft
  return (
    <main className="warot-table space">
      <EmberSpace />
      <div ref={box} className="table-room">
        {screen && (
          <Inside screen={screen} isCovered={isCovered}>
            {children(screen, () => setOpen(true), isCovered)}
          </Inside>
        )}
      </div>
      {screen && isOpen && (
        <MenuPanel
          game="warot"
          screen={screen}
          onClose={() => setOpen(false)}
          onNewGame={onNewGame}
          onLeave={() => {
            setOpen(false)
            onLeave()
          }}
        />
      )}
    </main>
  )
}

/** Effects look for what is on screen in here. */
function Inside({ screen, isCovered, children }: { screen: Screen; isCovered: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useStage(root, screen)
  return (
    <div ref={root} className={`space-inside ${screen.shape}`} style={screenStyle(screen)} inert={isCovered}>
      {children}
    </div>
  )
}
