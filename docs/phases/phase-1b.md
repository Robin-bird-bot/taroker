# Phase 1b: New Taroker table

Replace the Phase 1 table with the one in `docs/TABLES.md`. Rules stay the same except for the Joker choice. This brief is the approval: ask any questions first, all together, then build.

## Build
1. **The rail and the fan** as shared pieces, since Warot uses both in Phase 2.
2. **The Taroker table** for all three screen shapes, matching `design/table-prototype.html#taroker`.
3. **Choosing between hands:** the hand finder returns every hand the selected cards can make, each with its breakdown, best first. `applyAction` accepts which one the player chose, and refuses a hand the cards cannot make. Bots always take the best.
4. **Opening a played hand** with its card-by-card list. Get the lines from the scoring breakdown, with a place for multipliers.
5. **Upright phones:** remove the "turn your phone sideways" screen. Make the menu, gallery, preview and settings work upright too.
6. **Not yet in the game:** Tarots, relics, items and Constellations. Keep their places in the layout, but show no dashed boxes, sample cards or round Tarot button until they exist. With one kind of card in the fan, hide the round playing card button too. Let a played hand hold extra cards at its end, ready for Tarots.

## Test
- 2 2 Joker Joker offers Two Pair (24, highlighted) and Four of a Kind (18). Playing the second scores 18
- Changing the selection goes back to the best hand
- No score is shown anywhere before the hand is played
- The fan: hover, select, leave, and return with no flicker. On touch: first tap raises, second picks
- A selected card never covers the number of the card to its right
- Twelve hands on the table, three per player, at every size in `docs/UI.md`
- On both phone shapes, all four columns are visible, the table scrolls to show every hand, and scrolling never picks or opens a card
- On an upright phone, Play and Discard are fully visible and usable with the fan raised
- Rotating the phone in the middle of a game keeps the game

## Done when
Wyatt can play a full game on the new table on his computer and on his phone, both ways up.

## End report
What was built, a short test list for computer and for phone, assumptions made, then questions.
