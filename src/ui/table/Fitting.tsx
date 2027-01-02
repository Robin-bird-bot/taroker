import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** How small a name can get on one line, and how large it is on two. */
const SMALLEST = 0.68
const ON_TWO = 0.74

/** A name that gets smaller when there is no room for it, such as "Yellow Hanged Man", and breaks into two lines before it gets too small to read. */
export function Fitting({ children }: { children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const span = box.current!
    const fit = () => {
      span.removeAttribute('style')
      const ratio = span.clientWidth / span.scrollWidth
      if (ratio >= 1 || !(ratio > 0)) return
      if (ratio >= SMALLEST || !span.textContent!.includes(' ')) span.style.fontSize = `${Math.max(SMALLEST, Math.floor(ratio * 94) / 100)}em`
      else Object.assign(span.style, { fontSize: `${ON_TWO}em`, lineHeight: '0.95', whiteSpace: 'normal', overflowWrap: 'anywhere', textWrap: 'balance' })
    }
    fit()
    // The letters are there a little later than the page, and a device can be turned.
    const observer = new ResizeObserver(fit)
    observer.observe(span.parentElement!)
    void document.fonts?.ready.then(() => span.isConnected && fit())
    return () => observer.disconnect()
  }, [children])
  return (
    <span ref={box} className="fitting">
      {children}
    </span>
  )
}
