# Phase 2: Warot basics

Warot with playing cards and Jokers, playable from start to finish against one bot. No Tarots, perks or items. This brief is the approval: ask any questions first, all together, then build. Rules are in `docs/rules/WAROT.md`.

## Build
1. **Shared engine:** use what Taroker uses. If something there turns out to be Taroker-only, move it out of `src/engine/` instead of working around it. List what changed in the end report.
2. **Game flow:** everything in the rules file up to "Tarots and perks", including:
   - Both players place their opening cards at the same time, without seeing where the other placed theirs. With fewer than 3 cards, place what you have
   - Choices for a player are pending choices: placing cards, "both stay or both die", and who goes first
3. **Card abilities:** see below.
4. **Bot:** one opponent. It gets only what a player in its seat could see, and remembers revealed cards the way a person would, sometimes forgetting. Make how well it remembers a single number that is easy to change. Add its memory to the bot, not to the game state other players can read.
5. **Table:** the Warot table, with the shared log button from Phase 1c, in `docs/TABLES.md` and `design/table-prototype.html#warot`, for all three screen shapes. Reuse the fan and table edge built for Taroker
   - Your own cards in play are face up to you. The other player's are face down
   - During a fight or a Joker, show the revealed cards clearly, then turn them back over. Wait for a tap, so nobody misses them
   - Items, Tarots and perks come later. Leave their places empty, with no dashed boxes, and hide the round buttons at the ends of the fan
6. **Main menu:** Warot's Play button now opens the game.

## Card abilities
Many later cards will be clicked to use while in play, starting with 2s. The Joker is the first, so build it as a general system and not a special case.

- One table of abilities, looked up by id. Each entry has:
  - `name` and `text`: what the button and preview say
  - `cost`: what it uses up. For the Joker, the whole turn
  - `canUse(state, player, lane)`: whether it works right now, with a reason to show if not
  - `targets`: what must be picked first, if anything: one of your cards, one of theirs, a lane, a card in hand
  - `resolve(state, choices)`: what happens
  - `after`: what happens to the card: discarded, stays, or turned face up
- One action for all of them: `useAbility` with the lane, the ability id and the targets.
- **Which abilities a card has** comes from one function, `abilitiesOf(state, card)`. For now it checks the rank. Later, perks and Tarots will add or remove abilities there.
- The list of legal actions includes usable abilities, so bots and the interface pick up new ones without extra code.
- Revealing is a shared step that shows cards to one or both players and then hides them again. Fights and the Joker both use it.
- To prove it works, add two abilities in the tests only, not in the game: one that needs a target and leaves the card in play, and one given to a card by something other than its rank.

## Leave out
Tarots, perks, item cards, abilities for 2s or other ranks, far lanes, coins, sound, saving a game.

## Test
- Ace beats J, Q and K, and loses to 2 through 10. It beats a Joker
- A Joker loses to every other card, whether attacking or defending
- Red beats black on equal ranks. On the same colour the attacker chooses, and both choices work
- Any lane can attack any lane, and survivors end face down
- Using a Joker shows all the opponent's cards in play but not their hand, discards the Joker and ends the turn
- **Hidden means hidden:** after cards turn back over, neither `viewFor` nor the log says what they are
- The winner's cards from play and hand go to the bottom of their deck. The loser's hand is discarded
- An empty deck in the middle of a round does not end the game. A loser with an empty deck does
- 1,000 bot-only games finish. Report the average number of rounds and turns
- Both players' last cards dying together, and a Joker used as the last card in play
- The table at every size in `docs/UI.md`, with 4 and with 20 cards in hand

## Done when
Wyatt can play a full game of Warot against a bot on his computer and on his phone.

## End report
What was built, a short test list for computer and for phone, bot game results, assumptions made, then questions.
