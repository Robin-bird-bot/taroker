# Stats

Decided with Wyatt, 1 January 2027, so that players can learn from what they do. A page in the main menu of each game. Code: `design/feel/stats.js`, `.css`. Pictures: `design/phase-9/stats-*`. **In the prototype the numbers are made up** (`madeUp`); the real game counts them.

## What is counted
For every round you finish, kept twice: **against people** and **against bots.** A round with both counts for people.

| Taroker | Warot |
|---|---|
| Tarots, Rituals: rounds used in, rounds won | Tarots, perks, spells, War items, packs: rounds used in, rounds won |
| Each kind of hand: how often, rounds won | **Lanes:** for every rank, which lane, whether it was your first, second, third or a later card of the round, and whether you won |
| Points of each round, each hand, each game | Which lane you attack first |
| | Cards beaten, highest bid, tournaments |

Also: games and rounds won and lost, the last 24 rounds, best streak, won by difficulty of bot, and for Warot first or second, short or long; for Taroker first or last, with or without a Ritual.

- "Used" means it did something in that round or lay in front of you, not that it was in your deck
- Store sums, not every round. Except the last 24, and the five highest rounds
- They belong to the profile (`SHOP.md`, "Where things are kept"), and begin with this update
- Counting follows the action log, so that it is the same alone, at tables, and after a reconnect, and nothing is counted twice

## What is shown
- **Overview:** both records, six numbers, the five highest rounds (Taroker), what stands out, the last 24 rounds, rounds won when, against each difficulty
- **What stands out** are two or three sentences: your strongest card, one you use often although you lose with it, and in Warot a habit that a rival could notice ("Your King goes to the middle 64% of the time"). Only from things used in at least 20 rounds
- **One page for each kind of card:** most used or best win rate; all, people or bots. A line marks your average
- **Under ten uses a win rate says little:** faded, and sorted last. For the order twelve average rounds are mixed in, so that 9 of 10 does not beat 60 of 80 (`sRows`)
- **Lanes:** how often, or win rate; first, second, third card or all. Orange is above your average, blue below
- With nothing yet: "No rounds yet". The two question marks have their texts in `question-marks.js`
- Others see the parts of them that are on your profile page, unless you hide them: `PROFILES.md`

**Leaderboard:** a button in the menu and an empty page, "Opens with Ranked".
