import './star.css'

/** Nine pixels wide. Filled in for a round won. */
const SHAPE = ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.###.###.', '.#.....#.']
const isLit = (x: number, y: number) => x <= 4 && y <= 4 && (x + y === 4 || (x === 4 && y < 3) || (y === 3 && x < 4))
const pixels = SHAPE.flatMap((row, y) => [...row].flatMap((pixel, x) => (pixel === '#' ? [[x, y]] : [])))
const edge = pixels.map(([x, y]) => `M${x - 1} ${y}h3v1h-3zM${x} ${y - 1}h1v3h-1z`).join('')
const fill = pixels.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')
const shine = pixels.filter(([x, y]) => isLit(x, y)).map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')

export const Star = ({ on }: { on: boolean }) => (
  <svg className={`star ${on ? 'on' : ''}`} viewBox="-1 -1 11 11" shapeRendering="crispEdges" aria-hidden="true">
    <path className="edge" d={edge} />
    <path className="fill" d={fill} />
    <path className="shine" d={shine} />
  </svg>
)

/** The same star for an effect, which is not drawn by React. */
export const starMarkup = `<svg class="star on" viewBox="-1 -1 11 11" shape-rendering="crispEdges"><path class="edge" d="${edge}"/><path class="fill" d="${fill}"/><path class="shine" d="${shine}"/></svg>`

/** With this many rounds to win or more, a row of stars gets too long. One star and a number say it instead. */
const TOO_MANY = 5
/** Stars for rounds won, out of all that are needed. */
export const Stars = ({ won, goal }: { won: number; goal: number }) =>
  goal < TOO_MANY ? (
    Array.from({ length: Math.max(goal, won) }, (_, i) => <Star key={i} on={i < won} />)
  ) : (
    <>
      <Star on={won > 0} />
      <i className="star-count">{`${won}/${goal}`}</i>
    </>
  )
/** Which of those stars stands for the newest win, counted from 1. */
export const newestStar = (won: number, goal: number) => (goal < TOO_MANY ? won : 1)

/** How an effect makes a filled star look empty for a while. */
export const EMPTY_STAR = { '--edge': '#0a0d1c', '--fill': '#36426f', '--shine': 'none' }
