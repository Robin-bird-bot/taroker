import type { ReactNode } from 'react'
import { Lettering } from './Lettering'
import { goBack } from './router'

/** The strip along the top of a screen: back button, name, and any controls. */
export function ScreenHeader({ lettering, label, children }: { lettering: string; label: string; children?: ReactNode }) {
  return (
    <header className="header">
      <button className="btn" onClick={() => goBack({ screen: 'menu' })}>
        <span aria-hidden="true">&lt; </span>Back
      </button>
      <Lettering as="h1" parts={[lettering]} label={label} />
      {children}
    </header>
  )
}
