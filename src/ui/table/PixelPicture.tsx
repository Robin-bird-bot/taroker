/** Small pictures in big pixels, in the colour of the words around them. */
const PICTURES = {
  crown: ['X...X...X', 'XX.XXX.XX', 'XXXXXXXXX', 'XXXXXXXXX', '.........', 'XXXXXXXXX'],
  chip: ['.X.X.X.', 'XXXXXXX', '.X...X.', 'XX.X.XX', '.X...X.', 'XXXXXXX', '.X.X.X.'],
  plug: ['..X.X..', '..X.X..', '.XXXXX.', '.XXXXX.', '..XXX..', '...X...', '...X...'],
  pen: ['.....XX', '....X.X', '...X.X.', '..X.X..', '.X.X...', 'XXX....', 'XX.....'],
  lock: ['.XXX.', 'X...X', 'X...X', 'XXXXX', 'XX.XX', 'XX.XX', 'XXXXX'],
  unlock: ['.XXX.', 'X...X', '....X', 'XXXXX', 'XX.XX', 'XX.XX', 'XXXXX'],
  gallery: ['XXXXX....', 'X...X.XX.', 'X.X.X..XX', 'X.X.X..XX', 'X.X.X..XX', 'X...X.XX.', 'XXXXX....'],
  gear: ['...XX...', '.XXXXXX.', '.XX..XX.', 'XX....XX', 'XX....XX', '.XX..XX.', '.XXXXXX.', '...XX...'],
  bag: ['..XXX..', '.X...X.', 'XXXXXXX', 'XXX.XXX', 'XX.X.XX', 'XXX.XXX', 'XXXXXXX'],
  check: ['......X', '.....XX', 'X...XX.', 'XX.XX..', '.XXX...', '..X....'],
  swords: ['XX.....XX', 'XXX...XXX', '.XXX.XXX.', '..XXXXX..', '...XXX...', 'X.XXXXX.X', '.XXX.XXX.', '.XX...XX.', 'X..X.X..X'],
  lens: ['.XXX....', 'X...X...', 'X...X...', 'X...X...', '.XXXX...', '....XX..', '.....XX.', '......X.'],
  gaze: ['....XXXXX....', '..XX.....XX..', '.X...XXX...X.', 'X...XXXXX...X', '.X...XXX...X.', '..XX.....XX..', '....XXXXX....'],
  eye: ['..XXXXX..', '.X.....X.', 'X..XXX..X', 'X..XXX..X', 'X..XXX..X', '.X.....X.', '..XXXXX..'],
  link: ['.XXX....', 'X...X...', 'X..XXXX.', 'X.X.X..X', '.XXXX..X', '...X...X', '....XXX.'],
}
export function PixelPicture({ name, label }: { name: keyof typeof PICTURES; label?: string }) {
  const rows = PICTURES[name]
  const path = rows.flatMap((row, y) => [...row].map((pixel, x) => (pixel === 'X' ? `M${x} ${y}h1.02v1.02h-1.02z` : ''))).join('')
  return (
    <svg className="pixel-picture" viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <path fill="currentColor" d={path} />
    </svg>
  )
}
