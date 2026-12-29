import { useEffect, useState } from 'react'
import { TAROTS, type Game } from '../../data'
import { everyPlayingCard } from '../../engine/cards'
import { asItem, cardName } from '../cards/catalogue'
import { updateSettings } from '../settings'
import { Fan, type FanCard } from '../table/Fan'
import { LOW } from '../table/fanLayout'
import { inOrder } from '../table/order'
import { screenStyle, useScreen } from '../table/screen'
import { TableTop } from '../table/TableTop'
import '../taroker/taroker.css'

/** The shared table and fan with any hand. Open #/check/fan/warot/8/4 for 8 playing cards and 4 special ones, and /180 after that for a big fan. Add /1 for straight rows. */
export default function FanCheck() {
  const [, , , game = 'warot', playing = '8', special = '4', size = '100', straight = '0'] = location.hash.split('/')
  const [box, screen] = useScreen()
  const [fan, setFan] = useState(LOW)
  const [picked, setPicked] = useState<string[]>([])
  const [order, setOrder] = useState<string[]>([])
  useEffect(() => updateSettings({ fanSize: +size / 100, straight: straight === '1' }), [size, straight])
  const items = [
    ...everyPlayingCard().slice(0, +playing).map((card) => ({ item: asItem(card), special: false })),
    ...TAROTS[game as Game].slice(0, +special).map((tarot) => ({ item: { kind: 'tarot' as const, id: tarot.id, tarot }, special: true })),
  ]
  const cards: FanCard[] = items.map(({ item, special }) => ({ id: item.id, item, name: cardName(item), special, picked: picked.includes(item.id) }))
  return (
    <main className="taroker-table">
      <div ref={box} className="table-room">
        {screen && (
          <div className={`table tt ${screen.shape}`} style={screenStyle(screen)}>
            <TableTop />
            <Fan
              game={game as Game}
              screen={screen}
              cards={inOrder(order, cards)}
              state={fan}
              onState={setFan}
              onPick={(id) => setPicked(picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id])}
              onArrange={setOrder}
              covered={false}
              takesOut={game === 'taroker'}
              specialName={game === 'warot' ? 'Items' : 'Tarots'}
            />
          </div>
        )}
      </div>
    </main>
  )
}
