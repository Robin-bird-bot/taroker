import { useEffect, useEffectEvent, useRef, type CSSProperties, type ReactNode } from 'react'

interface Props {
  label: string
  onClose: () => void
  className?: string
  style?: CSSProperties
  children: ReactNode
}

/** Dims the table and shows something over it. A click outside anything marked `data-inside`, or Escape, closes it. */
export function Veil({ label, onClose, className = '', style, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const close = useEffectEvent(onClose)

  useEffect(() => {
    const before = document.activeElement
    box.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (before instanceof HTMLElement) before.focus()
    }
  }, [])

  return (
    <div
      ref={box}
      className="veil"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onClick={(event) => {
        if (event.target instanceof Element && !event.target.closest('[data-inside]')) onClose()
      }}
    >
      <div className={`veil-inside ${className}`} style={style}>
        {children}
      </div>
      <button className="sr-only" data-inside onClick={onClose}>
        Close
      </button>
    </div>
  )
}
