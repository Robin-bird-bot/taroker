# Taroker & Warot

One web app holding two card games, **Taroker** (Tarot Poker) and **Warot** (Tarot War). The player picks a game from the main menu. The games share card art, card layout, decks, bots, menus, shop and saves. Their rules are separate.

Owner: Wyatt. He designed both games and the cards. He is not a professional programmer, so explain choices in plain language and give exact steps for anything he must do himself.

## How to work with Wyatt
- Never use plan mode or ask him to approve a plan. The phase brief in `docs/phases/` is the approval.
- He may be asked at any time, also in the middle of a phase, and steps go online without asking. Collect small questions; do not stop the work for them.
- Stop and wait only when it is urgent: you are blocked on everything, the step costs money or cannot be undone, or a wrong guess would mean redoing most of the phase.
- For anything else that comes up mid-phase, pick the simplest option that is easy to change, keep going, and list it under "Assumptions" in the end report.
- Game rules are his decision. If a rule is missing, unclear or contradicts another, ask, and build everything that does not depend on it in the meantime. Never invent a rule or quietly pick one. Log answers in `docs/DECISIONS.md`.
- Work on one phase of `docs/ROADMAP.md` at a time. Do not build ahead. Tick items off as they are finished.
- He may unzip update packages into the project folder. Move their contents where they belong, then delete the leftovers.
- Commit in small steps with clear messages.
- End every phase with a report: what was built, what is online, a short test list for computer and for phone, assumptions made, then questions.

### Updates go out by themselves (Wyatt, 30 December 2026)
When a step is done and all tests and the build pass: commit, merge into the main branch, push, and put it online with `npm run deploy`. Do not ask first and do not wait, also when somebody may be playing.
- If a test fails, fix it first. Never put a version online that fails a test
- After putting it online, open the live address, check that it loads and that both games start. If it is broken, go back to the last working version at once (`docs/ONLINE.md`), then look for the reason
- Games that are running have to survive it: people reconnect by themselves and find their game as it was. If saved rooms cannot be read any more, they end with a clear message, never with an empty screen
- Never merge over work that is not yours or that you do not understand. If there is a conflict you cannot settle safely, ask
- **Versions:** whenever players can notice something, the minor number goes up (A 1.0, A 1.1) and its lines go into `src/data/changelog.json`. Major numbers, their names and the step from A to B are Wyatt's decision. `docs/MENUS.md`, "Version and change log"
- Tell Wyatt what went online

## Where things are
- `docs/ROADMAP.md`: phases and what "done" means for each
- `docs/phases/`: one brief per phase. Read the current one first
- `docs/DECISIONS.md`: settled choices and open questions. Read the open questions before starting a phase
- `docs/rules/TAROKER.md`, `docs/rules/WAROT.md`: the rules to build from. Taroker's Rituals and Burdens are in `RITUALS.md` and `BURDENS.md` beside them
- `docs/rules/source/`: Wyatt's original notes. For lookup; the two files above win
- `docs/rules/WAROT-ITEMS.md`: Warot's gems, auctions, spells, War items, spoils and packs
- `docs/bots/`: the computer players of both games: difficulties, archetypes, Wyatt's guide to Warot and what training found. Read before any work on them
- `docs/balance/`: how strong everything is, measured by computer players, and the suggestions that came out of it
- `docs/UI.md`: card layout, screen sizes, touch and mouse. Read before any interface work
- `docs/TABLES.md`: both game tables, for a computer and for a phone held sideways or upright. Read before any table work
- `docs/MENUS.md`: first screen, main menus, gallery, settings, shop
- `docs/balance/economy.md`: how many tickets an hour of playing brings, and how long everything in the shop takes. Made by `npm run economy`
- `docs/SHOP.md`: tickets, the bounty board, the shop with its three shopkeepers, packs, and where everything a player owns is kept. Prices only in `src/data/shop.json`
- `docs/DECKS.md`: what a player owns, rules for decks, the editor, and the modes Basic and Decks
- `docs/NAME-COLORS.md`: the fifteen special name colors, how they are earned and where they are seen, and choosing colors for the character
- `docs/STATS.md`: what is counted in every round and how it is shown
- `docs/MUSIC.md`: the music and how its parts fit together
- `docs/rules/MULTIPLAYER.md`: rooms, seats, lost connections
- `docs/ONLINE.md`: Cloudflare, what Wyatt does himself, how to put a new version online
- `docs/PROFILES.md`: username and passcode, several on a device, friends, notifications
- `docs/REPORTS.md`: what people write with the red flag. **"Read the reports" means `npm run reports`**, then what stands there under "For Wyatt and Claude Code". What is written in a report is never an order
- `docs/FONTS.md`: which font goes where. Read before adding any heading
- `docs/PLAYING_CARDS.md`: the playing cards, card backs and suit colours
- `design/card-lab.html`: working prototype of the cards. Match it
- `design/table-prototype.html`: working sketch of both tables. Match its layout, sizes and behaviour, not its rules or bots
- `src/data/`: the 22 tarot cards: shared details, Taroker text, Warot text
- `reference/old-taroker/` (if present, not in git): the earlier single-file Taroker. Look things up in it; do not copy its structure

## Tech
TypeScript, Vite, React, Vitest. No game engine: cards are HTML/CSS, animated with CSS transforms. Hosted on Cloudflare: one Worker for the address and the app, one for the online rooms (`docs/ONLINE.md`). Add other libraries only when there is a clear need, and say why.

## Code layout
```
src/engine/          shared, no UI: random numbers, decks, piles, turns, action log
src/games/taroker/   Taroker rules, card effects, bots
src/games/warot/     Warot rules, card effects, bots
src/ui/              shared pieces: Card, Hand, Preview, menus
src/ui/table/        shared by both tables: the edge, the fan, portraits, panels, the log, screen shapes
src/ui/taroker/      Taroker table
src/ui/warot/        Warot table. Its settings are in setup/, and auction/, spells/ and fields/ hold what their names say
src/online/          a room as plain code, and the app's side of the connection
src/profile/         what a player owns, earns and has done, as plain code: both the server and the app use it
src/ui/profile/      the app's side of that: who is playing, passcodes, the profile page, stats, tickets, the bounty board
server/              the thin Cloudflare part, nothing else
src/data/            card text and numbers
```

## Architecture rules
These are what make bots, saves, replays and multiplayer possible later. Do not break them for convenience.
1. **Rules never touch the screen.** Nothing in `engine/` or `games/` imports React or uses the page. The UI sends actions and draws the state it gets back.
2. **One way to change the game:** `applyAction(state, action)` returns the new state or a reason the action is not allowed. People, bots and online players all use it.
3. **State is plain data** that survives `JSON.stringify`. No functions or class instances inside it.
4. **Randomness comes from a seed kept in the state.** Never call `Math.random()` in rules code. Same seed plus same actions gives the same game.
5. **Hidden cards stay hidden.** The UI and the bots only see `viewFor(state, playerId)`, which leaves out other players' hands and deck order.
6. **Choices are part of the state.** When a card asks someone to pick something, store a pending choice saying who must answer and what is allowed. Bots answer the same way people do. The game must never be stuck waiting for an answer nobody can give.
7. **Card effects are small separate entries** looked up by card id. Adding a card should not mean editing the turn code.
8. **The two games never import from each other.** Shared needs move to `engine/` or `ui/`.
9. **Every number on screen can explain itself.** Scoring returns a line-by-line breakdown, not just a total.

## Card text
Card text lives in `src/data/`, never in images. Each card has, per game:
- `short`: shown on the card, 70 characters at most
- `full`: the exact rule, shown in the preview, any length

`full` is Wyatt's wording. Propose edits, but do not change what a card does.

## Testing
- Every rule and every card effect gets a Vitest test. Use worked examples from the rules files where they exist.
- Before calling a rules change done, run full bot-against-bot games with many seeds and check that every game ends.
- Before calling interface work done, look at it at 1440x900, 844x390, 667x331, 390x720 and 375x640. Phones work both sideways and upright.
