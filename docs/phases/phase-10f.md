# Phase 10f: the gallery works again, your deck by rank, up to four bots in Warot, and your own colours

Asked for by Wyatt, 30 December 2026, after phase 10e was finished. No plan mode. Ask Wyatt when something is unclear, but go on with the other steps meanwhile.

| Step | Read | Code |
|---|---|---|
| 0. Updates go out by themselves | below | `CLAUDE.md` |
| 1. The gallery is stuck | below; `docs/MENUS.md`, "Gallery" | `gallery-settings-shop.js`, `.css` (unchanged since phase 10) |
| 2. Your deck by rank | `docs/FEEL.md`, "Your deck by rank" | `rankCount`, `deckPanel`, `kit` in `warot-tarots-perks-and-log.js`; end of `warot-pick-and-perks.css` |
| 3. Warot alone against one to four bots | `docs/MENUS.md`, "Singleplayer in Warot"; `docs/rules/WAROT.md`, "Tournament"; `docs/FEEL.md`, "Five players" | `solo`, `most`, `free` in `front-door-and-room.js`; `G_` in `warot-tournament.js`; end of `watching.css` |
| 4. Your own colours | `docs/TABLES.md`, "Your own colours"; `docs/MENUS.md`, "You" | `portrait-colors.js`, `portraits.js`, `portraits.css`; `whoPage` in `setup-screen-and-turn-timer.js` |

Open `design/table-prototype.html` to see steps 2 to 4. Pictures: `design/phase-10f/`.

## 0. Updates go out by themselves
From now on, for this and every later update, **do not wait for Wyatt before merging or putting an update online.** Write this into `CLAUDE.md` and delete what says the opposite there and in the notes:

> When a step is done and all tests and the build pass: commit, merge into the main branch, push, and put it online with `npm run deploy`. Do not ask first and do not wait, also when somebody may be playing. If a test fails, fix it first and never put a failing version online. After putting it online, open the live address, check that it loads and that both games start. If it is broken, go back to the last working version at once, then look for the reason. Tell Wyatt what went online.

- Games that are running have to survive this: people reconnect by themselves and find their game as it was. If a change makes saved rooms unreadable, old rooms have to end with a clear message, never with an empty screen
- Never merge over work that is not yours or that you do not understand. If there is a conflict you cannot settle safely, ask

## 1. The gallery is stuck
Wyatt: "The gallery is currently broken, and doesn't let you press anything or scroll, including back." **It works in the prototype,** in every size, with all effects settings, also after a game, so the fault is in the app. Do this step first and put it online before the others.

1. **See it happen** in the built app, not only in the development server: both games, computer and phone size, opened first thing and after a game, after a tournament, after watching. Try Safari's engine too (Playwright's `webkit`), because Wyatt plays on a Mac and phones
2. **Find out which of the two it is:**
   - *Something lies on top.* `document.elementsFromPoint(x, y)` at the Back button and in the middle. Likely ones: a layer of the menu, the "Click to start" cover, the effects canvas, the tournament board, the watching view, or a class on `body` or `#root` from phase 10c to 10e that takes pointer events away and is not taken off again
   - *The page hangs.* Record a profile while opening it. Likely ones: every card drawn at full size at once, every Constellation or Ritual animated at once, a component that sets state while it draws
   - Scrolling alone: `overflow: hidden` or `touch-action: none` on a parent, or a parent without a height
3. **Repair the reason,** not only the gallery. Whatever it was, look for the same in Settings, Shop, Open Tables and the character picker
4. **A test that would have caught it,** in a real browser: open the gallery in both games, press every tab, scroll, open a card, go to the next, close it, press Back. The same for every other window of the main menus: open, press something, Back

Tell Wyatt in one sentence what it was.

## 2. Your deck by rank
On the screen for picking a card and placing perks: how many cards of each rank are left in your deck.
- Count **after** the round has been cleared away and after Temperance and Judgement: every card you still own is in the deck then. Counting hand and table on top of it counts them twice
- The device gets thirteen numbers. **Never the deck or its order,** and nobody gets another player's numbers, watchers neither
- A 2 that has changed counts as what it is now
- Tests: the numbers and your Jokers add up to the cards left on the board; the order of the deck is nowhere in what is sent
- **Also fixed on that screen:** with four Tarots on an upright phone two of them were off the screen. They stand two by two now. Copy the new `sizes` too

## 3. Warot alone against one to four bots
- Singleplayer in Warot opens a table: you and one bot. Plus adds one, up to four; minus takes one away; Start
- One bot is the ordinary game. From two bots on it is the tournament you already have, now also with **five players**: two rounds between players and one against the Reaper at the same time
- `pairUp` in the prototype finds fair pairs for any number. Checked there with three, four and five players: after enough rounds everyone has met everyone equally often, everyone has faced the Reaper equally often, and nobody twice in a row. Take that as your test
- Everything runs on the device, as in singleplayer until now. Closing the page keeps the game as it does now
- **Tables with friends stay at four seats**

## 4. Your own colours
Every character has five colours that a player can change one by one, 18 ready-made schemes, and computer players who sometimes wear two colours.
- **No new pictures.** `public/art/portraits/skins.png` holds for every pixel the **number** of its colour: ten times the number, 250 for the outline, 0 for nothing. A column of 102 for each character; body, head and two rows of loose parts as in the big sheet, below them the square portrait, 48 x 48. `skins.json` beside it says which number belongs to which slot. A small canvas paints the strip once for each player and keeps it. Load the picture without smoothing and never through anything that changes its numbers, such as lossy compression
- `skins.json`: `who` for each character (`s` the five card colours, largest part first; `m` a slot and the original colour for every number, slot -1 never changes; `r` what each slot is for; `k` the seven old looks), `pal` the palette, `sets` the schemes
- A shadow that is not one of the five follows its colour at the same distance in lightness: `shadeOf`
- **The seven old looks stay as they are** and keep using the big sheets. Test: painting the card's own five colours gives exactly the pixels of the old sheet, for all 22
- **Everywhere a portrait is drawn** it has to wear the colours: menus, table, seats, ritual circle, head to head, board, watching, endings, the picker, small portraits on the lists
- **Online:** send either the scheme's number or five palette places, never free text. The server checks that they exist and passes them to everybody at the table. A wrong one counts as none
- Old saved profiles without colours keep their look

## Assumptions, for Wyatt to change
1. "Up to 4 bots" means five players with you. Marked **[assumed]**
2. Taroker's singleplayer stays at up to three bots, and tables with friends stay at four seats
3. Jokers are not in the list of ranks, because no perk works on them
4. Name, frame, hands and card backs stay one of the six player colours, so that players can be told apart. Picking a new first colour or a scheme takes the nearest of the six along; the six dots change it by hand
5. Two players may look alike in their own colours. Only the six player colours are never shared
6. Judgement has four slots, because the card has only four colours
7. Two in five computer players wear a second colour. Always the same for the same character in the same colour

## Write into the project's own notes
**`ROADMAP.md`:** this phase after 10e.

**`DECISIONS.md`,** 30 December:
| | |
|---|---|
| Updates | Merged, pushed and put online without waiting, once all tests pass |
| Warot, choosing perks | You see how many cards of each rank are left in your deck, never their order |
| Warot, singleplayer | A table for you and one to four bots. From two bots on it is a tournament |
| Portraits | Five colours to choose, 18 schemes, a palette of 180 made from the colours of the cards |

## Report
What was wrong with the gallery, what was built, what is online, a short test list for computer and for phone, the assumptions, then questions.
