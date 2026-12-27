# Phase 1c: Table additions

Changes to the Taroker table from Phase 1b. No rules change. This brief is the approval: ask any questions first, all together, then build. Everything here is described in `docs/TABLES.md` and working in `design/table-prototype.html`.

## Build
1. **Whose turn it is:** light up the current player's portrait.
2. **Round line:** "Round 1" in small text set into the table's top line, with room for the Constellation's name later.
3. **"?" button** with the list of poker hands. Take the names and bonuses from the rules code, so the list can never disagree with the scoring.
4. **Draw and discard piles** with counts. Clicking the discard pile shows what is in it.
5. **Log button** and panel, using the engine's action log. Build it as a shared piece, since Warot uses it in Phase 2.
6. **2, 3 and 4 players:** the columns share the table's width.
7. **Play and discard symbols** that work for any number. Each discard symbol is one discard turn.
8. **Simpler table edge**, replacing the pixel rail.
9. **Drag cards to rearrange the fan**, replacing the Sort button.
10. **Played hands:** one steady size, with a colour outline right against the cards.

## Leave out
Constellations, Rituals, relics, items and Tarots. Show no empty spaces or buttons for them yet.

## Test
- Each player gets exactly 2 discard turns per round. Discarding 1 card or 5 cards both use one turn
- Dragging with a mouse and by touch, including in a hand long enough to scroll. A drag never selects a card, and a click never moves one
- The player's order survives playing, discarding and drawing
- The lit portrait matches whose turn it is, including during bot turns and the tiebreak
- The hand list matches the bonuses in `docs/rules/TAROKER.md`
- `viewFor` never sends the draw pile's order or contents, only its count
- Symbols with 0, 1, 3, 5, 6 and 10 left
- Every panel fits, and scrolls if it must, at every size in `docs/UI.md`
- 2, 3 and 4 players at every size

## End report
What was built, a short test list for computer and for phone, assumptions made, then questions.
