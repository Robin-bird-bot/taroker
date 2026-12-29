import { kick } from '../../feel/moves'
import { burst } from '../../feel/particles'
import { later, level, move, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle } from '../../feel/stage'

/* The five banners at the start of a game. */

/** They roll down one after another. */
export function unroll(whole: HTMLElement) {
  if (!level()) return
  whole.querySelectorAll('.banner-figure').forEach((figure, i) => {
    move(figure, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], 340, { delay: i * 80, fill: 'backwards', easing: 'steps(12)' })
    later(i * 80, () => sound.whoosh())
  })
}

const SOUNDS: Record<string, () => void> = {
  fiery: () => sound.fire(),
  celestial: () => sound.glow(),
  corrupted: () => sound.whip(),
  plagued: () => sound.ooze(),
  hexed: () => sound.hexing(),
}
export function litUp(theme: string, banner: HTMLElement, color: string) {
  SOUNDS[theme]?.()
  const figure = banner.querySelector('.banner-figure')
  if (!figure || !level()) return
  burst(middle(figure), { n: 26, colors: [color, '#fbf1de'], speed: 2.6, up: 1, life: 30, spread: figure.clientWidth * 0.6 })
  kick(figure, 1.06, 220)
}
export const putOut = () => sound.drop()

/** They fade, and the first round begins. */
export async function foldBanners() {
  const banners = find('.banners')
  if (!banners || !level()) return
  move(banners, [{ opacity: 1 }, { opacity: 0 }], 200, { fill: 'forwards', easing: 'steps(5)' })
  await nap(200)
}
