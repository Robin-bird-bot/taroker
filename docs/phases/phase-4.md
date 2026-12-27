# Phase 4: Taroker Tarots and Constellations

The 22 Tarots at 1 star and the 25 Basic Constellations, for people and for computer players. Start only when phase 3 is done. This brief is the approval: ask any questions first, all together, then build.

Everything here works in `design/table-prototype.html`. Press Test to call up any Tarot or Constellation. Copy how it looks, moves and sounds. Its rules code and bots are stand-ins; the rules are in `docs/rules/TAROKER.md`.

## Files
| What | Where |
|---|---|
| Rules, including how each Tarot may be played | `docs/rules/TAROKER.md` |
| Tarot text | `src/data/taroker-tarots.json` |
| Constellation text, colour, stars and lines | `src/data/constellations.json` |
| Constellation art, 137 x 187 | `public/art/constellations/pixel/`: `<id>.png` for the reveal, `-figure` the outline, `-shadow`, `-card` |
| Animation and sound | `docs/FEEL.md`, `design/feel/` |
| How it sits on the table | `docs/TABLES.md` |

Star positions are on the same 137 x 187 canvas as the art. Ignore the Rising and Ascended columns in `docs/rules/source/`; they are for phase 6.

## Build
1. **Effects in the engine.** Each Tarot and Constellation is one small entry looked up by id. An entry can change card values, the hand's score, hand size, or the number of play and discard turns, or ask for a choice. Scoring returns every change as a step with its source, and the show, the opened hand and the log read the same steps.
2. **Pending choices** for Magician, High Priestess, Justice, Hanged Man and Sun. Saved with the game, so reloading in the middle returns to the choice.
3. **The Constellation deck.** One card a round, revealed before anyone draws. The winner keeps it. Reshuffle when it runs out.
4. **Tarot decks.** Everyone has their own 22. Deal 3 at the start and draw 1 after each round.
5. **The four ways to play a Tarot:** by itself, with the hand being played, on a hand on the table, and at a player. Clicking and dragging both work.
6. **Hands that change after they are played.** Keep what each Tarot did, so Strength can undo it and The World can reach hands played later.
7. **Reveal, table, background glow and all 22 animations.**
8. **Computer players** use all 22. They attack the leader or whoever they can hurt most, sometimes help their own hands, hold cards back when there is little to gain, and take the Constellation into account when choosing hands. Use the thinking pauses from phase 3.
9. **Endings, both games:** these changed after phase 3 was written. Round won bobs instead of circling and has twinkling stars instead of confetti, and "Click to continue" replaces the Next button. See Endings in `docs/FEEL.md`.
10. **A Test panel** like the prototype's, only when running on Wyatt's computer, to call up any Tarot or Constellation.

## Leave out
Star levels, choosing your deck, Rituals, Burdens, Rising and Ascended, Planets, Anomalies, Warot Tarots.

## Rules that are easy to get wrong
- **Number cards** are 2 to 10. A first version of The Empress skipped them completely
- **Crux** stops every Tarot, for everyone, all round
- **Centaurus** gives a fourth play turn. **Taurus** counts for the last hand of the round, whichever number that is
- **Andromeda** looks at the whole hand: a number card in it keeps the face cards' value
- **Wheel of Fortune** uses one turn. It does not end the round
- **Hermit and The World** only go on a High Card
- **Sun and Justice** affect hands being held, never hands already on the table
- **The Devil's** face cards leave your hand, stay with that hand, score nothing, and are not part of the poker hand
- Taking from a card stops at 0, and the numbers shown must be what was really taken

## Test
- Every Tarot and every Constellation, each with at least one worked example
- Every Tarot on, and with, each kind of hand it is allowed on, and refused where it is not
- Strength after every other Tarot; The World before and after a matching hand is played
- No card is ever lost or copied: count every player's 54 cards and 22 Tarots after every action
- Empty draw piles, empty hands, and no legal target
- Reloading, leaving or rotating during a reveal, a choice and an animation
- The score shown at the end always equals the score from the rules, with effects full, calm and off
- 1,000 bot-only games all finish, and every Tarot is used by bots in them
- Continuing from every ending in both games by click, tap and key: it goes on once, a click never also picks a card, and turning the phone while it waits does not lose it
- It stays smooth on a phone during the High Priestess, Temperance and Moon

## Done when
Wyatt can play a full game with all 22 Tarots and every Basic Constellation, on his computer and on his phone.

## End report
What was built, a short test list for computer and for phone, anything that ran slowly, assumptions made, then questions.
