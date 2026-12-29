import { asset } from '../../assets'

/*
 * The few parts of a moving sky that are pictures and not drawn: the moon, the station, the saucer, the lights, and the
 * layers of the cards. Each is loaded the first time something asks for it, and left out of the drawing until it is there.
 */
export const skyPicture = (name: string) => asset(`art/constellations/pixel/${name}.png`)

const pictures = new Map<string, HTMLImageElement>()
function start(name: string): HTMLImageElement {
  let image = pictures.get(name)
  if (!image) {
    image = new Image()
    image.src = skyPicture(name)
    pictures.set(name, image)
  }
  return image
}
const isThere = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
/** The picture once it has arrived, or null. */
export function picture(name: string): HTMLImageElement | null {
  const image = start(name)
  return isThere(image) ? image : null
}
/** Waits for some pictures. One that cannot be loaded does not hold up the others. */
export const loadPictures = (names: string[]) => Promise.all(names.map((name) => start(name).decode().catch(() => {}))).then(() => {})
