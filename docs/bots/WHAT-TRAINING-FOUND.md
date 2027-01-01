# What training found: Warot

Night of 1 January 2027, from tens of thousands of games that computer players played against each other. Taroker has its own file: `taroker-training.md`.

"±" says how far a number may be off: the true one is inside that range 19 times out of 20. Where the range reaches past zero, nothing is proven. **Game** is the chance to win the whole game and **round** the chance to win this round, in points of a hundred: +5 turns 50 wins out of 100 into 55.

## The guide, piece by piece
How it was tested: whenever a piece of advice could be followed, a coin decided whether it was. The rest of the game went on as usual, and then the wins were counted. 1,112 whole games, played by the computer players of that night, one version before the last. Seventeen pieces were tested at once, so one of them may look proven by plain luck.

**What works**

| Advice | Round | Game | Times |
|---|---|---|---|
| Do not draw in a round that is lost | −2.0 ±1.8 | **+5.2 ±2.9** | 3,815 |
| Never attack a card you have seen and will lose to | **+18.5 ±2.6** | +2.5 ±3.0 | 3,410 |
| Finish a round that is won, instead of drawing it out | **+2.4 ±2.0** | +2.2 ±2.6 | 4,310 |

"Minimize your losses" is the best part of the guide: it loses a few more rounds and wins clearly more games. Drawing a round out on purpose, so that the other one draws more, is the one half of "Maximize your opponent's losses" that did not pay.

**What does not work for computer players**

| Advice | Round | Game | Times | Better |
|---|---|---|---|---|
| An Ace at the unknown card in the Tower lane | +5.1 ±12.2 | **−17.1 ±11.6** | 210 | Look with a cheap card first. The Ace is gone for the rest of the game when it meets a number card |
| Keep the strongest card in the hand at first, with a good one to stand in | −0.3 ±3.2 | −3.0 ±3.0 | 3,664 | Lay it at once and protect it. Just at the edge of being proven |
| Attack with what is left in a lost round, instead of laying more | **−5.6 ±1.6** | −1.6 ±2.8 | 3,543 | Lay the cards that can still win a fight. The hand is lost anyway, so a card in it is worth nothing |
| Attack what is unknown, instead of waiting | **−3.4 ±2.6** | +0.7 ±2.4 | 5,260 | Loses rounds, and makes no difference to the game |

**What makes no difference that could be measured**

| Advice | Round | Game | Times |
|---|---|---|---|
| Finish a round that is won, instead of playing more | +0.1 ±2.8 | +1.4 ±3.6 | 2,306 |
| Keep an Ace in the hand at first | −2.7 ±4.3 | +0.3 ±4.0 | 2,038 |
| Play another card than the strongest one, to be less easy to read | −1.2 ±3.7 | 0.0 ±3.7 | 2,142 |
| Find out with a weaker card (a scout) | +0.6 ±1.6 | −1.3 ±1.6 | 11,533 |
| Keep a Joker in the hand at first | +3.2 ±9.0 | −0.9 ±8.4 | 446 |
| A Joker to look when three or more are unknown | −3.7 ±12.6 | +2.5 ±13.3 | 178 |
| No Ace right after a face card was seen | −5.5 ±10.8 | +2.2 ±10.8 | 264 |
| An Ace while nothing but numbers is seen | −8.4 ±15.0 | +7.9 ±19.4 | 82 |
| A number card beside face cards (a support) | +1.9 ±9.0 | −3.6 ±10.4 | 280 |

The last five came up too rarely to say anything. Hiding and bluffing were tested against computer players, who cannot be annoyed, rushed or fooled twice in the same way. Against people they may well be worth more.

## What they learned that is not in the guide
- **Few cards, hidden strong ones, protection.** Every trait was tried high and low in about 1,500 games. Players who lay a new card whenever they can, or who like to draw, lose more. The best Tactical lays only 0.9 new cards a round after the first three and draws in one round out of twelve
- **A card is worth about 3 points of the whole game,** and that is what rounds are really about. A King is worth 6 more than that, an Ace 4, a Queen 4. All the others are worth about the same, Jokers a little less
- **Wait before the obvious.** Hard does not always lay its Ace right after it saw a King. That costs a little against somebody who does not notice, and helps against somebody who does
- **The round matters less than it seems.** Hard wins only 54 of 100 rounds against Normal, but 67 of 100 games. The difference is what it loses in the rounds it does not win

## Mana, spells, War items, auctions
Wyatt had no advice for these yet. This is what wins games:
- **Gems: save, but not blindly.** 100 gems are worth about 8 points, so one average card is worth about 35. Computer players that only bid on what is really worth it win 54 of 100 games against freer ones. Those that spend freely win only 43
- **Do not bid just so that somebody else does not get it.** Players who did that won only 43 of 100 games (±5.6)
- **Spells: no hurry.** Using one as soon as it helps is as good as waiting for a better moment (+0.4 ±2.8)
- **Mana** hardly decides anything by itself: saving it or spending it made no difference that could be measured
- What each spell, War item, Tarot and perk is worth is in the balance report: `docs/balance/2027-01-warot.md`

## How they think now
1. They write down what they have seen, and guess the hidden cards many times over, each guess as likely as the cards that are left make it
2. They try every move in every guess, by the real rules, and look at what the table is like afterwards
3. How good a table is, they learned from 315,000 positions out of real games: who won the game from there
4. Normal and Hard look a second time at their best moves: what would the other one answer?
5. What Tarots, perks, spells, War items and cards are worth comes from a file with measurements (`src/data/warot-measured.json`). `npm run train` makes it anew after you change a rule or a number. Whole games say little about rare things, so what the balance test found for one round counts as well. Before that, they left Arrows lying in three of four auctions, though it is the best spell with two stars

They only ever get what a person in their seat can see. A test changes everything that is hidden and checks that they make the same move.

## What did not work
- **A level above Hard.** Looking a second time at twice as many moves, or further ahead, won no more games (52.8 ±4.9). What is left is luck and what nobody can know. So there are three levels
- **More training of the same kind.** A second round with 92,000 new positions, played by the better players, judged new positions no better than before. In games it was ahead by a little (53.9 ±4.0) and was taken over. After that there was nothing more to gain this way
- **Warlord,** an archetype that collects War items. It played like everybody else and won 46 of 100
- **A Mystic that wants spells above all else** won only 41 to 48 of 100. The one that is in the game now likes them less and is as good as the others
- **Paying less for packs of cards.** The balance test says that a pack of cards brings less than what is in it, above all Militia with its many low cards. Players who therefore bid less for packs won 47.3 of 100 games (±3.1) against the version before, and those who did not won 51.5 (±3.1). That is likely, not proven, but there is no reason to keep it: what you do not buy, the other one gets
- **Saving gems as a playstyle.** Thrifty saves cards. When it also hoarded gems it lost more (46 of 100)
