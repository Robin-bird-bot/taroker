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

/** How an effect makes a filled star look empty for a while. */
export const EMPTY_STAR = { '--edge': '#0a0d1c', '--fill': '#36426f', '--shine': 'none' }
