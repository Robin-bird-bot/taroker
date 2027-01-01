# Taroker's computer players: how they think and what training found

Measured on 1 January 2027. Every number here comes from games that were really played by computer players. "±" says how far off a number may be: the true value is inside that range 95 times out of 100.

## In short
- The old computer player was good at single hands. It lost points between the hands: it did not plan its three hands and two discards together, and it spent its Tarots early instead of where they decide a round
- The new ones imagine how the round could go on, many times for every move, and pick what wins the round most often
- There are three levels, and each step is clear: **Hard** wins 66% against Normal, and Normal wins 68% against Easy
- There are five characters. You can tell them apart by what they do, but **they are about equally strong**. Tactical is not shown to be the strongest
- With two players the old player is about as good as the new Normal. At a table of four Normal is clearly better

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
| Cards that have gone by | forgets them | remembers most | remembers all |
| The others | looks at its own points only | half and half | plays for the round: what do I need to win it? |
| Tarots | spends them as soon as they help | keeps those for points until its last turn | the same, and tries out the others before it plays them |
| Rituals | by what they are usually worth | by what they are usually worth | imagines what each would do for the hand it holds |
| Mistakes | often takes a move that only looks nearly as good | sometimes | none on purpose |
| How much its character shows | most | a lot | a little |

Two players, all Tactical:

| | won | games |
|---|---|---|
| Hard against Normal | 66.3% ±4.7 | 300 |
| Normal against Easy | 68.3% ±4.6 | 300 |
| Hard against Easy | 83.0% ±7.2 | 100 |
| Hard against the old player | 68.5% ±6.0 | 200 |
| Normal against the old player | 52.5% ±6.3 | 200 |
| Easy against the old player | 32.0% ±5.8 | 200 |

One of each at a table of four, 200 games. If all were equal, each would win 25%:

| Hard | Normal | Old player | Easy |
|---|---|---|---|
| 59.5% ±6.7 | 22.0% ±5.7 | 12.0% ±4.3 | 6.5% ±3.4 |

More than three levels were not tried. Two steps of this size already go from "loses two of three against the old player" to "wins two of three".

## The characters
What each does in a round, on Hard, with two players. These numbers come from 800 games each.

| | What it does | Discards | Tarots on others | Rituals thrown away | Flushes and straights |
|---|---|---|---|---|---|
| **Tactical** | Does whatever gives it the best chance to win the round | 2.06 | 0.33 | 1.43 | 35% |
| **Gambler** | Throws cards away to chase flushes and straights | 2.13 | 0.33 | 1.40 | **40%** |
| **Steady** | Plays the pairs it has, discards less and saves its Tarots | **1.87** | 0.32 | 1.41 | 31% |
| **Hostile** | Spends its Tarots on ruining your hands | 2.06 | **0.49** | 1.39 | 34% |
| **Builder** | Keeps looking for better Rituals and builds on its own hands | 2.06 | 0.29 | **2.11** | 34% |

Tactical has no habit of its own. It is the even one.

How often they win, everyone against everyone, all on Hard. With two players a fair share is 50%, with four it is 25%.

| | Two players, 800 games each | Four players, 320 games each |
|---|---|---|
| Hostile | 52.5% ±3.2 | 25.0% ±4.2 |
| Tactical | 51.4% ±3.0 | 28.4% ±4.4 |
| Steady | 49.6% ±3.1 | 22.5% ±4.1 |
| Gambler | 48.9% ±3.1 | 20.6% ±4.3 |
| Builder | 47.6% ±3.1 | 28.4% ±4.6 |

**What this means:** gaps this small come up by luck alone quite often, so nobody should read an order into them. You wanted Tactical to be slightly the strongest. That does not hold up so far: it is a little above the middle, and Hostile came out ahead of it with two players. The good side is that no character is a bad choice.

Builder was changed. The first one never used a Tarot on anybody and won only 43.9% (±4.3). The new one does so now and then, and looks through its Rituals instead.

## The league
To look for ways to play that nobody had thought of, 12 rounds of a league were played, 8,192 games in all. New players were bred from good ones and sorted by how they played: how much they discard, how much they attack, which hands they make.

- Most ways of playing won between 54 and 58% against the league's opponents, which is closer together than the error. Taroker leaves room for many styles
- Leaving the others alone came near the bottom (48.3% ±8.9), but with that error it is a hint, not a finding
- No new style was clearly better, so none was added. A collector of cards of one rank was easy to tell apart (29% full houses, the others 18 to 24%) but won 47.7% (±4.0) when it was tried against the rest

## What the balance test taught them
These two came after the comparison above, so its numbers do not include them.
- **Relic of Swiftness.** They thought that they would draw new cards before the second hand of a turn, so they hardly ever threw cards away (0.4 times a round) and made 104 points. Now they know that the second hand comes out of what the first one leaves. In the same 38 rounds they throw cards away 3 times and make 149 points, against 139 without the Relic
- **What Burdens cost.** They took them too lightly, and the number for Sanguine was a guess. Now they use what was measured, and save themed Tarots more often. It made them no stronger: 50.2% (±2.0) in 460 games

## A thousand whole games
At the end, 1,000 whole games with two, three and four players of all levels and characters were played, and any mistake would have stopped them. The first try found one, and it was in the rules, not in the players: Hexed Magician asked for a guess when Tome of Escape had just drawn the last card. That is fixed and has a test. After that, all 1,000 games came to an end without a mistake.

## What did not work
- Spending Tarots more freely made Hard weaker: it won only 42.5% (±5.6) against itself with the usual patience
- Looking further at the altar made no difference that could be measured: without it, 49.5% (±2.6). The table of what Rituals are usually worth was good already
- Throwing away more Rituals to see new ones did not help or hurt Tactical: 50.0% (±6.9)
- A Steady that avoids every risk and hardly discards lost too much (40.5% ±5.7 against four others). It is milder now
- A wilder Gambler and a stronger Tactical from the league were tried against the ones we have. They did as well, not better, so nothing was changed
- **Two lucky results, as a warning.** Gambler won 60% in a run of 160 games, and the new Builder 57% in the run it was picked from. With more games on fresh cards they came down to 49% and 48%. So versions are picked on one set of cards and reported only from another

## How long they think
Measured while other programs kept the computer busy, so it is rather too long than too short: Hard takes 5.5 thousandths of a second for a move on average, and the longest of 814 took 52. The work is limited by counting, never by a clock, so the same position always gives the same move.

## How to do it again
- `node tools/taroker/final.mjs` plays the comparison in the tables above
- `node tools/taroker/train.mjs --minutes 60` lets the league go on from where it stopped
- `node tools/taroker/balance.mjs --minutes 60` measures how strong every card is
