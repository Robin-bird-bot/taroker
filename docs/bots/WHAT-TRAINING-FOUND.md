# What training found: Warot

Night of 1 January 2027, from tens of thousands of games that computer players played against each other. Taroker has its own file: `taroker-training.md`.

"±" says how far a number may be off: the true one is inside that range 19 times out of 20. Where the range reaches past zero, nothing is proven. **Game** is the chance to win the whole game and **round** the chance to win this round, in points of a hundred: +5 turns 50 wins out of 100 into 55.

## The guide, piece by piece
How it was tested: whenever a piece of advice could be followed, a coin decided whether it was. The rest of the game went on as usual, and then the wins were counted. ADVICE_GAMES

ADVICE_TABLE

## What they learned that is not in the guide
- **Few cards, hidden strong ones, protection.** Every trait was tried high and low in about 1,500 games. Players who lay a new card whenever they can, or who like to draw, lose more. The best Tactical lays only 0.9 new cards a round after the first three and draws in one round out of twelve
- **A card is worth about 2.5 points of the whole game,** and that is what rounds are really about. An Ace is worth 6 more than an average card, a King 5, a Queen 3
- **Wait before the obvious.** Hard does not always lay its Ace right after it saw a King. That costs a little against somebody who does not notice, and helps against somebody who does
- **The round matters less than it seems.** Hard wins only 54 of 100 rounds against Normal, but 67 of 100 games. The difference is what it loses in the rounds it does not win

## Mana, spells, War items, auctions
Wyatt had no advice for these yet. This is what wins games:
- **Gems: save, but not blindly.** 100 gems are worth about 4.5 points, so one average card is worth about 55. Computer players that only bid on what is really worth it win 54 of 100 games against freer ones. Those that spend freely win only 43
- **Do not bid just so that somebody else does not get it.** Players who did that won only 43 of 100 games (±5.6)
- **Spells: no hurry.** Using one as soon as it helps is as good as waiting for a better moment (+0.4 ±2.8)
- **Mana** hardly decides anything by itself: saving it or spending it made no difference that could be measured
- What each spell, War item, Tarot and perk is worth is in the balance report: `docs/balance/2027-01-warot.md`

## How they think now
1. They write down what they have seen, and guess the hidden cards many times over, each guess as likely as the cards that are left make it
2. They try every move in every guess, by the real rules, and look at what the table is like afterwards
3. How good a table is, they learned from 315,000 positions out of real games: who won the game from there
4. Normal and Hard look a second time at their best moves: what would the other one answer?
5. What Tarots, perks, spells, War items and cards are worth comes from a file with measurements (`src/data/warot-measured.json`). `npm run train` makes it anew after you change a rule or a number

They only ever get what a person in their seat can see. A test changes everything that is hidden and checks that they make the same move.

## What did not work
- **A level above Hard.** Looking a second time at twice as many moves, or further ahead, won no more games (52.8 ±4.9). What is left is luck and what nobody can know. So there are three levels
- **More training of the same kind.** A second round with 92,000 new positions, played by the better players, judged new positions no better than before. In games it was ahead by a little (53.9 ±4.0) and was taken over. After that there was nothing more to gain this way
- **Warlord,** an archetype that collects War items. It played like everybody else and won 46 of 100
- **A Mystic that wants spells above all else** won only 41 to 48 of 100. The one that is in the game now likes them less and is as good as the others
- **Saving gems as a playstyle.** Thrifty saves cards. When it also hoarded gems it lost more (46 of 100)
