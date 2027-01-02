# Roadmap

Each phase ends with something playable or visible. Finish one before starting the next. Order can change; the architecture rules in `CLAUDE.md` cannot.

## Phase 0: Foundation
See `docs/phases/phase-0.md`.
- [x] Built 26 December 2026. Waiting for Wyatt to check it on his computer and phone

## Phase 1: Taroker basics
Playing cards only: no Tarots, Constellations or Rituals. The 2024 rulebook recommends this as the first game for new players too.
- [x] Shared engine: seeded shuffling, piles, turns, action log
- [x] Finds every legal hand, including Jokers and low Aces
- [x] Turns, 3 hands and 2 discards, scoring with a breakdown, first to 3 rounds
- [x] One simple bot opponent, then up to three
- [x] Plain but usable table at all three screen sizes

Built 26 December 2026. Waiting for Wyatt to play a full game on his phone.

**Done when** a full game against bots works on a phone, and 1,000 bot-only games all finish.

## Phase 1b: New Taroker table
See `docs/phases/phase-1b.md` and `docs/TABLES.md`.
- [x] The rail and the fan as shared pieces, ready for Warot
- [x] The Taroker table for a computer, a phone held sideways and a phone held upright
- [x] Choosing between hands when Jokers could make more than one
- [x] Opening a played hand to see its score card by card
- [x] Every screen works on an upright phone

**Done when** Wyatt can play a full game on the new table on his computer and on his phone, both ways up.
Built 26 December 2026. Waiting for Wyatt to play it.

## Phase 1c: Table additions
See `docs/phases/phase-1c.md` and `docs/TABLES.md`. No rules change.
- [x] Whose turn it is, and the round, shown on the table
- [x] "?" list of poker hands, draw and discard piles, and the log as a shared piece
- [x] 2, 3 and 4 players share the table's width, with symbols that work for any number of plays and discards
- [x] A simpler table edge, and played hands in one steady size with the outline right against the cards
- [x] Dragging cards to rearrange the fan, replacing the Sort button

Built 26 December 2026. Waiting for Wyatt to play it.

**Done when** Wyatt can play a full game with them on his computer and on his phone, both ways up.

## Phase 2: Warot basics
See `docs/phases/phase-2.md` and `docs/TABLES.md`. This phase comes this early to prove that the shared engine really fits both games before either gets complicated.
- [x] Placing opening cards, turns, attacking, round and game end
- [x] A general system for cards that can be used while in play, with Jokers and 2s as the first two
- [x] One simple bot that remembers revealed cards, and sometimes forgets
- [x] Table at all three screen sizes, with dragging and the arrow
- [x] Warot opens from the main menu

**Done when** a full game against a bot works on a computer and on a phone, and 1,000 bot-only games all finish.

Built 27 December 2026. Waiting for Wyatt to play it.

## Phase 3: Table feel
See `docs/phases/phase-3.md` and `docs/FEEL.md`. No rules change.
- [x] Sound and particles for both games, as shared pieces
- [x] The Taroker scoring show, played step by step from the breakdown
- [x] Warot's floating cards, clashes, explosions, 2s and Jokers
- [x] 3D piles, endings and new buttons in both games
- [x] Dragging in the fan shows a glowing line where the card will go
- [x] Computer players that take time to think
- [x] Settings for sound, effects, speed and fan size
- [x] Save and continue

Sorting, suggesting the best hand and previewing a score are no longer planned.

**Done when** Wyatt plays both games with sound on, on his computer and on his phone, and it feels good to score.

## Phase 4: Taroker Tarots and Constellations
See `docs/phases/phase-4.md`.
- [x] Effect system with pending choices
- [x] The 25 Basic Constellations, their reveal, and the table during a round
- [x] The 22 Tarots at 1 star, each with its own animation
- [x] Playing Tarots by themselves, with a hand, on a hand and at a player
- [x] Bots that use them sensibly

**Done when** Wyatt can play a full game with all 22 Tarots and every Basic Constellation, on a computer and a phone, and 1,000 bot-only games all finish.

Built 27 December 2026. Waiting for Wyatt to play it.

## Phase 5: Warot Tarots and perks
See `docs/phases/phase-5.md`.
- [x] Attack and defense, mana and shields
- [x] 20 Tarots, each with its own animation. Wheel of Fortune and Hierophant wait for phase 7
- [x] The first 22 perks for 4 to 10, picking cards between rounds, attaching and deleting
- [x] Hover windows and the detailed log
- [x] Bots that use them

### Phase 5b: the other perks
See `docs/phases/phase-5b.md`.
- [x] 16 more perks for 4 to 10, and the 24 for Ace, 2, 3, Jack, Queen and King. Thaw and Shrug Off wait for spells
- [x] Choices during the other player's turn
- [x] Perks used from the hand
- [x] Bots that use them

Built 27 December 2026. Waiting for Wyatt to play it.

## Phase 6a: Taroker Rituals
See `docs/phases/phase-6a.md`.
- [x] 80 Rituals (`rules/RITUALS.md`): Bounties, Potions, Relics, Tomes, Sigils and Specialties, with pixel art and an entrance for each type
- [x] The altar at the start of each round
- [x] Bots that use Rituals

## Phase 6b: Burdens and the themed Tarots
See `docs/phases/phase-6b.md`.
- [x] Two Warot fixes: Subterfuge is secret, and cards never ignore a click
- [x] Themes: five banners at the start of a game, and Tarot decks built from them
- [x] 40 themed Tarots
- [x] Five Burdens: Burned, Blind, Sanguine, Infected and Cursed
- [x] 8 more Rituals that deal with Burdens (88 in all). Sigils 44, 45 and 46 keep waiting for Burdens that are not in the game
- [x] Choosing Rituals at the same time, 1 then 2 then 3 of them, and the ritual circle
- [x] New relics and wax seal bounties, the new Ritual draw, and the window that shows which item is at work
- [x] Phone controls for both games
- [x] Rounds won as stars, and endings when someone else wins
- [x] Bots that use all of it

## Phase 6c: rare Constellations and setting up a game
See `docs/phases/phase-6c.md`.
- [x] Blurry item art fixed
- [x] 25 Rising and 25 Ascended Constellations: rules, cards, reveals, tables, borders, music
- [x] 12 Planets and 6 Anomalies, and Cloudy Sky as a basic one
- [x] Four ways the chances move, four levels, own odds
- [x] The setup screen: Players, Game Rules, Tarots, Rituals, Constellations, Ready
- [x] Turn timer
- [x] The ritual circle shows what everyone picked
- [x] Hand guide, and the eye button
- [x] Bots that can play under every Constellation and every setting

## Order after phase 6c
Changed by Wyatt on 29 December 2026: multiplayer and visual design come first, so that he can test with other people. The phase numbers stay as they are, because other files refer to them.
1. Phase 10: Multiplayer, with the visual design of phase 8 (10 to 10f, done)
2. Phase 7: Warot items and economy
3. Phase 7b: computer players that think, both games
4. Phase 9: tickets, shop, decks, name colors, stats; then A 1.0 (profiles, friends, polish); then the cosmetics
5. Phase 6d: Taroker's star levels, because the shop is where they are unlocked
6. Phases 11 and 12: the campaigns

## Phase 6d: star levels
- [ ] Star levels 2 and 3, and upgrading

## Phase 7: Warot items and economy
See `docs/phases/phase-7.md`.
- [x] Two to eight players, victory screen, coin
- [x] Settings for Warot, Private Sounds, question marks beside settings
- [x] Gems, the auction, spoils and packs
- [x] 27 spells
- [x] War items: plans, orbs, ten Battlefields, eight banners
- [x] Computer players that use all of it (done together with phase 7b)
- [x] Balance test: win rate of every spell and item, with suggestions for Wyatt (`docs/balance/`). The same tool for Taroker

## Phase 7b: computer players that think
See `docs/phases/phase-7b.md`.
- [x] Sanguine only takes, and bites once in each played hand
- [x] Difficulty and archetype for each computer player, with Random that is revealed at the end
- [x] "Bad move" for testing
- [x] Warot: memory, guesses, planning, deception, by Wyatt's guide
- [x] Taroker: better odds and planning
- [x] Training, archetypes, reactions
- [x] Balance test again, now with every Tarot, perk and Ritual
- [x] Tier lists from S to F for both games (`docs/balance/2027-01-tiers.md`)
- [ ] Wyatt's yes or no to the suggestions W1 to W20 and T1 to T11 (`docs/balance/2027-01-01-report.md`). Waits until they have been tried with people

## Phase 8: Full visual design
- [ ] Final look for tables and preview. Menus, win and loss screens: moved to phase 10b
- [x] Profile pictures: moved to phase 10
- [ ] Tutorials for both games
- [ ] Sound. Music: moved to phase 10b
- [ ] Can be installed to a phone's home screen

## Phase 9: tickets, shop, packs, decks, name colors, stats
See `docs/phases/phase-9.md`.
- [x] Reaction lines by character; choosing colors with names and a wheel
- [x] A profile on the server, moving it to another device with a code
- [x] Stats, with Warot's lanes
- [x] Main menu with five buttons, modes
- [x] Tickets and the bounty board
- [x] Decks in Taroker: the editor, playing with them alone and at tables, golden Tarots, bots with decks
- [x] Decks in Warot, for two and in tournaments, and bots with decks
- [x] The shop with its three shopkeepers, 26 packs, golden Tarots
- [x] 15 special name colors, 12 of them to earn
- [x] A table of how much is earned (`npm run economy`, `docs/balance/economy.md`), with suggestions for prices in the report

## A 1.0: New Faces
See `docs/phases/update-a1-0.md`.
- [x] Bots: what they say stays, characters by difficulty, color names
- [x] Balance changes, four new perks
- [x] Version and change log
- [x] Daily page, name colors harder, weekly bounties, shop music
- [x] Reports with the red flag
- [x] Profiles with username and passcode, three on a device
- [x] Friends: requests, who is online and what they do, Join, Watch and Invite, the ribbon
- [x] Notifications: new week, friends online

## Next: cosmetics
Being designed with Wyatt. Card fronts, card backs, suits and kill effects, chosen under You, Cards. Fronts only for one game or the other; prices and odds; the Mystery Pack anew; new ones every Wednesday; a setting not to see those of others.

## Later: Ranked
Its own rules, with phases of drafting Tarots and playing cards. Diamond colors and diamond Tarots are its prizes. Leaderboard. Games above a certain Elo then count for the tasks of the name colors.

## Phase 10: Multiplayer
See `docs/phases/phase-10.md`. Each line is a checkpoint that is put online.
Online since 29 December 2026 at https://taroker.taroker.workers.dev. Since 1 January 2027 the address is https://multiplayer.taroker.workers.dev.
- [x] The game as it is, at an address everyone can open
- [x] The 22 characters and the front door
- [x] Rooms: friends join by code, link or QR code
- [x] Taroker online
- [x] Coming back after losing the connection; the computer fills in
- [x] Warot online
- [x] The list of open tables, passwords and links to a table, in place of the four-letter code (new in the phase 10b package)
- [ ] Matching with strangers only if wanted later

## Phase 10b: characters, menus, head to head, new cards, endings and music
See `docs/phases/phase-10b.md`. Step 1 first, then the open tables of phase 10, then the rest in order.
- [x] 1. Characters, first screen, menus. (Gallery, Shop and Settings get their buttons with step 6)
- [x] 2. New cards
- [x] 3. Warot's head to head
- [x] 4. Endings
- [x] 5. Music
- [x] 6. Gallery, settings, shop

## Phases 10c and 10d: smaller improvements, and a Warot tournament
See `docs/phases/phase-10c.md` and `docs/phases/phase-10d.md`. The brief of phase 10c came into the project on 1 January 2027, when everything in it was built already. Where its older pictures and the newer notes differ, the notes count.
- [x] 1. The Magician in the browser tab, with nothing behind them
- [x] 2. The first screen's characters stand low enough that no edge shows
- [x] 3. Keys for the hand in both games
- [x] 4. Taroker: whose turn it is shows all over the table
- [x] Phase 10d: picking a card and placing perks is one screen and one wait (Warot)
- [x] 5. Warot tournament for three and four players

## Phase 10e: the Reaper, watching, and a fuller tournament board
See `docs/phases/phase-10e.md`.
Online since 30 December 2026.
- [x] 1. With an odd number of players nobody rests: the one left over plays the Reaper
- [x] 2. The board: wins, losses, cards left, and every Tarot with its perks
- [x] 3. A sign for what everybody is doing: fighting, choosing, ready
- [x] 4. Watching the other round of a tournament while you wait
- [x] 5. Joining a table to watch, in both games

## Phase 10f: the gallery, your deck, more bots and your own colours
See `docs/phases/phase-10f.md`.
Online since 30 December 2026.
- [x] 1. The gallery can be pressed and scrolled again, with a test in a real browser for every window of the menus
- [x] 2. Your deck by rank while you choose a card and place perks
- [x] 3. Warot alone against one to four bots
- [x] 4. Your own colours: five parts, 18 schemes, a palette, and bots in two colours

## Phase 11: Taroker campaign
## Phase 12: Warot campaign
Designed with Wyatt when they get close. One idea to start from: the Fool's journey, with each of the 22 tarots as an opponent who bends the rules in their own way.
