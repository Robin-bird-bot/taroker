import { PixelPicture } from '../table/PixelPicture'
import './tickets.css'

/** An amount of tickets. `isMine`: your balance, in its golden frame. `isDear`: more than you have. */
export const Tickets = ({ count, isMine, isDear }: { count: number; isMine?: boolean; isDear?: boolean }) => (
  <span className={`tickets ${isMine ? 'mine' : ''} ${isDear ? 'dear' : ''}`} role="img" aria-label={`${count} tickets`}>
    <PixelPicture name="ticket" />
    <b>{count.toLocaleString('en-US')}</b>
  </span>
)
