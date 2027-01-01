# Taroker's computer players: how they think and what training found

Measured on 1 January 2027. Every number here comes from games that were really played by computer players. "±" says how far off a number may be: the true value is inside that range 95 times out of 100.

## In short
- The old computer player was good at single hands. It lost points between the hands: it did not plan its three hands and two discards together, and it spent its Tarots early instead of where they decide a round
- The new ones imagine how the round could go on, many times for every move, and pick what wins the round most often
- **Hard** wins 71% (±5) of two-player games against the old player. At the first try, before Tarots were kept for the last turn, it was 55%

## How a move is found
1. It deals the cards it cannot see at random, many times over, and plays the rest of its round in its head each time. It does that for every hand it could play and every sensible way to throw cards away, always with the same imagined cards, so that the comparison is fair
2. It does the same for the others, from what lies on the table
3. That gives a **chance to win the round** for every move. It takes the best. So it plays safe when it is ahead and takes risks when it is behind, without a rule that says so
4. A Tarot that is played by itself is tried out on a few complete guesses of the table, by the real rules. It is only played if it is worth more than keeping it
5. Tarots that add or take points can go on any hand later. So they wait until the last turn, and then only as many are spent as change who wins

None of this knows a hidden card. A test deals everything a player cannot see anew and checks that it makes the same move.

What cards and hands are worth is asked from the rules every time. So when you change a number of a Constellation, a Ritual or a Burden, they play by the new number without anybody touching them.

## The levels
Every level plays by the same rules and sees the same things. They differ in how they think, not in what they get.

| | Easy | Normal | Hard |
|---|---|---|---|
| Plans | this hand | this hand and the next | all its hands and discards |
| Cards that have gone by | forgets them | remembers half | remembers all |
| The others | looks at its own points only | half and half | plays for the round: what do I need to win it? |
| Tarots | spends them as soon as they help | keeps those for points until its last turn | the same, and tries out the others before it plays them |
| Rituals | by what they are usually worth | by what they are usually worth | imagines what each would do for the hand it holds |
| Mistakes | often takes a move that only looks nearly as good | sometimes | none on purpose |
| How much its character shows | most | a lot | a little |

Two players, both Tactical:

| | won | games |
|---|---|---|
| Hard against Normal | 62.5% ±5.6 | 240 |
| Normal against Easy | 63.5% ±5.9 | 200 |
| Hard against the old player | 71.3% ±5.3 | 240 |

## The characters
| | What you notice | Discards a round | Tarots on others a round | Flushes and straights | Two pairs |
|---|---|---|---|---|---|
| **Tactical** | Does whatever gives it the best chance to win the round | 2.15 | 0.35 | 35% | 23% |
| **Gambler** | Throws cards away to chase flushes and straights | 2.19 | 0.33 | 41% | 16% |
| **Steady** | Plays the pairs it has, discards less and saves its Tarots | 1.87 | 0.26 | 29% | 27% |
| **Hostile** | Spends its Tarots on ruining your hands | 2.06 | 0.52 | 34% | 24% |
| **Builder** | Uses everything on its own hands and leaves yours alone | 2.09 | 0.18 | 35% | 22% |

Everyone against everyone, two players, all on Hard. Each box is how often the one on the left won, from 90 games, so a single box can be off by about 10. The last column has 360 games.

| | Tactical | Gambler | Steady | Hostile | Builder | all |
|---|---|---|---|---|---|---|
| Tactical | | 55.6 | 54.4 | 46.7 | 56.7 | **53.3% ±4.6** |
| Gambler | 44.4 | | 48.9 | 46.7 | 55.6 | **48.9% ±4.8** |
| Steady | 45.6 | 51.1 | | 58.9 | 55.6 | **52.8% ±4.5** |
| Hostile | 53.3 | 53.3 | 41.1 | | 56.7 | **51.1% ±4.7** |
| Builder | 43.3 | 44.4 | 44.4 | 43.3 | | **43.9% ±4.3** |

Tactical comes out first, about 4 points above the average of the others, but the first four are too close to be sure of their order. Builder is the only one that is clearly weaker: leaving others alone costs rounds.

## What did not work
- Spending Tarots more freely made Hard weaker: it won only 42.5% (±5.6) against itself with the usual patience
- Looking further at the altar made no difference that could be measured: without it, 49.5% (±2.6). The table of what Rituals are usually worth was good already
- A Steady that avoids every risk and hardly discards lost too much (40.5% ±5.7 against four others). It is milder now
- Under Aries Rising the new player still makes about 6 points a round less than the old one when there are no Tarots and Rituals. The reason is not found yet
