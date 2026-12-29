import { halo } from './pen'
import { loadPictures, picture } from './pictures'

/** The moon's own picture is this many pixels across, and there is room around it for its light. */
const [MOON, ROOM] = [168, 18]
const MOON_SIZE = MOON + ROOM * 2
/** How far its canvas reaches past the moon on every side, in times the moon's width. */
export const MOON_ROOM = ROOM / MOON

/** The full moon in a Constellation's colour. With `isShaded` it lies in shadow at the bottom, as when it has only just risen. */
export async function drawMoon(canvas: HTMLCanvasElement, hue: number, { isShaded = false, isGlowing = false } = {}) {
  canvas.width = canvas.height = MOON_SIZE
  await loadPictures(isShaded ? ['moon', 'moon-shade'] : ['moon'])
  const pen = canvas.getContext('2d')!
  const [moon, shade] = [picture('moon'), isShaded ? picture('moon-shade') : null]
  if (!moon) return
  pen.clearRect(0, 0, MOON_SIZE, MOON_SIZE)
  pen.drawImage(moon, ROOM, ROOM)
  // Its colour goes only on the moon, and then its light around it.
  pen.globalCompositeOperation = 'multiply'
  pen.fillStyle = `hsl(${hue} 78% 62%)`
  pen.fillRect(0, 0, MOON_SIZE, MOON_SIZE)
  pen.globalCompositeOperation = 'destination-in'
  pen.drawImage(moon, ROOM, ROOM)
  pen.globalCompositeOperation = 'source-over'
  if (shade) pen.drawImage(shade, ROOM, ROOM)
  if (!isGlowing) return
  pen.globalCompositeOperation = 'destination-over'
  halo(pen, MOON_SIZE / 2, MOON_SIZE / 2, MOON / 2, `hsl(${hue} 90% 45%)`, 0.8, 1.2)
  pen.globalCompositeOperation = 'source-over'
}
