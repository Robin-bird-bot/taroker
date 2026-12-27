# Phase 5: Warot Tarots, perks, mana and the new log

20 of the 22 Warot Tarots, the first 22 perks, mana, shields, picking cards between rounds, and a detailed log. For people and for computer players. Start only when phase 4 is done. This brief is the approval: ask any questions first, all together, then build.

Everything here works in `design/table-prototype.html#warot`. Press Test to call up any Tarot or perk, fill the mana, add shields, open the picks, or set up two perks on one number. Copy how it looks, moves and sounds. Its rules code and Ash's choices are stand-ins; the rules are in `docs/rules/WAROT.md`.

## Files
| What | Where |
|---|---|
| Rules | `docs/rules/WAROT.md`, from "Tarots and perks" to the end |
| Tarot text and slots | `src/data/warot-tarots.json` |
| Perks in this phase | `src/data/warot-perks.json` |
| Art | `public/art/warot/`: perk cards by suit (100 x 140, rank and words go on top), slots empty and filled, rank numbers and suits as one-colour shapes, shields, mana, attack and defense icons, the Hidden and Mine marks |
| Animation and sound | `docs/FEEL.md`, "Warot Tarots and perks", and `design/feel/` |
| How it sits on the table | `docs/TABLES.md`, "Warot" |
| Pictures | `design/warot-phase-5/` |
| Wyatt's notes | `docs/rules/source/warot-notebook-2026-12.md`. For lookup only |

## Build
1. **Attack and defense in the engine.** One function works out both numbers for a card and returns every change with its source. The numbers on the cards, the fight, the hover windows and the log all read that one list.
2. **Mana and shields.**
3. **Perks** as small entries looked up by id: numbers, and what happens when the card is played, attacks, dies or kills. Perks with a cost are used from the card, like a 2. Using a Mine does not end the turn.
4. **The 20 Tarots**, also looked up by id. Justice, Death and the Devil have a Use button.
5. **Lanes** are a list, not a fixed three. The World adds a fourth. The Tower marks one lane each round.
6. **Glowing and Hidden cards.** `viewFor` must leave out a Hidden card's rank even during a fight and in the discard pile.
7. **Pending choices**, saved with the game: the first Tarot, the pick after each round, which perk keeps a number, Temperance, Judgement, the Chariot, and Death's and the Devil's target.
8. **Picking and attaching:** the pick screen with its button to look at your own Tarots, the Tarots and perks screen, deleting, and choosing between two perks on one number.
9. **Hover windows** for Tarots and for cards changed by a perk.
10. **The log**, with its three views: everything, only fights, and simple text. The view the player chose is remembered on the device. Taroker's log gets the alternating background too.
11. **Putting cards down:** double tap, and the outlined next lane in the opening.
12. **All 20 animations**, the moving film over a card with a perk, the burning Sun card and the Tower's lane.
13. **Computer players** pick and attach perks, spend mana, put a strong card in their Tower lane, go for the player's Tower lane a little more often, and attack cards they can see when they would win. They only use what `viewFor` shows them.
14. **The Test panel** for Warot, like the prototype's, only when running on Wyatt's computer.

## Leave out
Wheel of Fortune and Hierophant (coins and items), the other 14 perks for 4 to 10, all perks for Ace, 2, 3, Jack, Queen and King, spells, items, coins and the auction. Do not offer them in the picks. The data and slots should make them easy to add: they come in the next update.

## Rules that are easy to get wrong
- The attacker compares its **attack** with the other card's **defense**. Two equal numbers follow the old tie rules
- An Ace still beats any face card and a Joker still loses, whatever the numbers say
- A shield takes the whole attack, even when it breaks. An attack equal to the shield breaks it. Death ignores shields
- The Lovers set both numbers to 11, before other changes. Glass Cannon counts last
- Justice, Death, Lash Out and Necromancer take the turn. The Devil does not, and works once per turn
- Mana empties after each round. So do Infinite's losses, Scout's losses, Curse, shields, Glowing and Hidden
- The first turn of a round is also "the start of a turn"
- The Tower's lane is chosen before the opening cards are placed, and both players see it
- Hidden beats everything that reveals cards, a Joker included
- Temperance and Judgement happen only after checking whether the game is over
- With a full mana bar, red turns a blue one white and blue turns a red one white
- An armed Mine is secret: `viewFor` leaves it out for the other player, and nothing is logged for them
- Overlays, numbers and marks on a dealt card stay hidden until the card has landed

## Test
- Every Tarot and every perk, each with at least one worked example, and pairs that touch the same number
- For every fight, the starting number plus the changes in the log equals the number used, and no number goes below 0
- Nothing about a face-down or Hidden card of the other side can be found on screen, in the log or in `viewFor`
- Two perks on one number: old one kept, new one kept, one number each, a perk left with no numbers, and cancelling
- No card is ever lost or copied, and mana stays between 0 and 4
- Reloading, leaving or turning the phone during a pick, a choice and an animation
- One tap, double tap and dragging in both games. In the opening a quick double tap puts down one card, and tapping a raised card on a sideways phone never also taps the lane behind it
- 1,000 bot-only games all finish, and every Tarot and perk is used in them
- It stays smooth on a phone with two Glowing cards and both Tower lanes on screen

## Done when
Wyatt can play a full game of Warot with these Tarots and perks, on his computer and on his phone, and can read in the log why every fight ended the way it did.

## End report
What was built, a short test list for computer and for phone, anything that ran slowly, assumptions made, then questions.
