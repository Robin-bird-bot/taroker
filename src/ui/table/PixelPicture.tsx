/** Small pictures in big pixels, in the colour of the words around them. */
const PICTURES = {
  crown: ['X...X...X', 'XX.XXX.XX', 'XXXXXXXXX', 'XXXXXXXXX', '.........', 'XXXXXXXXX'],
  chip: ['.X.X.X.', 'XXXXXXX', '.X...X.', 'XX.X.XX', '.X...X.', 'XXXXXXX', '.X.X.X.'],
  plug: ['..X.X..', '..X.X..', '.XXXXX.', '.XXXXX.', '..XXX..', '...X...', '...X...'],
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
