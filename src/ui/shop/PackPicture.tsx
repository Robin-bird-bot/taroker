import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { asset } from '../assets'
import { level } from '../feel/run'
import { picturesOf, pictureNow } from './packLooks'

/** Where one of several pictures side by side is. */
const at = (of: number, picture: number) => `${of > 1 ? (picture / (of - 1)) * 100 : 0}% 0`

/**
 * A pack in its wrapper. Packs that hold very different things show one of them after the other. `picture`: always this one.
 * One of its 112 x 190 pixels is as large as `--step`.
 */
export function PackPicture({ wrapper, picture }: { wrapper: string; picture?: number }) {
  const [shown, next] = [useRef<HTMLElement>(null), useRef<HTMLElement>(null)]
  const of = picturesOf(wrapper)
  useLayoutEffect(() => {
    const put = (element: HTMLElement, which: number) => void (element.style.backgroundPosition = at(of, which))
    put(shown.current!, picture ?? pictureNow(wrapper, performance.now()).picture)
    if (of < 2 || picture !== undefined) return
    let timer: ReturnType<typeof setTimeout>
    const turn = () => {
      const { picture: now } = pictureNow(wrapper, performance.now())
      if (!level() || document.hidden) put(shown.current!, now)
      else {
        put(next.current!, now)
        const fade = next.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: level() < 2 ? 300 : 760, easing: 'steps(12)' })
        fade.onfinish = () => shown.current && put(shown.current, now)
      }
      wait()
    }
    const wait = () => void (timer = setTimeout(turn, pictureNow(wrapper, performance.now()).left + 30))
    wait()
    return () => clearTimeout(timer)
  }, [wrapper, of, picture])
  const style = { backgroundImage: `url("${asset(`art/shop/packs/${wrapper}.png`)}")`, backgroundSize: `${of * 100}% 100%` } satisfies CSSProperties
  return (
    <span className="pack-picture px" aria-hidden="true">
      <i ref={shown} style={style} />
      {of > 1 && <i ref={next} style={style} />}
    </span>
  )
}
