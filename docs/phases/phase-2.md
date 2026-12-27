# Phase 2: Warot basics

Warot with playing cards and Jokers, playable from start to finish against one bot. No Tarots, perks or items. This brief is the approval: ask any questions first, all together, then build. Rules are in `docs/rules/WAROT.md`.

## Build
1. **Shared engine:** use what Taroker uses. If something there turns out to be Taroker-only, move it out of `src/engine/` instead of working around it. List what changed in the end report.
2. **Game flow:** everything in the rules file up to "Tarots and perks", including:
   - **The battlefield starts empty.** Both players are dealt 7 and choose what goes in which lane. Both place at the same time, face down, and turns begin when both have 3 down. With fewer than 3 cards, place what you have
   - Choices for a player are pending choices: placing cards, "both stay or both die", and who goes first
3. **Card abilities:** see below.
4. **Bot:** one opponent. It gets only what a player in its seat could see, and remembers revealed cards the way a person would, sometimes forgetting. Make how well it remembers a single number that is easy to change. Add its memory to the bot, not to the game state other players can read.
5. **Table:** the Warot table, with the shared log button from Phase 1c, in `docs/TABLES.md` and `design/table-prototype.html#warot`, for all three screen shapes. Reuse the fan and table edge built for Taroker
   - Your own cards in play are face up to you. The other player's are face down
   - **Opening cards:** clicking a card in the hand puts it in the leftmost empty lane. Dragging it chooses the lane. The bot puts one down shortly after each of yours
   - **After that, playing a card:** pick it and click an empty lane, or drag it there
   - **Attacking:** click your card and then the target, or drag from your card to the target. The card stays where it is and an arrow follows the pointer or finger. Letting go on nothing cancels
   - The arrow is in `design/feel/feel.js` (`aimTo`). Bring it in now, because dragging needs it. The rest of the effects wait for Phase 3
   - **Use** is a button in the middle of the picked card
   - After a fight, leave the revealed cards up long enough to read, then turn them back over
   - **After a Joker,** the opponent's cards stay up for 6 seconds, with a timer bar and an Okay button to end it early. This is reading time, so the speed setting must not change it
   - Items, Tarots and perks come later. Leave their places empty, with no dashed boxes, and hide the round buttons at the ends of the fan
6. **Main menu:** Warot's Play button now opens the game.

## Card abilities
Many later cards will be clicked to use while in play. Jokers and 2s are the first two, so build a general system and not special cases.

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
- **The 2** changes a card's identity for the rest of the game. Pick the new card with the game's seeded random numbers inside the engine. Its owner sees the new card. The other player is told only which lane used a 2
- To prove it works, add two abilities in the tests only, not in the game: one that needs a target and leaves the card in play, and one given to a card by something other than its rank.

## Leave out
Tarots, perks, item cards, abilities for ranks other than 2, far lanes, coins, sound, saving a game.

## Test
- Ace beats J, Q and K, and loses to 2 through 10. It beats a Joker
- A Joker loses to every other card, whether attacking or defending
- Red beats black on equal ranks. On the same colour the attacker chooses, and both choices work
- Any lane can attack any lane, and survivors end face down
- Using a Joker shows all the opponent's cards in play but not their hand, discards the Joker and ends the turn
- A 2 becomes a card from 3 to Ace and never a 2 or Joker, stays in its lane, ends the turn, and keeps its new identity in the deck and discard pile
- **What a 2 became is never sent to the other player,** in `viewFor`, the log or the animation events, until that card is revealed in a fight or by a Joker
- No turn, draw, attack or ability is allowed until both sides have placed their opening cards
- Letting go of a drag anywhere that is not a legal target changes nothing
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
