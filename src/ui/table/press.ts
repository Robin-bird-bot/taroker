/*
 * Which card on the table a press was meant for. A browser's own click cannot be trusted there: it is lost when the
 * card is drawn again between press and release, and it goes to whatever lies on top, such as a hand still sliding
 * down. So a click is a press that began and ended on the same place, worked out from what lies under the pointer.
 */

/** One thing under a point. */
export interface Layer {
  /** A card in the hand. */
  inFan: boolean
  /** The place on the table it belongs to, if any. */
  place: string | null
  /** The button on a card, if it is one. */
  use?: string | null
}

/** Presses that already belong to something else, such as a card in the hand. */
export const taken = new WeakSet<Event>()

/**
 * The topmost thing that counts. A press on a card in the hand has already been `taken` by the hand. So a card that
 * still covers something here is only on its way down, and is not in the way.
 */
export const topLayer = (layers: Layer[]): Layer | null => layers.find(({ inFan }) => !inFan) ?? null

/** Everything under a point on the page, topmost first. */
export const layersAt = ({ clientX, clientY }: { clientX: number; clientY: number }, place: string): Layer[] =>
  document.elementsFromPoint(clientX, clientY).map((element) => ({
    inFan: element.closest('.fan-card') !== null,
    place: element.closest<HTMLElement>(`[${place}]`)?.getAttribute(place) ?? null,
    use: element.closest<HTMLButtonElement>('button.use:not(:disabled)')?.dataset.use ?? null,
  }))

/** What was clicked when a press begins on one thing and ends on another: null unless they are the same place. */
export function clicked(from: Layer | null, to: Layer | null): { place: string; use: string | null } | null {
  if (!from?.place || from.place !== to?.place) return null
  // Pressing the button and letting go beside it does nothing, like any button.
  if (from.use && from.use !== to.use) return null
  return { place: from.place, use: from.use ?? null }
}

/** A press on the table: what it began on, and whether it has become a drag of the card there. */
export interface Press {
  on: Layer
  isDrag: boolean
}
export type Outcome = { do: 'tap'; place: string } | { do: 'use'; use: string } | { do: 'hit'; target: string } | { do: 'pick' } | { do: 'putBack' } | { do: 'nothing' }
/** What letting go means. `target` is what a dragged card is aimed at. */
export function letGoOf({ on, isDrag }: Press, over: Layer | null, target: string | null): Outcome {
  const click = clicked(on, over)
  if (!isDrag) return click ? (click.use ? { do: 'use', use: click.use } : { do: 'tap', place: click.place }) : { do: 'nothing' }
  if (target) return { do: 'hit', target }
  // Let go on the card it began on: a click with an unsteady hand.
  return click ? { do: 'pick' } : { do: 'putBack' }
}
