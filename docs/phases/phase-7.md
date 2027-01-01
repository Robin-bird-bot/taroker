# Phase 7: gems, the auction, spells, War items, Battlefields, and a balance test

Decided with Wyatt, 30 and 31 December 2026. No plan mode. Ask Wyatt when something is unclear, but go on with the other steps meanwhile. **When a step is done and all tests pass: commit, merge, push and put it online yourself,** as in phase 10f. Roll back at once if the live game is broken.

This is the largest update so far. **Every step below can go online by itself.** Until step 5 is done, keep the auction switched off for everybody (`auc`, `spell`, `field` in the settings), so that nobody meets half of it.

| Step | Read | Code in `design/feel/` |
|---|---|---|
| 1. Small things first | below | `warot-tarots-perks-and-log.js`, `table-hand-and-phone-controls.js`, `feel.js` |
| 2. Up to eight players, victory, coin | `docs/rules/WAROT.md`, "Tournament"; `docs/FEEL.md`, "The end of a tournament", "Who goes first" | `warot-tournament.js`, `warot-victory.js`, `warot-coin.js`, `watching.js`, `front-door-and-room.js` |
| 3. Settings for Warot, Private Sounds, question marks | `docs/MENUS.md`, "Settings", "Question marks" | `warot-settings.js`, `question-marks.js`, `gallery-settings-shop.js` |
| 4. Data and rules | `docs/rules/WAROT-ITEMS.md`, all of it | `src/data/warot-*.json`; the rules are spread over the files of steps 5 to 7 |
| 5. Gems, auction, spoils, packs | `WAROT-ITEMS.md`; `docs/FEEL.md`, "The auction day" | `warot-gems-and-free-pick.js`, `warot-lots-and-packs.js`, `warot-spoils.js`, `warot-auction.js`, `warot-auction-cloth.js`, `warot-war-tent.js`, `warot-pack-opening.js`, `warot-auction-and-items.css` |
| 6. Spells, Hierophant, Wheel of Fortune, Shrug Off | `WAROT-ITEMS.md`, "Spells", "The free pick"; `docs/FEEL.md`, "Casting" | `warot-spells.js`, `warot-spell-effects.js` |
| 7. War items, Battlefields, banners, the clock | `WAROT-ITEMS.md`, "War items"; `docs/FEEL.md`, "War items" | `warot-war-items.js`, `warot-storm.js`, `warot-battlefields.js`, `warot-banners.js`, `warot-battlefield.css` |
| 8. Computer players | below | `lotWorth`, `botBid`, `botBluff`, `botSpoils`, `botCast`, `botWar`, `botArg`, `botHalf` |
| 9. Balance test and report | below | |

Open `design/table-prototype.html`, choose Warot. **The Test button at the table** gives you any spell, War item, Battlefield, banner, the auction, the victory screen and more. Pictures: `design/phase-7/`. Copy how it looks, moves and sounds. The rules belong in `src/games/warot/`, seeded, through `applyAction`; the prototype mixes them with the screen and uses `Math.random()`.

## 1. Small things first
- **2s turn back** (Wyatt, 31 December; replaces "for the rest of the game"): `rules/WAROT-ITEMS.md`, "Changed cards". `unTwo`, `backTo2`, `plainCard`. On screen the surviving card flips back with a small flash. Your deck by rank counts it as a 2 again. Tests: survives in play, survives in hand, dies, goes under the deck by Morphing, was changed again by a spell
- **The Star** always draws 2 instead of 1, no matter how many cards are in play. It also counts for Summon and Morphing
- **Two bugs that were in the prototype,** look for them in the app: `face1` asked Taroker's own player for a burden (`veil_`) also in Warot, where there is none, and crashed when a face-up card flew. And one sound with wrong numbers (Taunt) stopped the whole game. Now every sound is called inside a `try`: a sound must never stop a game

## 2. Up to eight players
- Warot has **2 to 8 players,** alone with computer players and at tables with friends. Before: four, or five alone. Every player has a different colour; there are eight, teal and pink are new (`docs/TABLES.md`). Watchers as before
- Board, head to head, "vs" rows, small portraits and the watching screens for six to eight on all three screens
- `pairUp` finds pairs for any number. Test for 3 to 8: everybody has met everybody equally often after enough rounds, nobody meets the Reaper twice in a row
- **The board says wins, a line, losses,** for example `3 – 1`, wins and losses in their own colours
- After the last round of a tournament: the **victory screen**, for everybody at once. The coin only when both lost their last round or neither did

## 3. Settings
- Warot's own settings, in tabs. Values and limits: `src/data/warot-economy.json`. The host changes them, the others look. Unknown or missing values from old tables become the standard
- **Private Sounds** and the **question marks** for both games: `docs/MENUS.md`

## 4. Data and rules
- Everything about spells, War items, spoils and packs comes from `src/data/`. The texts there are Wyatt's or approved by him. Titles on the cards are pictures; screen readers and the log use the names from the data
- Fields of a player that go from round to round: gems, spells, War items, spoils, spoils still to draw, banners, rounds still to be paid. They belong in saved games and rooms. **Old saves and running rooms have to keep working:** missing fields mean empty
- **Every random draw from the seed,** in a fixed order, and settled in the rules before anything is shown
- New pending choices (architecture rule 6): War items, side and choice for one, Ready before the bell, a bid, spoils with an aim, what to keep from a pack, a card after Wind Bolt, a target for Thunderbolt and Mind Control. **None of them may block the game for good:** a computer player or somebody who left answers too
- What other players may know: `docs/rules/MULTIPLAYER.md`, "Secrets of the items". `viewFor` leaves the rest out. Test it by comparing what is sent before and after

## 5. The auction day
- In the prototype the second auction, with six or more players, is only worked out behind the scenes. In the app **both are played,** by the people in them; computer players fill in. A small sign says who sits at the other one. The board waits for both
- Rounds that end earlier wait as always. The auction begins when everyone at it has made their free pick
- **Packs open at the end, for everybody at the same time.** The game goes on when the last one is done. What came out of a pack is only sent to its owner
- With two people the auction is after every round, so it has to be quick: a first gem from a computer player after about half a second, a second one faster

## 6. Spells
- `warot-spell-effects.js` is the show: a tome rises, opens (the first time slowly, after that at once), draws its circle and shoots. The rules never wait for it; with Effects off there is only the result
- Both ways of casting have to work everywhere: click the tome and then the target, or drag it there
- **Three things that were waiting for this phase join now** (Wyatt, 31 December): the **Hierophant** (one more slot, every tome twice: `slotN`, `dealSlots`, `sx`, `slot.x`), the **Wheel of Fortune** (one more to choose from at every free pick: `pickN`) and the perk **Shrug Off** (`shrugs`). Texts in `warot-tarots.json` and `warot-perks.json`. Thaw does not join. They appear wherever Tarots and perks do: first choice, free pick, auction, Destiny and Training packs, gallery, settings
- Tests: a tome used once and twice, with and without the Hierophant, with Null on it, after losing it, the same spell several times with different charges; four slots on all three screens; 1 of 4 and 1 of 6 with the Wheel. Every one of the 27 spells at a card with Shrug Off, from both sides, face down and open: nothing about the card changes, and what the other player is sent does not say which card it is

## 7. War items
- The canvases of the Battlefields run at 13 to 16 pictures a second and only while seen. Measure on a phone: the game has to stay smooth with a Battlefield, three banners and a fan of cards. If it does not, fewer pictures a second first, then coarser pixels

## 8. Computer players
They must be able to use everything sensibly before anything is measured. The prototype's are a start, not a model.
- Bids by what a thing is worth **to them:** a perk that fits a free slot and cards they have, packs when their deck is small, spells and War items by the results of step 9
- They bluff now and then, spend their lowest gems under Luxury, keep some gems for later
- They only know what `viewFor` tells them. They do not know of a Shrug Off before they ran into it; then they remember it
- **Things will change** (Wyatt: "have them keep in mind that things may change"). After the balance test numbers, costs, prices, even rules of single items will be different, and new ones will come. So **nothing about a single item is written into the bots:** they read damage, cost, chance, duration and price from `src/data/`, and judge a move by trying it in the rules and looking at the position that comes out. An item nobody told them about has to be used halfway sensibly from the first day. A test: change some numbers in the data and add an invented spell, and the bots still play on and play differently
- Spells: kill what they can kill, protect what matters, never a spell without effect. War items: Battlefields on the right side, orbs on ranks they know about

## 9. Balance test
**Not before step 8 is done:** weak bots make good things look bad. Wyatt agreed to that order on 31 December. And it is **not the last word:** rules will still change, and the bots get better in the next phase. So the whole test is one command that can be run again after every change, with the old results beside the new ones, and the report says which results hang on how well the bots play.

Wyatt: "have Claude Code test out the spells and items to determine the win rate/strength with bots of each, and suggest changes, buffs, or nerfs for things that need it."

**The tool:** `npm run balance`, without a screen, seeded, on several cores. It only plays; it never changes a rule.

**Measure each thing by itself:** all 27 spells, 12 plans and orbs, 10 Battlefields (each on your side and on theirs, where the player picks), 8 banners, 13 spoils, 20 packs. The Hierophant, the Wheel of Fortune and Shrug Off too. The other Tarots and perks afterwards, if time allows.
1. **Same game twice:** the same seed, decks, Tarots and perks. Once side A has the thing, once it does not (for War items and spells: instead of an empty slot). Count how much more often A wins. Swap the sides and who begins, so that nothing depends on the seat
2. **Two numbers for each:** how much it changes the chance to win **the round** it is used in, and **the game.** For banners all three rounds; for packs and spoils only the game
3. **Used or only owned:** how often a bot used it when it could, and the win rate when it did. A thing that looks weak because the bots never use it is not weak. **Fix the bot first,** then measure again. For things with a choice (Null, Corruption, Enrage, Polymorph, Mind Control, Battlefields), also try each possible choice from the same position by playing it to the end some hundred times, and take the best: that is what a good player gets out of it
4. **Enough games:** go on until the 95% interval is within ±1 percentage point for the round and ±1.5 for the game. Give the interval with every number. Do not call a difference real that is smaller than that
5. **The price:** what it gains for each 25 gems, with its usual price at auctions between bots, its minimum bid, its mana cost and its stars. Compare inside its group: spells with the same stars, Battlefields with Battlefields
6. **The whole economy:** games with everything on, with 2, 4 and 8 players. How long a game lasts in rounds, and how often each lot is sold, fought over or left lying. **Does the loser's extra gem help them back into the game, or does the winner of the first rounds win anyway?** How often are three empty slots dealt? How often do both sides have a Battlefield?
7. **Pairs that are too strong together:** the ten strongest pairs of spell, War item, perk and Tarot. Look especially at Charge with Numbers and suit banners, Corruption or Revelation with what they know of the rival's hand, Magical with a deck of 2s from Militia, Mind Control with Enrage, Warp with Aces and Jokers, Void or Chaos with Magical, the Hierophant with three-star spells

**The report** `docs/balance/2027-01-items.md`, in plain words for Wyatt:
- First ten lines that say it all: what is far too strong, what is far too weak, what is fine
- A table for each group, strongest first: name, change in the round, change in the game, how often used, price, verdict
- **Suggestions,** one line each: what, why, **one concrete change** ("Mind Control: 2 white instead of 1 white and 1 other"), and **what the test says after the change,** measured the same way. Prefer changing numbers, costs, stars and minimum bids over changing what a thing does. Aim: inside a group nothing more than about 4 points above or below the middle; three stars may be clearly better than one
- What the bots are bad at, and therefore what the numbers cannot tell

**Do not change a single game rule or number because of it.** Rules are Wyatt's decision. Show him the suggestions as a list he can say yes or no to, one by one. When he has answered, change the data, run it again and add the new numbers below the old ones.

## Tests
- Every spell, War item, Battlefield, banner, spoil and pack has at least one test for what it does, and one for a case where it must not work
- Gems, tomes and War items never appear or disappear in a whole game except where a rule says so
- 1,000 whole games between computer players with everything switched on, with 2, 3, 5 and 8 players, all end. The same with everything switched off, and with every single kind switched off
- Ties at the auction: carried over, a bidder drops out of the game meanwhile, the two bidders are in different halves
- Somebody leaves in the middle of the auction, of choosing War items, of opening a pack
- In a real browser at 1440 x 900, 844 x 390 and 390 x 844: one whole round with an auction, both games' settings, every question mark

## Assumptions, for Wyatt to change
1. Two spells or items never react to each other's animation; what is played first works first
2. A changed 2 that died stays in the discard as what it became
3. Several packs of one player open one after another; those of different players at the same time
4. Private Sounds is off at first, and also covers music cues that only you would hear
5. The Reaper never takes part in an auction, and never has the Hierophant or the Wheel, which would do nothing for him
6. The gallery gets Spells, War Items, Spoils and Packs, which the prototype's gallery does not have yet
7. Shrug Off also blocks your own spells. The extra charge of the Hierophant is there once for each tome and does not fill up again
8. Costs, stars and price of the three Chaos spells, and all minimum bids of War items, are first guesses. The balance test is there for them

## Questions for Wyatt, at the end
The suggestions from step 9, one by one, and whatever came up on the way.

## Write into the project's own notes
- `CLAUDE.md`, "Where things are": `docs/rules/WAROT-ITEMS.md` and `docs/balance/`
- `ROADMAP.md`: tick phase 7. Next: difficulty and behaviour of computer players, then shop and progress, then Taroker's star cards, then the campaigns
- `DECISIONS.md`: the rows under "31 December 2026" in the copy that comes with this update. Keep rows of your own that are not in it

## Report
What was built and is online, what the balance test found in ten lines, a short test list for computer and for phone, the assumptions, then the questions.
