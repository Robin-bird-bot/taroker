/* The keys for the two parts of your hand: the playing cards, and the Tarots (items in Warot). */

export interface Kinds {
  playing: boolean
  special: boolean
}

/**
 * What the hand shows after a key, or null if the key is for something else.
 * A or left: the playing cards on and off. D or right: the others on and off. Space: only playing cards, only the others, both.
 */
export function kindsAfter(key: string, { playing, special }: Kinds): Kinds | null {
  const pressed = key.length === 1 ? key.toLowerCase() : key
  if (pressed === 'a' || pressed === 'ArrowLeft') return { playing: !playing, special }
  if (pressed === 'd' || pressed === 'ArrowRight') return { playing, special: !special }
  if (pressed !== ' ') return null
  if (playing && special) return { playing: true, special: false }
  return playing ? { playing: false, special: true } : { playing: true, special: true }
}

/** Whether a key belongs to what it was pressed in: letters to a text box, and the space bar also to a button. */
export function isTaken(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return true
  const at = event.target instanceof Element ? event.target : null
  return !!at?.closest('input, textarea, select, [contenteditable]') || (event.key === ' ' && !!at?.closest('button, a, [role="button"]'))
}
