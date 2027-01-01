# Computer players

Decided with Wyatt, 31 December 2026. Both games. How to play Warot well: `WAROT-GUIDE.md`. What it looks like: `design/table-prototype.html`, code `design/feel/computer-players.js`. In the prototype they still play as before, whatever is chosen; **how they think is made in the real game.**

Two things are chosen for each of them: **difficulty,** how well they think, and **archetype,** what they like to do. Neither ever gives them anything in the game: no extra cards, no better luck, no look at hidden things. They get exactly what `viewFor` gives a person in their seat, and a test proves it.

## Difficulty
| | Easy | Normal | Hard |
|---|---|---|---|
| **Memory** | Forgets a card it has seen after a few turns | Remembers, but may mix up lanes after cards changed places | Everything it has ever seen, and what must be left because of it |
| **Looks ahead** | Its own move | Its move and your likely answer | To the end of the round, and what the round costs for the whole game |
| **Guesses hidden cards** | Takes the average | By what is left in the deck | By what is left and by how you played: why did you put it there, why did you not attack? |
| **Deceives** | Hardly ever | Keeps its best cards hidden, a bluff now and then | Changes its patterns, baits, bluffs, and notices habits of yours **in this game** |
| **Tied to its archetype** | Tunnel vision: does its thing even when it is wrong | Leans that way | Always looks for the best move. Between good ones it takes the one it likes |
| **Mistakes** | The second or third best move quite often, never an absurd one | Sometimes | Only what it cannot know |

Easy should feel like a beginner, not like a broken machine: it may fall for things, but it does not throw away a King for nothing.

## Archetypes
**Found by training, not invented.** A few to start from:

| Warot | |
|---|---|
| **Tactical** | Mixes everything and looks for the best move, now and later. **Meant to be the strongest** (Wyatt), by a little |
| **Offensive** | Ends rounds fast, builds cards that beat everything |
| **Defensive** | Keeps its own losses low and lets others attack into losing fights |

| Taroker | |
|---|---|
| **Tactical** | As above |
| **Gambler** | Discards for big hands, whatever the odds |
| **Steady** | Takes points it is sure of |
| **Hostile** | Uses Tarots and Rituals against whoever leads |
| **Builder** | Its own hands, Rituals and bonuses; leaves others alone |

- An archetype is a list of numbers, **traits,** each from 0 to 1: how readily it attacks, draws, holds back strong cards, saves mana, bluffs, protects, takes odds, goes after the leader, spends gems, and what it likes to collect. Names and numbers are in `src/data/bot-archetypes.json`, apart from the code, **so that the campaigns can give any character its own** later. For now a character has nothing to do with how it plays
- It also decides what they pick and bid on: Tarots, perks, spells, War items, packs that fit together and fit it
- At the same difficulty every archetype has to be worth playing: Tactical ahead by 2 to 5 points of win rate against the average of the others, none of the others more than 5 points below the average **[assumed]**. Warot and Taroker each

## Random
For both choices. What came out stays hidden and is shown **when the game ends,** with the result: "Moon: Hard Defensive". Finding out is part of the game. Chosen ones are shown there too.

## Reactions
Wyatt: pictures and words. A small bubble beside the portrait, a pixel picture and two to five words, by archetype. Lines: `RXT` in `computer-players.js`, his to change. Setting "Bot reactions": Off, Pictures, Both.
- Rare: never two within seven seconds, and not at every chance. Never in the way of a click
- **Only about what everybody can see,** or as a bluff. Never true information about a hidden card, unless it is meant to mislead. Hard ones may act scared of nothing
- At tables with friends everybody sees the same

## Thinking time
It can be read, and that is wanted (Wyatt). **Easy and Normal:** longer when the choice is hard, honestly. **Hard:** the time says nothing, and sometimes it lies: a long pause before an easy move. How long the computer really calculates must never show.

## Bad move
For testing. A small red flag beside Log. It opens the last moves of the computer players; pick one, **write what was wrong with it,** Send.
- Only on devices that were switched to testing: open the address once with `?test`, `?test=off` ends it. Ordinary players never see it
- Kept on the server: the settings, the seed, every action up to now, which move, the words, what the bot knew then, and the five moves it thought best with their worth. No names of people. Without a connection it waits on the device
- `npm run badmoves` fetches new ones into `docs/bots/bad-moves/`. **Each becomes a position that is played again in the tests:** the bot must not make that move there any more, or there is a written reason why it was right after all. Wyatt gets the reason
- Look for the cause, never write an exception for one position
