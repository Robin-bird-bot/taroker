import { useOnline } from '../online'
import { PixelPicture } from './PixelPicture'

/** On the table's edge: how many people look on without a seat. Never who they are, and they do not see it themselves. */
export function Eyes() {
  const online = useOnline()
  const count = online && online.you >= 0 ? (online.table?.news.eyes ?? 0) : 0
  if (count === 0) return null
  return (
    <span className="eyes" role="img" aria-label={`${count} watching`}>
      <PixelPicture name="eye" />
      <b>{count}</b>
    </span>
  )
}
