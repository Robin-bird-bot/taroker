import { expect, it } from 'vitest'
import { fileIn } from './newest'

it('a newer version is told by the name of its main file', () => {
  expect(fileIn('<script type="module" crossorigin src="./assets/index-B3x_9-Zq.js"></script>')).toBe('index-B3x_9-Zq')
  expect(fileIn('<html>Something else</html>')).toBeNull()
})
