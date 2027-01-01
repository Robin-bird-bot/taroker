# Advanced Constellations

Settled with Wyatt on 28 and 29 December 2026. All texts, colours and plain numbers: `src/data/constellations-advanced.json` (69 cards: 25 Rising, 25 Ascended, 12 Planets, 6 Anomalies, and Cloudy Sky, which is basic). Star patterns stay in `src/data/constellations.json`. Where this file and an older source differ, this file wins.

Code from the prototype, all in `design/feel/`: `constellations-rules.js` (`RISEN`, `SPACE`), `constellations-reveals-borders-and-sound.js`, `constellations-ascended-effects.js`, `constellations-planets-anomalies-clouds.js`, `setup-constellation-odds.js`. Pictures: `design/phase-6c/`.

## Titles of the Ascended ones
| Constellation | Title |
|---|---|
| Ursa Major | Keeper of the Frozen North |
| Ursa Minor | Warden of Polaris |
| Orion | Eternal Hunter |
| Canis Major | Hound of Sirius |
| Centaurus | Star-Spear Prophet |
| Lyra | Song of Stars |
| Boötes | The Sky Shepherd |
| Cassiopeia | Queen of the Stars |
| Andromeda | Princess of Chains |
| Pegasus | Wings of the Celestial |
| Crux | Southern Cross |
| Hydrus | Great Sky Serpent |
| Monoceros | The Monolithic Wonder |
| Aries | Ram of Fire |
| Pisces | Dream Watchers |
| Aquarius | Vessel of Flooding Stars |
| Capricornus | Sea-Goat of the Abyss |
| Sagittarius | The Infinite Archer |
| Scorpius | Venom of the Heavens |
| Virgo | Planetary Purifier |
| Libra | Cosmic Justice |
| Leo | The Sun King |
| Cancer | Claw of Tides |
| Gemini | The Twilight Twins |
| Taurus | The Twilight Bull |

## Rules
All 50 Rising and Ascended rules work in the prototype (`design/feel/constellations-rules.js`; look for `RISEN`). How each one is read, where the card leaves room:
- **Worth 0 / worth -5** (Ursa Major, Ursa Minor): only -5 may take a card, and a whole hand, below 0. Relic of Protection and Tome of Stonewall still save a card
- **More hand slots** (Orion, Hydrus, Gemini, Taurus, Lyra): count until the round is over. Orion Rising: one for a hand with any Jack or Ace. Ascended: one for each. Jokers that stand for one count
- **Lyra Ascended:** 9 cards on the first turn, then 2 more after every turn
- **Boötes:** also for the first cards of the round. You choose which ones go
- **Pegasus Ascended:** a hand is doubled once, however many Aces it has. Potions and Tarots come after the doubling
- **Crux:** Rising gives the Tarots back at the end of the round. Ascended after every hand you play, without any Fool, themed ones too. Each Tarot comes back 3 times in a round at most. After that it stays away until the round is over, and then comes back to the hand too. Discarding brings nothing back, so nobody can discard for ever (Wyatt, 1 January 2027; before: at the start of your next turn). A badge on each Tarot says how often it can still be used this round: x4 at first
- **Hydrus:** a four-card straight loses nothing. A straight flush may be just as long
- **Monoceros Ascended:** rank and suit add up. It works on hands played before and after the High Card
- **Pisces Ascended:** a pair is only barred if its rank is in one of your own hands. Two Pair is an ordinary hand
- **Capricornus Rising, Scorpius Ascended:** a card changes at the start of a turn if it was already in the hand at the start of the turn before
- **Aquarius Ascended:** at the start of each turn after the first. An Ace cannot go up and a 2 cannot go down
- **Cancer:** at the start of every turn, the first one too. Jokers never change
- **Sagittarius Rising:** any number of Swords, on any face-up hand of a rival
- **Virgo Rising:** the card is extra, on top of drawing back up. If that rank is gone from the draw pile, a new card is made. **Ascended:** King and Ace are neighbors, and so are Ace and 2
- **Libra Ascended:** counted at the end of the round, Jokers left out. It has to be exactly as many
- **Taurus Ascended:** "after every round" on the card means after every turn (Wyatt, 29 December)
- **Never stuck:** if nothing in the hand can be played and there is no discard left, you may discard once, and that costs a play turn (Wyatt, 1 January 2027; before, it was free)
- **How often each kind comes** is the player's choice, in a plain settings window (29 December). It is one of the pages of the game setup, see SETUP.md. Code to copy: `design/feel/setup-constellation-odds.js`
  - Row 1, how the chances move. **Set:** the same every round. **Increasing** (the standard; called "Decreasing" in the source document): Basic only in round 1, the others likelier each round. **Ascending:** every round starts as Basic and may climb: 25% to Rising, then 35% to Ascended, then 25% to Planet, then 30% to Anomaly. **Mixed** (called "Ascending + Decreasing" in the source): like Ascending, but the chance to climb grows every round, up to round 8
  - Row 2, how wild. **Calm:** rare ones hardly ever come, whatever row 1 says, and Cloudy Sky is nearly half of all rounds. **Normal** (the standard). **Wild. Chaos:** Basic ones almost never come; Rising is the usual least, from round 1 on
  - A horizontal bar shows the chance of every kind, with a small round picker when the chances change by round. Under it, five buttons switch each kind off and on. One always stays on. The share of a kind that is off goes to the others
  - **Advanced:** five sliders for your own odds. They replace both rows until one of those is picked again, and stay the same every round
  - Percent for Basic / Rising / Ascended / Planet / Anomaly, before the level: Set 75/15/6/3/1. Increasing: round 1 100/0/0/0/0, round 2 74/20/3/2/1, round 3 53/30/9/5/3, round 4 37/33/17/8/5, from round 5 27/34/23/10/6. The levels change these, see `LEVELS`
  - Look: a simple window with solid background and ordinary buttons over a quiet starry sky. No pictures, no special effects: Wyatt wants this one plain
- **Hand slot** means hand size: one more or one fewer card held
- **Gemini, Rising and Ascended:** each player locks in their own kind of hand with the first one they play
- **Venus:** the order is A 2 3 4 5 6 7 8 9 10 J Q K A. Aces stay the same, 2 is worth a King, 3 a Queen, and so on to King, which is worth 2
- **Sagittarius Ascended:** players take turns, one hand each. When someone reaches 100, everyone else gets one more turn
- **Eclipse:** nobody chooses Rituals that round, the ones you have do nothing, and Tarots cannot be played
- Pegasus Ascended doubles once, Libra Ascended needs exactly as many, Lyra Ascended starts at 9 (all confirmed 29 December)

### Planets and Anomalies
- **Black Hole:** everyone holds 3 cards
- **Blood Moon:** everyone under 100 points loses a victory, the winner of the round too. Nobody goes below 0
- **Uranus:** one number from 1 to 20 for every card, Jokers too. It rolls while the planet arrives and stays on the table
- **Neptune:** 5 cards in hand. A hand with 4 or more cards counts four times, with the points for its kind. Tarots, Rituals and relics come after
- **Jupiter:** 12 cards in hand. Straights, flushes and straight flushes of 5 cards or more, as long as you like
- **Saturn:** doubles what Tarots add to a score. One Tarot for everyone at the start
- **Mars:** 6 discard turns. The value of every card thrown away in a discard turn is added up, halved, rounded down and taken off the score. A Joker counts 10
- **Pluto:** the whole deck becomes 2s, 3s, 4s and 5s. Jokers stay
- **Venus:** values turn round, Aces stay the same
- **Mercury:** suits change at the start of every turn, the first one too. Jokers never change
- **Comet:** 1 play turn, 5 discard turns, 2 victories for the winner. **Aurora Borealis:** 2 victories
- **Supernova:** 3 cards in hand (reading confirmed, as are Blood Moon, Mars, Eclipse and Pluto, 29 December). Ten cards at the start of the 5th turn; plays and discards both count as turns, so you have to use both discards first
- **Cloudy Sky:** no effect, and it is a **basic** Constellation, not an Anomaly: plain border on the table and the card, a short arrival with the basic sounds. No moon. A wall of big, chunky pixel clouds that blocks out nearly all the sky: rows from far and dark to near and white, each overlapping the last, drifting slowly. Seven simple shapes, one to three flat greys each (`cloud()` in `design/feel/constellations-planets-anomalies-clouds.js`). It is the most common one: four times as likely as any other basic one (confirmed), and it should be very common on the lowest rarity setting
- **Super Moon / Micro Moon:** every card is worth 10 / 1. What the hand itself pays stays
- **False Star:** nobody gets a victory. One Tarot for every full 40 points
- **Invasion:** the winner of the round loses up to 3 Tarots, picked at random

## Look
- **Planets and Anomalies arrive in their own way** (`SCENE` in `design/feel/constellations-planets-anomalies-clouds.js`), 2.6 seconds, then one landing on the music at 3.0 s, then the words fade in: Blood Moon runs red from the top; Uranus rolls in while the number spins; Neptune rises out of a sea under diamond rain; Jupiter comes from far away and grows; Saturn's rings are drawn round it; Mars shows through a sandstorm; Pluto is formed by a flock of birds; Venus flips over; Mercury's drops flow together; the Comet flies past and comes back (its trail is the point: wide, glowing, orange to pink to magenta to violet; the rock is small and half hidden in the light); a star shrinks, goes dark and bursts into the Supernova; clouds slide in from both sides (Cloudy Sky); the False Star flickers off and turns out to be a space station; the moon covers the sun; the Super Moon swells; the Micro Moon shrinks away. The same scene, calmer, stays on the table and moves on the card
- **A border of its own for every Anomaly:** Invasion No. 4 glitch, Aurora No. 5 waves, False Star No. 7 station panels with blinking lights, Eclipse No. 8 a black line with a corona, Super Moon No. 9 the moon's phases, Micro Moon No. 10 faint dots and tiny stars. All Planets share the rope, each in its colour
- **The picture always lies under the hands.** `#tsky` is a layer of its own (`isolation: isolate`), so nothing in it can climb over the cards. Played hands are solid unless the player lowers them
- **Planets turning or still:** both versions exist, switched in the eye window (`FEEL.orb2`). Still is Wyatt's own art, flat, from his cards (`design/feel/constellations-planet-maps-still.js`); everything around it keeps moving. Also for Blood Moon, Super Moon and Micro Moon. It stays a choice for the player (decided 29 December). Both sets together are about 340 KB, under 80 KB once zipped
- **Seeing better:** the eye button opens a small window: a slider for how solid played hands are, and four steps for the picture on the table (Normal, Low, Super low, None). Phones also have the fan size there. Hand names and points have a dark edge so they read on any sky
- **Click to skip:** a click anywhere jumps to the end of any reveal, and of the Ritual circle's show
- **The Ritual circle shows for everyone** after choosing. Once all have chosen, each player's new Rituals fly in with their name. Someone who joins late loses nothing by skipping it
- Rising: the moon climbs behind the figure and gold runs up its lines. The table keeps its colour, with gold stars and a low moon
- Ascended: darkness, a full moon with rays, the figure steps out, then its title, name and "Ascended". The table takes the Constellation's colour
- Planets and Anomalies: each has its own table and its own big reveal
- **Borders, on the table and on the cards.** Wyatt meant the table; he likes them on the cards too, so both keep them. From his sketches: No. 1 gold line with small teeth = Rising; No. 2 thick toothed wall = Ascended; No. 3 twisted rope = Planets; No. 4 broken, glitching line (Claude's idea) = Invasion (the other Anomalies have their own, below). Basic Constellations keep the plain line. After a reveal the border draws itself round the table from the top middle. From Ascended up a light runs along it; the rope turns; the broken line slips now and then
- **Titles** must read on any moon: light letters with a dark edge all round, and the picture goes dark behind them
- **Sound:** ominous, magical, foreboding. Choir, organ, bells and rising stingers, hardly any drums. It grows with the tier: Rising is a light, high choir; Ascended the full choir over an organ; Black Hole is led by the organ. **Basic Constellations keep the sounds they have**
- **No small moon on the anomaly cards** (Wyatt, 28 December). It was on his printed ones; here the picture has the card to itself
- **One big moment per reveal**, when the thing itself arrives: Rising when the moon is up and the figure turns gold, Ascended when the figure steps out, Black Hole at the light, Invasion when the saucer stops, Aurora Borealis when the lights take shape. After that nothing hits again: title, name, tier and description fade in slowly, one after another, with no sound and no shake (`fadeText`). It should feel menacing and mysterious, not forced
- Aurora Borealis has a border of its own (No. 5): two waving strands, green and purple, that keep moving
- From Ascended up the card itself moves: light runs round the border, and something on the card is alive (Scorpius drips venom, Black Hole turns, the Invasion saucer hovers, the Aurora ripples). **Every Ascended Constellation gets its own effect** (Wyatt, 28 December); the list is below. Off when effects are off
- Music and sounds of the rare reveals: `public/audio/constellations/*.mp3`, played by `cue()` in the prototype, timed so the big hits land with the names. Skipping fades them out
- The Invasion saucer (`ufo.png`) has no beam in it. The beam is always drawn separately, over the saucer, starting inside its lens
- All 25 Rising and 25 Ascended are done: `<id>-rising-card.png`, `<id>-ascended-card.png`, colours in the prototype's `RISEN` table (taken from the word "Rising" on Wyatt's own cards). All 12 Planets and 6 Anomalies, and Cloudy Sky, are done, looks and rules. Their still cards are painted from the living ones (`<key>-card.png`). The settings window is done too

## What moves under each Ascended one (`SKYFX`)
Ursa Major gentle falling snow and frost (he found the blizzard too much); Ursa Minor stars turning round Polaris; Orion arrows of light crossing like shooting stars; Canis Major blue fire and paw prints; Centaurus star-tipped spears that stick in the ground; Lyra plucked strings; Boötes a flock of little stars; Cassiopeia gold dust and a turning crown; Andromeda chains that strain and break; Pegasus feathers; Crux a cross of light; Hydrus a huge serpent passing; Monoceros rising stones with runes; Aries fire; Pisces two dim fish, no bright glow; Aquarius starry water that very slowly rises to the top of the table and sinks back, no waterfall; Capricornus the deep sea and something large; Sagittarius ordinary arrows raining from above; Scorpius venom; Virgo rings of light and petals; Libra great scales tipping; Leo the burning sun; Cancer the tide; Gemini dusk and dawn, mirrored; Taurus a dust storm with hoofbeats

## Fixed in the data
Four Constellations had lost a line between two stars: Ursa Minor (its handle did not reach the cup), Centaurus, Andromeda and Scorpius. The lines are back in `src/data/constellations.json` and on all their cards. Loose stars on Boötes, Capricornus and Crux are right: they are loose on Wyatt's own cards.
