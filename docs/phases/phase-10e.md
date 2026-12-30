# Phase 10e: the Reaper, watching, and a fuller tournament board

Asked for by Wyatt, 30 December 2026, after playing the tournament. Belongs to `phase-10c.md`, step 5, and `phase-10d.md`; do those first. No plan mode. Ask Wyatt when something is unclear. Do not put a new version online while he and his friends are playing.

Open `design/table-prototype.html`. Readable code is in `design/feel/`, pictures are in `design/phase-10e/`.

| Step | Read | Code |
|---|---|---|
| 1. The Reaper | `docs/rules/WAROT.md`, "The Reaper"; `docs/FEEL.md`, "The Reaper" | `pairUp`, `newReaper` in `warot-tournament.js`; `REAPER` in `portraits.js` |
| 2. The board | `docs/FEEL.md`, "Tournament board" | `board` in `warot-tournament.js` |
| 3. The thinking icon | `docs/FEEL.md`, "Who is doing what" | `doing`, `THINK`, `crowdHTML` in `warot-tournament.js`; `between` in `warot-tarots-perks-and-log.js` |
| 4. Watching a round while you wait | `docs/FEEL.md`, "Watching a round"; `docs/rules/MULTIPLAYER.md`, "Watching" | `watching.js`, `watching.css` |
| 5. Joining a table as a spectator | `docs/rules/MULTIPLAYER.md`, "Watching"; `docs/MENUS.md` | `front-door-and-room.js`; `SPEC` in `table-hand-and-phone-controls.js` |

A commit after each step. Steps 1 to 3 can go online without 4 and 5.

## 1. The Reaper
- **Nobody rests any more.** Delete resting from the rules, the board and the tests
- He is not a player of the tournament. Make him new for every round he is needed in, as the second side of an ordinary two-player round, and throw him away after it. The two-player rules do not know that he is special; he is played by the same computer player as everyone else
- His pictures: `public/art/portraits/table/22-reaper*.png`, `square/22-reaper.png`, `public/art/playing/pixel/warot/back-black.png`. Leave him out of the character picker, of the characters computer players are given at random, and of the gallery
- Tests, many seeds: with three left, one faces the Reaper each round and everyone does so once in three rounds; at the start of the round he has exactly as many cards, Tarots and attached perks as the player opposite; nobody faces him twice in a row while three are left; with two left he does not come; he is never on the board's rows and never wins; cards a player loses to him are lost as usual, and none of his cards ever get into a player's deck; a draw against him counts for neither

## 2. The board
Wins and losses in place of rounds won, and each Tarot's perks beside it. The rules layer has to count losses as well.

## 3. The thinking icon
What each player is doing is public: `fighting`, `choosing` or `ready`. Send it to everyone in the room. **Never what the choices are or how many are left.**

## 4 and 5. Watching
- One more kind of view beside a player's own: `viewFor(watcher)`. It holds only what lies open to **both** players of a round. No hands, no face-down cards, no deck order, no choices. Write the test first: for many seeds and every step, the text sent to a watcher holds no secret card
- A player who waits in a tournament gets the same watcher's view of the other round. **They are still in the tournament and may meet these players next,** which is why this view is so strict
- The page has a small table of its own for this, because its other rounds are made up. **In the game, use the ordinary table** without a hand and buttons, fed with the watcher's view
- Watchers are connections of the room without a seat. They never hold up the game: never waited for, no Ready
- The room counts them and sends everybody the number

## Try it in the prototype
- **The Reaper, board, thinking, watching while you wait:** Warot, Multiplayer, New Table, wait until two friends sit down, Start with three. Or in a Warot game: Test, "Tournament". Win your round quickly: the board stays open with "Watch" beside the other round
- **Spectator:** Multiplayer, a table with an eye. Warot's list has a tournament and a game of two, Taroker's list has one table
- **At your own table:** "Watch" and "Take a Seat" in the row with the eye

## Assumptions, for Wyatt to change
Written as rules and marked **[assumed]**. List them in your report.
1. Rounds against the Reaper count as wins and losses, and you pick a card afterwards as always
2. The Reaper's Tarots and perks are random. Only their number is the same as yours, and each perk works for as many ranks as yours
3. The Reaper goes away when only two players are left, and cannot win the tournament
4. Watchers see no face-down cards, also when they are not in the tournament
5. A password also applies to watchers who come from the list
6. Playing without the host: if the host watches instead of playing, they stay host and can still start

## Write into the project's own notes
**`ROADMAP.md`:** this phase after 10d.

**`DECISIONS.md`,** 30 December:
| | |
|---|---|
| Warot tournament: odd number of players | Nobody rests. The odd one plays the Reaper, a black Death with as many cards, Tarots and perks as they have |
| Warot tournament: board | Wins, losses, cards left, Tarots with their perks |
| Watching | Tables that are being played can be watched, in both games. In a tournament you can watch the other round while you wait. Only what both players can see is shown |

## Report
What was built, a short test list for computer and for phone, the assumptions, then questions.
