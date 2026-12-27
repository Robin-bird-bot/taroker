# Phase 5b: the other Warot perks

40 more perks, which makes 62, and some changes to what phase 5 built. Start only when phase 5 is done. This brief is the approval: ask any questions first, all together, then build.

Everything here works in `design/table-prototype.html#warot`. Press Test to get any perk, with a card it fits. Copy how it looks, moves and sounds. Its rules code and Ash's choices are stand-ins; the rules are in `docs/rules/WAROT.md`.

## Files
| What | Where |
|---|---|
| Every perk: suit, ranks, cost, short and exact text | `src/data/warot-perks.json` |
| Rules, and what was settled or assumed | `docs/rules/WAROT.md`, from "The other perks" to the end |
| Tarot text (the Devil changed) | `src/data/warot-tarots.json` |
| New art | `public/art/warot/`: lamb, bomb, m-eye (the other side can see this card), m-taunt |
| Animation and sound | `docs/FEEL.md`, "The big perks", and `design/feel/warot-tarots-perks-and-log.js` |
| Pictures | `design/warot-phase-5b/` |

## Changes to phase 5
1. **Chariot:** never asks or shuffles once the round is over. The cards turn face down and change places for show; the real order is decided separately. `viewFor` must not reveal the new order of face-down cards to the other player.
2. **Devil:** a Jack, Queen or King gives 4 red mana instead of 2. Bots use it too.
3. **Sideways phone:** picking a card lowers the hand, so it does not cover the lanes.
4. **A 2 that changes** stays Glowing or Hidden, and keeps a shield.

## Build
1. **Perks for one rank:** Ace, 2, 3, Jack, Queen and King have 4 each. They always have one rank. The Lovers can hold any Queen perk in any slot, and several at once; they all work.
2. **Numbers that depend on other cards:** Linked, Tank, Inspiring, Beloved, Supportive and Tyrant. In a fight only: Trickster, Theft, Revolutionary, Unyielding and Mage Hunter. All of them return their source, so the windows and the log stay right.
3. **Effects that run out:** give each one a number of its owner's turns, or the round. Shapeshifter and Knight remember the real card and always turn back, also when the card dies.
4. **One way of dying** for fights, Counter, Lash Out, Death and Time Bomb: first a Lamb may take its place, then the effects of the death, then Counter, Backup and Knight. The round is only checked after that, because Backup can save it.
5. **More pending choices**, saved with the game: Counter, Backup, Bodyguard, Lamb, Relentless, Commander, Knight, Devouring, Shapeshifter and Intel. The player whose card it is chooses, also during the other player's turn. Show only the perk's name and a Skip button, outline the lanes that can be picked, and dim the hand cards that cannot.
6. **Perks used from the hand:** Ranged, Subterfuge and Shield Pack. Pick the card, then the lane, or drag it there. This also works when all lanes are full.
7. **Taunt** limits which cards can be attacked, and is checked by the rules, not only the screen.
8. **Cards that stay revealed** for the round: Ambush, Trap, Taunt and Time Bomb. A Hidden card can never be revealed. The owner sees an eye mark on them.
9. **The big animations**, and a flash in the suit's colour for the rest.
10. **Computer players** use all of them. They keep a Lamb for a better card, prefer Ranged with a strong card, and use Organize when at least two lanes meet.

## Leave out
Thaw and Shrug Off (spells), Wheel of Fortune and Hierophant (coins and items).

## Rules that are easy to get wrong
- Using a perk takes the turn, except Mine, Subterfuge, Swift Shift, Mighty and Devouring
- **Ranged** never dies, earns no mana, and leaves the hand only in the animation. A tie does nothing
- **Lamb** is secret. The other player only learns that a perk was used, and sees the mana go. It is shown when it dies
- **Trap** is +5 until its first attack, then 5 below normal
- **Linked** replaces the defense, it does not add
- **Shapeshifter** follows the perks of the card it copies while it is a copy
- **Kamikaze** only when the Ace attacks. **Cautious** only when it defends, against 8, 9 and 10
- **Time Bomb** and Death are not "killed by a card": Curse, Poisoner and Mine do nothing, but Counter, Backup and Knight work
- **Face cards** are Jack, Queen and King, not Ace
- **Sore Loser** only after a round that was lost, not one nobody won
- **Devouring** rounds up, once per turn, and adds up during the round

## Test
- Every perk, each with at least one worked example, and every pair that can touch the same number or the same death
- A Lamb, a Mine, Backup and Counter all going off in one fight, on both sides
- Counter killing a card with Counter, and Relentless meeting Backup
- Shapeshifter and Knight cards that die, return to hand, go through a 2, or are still changed when the round ends
- The numbers in the log always add up, with every perk in play
- Nothing in `viewFor`, the log or the windows gives away a Lamb, a Mine, a face-down card, or the order after a Chariot shuffle
- No card is ever lost or copied, and mana stays between 0 and 4
- Reloading or turning the phone during every choice, also one made in the other player's turn
- 1,000 bot-only games all finish, and every perk is used in them. Report which perks win far more or less than the rest; Relentless is the one to watch

## Done when
Wyatt can play Warot with all 62 perks, on his computer and on his phone.

## End report
What was built, a short test list for computer and for phone, how often each perk was on the winning side, assumptions made, then questions.
