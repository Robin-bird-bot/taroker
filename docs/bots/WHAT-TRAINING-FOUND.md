# What training found: Warot

Night of 1 January 2027, from tens of thousands of games that computer players played against each other. Taroker has its own file: `taroker-training.md`.

"±" says how far a number may be off: the true one is inside that range 19 times out of 20. Where the range reaches past zero, nothing is proven. **Game** is the chance to win the whole game and **round** the chance to win this round, in points of a hundred: +5 turns 50 wins out of 100 into 55.

## The guide, piece by piece
How it was tested: whenever a piece of advice could be followed, a coin decided whether it was. The rest of the game went on as usual, and then the wins were counted. ADVICE_GAMES

ADVICE_TABLE

## What they learned that is not in the guide
LEARNED

## Mana, spells, War items, auctions
Wyatt had no advice for these yet. This is what wins games:
NEW_ADVICE

## How they think now
1. They write down what they have seen, and guess the hidden cards many times over, each guess as likely as the cards that are left make it
2. They try every move in every guess, by the real rules, and look at what the table is like afterwards
3. How good a table is, they learned from POSITIONS positions out of real games: who won the game from there
4. Normal and Hard look a second time at their best moves: what would the other one answer?
5. What Tarots, perks, spells, War items and cards are worth comes from a file with measurements (`src/data/warot-measured.json`). `npm run train` makes it anew after you change a rule or a number

They only ever get what a person in their seat can see. A test changes everything that is hidden and checks that they make the same move.

## What did not work
NOT_WORKED
