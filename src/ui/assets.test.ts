import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})
it('gives whole addresses in a browser, so that they also work inside a CSS variable', async () => {
  vi.stubGlobal('document', { baseURI: 'https://somebody.github.io/taroker/#/play/taroker' })
  vi.resetModules()
  const { asset } = await import('./assets')
  expect(asset('/art/rituals/glow.png')).toMatch(/^https:\/\/somebody\.github\.io\/.*art\/rituals\/glow\.png$/)
  expect(asset('art/x.png')).toBe(asset('/art/x.png'))
})
