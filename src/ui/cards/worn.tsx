import { createContext, useContext, type ReactNode } from 'react'
import type { Game } from '../../data'
import { keyOf } from '../../profile/cards'
import type { Worn } from '../../profile/profile'
import { useProfile } from '../profile/store'
import { isMine, useAtTable } from '../table/people'

/*
 * Which look a card wears. Everybody chooses that for each of their own cards, and the others at the table see it too. Golden is
 * the first look there is.
 */

/** Whose cards these are, by their seat at the table, or what those wear. Without it they are yours. */
type Whose = number | Worn | null
const Owner = createContext<Whose>(null)
export const OwnedBy = ({ of, children }: { of: Whose; children: ReactNode }) => <Owner value={of}>{children}</Owner>

/** `owner` is for a single card that belongs to somebody else than those around it. */
export function useLook(game: Game, tarot: string, owner?: number): string | null {
  const around = useContext(Owner)
  const whose = owner ?? around
  const { looks } = useProfile()
  const people = useAtTable()
  const worn = whose === null || (typeof whose === 'number' && isMine(whose)) ? looks.worn : typeof whose === 'number' ? people[whose]?.worn : whose
  return worn?.[keyOf(game === 'taroker' ? 'tarot' : 'wtarot', tarot)] ?? null
}
