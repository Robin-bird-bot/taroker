# What playing brings

Worked out by `npm run economy` from 1000 games between computer players. Somebody is taken to need 8 seconds for a turn, 5 for a choice that everybody makes at once, 12 between two rounds and 25 between two games. With `--turn 12` and the like it can be worked out for somebody slower.

## How long a game takes

| Game | Against | Minutes | Rounds | Own turns | A Normal player wins |
|---|---:|---:|---:|---:|---:|
| Taroker, four players | Normal | 20.0 | 5.9 | 49 | 34% |
| Taroker, four players | Hard | 20.1 | 5.9 | 50 | 12% |
| Warot, for two | Normal | 39.9 | 8.3 | 139 | 60% |
| Warot, for two | Hard | 39.9 | 8.1 | 135 | 28% |
| Warot, tournament of four | Normal | 23.4 | 7.9 | 36 | 31% |
| Warot, tournament of four | Hard | 24.0 | 7.6 | 35 | 32% |

## Tickets for an hour of playing, without bounties

| Game | Against | Always losing | Winning half | Always winning |
|---|---:|---:|---:|---:|
| Taroker, four players | Normal | 44 | 74 | 108 |
| Taroker, four players | Hard, or people | 75 | 104 | 131 |
| Warot, for two | Normal | 34 | 57 | 81 |
| Warot, for two | Hard, or people | 56 | 77 | 102 |
| Warot, tournament of four | Normal | 41 | 62 | 80 |
| Warot, tournament of four | Hard, or people | 65 | 86 | 104 |

## With bounties

Both games in turn, against Normal. There are six bounties a day and two a week, and the fewer hours somebody plays, the more they are worth for each of them.

| Hours a day | Always losing: tickets an hour | Bounties a day | Winning half: tickets an hour | Bounties a day |
|---|---:|---:|---:|---:|
| 0.5 | 253 | 1.7 | 282 | 1.9 |
| 1 | 176 | 2.3 | 255 | 3.0 |
| 2 | 151 | 3.6 | 184 | 3.8 |
| 4 | 107 | 4.4 | 139 | 4.7 |

## How long everything in the shop takes (1 hour a day)

| What | Tickets | Always losing, no bounties | Winning half, no bounties | Winning half, with bounties |
|---|---:|---:|---:|---:|
| Alternate Pack (Taroker)<br>Numbers Pack (Warot) | 50 | 1.3 h | 46 min | 12 min |
| Card Pack (Taroker)<br>Card Pack (Warot) | 60 | 1.6 h | 55 min | 14 min |
| Suit Pack (Taroker)<br>Suit Pack (Warot) | 70 | 1.8 h | 1.1 h | 16 min |
| Ritual Pack (Taroker)<br>Royals Pack (Taroker)<br>Quads Pack (Taroker)<br>Royals Pack (Warot)<br>Quads Pack (Warot)<br>Perk Pack (Warot) | 80 | 2.1 h | 1.2 h | 19 min |
| Spell Pack (Warot)<br>Item Pack (Warot) | 90 | 2.3 h | 1.4 h | 21 min |
| Tarot Pack (Taroker)<br>Pack of the day’s Burden (Taroker)<br>Great Card Pack (Taroker)<br>Great Card Pack (Warot)<br>Tarot Pack (Warot) | 100 | 2.6 h | 1.5 h | 24 min |
| War Chest (Warot) | 110 | 2.8 h | 1.7 h | 26 min |
| Great Ritual Pack (Taroker)<br>Great Perk Pack (Warot) | 130 | 3.4 h | 2.0 h | 31 min |
| Great Spell Pack (Warot)<br>Great Item Pack (Warot) | 140 | 3.6 h | 2.1 h | 33 min |
| Great Tarot Pack (Taroker)<br>Great Tarot Pack (Warot) | 160 | 4.1 h | 2.4 h | 38 min |
| Name color: Fiery<br>Name color: Corrupted<br>Name color: Plagued<br>Name color: Hexed<br>Name color: Celestial<br>Name color: Pentagrams<br>Name color: Cups<br>Name color: Swords<br>Name color: Wands | 3,000 | 77.7 h | 45.8 h | 11.8 h |
| Name color: Gold<br>Name color: Champion | 5,000 | 129.5 h | 76.4 h | 19.6 h |
| Name color: Prismatic | 10,000 | 259.0 h | 152.8 h | 39.2 h |
| All twelve name colors together | 47,000 | 1217.4 h | 718.1 h | 184.4 h |
