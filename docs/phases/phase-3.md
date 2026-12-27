# Phase 3: How it feels

Sounds and animation for both games, plus settings and saving. No rules change. This brief is the approval: ask any questions first, all together, then build. Everything is described in `docs/FEEL.md` and working in `design/table-prototype.html`.

## Build
1. **Sound and particles** as shared pieces outside the game code, reusing `design/feel/feel.js`.
2. **Scoring breakdown:** the engine returns the hand's points as ordered steps: each card, each effect and the cards it changed, then the bonus. The show, the opened hand and the log all read the same steps. Later Tarots and Constellations add steps, not new animations.
3. **The Taroker scoring show**, opponents' quick version, picking and discarding.
4. **Warot:** the floating card, the arrow, putting cards down, clashes, explosions by rank, the red side flash, destroyed cards gathering on the discard pile, 2s and Jokers.
5. **Piles, both games:** 3D stacks, with cards drawn from them and discarded onto them.
6. **Endings, both games:** round won, round lost, victory and defeat.
7. **Buttons, both games:** the carved pixel plates in the prototype, in place of plain rectangles.
8. **Fan size:** a slider, on the table on a computer and in settings on phones.
9. **Computer players take their time,** in both games. See `docs/FEEL.md`.
10. **Dragging in the fan:** change it to the glowing line described in `docs/TABLES.md`, in both games, and add the sound for running across the cards.
11. **Settings:** sound, effects, speed and fan size, beside "Show card text".
12. **Save and continue:** the current game is saved on the device after every move. The main menu shows Continue when there is one. A save from an older version that no longer fits is dropped with a short message, never a crash.

## Leave out
Music, Tarots, Constellations and their reveal, coins, portraits.

## Test
- The total at the end of the show always equals the score from the rules code, for every hand type, with and without Jokers
- Skipping at every stage ends with the same table as watching
- Leaving, rotating and starting a new game in the middle of a show leaves nothing behind: no stray numbers, cards or sounds
- You cannot play, discard or pick cards while a show or a deal is running
- With effects off, and with the device set to reduced motion, games play normally
- Reloading in the middle of a show continues from after that move
- It stays smooth on a phone during a Royal Flush
- The glow is always at the gap where the card then lands, including at both ends and in a hand long enough to scroll
- The arrow disappears when the pointer leaves the card, the card is unpicked, or the turn ends
- With the largest fan on every screen shape, Play and Discard can still be pressed, and a Warot lane can still be reached after picking a card
- Pressing Next while the hand is still being destroyed goes straight on, and every card ends in the right pile
- Several explosions close together do not slow the game or distort the sound
- Hidden Warot cards are never sent to the animation code before they are revealed

## Done when
Wyatt plays both games with sound on, on his computer and on his phone, and it feels good to score.

## End report
What was built, a short test list for computer and for phone, anything that ran slowly, assumptions made, then questions.
