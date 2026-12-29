/**
 * Where the pictures, sounds and fonts are, as a whole address. A short one like "./art" would do for an <img>, but in a
 * CSS variable it counts from the folder of the stylesheet, and the published game keeps that somewhere else.
 */
const ROOT = typeof document === 'undefined' ? import.meta.env.BASE_URL : new URL(import.meta.env.BASE_URL, document.baseURI).href
/** Turns "/art/x.png" into an address that also works when the game is hosted inside a folder. */
export const asset = (path: string) => ROOT + path.replace(/^\//, '')
