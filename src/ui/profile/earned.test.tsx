import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { bountiesOf } from '../../profile/bounties'
import type { Answer } from '../../profile/profile'
import { Earned, EarnedHere } from './Earned'
import { profile } from './store'

const draw = (answer: Answer | null) => renderToStaticMarkup(<EarnedHere value={answer}><Earned /></EarnedHere>)

describe('what a game has earned, on its last screen', () => {
  it('is the sum of everything, beside the balance without it at first', () => {
    const html = draw({ tickets: { finish: 10, win: 20, rival: 5 } })
    const { tickets } = profile()
    expect(html).toContain('aria-label="35 tickets"')
    expect(html).toMatch(new RegExp(`aria-label="(${tickets}|${tickets - 35}) tickets"`))
  })
  it('names the bounties that were finished, each in a line', () => {
    const [one, , three] = bountiesOf(profile().board.day)
    const html = draw({ tickets: { finish: 10 }, done: [one.id, three.id] })
    expect(html.match(/<li>/g)).toHaveLength(2)
    for (const { text } of [one, three]) expect(html).toContain(text)
  })
  it('is not there as long as the game goes on, or for whoever only watches', () => {
    expect(draw(null)).toBe('')
    expect(draw({})).toBe('')
  })
})
