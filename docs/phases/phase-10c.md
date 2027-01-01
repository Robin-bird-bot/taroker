# Phase 10c: quick update from the first playtest

Asked for by Wyatt, 30 December 2026. **Do this now, before anything else on the roadmap.** Finish the small step you are on, commit, then start here. There is no plan to approve, so do not use plan mode. Ask Wyatt questions whenever something is unclear, also in the middle.

**Do not put a new version online while Wyatt and his friends are playing.** Ask first. Steps 1 to 4 can go online without step 5.

Open `design/table-prototype.html` and look at every step there. Readable code is in `design/feel/`, pictures are in `design/phase-10c/`.

| Step | Read | Code |
|---|---|---|
| 1. Icon | `docs/TABLES.md`, "Icon in the browser tab" | |
| 2. First screen | `docs/MENUS.md`, "First screen" | `main-menus.js`, `main-menus.css` |
| 3. Keys | `docs/TABLES.md`, "Keys" | end of `turns-and-keys.js` |
| 4. Turns in Taroker | `docs/FEEL.md`, "Taroker: whose turn, and what the others do" | `turns-and-keys.js`, `.css`; `bot` and `others` in `table-hand-and-phone-controls.js` |
| 5. Warot tournament | `docs/rules/WAROT.md`, "Tournament"; `docs/FEEL.md`, "Tournament board"; `docs/rules/MULTIPLAYER.md` | `warot-tournament.js`, `.css`; `front-door-and-room.js` |

## 1. Icon
Replace the five picture files. The yellow is gone. The tab icons are see-through; the ones for a phone's home screen have the menu's dark purple, because an iPhone paints see-through parts black. Browsers keep old icons for a long time: add `?v=2` to the three links in `index.html`.

## 2. First screen
When a side lit up, its characters rose and showed a gap below them. They now rest 1.1 u lower and rise into place. On an upright phone the Magician and High Priestess also stand lower, so nobody ends above the slanted line.

## 3. Keys
Space, A or left arrow, D or right arrow, in both games.

## 4. Turns in Taroker
- Everyone else dimmed, a light along the table's edge under the player whose turn it is, "Your turn" or "Tower's turn" in the box above Play and Discard
- "Your turn" across the table for just over a second when it comes round to you. Nothing waits for it
- The others' cards: backs come up in front of them, rise when picked, fall off when discarded, and fly to the table turning over when played
- **Online, for real people:** a device sends which places in its hand are raised, as in `MULTIPLAYER.md`, "What others see of your hand". Never which cards
- The rules code must hand the screen what happened in order: each discard with its places, then the hand with its places. If the action log does not have the places yet, add them. Places only, for everyone but the player themselves

## 5. Warot with three or four players
The largest step. Suggested order, a commit after each:
1. `src/games/warot/tournament.ts`: a layer **around** the two-player game. It keeps for each player their deck, lost cards, Tarots, perks and rounds won, makes the pairs, starts a two-player round for each pair with what those two own, and takes the results back. The two-player rules do not change and do not know about it
2. Tests: with four everyone meets everyone once in the first three rounds; with three everyone rests once in the first three; nobody rests twice in a row while somebody else has rested less; a player without cards is out; bot-only tournaments with many seeds always end; nothing is lost or doubled when cards go in and out of a round
3. The board, with computer players on one device
4. The table: up to four seats, the title "Warot Tournament" from three seats on
5. Online: two rounds at the same time in one room. The seam to the table stays a two-player game. `viewFor` gives a player their own round and the public numbers of everyone

In the prototype: Warot, Multiplayer, New Table, wait until two friends sit down, Start. Or in a Warot game: Test, "Tournament". The rounds you do not see are made up there; the real game plays them properly, also between two computer players.

## Assumptions, for Wyatt to change
They are written as rules in `WAROT.md` and marked **[assumed]**. Build them so that each is easy to change, and list them in your report.
1. The tournament goes on until only one player has cards left. Rounds won do not decide it
2. With three players one rests each round: no cards lost, no card picked
3. The player who lost their last round picks who goes first. If both lost or neither did, a coin decides
4. Someone who is out can watch the board until the end
5. Everyone picks their first Tarot before the first board, so that it can be seen there

## Report
What was built, a short test list for computer and for phone, the assumptions, then questions.

## Write into the project's own notes
`DECISIONS.md`, `ROADMAP.md` and `CLAUDE.md` are not in this package, because you have been writing in them. Please add:

**`ROADMAP.md`:** this phase after 10b, with the five steps. After it, in this order: **Warot items and economy** (spells, stratagems, spoils and the auction; Wyatt is designing it now, do not start it), **computer difficulty and behaviour for both games, the shop and progress, Taroker's star cards, the campaigns.**

**`DECISIONS.md`,** 30 December:
| | |
|---|---|
| Icon | The Magician without the yellow behind him |
| Keys | Space goes round: only playing cards, only Tarots or items, both. A or left: playing cards. D or right: Tarots or items |
| Taroker: whose turn | The others are dimmed, a light under the player, "Your turn" across the table |
| Taroker: the others' hands | Backs of their cards rise as they pick, fall as they discard, and come down onto the table as a hand |
| Warot with 3 or 4 | A tournament: everyone meets everyone in turn. A board with rounds won, cards left and Tarots comes before every head to head |
