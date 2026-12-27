# Phase 1: Taroker basics

Taroker with playing cards only, playable from start to finish against bots. No Tarots, Constellations or Rituals. This brief is the approval: ask any questions first, all together, then build. Rules are in `docs/rules/TAROKER.md`.

## Build
1. **Shared engine** in `src/engine/`: seeded shuffling, piles, turns and action log, following the architecture rules in `CLAUDE.md`. Warot will use it next, so keep Taroker's rules out of it.
2. **Hand finder:** given the selected cards, name the hand and its score, or say it is not a legal hand. Also find every legal hand in a player's cards, for bots and for a hint later.
3. **Game flow**
   - Each player has their own 54-card deck: 52 cards and 2 Jokers. The first dealer is random, then the deal moves left each round
   - Each round: shuffle, draw 7, dealer goes first, play passes left
   - A turn is one hand played or one discard of 1 or more cards, then redraw to 7. Each player has 3 hands and 2 discards per round
   - After every player's third hand, the highest total wins the round. Tied players all win it
   - First to 3 rounds wins the game. If several reach 3 together, those players shuffle, draw 7 and play one hand each. The highest wins; repeat if still tied
4. **Bots:** 1 to 3 opponents, chosen before the game. One simple style: play the best hand if it is good, otherwise discard toward something better. They see only what a player in their seat could see. Pause briefly so each move can be followed.
5. **Table:** match `design/table-taroker.png` and `design/table-sketches.html#taroker`, or the layout noted in `docs/DECISIONS.md` if a different one has been chosen. **The layout will change**, so keep it in its own component and stylesheet, and pass it ready-made data and actions. Swapping it must not touch game code
   - Left: every player's round score, rounds won, and hands and discards left. The current player is highlighted
   - Middle: the last hand played with its score, and your hand
   - Right: the name and score of the cards you have selected, updated as you tap, then Play, Discard, Sort and Menu
   - Play is off unless the selection is a legal hand. Discard is off when none are left
   - Sort switches between rank and suit
   - Tap a player to see the hands they have played this round
   - The sketch shows a phone. On a computer, use the extra room for larger cards
6. **Round and game end:** show everyone's three hands and totals, who won, then Next round. At the end, Play again or Main menu.
7. **Main menu:** Taroker's Play button now opens the game. Warot still says "Coming soon".

## Jokers
- A Joker takes whatever rank and suit make the best-scoring legal hand from the selected cards. Show what it became, such as "Joker = Queen".
- It scores as the card it stands for, or 10 if no rank is implied: a flush, a high card, or a pair of Jokers.
- It never makes a hand that is not on the list. There is no five of a kind.

## Leave out
Tarots, Constellations, Rituals, Burdens, coins, sound, hints, saving a game, and animation beyond simple moves and fades.

## Test
- **Exact card counts:** a hand uses exactly the number of cards in the table. A pair plus one spare card is not legal
- A A A 5 5 scores 51. A royal flush scores 82
- Q Q 9 9 Joker is a full house worth 62
- A 2 3 4 5 and 10 J Q K A are straights. Q K A 2 3 is not
- Four of a kind plus a Joker is not legal as five cards
- A Joker in a flush scores 10. In 5 6 7 8 Joker it becomes the 9
- A tied round counts for every tied player, and the tiebreak works with 2, 3 and 4 players
- 1,000 bot-only games finish, across 2, 3 and 4 players
- The table at 1440x900, 844x390 and 667x331, with four players and seven cards

## Done when
Wyatt can play a full game against 1, 2 or 3 bots on his computer and on his phone.

## End report
What was built, a short test list for computer and for phone, how often each seat won in the bot games, assumptions made, then questions.
