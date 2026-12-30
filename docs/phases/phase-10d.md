# Phase 10d: one screen for picking a card and placing perks (Warot)

Asked for by Wyatt, 30 December 2026. Belongs to `phase-10c.md`: do it after step 4 there and **before step 5, the tournament**, because it decides when players wait for each other. If the tournament is already begun, do this right after the commit you are on. No plan mode. Ask Wyatt when something is unclear. Do not put a new version online while he and his friends are playing.

Read `docs/rules/WAROT.md`, "Between rounds", and `docs/FEEL.md`, "Picking a card and placing perks". Code: `kit`, `between` in `design/feel/warot-tarots-perks-and-log.js` and `design/feel/warot-pick-and-perks.css`. Pictures: `design/phase-10d/`. In `design/table-prototype.html`: win or lose a Warot round, or Test, "Win picks from 3".

## Build
1. **One step in the rules.** After a round each player owes one answer that covers both: the card they take, then any attaching and deleting, then Ready. Both players do this at the same time and nobody waits until they press Ready. If these are two pending choices now, make them one phase in which each player has their own list of things to do. What one does never holds up the other
2. **Wait once,** after both are Ready. Whoever is first sees the usual three dots with "Ready". In a tournament they see the board
3. The state after every single step is kept, so a reload comes back to the same place: card already taken, perks where they were put
4. **The new screen,** in place of the two old ones and the "Your Tarots" button
5. Bigger slots and the exclamation mark, also where Tarots and perks are only looked at during a game (without the mark there)
6. Tests: a perk can go straight from the choices into a slot; taking is final; Cancel in "Which perk keeps the 7?" takes nothing; more than three Tarots cannot be Ready; both orders of being Ready end in the same state; computer players still finish

## Write into the project's own notes
**`DECISIONS.md`,** 30 December: "Warot, between rounds: picking a card and attaching perks is one screen and one wait. Slots are large and under their Tarot. A perk that fits an empty slot has an exclamation mark."
**`ROADMAP.md`:** this phase beside 10c.
