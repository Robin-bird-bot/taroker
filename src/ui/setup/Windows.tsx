import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { level, move } from '../feel/run'

export interface SetupWindow<Id> {
  id: Id
  name: string
  color: string
  /** What is beside its name. */
  pictures: ReactNode
}
/** The windows of a setup screen. Each opens a page of its own. */
export function Windows<Id extends string>({ list, windows, onOpen }: { list?: RefObject<HTMLDivElement | null>; windows: SetupWindow<Id>[]; onOpen: (id: Id) => void }) {
  const own = useRef<HTMLDivElement>(null)
  const box = list ?? own
  // They slide in from both sides, one after another.
  useLayoutEffect(() => {
    if (!level()) return
    ;[...box.current!.children].forEach((each, i) =>
      move(each, [{ opacity: 0, translate: `${i % 2 ? 4 : -4}vw 0` }, { opacity: 1, translate: '0 0' }], 190, { delay: i * 35, fill: 'backwards', easing: 'steps(6)' }),
    )
  }, [box])
  return (
    <div ref={box} className="setup-windows">
      {windows.map(({ id, name, color, pictures }) => (
        <button key={id} className={`setup-window ${id}`} style={{ '--c': color } as CSSProperties} onClick={() => onOpen(id)}>
          <b>{name}</b>
          <span aria-hidden="true">{pictures}</span>
        </button>
      ))}
    </div>
  )
}
