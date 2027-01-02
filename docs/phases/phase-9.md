# Phase 9: tickets, shop, packs, decks, name colors, stats

Decided with Wyatt, 1 January 2027. **Comes after phase 7b.** No plan mode. Ask Wyatt when something is unclear, but go on with the other steps meanwhile. **When a step is done and all tests pass: commit, merge, push and put it online yourself,** then open the live game and check it. Roll back at once if it is broken.

The looks (suits, card designs, card backs, kill effects) are being designed while you build this, and come as the next update. So the Daily page stays **out of stock,** and the Mystery pack sold out.

| Step | Read | Code in `design/feel/` |
|---|---|---|
| 1. Small things | below | `computer-players.js`, `character-lines.js`, `color-picker.js`, `portrait-colors.js`, `portraits.js`, `.css` |
| 2. The profile | `docs/SHOP.md`, "Where things are kept" | |
| 3. Stats | `docs/STATS.md` | `stats.js`, `.css` |
| 4. Main menu, modes | `docs/MENUS.md`, "Main menu"; `docs/DECKS.md`, "Modes" | `main-menus.js`, `.css`, `front-door-and-room.js`, `.css`; `MODES_`, `modeHtml` in `shop.js` |
| 5. Tickets and bounties | `docs/SHOP.md` | `BOUNTY`, `bountyHtml`, `collect` in `shop.js` |
| 6. Decks, Taroker | `docs/DECKS.md` | `decks.js`, `.css`; `dkList` in `taroker-rituals-rules.js`, `taroker-themed-tarots.js`, `table-hand-and-phone-controls.js` |
| 7. Decks, Warot | `docs/DECKS.md`, "Decks in Warot" | none: not in the prototype |
| 8. Shop and packs | `docs/SHOP.md` | `shop.js`, `.css`, `shop-tent.js`, `shop-pack-opening.js` |
| 9. Name colors | `docs/NAME-COLORS.md` | `name-colors.js`, `name-colors-warot.js`, `.css` |

**Open `design/table-prototype.html`.** Everything except Decks in Warot works there, with made-up progress. Buttons that begin with "Test" are only there: unlock all, golden, restock. Pictures for computer, sideways and upright phone: `design/phase-9/`. Copy how it looks, moves and sounds.

Each step can go online by itself. Steps 5 to 9 need step 2. **Do not open the shop before step 6 is online:** cards from packs need a deck to go into. Until then the stall stays closed as it is.

## 1. Small things
- **What computer players say now comes from their character,** the same in both games, no longer from their archetype (Wyatt). 23 characters, the Reaper too: `src/data/character-lines.json`. Pictures, rules and the setting stay. A line must not give away a Random archetype: with this it cannot any more
- **Choosing colors** as squares with names, and a wheel: `docs/NAME-COLORS.md`, last part. Saved colors stay as they are

## 2. The profile
- People who already play keep everything: name, character, colors, settings. They get a profile the first time they open the new version, with the starting cards and tickets, and notice nothing
- Nothing may be lost: a purchase is saved with all its cards, or not at all. Two devices on the same profile at the same time: the server's order counts
- What a profile holds, so that the next update fits in: tickets; cards with their number; decks for each game; **looks owned; which look each card wears** (golden is the first); worn name color; counts for tasks, bounties and stats; what is still open (a pack with a choice)
- **Never ask Wyatt for a password, token or key,** and never write one into a file. The secret of a profile is made by the device itself
- Not built now: accounts, buying with money, trading, gifts

## 7. Decks in Warot
Rules first, in `src/games/warot/`, seeded, through `applyAction`, with tests, then the screens. What a player sees in an auction lot is a **secret:** it belongs into `docs/rules/MULTIPLAYER.md`, "Secrets of the items", and a test compares what every device is sent. On the cloth everybody sees the kind and the minimum bid of a lot, and their own card in it. When it is won, the others only see its kind.

## Art and data
- `public/art/shop/`: keepers, packs, frames and signs of the tent, things on the counter (`decor.png` with its map `decor.json`), menu pictures (`tabs.png`, five of 26 x 22 side by side)
- `src/data/`: `shop.json`, `bounties.json`, `name-colors.json`, `shopkeeper-lines.json`, `character-lines.json`, `deck-rules.json`
- Burning town and tent are drawn by code (`shop-tent.js`), 9 pictures a second

## Tests
- **Money:** every way to earn and spend, twice the same request, connection lost in the middle, two devices. Tickets never go below 0 and never appear from nothing
- 100,000 packs of each kind: always the right number and kinds of cards, never a fifth copy, one rank or one suit where it says so, one golden Tarot in twenty. An almost full and a full collection
- A pack with a choice: reload at every moment
- Every bounty and every task is counted by a played-out example, and by one that nearly fits but must not count
- Decks: each rule at its edge (21 Tarots with 7 Burden ones; strength 230 and 231), losing nothing when a rule changes
- 500 games with bots in Decks mode for both games, all end
- Nobody is sent another deck, or what another sees in a lot
- Old saves, old rooms and old tables still work
- In a real browser on all three screens: earn, collect, buy, open, pick, build a deck, play with it, wear a color, move to another device. Also with Effects off
- The shop and a pack opening run at 55 or more pictures a second on a phone

## How much is earned
Write `npm run economy`: it works out from the stats or from bot games how long games take, how many tickets an hour of playing brings (only losing, winning half, with and without bounties), and how long each thing in the shop takes to earn. Put the table in the report. **Suggestions only.** Prices are Wyatt's decision.

## Assumptions, for Wyatt to change
1. 100 tickets to start with
2. The bonus for opponents counts once for each game, for the strongest at the table
3. Bounties change at midnight of your own time. Finished ones you forgot are paid by themselves
4. Games alone are reported by the device and not checked further
5. Around-the-character effects are not shown at the table during a game
6. Golden is off until you switch it on
7. In Warot's Decks mode: a random card when your deck has run out of a kind; how the minimum bid of a perk is found
8. How many copies computer players have in their decks
9. Names of the shopkeepers are not shown

## Write into the project's own notes
- `CLAUDE.md`, "Where things are": `docs/SHOP.md`, `DECKS.md`, `NAME-COLORS.md`, `STATS.md`. Add one line on working with him, in place of the older one about asking questions: **he may be asked at any time, and steps go online without asking**
- `ROADMAP.md`, `DECISIONS.md`: what is in the copies that come with this update. Keep rows of your own that are not in them

## Report
What is online, the table of what is earned, what is used of Cloudflare's free plan, a short test list for computer and phone, the assumptions, then the questions.
