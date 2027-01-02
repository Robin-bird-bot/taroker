import { closeReport, openReport } from './store'

/** Where somebody writes, B is a letter. */
const TYPING = 'textarea, select, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=button])'
const isTyping = (target: EventTarget | null) => target instanceof Element && target.matches(TYPING)
const windowOf = () => document.querySelector<HTMLElement>('.report-veil')

/**
 * B opens the window and closes it, from everywhere. While it is open, keys and clicks in it are nobody else's: this listens
 * before all others, so it has to begin before the app does.
 */
export function listenForReports() {
  const onKey = (event: KeyboardEvent) => {
    const open = windowOf()
    const isB = event.key.toLowerCase() === 'b' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target)
    if (open) event.stopImmediatePropagation()
    if (event.type !== 'keydown' || event.repeat) return
    if (isB) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (open) closeReport()
      else openReport()
    } else if (open && event.key === 'Escape') closeReport()
    else if (open && event.key === 'Tab') {
      // It goes round inside.
      const stops = [...open.querySelectorAll<HTMLElement>('button, textarea')]
      const at = stops.indexOf(document.activeElement as HTMLElement)
      const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : null) : at === stops.length - 1 || at < 0 ? 0 : null
      if (next === null || stops.length === 0) return
      event.preventDefault()
      stops[next].focus()
    }
  }
  const onPointer = (event: Event) => {
    if (event.target instanceof Element && event.target.closest('.report')) event.stopImmediatePropagation()
  }
  for (const type of ['keydown', 'keyup', 'keypress'] as const) window.addEventListener(type, onKey, true)
  for (const type of ['pointerdown', 'pointerup', 'pointermove'] as const) window.addEventListener(type, onPointer, true)
}
