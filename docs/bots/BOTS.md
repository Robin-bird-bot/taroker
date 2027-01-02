# Computer players

Decided with Wyatt on 31 December 2026, and brought in line with what training found on 1 January 2027. Both games. How to play Warot well: `WAROT-GUIDE.md`. What was measured: `WHAT-TRAINING-FOUND.md` for Warot, `taroker-training.md` for Taroker.

Two things are chosen for each of them: **difficulty,** how well they think, and **archetype,** what they like to do. Neither ever gives them anything in the game: no extra cards, no better luck, no look at hidden things. They get exactly what `viewFor` gives a person in their seat, and tests prove it: everything hidden is changed, and they still make the same move.

Names, question mark texts and traits are in `src/data/bot-archetypes.json`. How well each level thinks is in `mind.ts` in the `bots/` folder of each game.

## Difficulty
Three levels. A fourth, above Hard, was tried in Warot and is not there: thinking longer than Hard does wins no more games (`WHAT-TRAINING-FOUND.md`).

### Warot
| | Easy | Normal | Hard |
|---|---|---|---|
| **Memory** | Forgets a card it has seen after a few turns, and all of them when cards change places | Remembers most, but mixes up lanes after cards changed places | Everything, also that a card is still somewhere among the ones that changed places |
| **Looks ahead** | Its own move | Its move and your likely answer, for its two best moves | The same for its four best moves |
| **Guesses hidden cards** | Thinks of two ways it could be, so it is often far off | Of four | Of ten, and the likelier ones more often: by what is left and by how you played |
| **Deceives** | Lays its first cards in the same lanes every time. You can learn where its strong one is | Changes its lanes | The same, and does not always do the obvious, like laying an Ace right after it saw a King |
| **Notices** | Nothing | Nothing | Habits of yours **in this game:** where you put your strong cards, for example. Nothing is stored |
| **Knows what things are worth** | Hardly. Buys and picks by liking | About a third | What thousands of games have shown |
| **Tied to its archetype** | A lot, also when it is wrong | Leans that way | A little: between moves that are about equally good |
| **Mistakes** | Every third move may be its second or third best. Never one that is much worse | One move in seven | None on purpose |

### Taroker
| | Easy | Normal | Hard |
|---|---|---|---|
| **Plans** | The hand it holds | This hand and the next | All its hands and discards of the round |
| **Cards that have gone by** | Forgets them | Remembers about two thirds | Remembers all of them, and what must be left |
| **The others** | Looks at its own points only | Half at its own points, half at who wins the round | Plays for the round: what does it need to win it? |
| **Tarots** | Spends them as soon as they help | Keeps those for points until its last turn | The same, and tries the others out in its head first |
| **Rituals** | By what they are usually worth | The same | Imagines what each would do for the hand it holds |
| **Mistakes** | Often takes a move that only looks nearly as good | Sometimes | None on purpose |
| **Tied to its archetype** | A lot | Leans that way | A little |

**Each difficulty has characters of its own** (Wyatt, 1 January 2027): `src/data/bot-characters.json`.

| | |
|---|---|
| Easy | Lovers, Moon, Wheel of Fortune, Temperance, Star, Sun, Tower |
| Normal | Magician, High Priestess, Hierophant, Chariot, Strength, Justice, Hanged Man |
| Hard | Empress, Emperor, Death, Devil, Judgement, World, Hermit |
| Random | Fool |

Two of the same at one table, people included: the bot gets its color in front of its name, "Red Fool". Otherwise never.

## Archetypes
Found by training. An archetype is a list of numbers, **traits,** each from 0 to 1, with 0.5 for somebody who does not care: how readily it attacks, draws, holds back strong cards, saves mana, bluffs, protects, takes odds, spends gems, and what it likes to collect. It also decides what they pick and bid on. The numbers are apart from the code, **so that the campaigns can give any character its own** later. A character tells the difficulty, but nothing about the archetype.

### Warot
| | How it plays | What you notice |
|---|---|---|
| **Tactical** | Patient: keeps strong cards hidden, protects them, lays few cards and strikes when it pays | Attacks in two of three turns, with a weaker card first. Its strongest card comes late |
| **Offensive** | Attacks whenever it can and hardly ever waits | Attacks in three of four turns, hardly ever draws, short rounds |
| **Defensive** | Builds a full field and lets you run into it | Attacks in only half of its turns and lays three times as many new cards as Offensive. Long rounds |
| **Sly** | New. Shows its strong cards as late as possible, puts empty pouches on the table | Its strong cards turn up late, and its pouch is empty more often than others' |
| **Thrifty** | New. Gives up bad rounds early and would rather have cards than anything else | Lays few new cards and hardly ever draws. At auctions it goes for cards |
| **Mystic** | New. Collects spells and uses more of them than anybody | A quarter more spells than the others, and little mana left over |

Tried and dropped: **Warlord,** who collected War items. It played like the others and was the weakest in the end.

### Taroker
| | How it plays | What you notice |
|---|---|---|
| **Tactical** | Whatever gives it the best chance to win the round | No habit of its own. That is how you know it |
| **Gambler** | Throws cards away to chase flushes and straights | 40 of 100 hands are one, with the others 31 to 35 |
| **Steady** | Plays the pairs it has and saves its Tarots | Discards the least: 1.9 times a round, the others 2.1 |
| **Hostile** | Ruins your hands | Uses half a Tarot a round on others, everybody else a third |
| **Builder** | Keeps looking for better Rituals and builds on its own hands | Throws away 2.1 Rituals a round, the others 1.4 |

### How strong they are
At the same difficulty every archetype is worth playing. Wins of a hundred against all the others, on Hard with two players; 50 is average:

| Warot (800 games each, ±3.5) | | Taroker (800 games each, ±3.1) | |
|---|---|---|---|
| Sly | 51.6 | Hostile | 52.5 |
| Thrifty | 51.4 | Tactical | 51.4 |
| Tactical | 50.1 | Steady | 49.6 |
| Offensive | 49.4 | Gambler | 48.9 |
| Defensive | 49.4 | Builder | 47.6 |
| Mystic | 48.1 | | |

- At tables of four all six of Warot win 23 to 26 of 100 (±4, 25 is average). In Taroker Tactical and Builder win 28, Gambler 21
- The goal was: Tactical ahead by 2 to 5 points, and nobody more than 5 below the average. The second half holds. **The first does not:** nobody is provably better than the others. Everybody on Hard thinks the same way, and an archetype only decides between moves that are about equally good

## Their decks
In the mode Decks computer players bring a deck as well: one for each difficulty and archetype, made once and kept in `src/data/bot-decks.json`. `npm run botdecks` makes them again, and `npm run botdecks -- --check` only measures them.

- The rules are everybody's (`../DECKS.md`). A card is in a deck twice at most on Easy, three times on Normal and four times on Hard
- What goes into them comes from the balance test (`../balance/`) and from what each archetype likes. Easy has more of everything, so that it draws less often what it wants. Hard is as small as the rules allow
- Measured in Taroker with two players who think equally well, in 16 pairs of games each (±10 to 20), by how many of a hundred such a deck wins:

| | Against the first deck | Against the best that can be made of the cards everybody begins with |
|---|---|---|
| Easy | 59 to 81 | 13 to 41 |
| Normal | 88 to 100 | 47 to 69 |
| Hard | 98 to 100 | about 98 |

- The same in Warot, in 24 pairs of games each (±5 to 14):

| | Against the first deck | Against the best that can be made of the cards everybody begins with |
|---|---|---|
| Easy | 50 to 69 | 21 to 27 |
| Normal | 75 to 89 | 40 to 60 |
| Hard | 85 to 98 | 79 to 92 |

In Warot the thirty playing cards count for the most. An Ace is worth far more than the 8 that it costs within the limit of 230, and a King more than its 13, so strong decks are Aces and Kings with a few 2s and 3s.

So whoever takes cards out of the first deck already does well against Easy and Normal, and Hard takes more copies. The two players think equally well in this test: an Easy bot with such a deck still plays like an Easy one.

## Random
For both choices. What came out stays hidden and is shown **when the game ends,** with the result: "Moon: Hard Defensive". Finding out is part of the game. Chosen ones are shown there too.

## Reactions
Wyatt: pictures and words. A small bubble beside the portrait, a pixel picture and two to five words. **The words come from the character** (Wyatt, 1 January 2027), the same in both games, whatever its difficulty and archetype: `src/data/character-lines.json`, his to change. Setting "Bot reactions": Off, Pictures, Both.
- **It stays for 2.6 seconds and 60 ms more for each letter,** whatever the speed
- Rare: never two within seven seconds, and not at every chance. Never in the way of a click
- **Only about what everybody can see,** or as a bluff. Never true information about a hidden card, unless it is meant to mislead. Hard ones may act scared of nothing
- At tables with friends everybody sees the same

## Thinking time
It can be read, and that is wanted (Wyatt). **Easy and Normal:** longer when the choice is hard, honestly. **Hard:** the time says nothing, and sometimes it lies: a long pause before an easy move. How long the computer really calculates must never show.

## Bad move
**Since A 1.0 part of the reports, for everybody:** `REPORTS.md`, tab "Bot Move". What is kept and what happens with it stays as it is here.

For testing. A small red flag beside Log. It opens the last moves of the computer players; pick one, **write what was wrong with it,** Send.
- Only on devices that were switched to testing: open the address once with `?test`, `?test=off` ends it. Ordinary players never see it
- Kept on the server: the settings, the seed, every action up to now, which move, the words, what the bot knew then, and the five moves it thought best with their worth. No names of people. Without a connection it waits on the device
- `npm run badmoves` fetches new ones into `docs/bots/bad-moves/`. **Each becomes a position that is played again in the tests:** the bot must not make that move there any more, or there is a written reason why it was right after all. Wyatt gets the reason
- Look for the cause, never write an exception for one position
