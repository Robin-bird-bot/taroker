/** Small pictures in big pixels, in the colour of the words around them. */
const PICTURES = {
  stats: ['......XX', '......XX', '...XX.XX', '...XX.XX', 'XX.XX.XX', 'XX.XX.XX', 'XX.XX.XX'],
  ticket: ['XXXXXXXXXXX', 'X.........X', 'X..XX.XX..X', '...XX.XX...', 'X..XX.XX..X', 'X.........X', 'XXXXXXXXXXX'],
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
  moon: ['...XXX...', '..XXX....', '.XXX.....', '.XXX.....', '.XXX.....', '.XXX....X', '..XXX..XX', '...XXXXX.', '....XXX..'],
  more: ['XX.....XX', 'XXX...XXX', '.XXX.XXX.', '..XXXXX..', '...XXX...', '....X....'],
  // The window of the red flag
  flag: ['X......', 'XXXXX..', 'XXXXXXX', 'XXXXX..', 'X......', 'X......', 'X......'],
  bell: ['...X...', '..XXX..', '.XXXXX.', '.XXXXX.', '.XXXXX.', 'XXXXXXX', '...X...'],
  pals: ['.XX..XX.', '.XX..XX.', '........', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX'],
  shut: ['.........', '.........', 'X.......X', '.X.....X.', '..XXXXX..', '.X.X.X.X.', '.........'],
  del: ['..XXXXXX', '.XX.XX.X', 'XXXX..XX', '.XX.XX.X', '..XXXXXX'],
  cam: ['..XXX....', 'XXXXXXXXX', 'XX.....XX', 'X..XXX..X', 'X..XXX..X', 'XX.....XX', 'XXXXXXXXX'],
  bug: ['X..X..X', '.XXXXX.', 'XX.X.XX', '.XX.XX.', 'XXX.XXX', '.XXXXX.', 'X.....X'],
  ask: ['.XXX.', 'XX.XX', '...XX', '..XX.', '..X..', '.....', '..X..'],
  idea: ['.XXX.', 'XXXXX', 'XXXXX', '.XXX.', '.XXX.', '.....', '.XXX.'],
  // What computer players feel
  bang: ['..XX..', '..XX..', '..XX..', '..XX..', '..XX..', '......', '..XX..', '..XX..'],
  rage: ['.X..X.', '.X..X.', 'XX..XX', '......', 'XX..XX', '.X..X.', '.X..X.'],
  sweat: ['...X...', '..XX...', '..XXX..', '.XXXXX.', '.X.XXX.', '.X.XXX.', '..XXX..'],
  skull: ['.XXXXX.', 'XXXXXXX', 'X..X..X', 'X..X..X', 'XXX.XXX', '.XXXXX.', '.X.X.X.'],
  smirk: ['.........', '.XX...XX.', '.XX...XX.', '.........', '......XX.', '.XXXXXX..', '.........'],
  heart: ['..XX.XX..', '.XXXXXXX.', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'],
  dots: ['.......', '.......', 'XX.XX.XX', 'XX.XX.XX', '.......'],
  flash: ['...X...', '...X...', '..XXX..', 'XXXXXXX', '..XXX..', '.XX.XX.', '.X...X.'],
  stare: ['..XXXX..', '.X....X.', 'X..XX..X', 'X..XX..X', '.X....X.', '..XXXX..'],
}
export type PictureName = keyof typeof PICTURES
export function PixelPicture({ name, label }: { name: keyof typeof PICTURES; label?: string }) {
  const rows = PICTURES[name]
  const path = rows.flatMap((row, y) => [...row].map((pixel, x) => (pixel === 'X' ? `M${x} ${y}h1.02v1.02h-1.02z` : ''))).join('')
  return (
    <svg className="pixel-picture" viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <path fill="currentColor" d={path} />
    </svg>
  )
}
