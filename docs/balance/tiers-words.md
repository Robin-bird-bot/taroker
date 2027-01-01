# Tier lists, S to F, January 2027

Made from the balance tests of 1 January 2027: computer players on Hard, thousands of rounds and games, with and without each card. Temperance is measured with its new rule. `node tools/tiers.mjs` makes this page anew from the newest results.

**How to read it**
- **The list of each kind** compares a card only with its own kind. S is the best of that kind, F the worst. If a kind has too few cards, or they are too close together, some letters stay empty
- **The full list** has one scale for everything in that game, so there a whole kind can be high up or low down
- The number behind a name is what was measured. In Warot: how many points of a hundred your chance to win the game goes up. In Taroker: how many points you are ahead of the best rival at the end of the round, where a whole round brings about 145
- **Offense** means on the other side of the field in Warot, and on a rival's hand in Taroker. **Defense** means on your own. Only cards that matter both ways are in the list twice. Of the other Tarots that go on hands, these are only good as offense: The Moon, Judgement, The Devil, Plagued Hermit, Plagued Priestess and Plagued Fool. All the rest belong on your own hand, also Strength: taking the Tarots off a rival's hand with it gained nothing, because it makes that hand stronger at the same time
- **Neighbors can change places.** In Warot the numbers are off by 1 to 3 for Tarots, perks and packs, by about 3 for spoils and by less than 1 for the rest. In Taroker they are off by 3 to 10 for Rituals and themed Tarots, and by 1 to 4 for ordinary Tarots. One letter of difference may be luck, two hardly ever
- Computer players never forget and never get nervous. What people may find stronger or weaker is guessed in the two balance reports

# Warot

What getting one of them does for your chance to win the game. Tarots, perks and packs: for the rest of the game. Spells, plans, orbs and Battlefields: for using them once. Banners: for their three rounds. Spoils: for having it at the start of an auction. The bots hardly ever use Haggling and Stinginess, so those two may be better than it says here.

## Each kind by itself

{{warot kinds}}
## Everything on one scale

S from +12, A from +7, B from +4, C from +2, D from +0.5.

{{warot full}}

# Taroker

What one of them does in the round in which it is used. Two things had to be decided to get everything on one scale:
- **Themed Tarots** cost a Burden in the round after. Half of that cost is taken off here, because in the round that ends the game it costs nothing. Used in that last round they are all stronger than it says here: Corrupted Hanged Man is +43 there, Celestial Hermit +34, Celestial Fool +23, Hexed Fool +19, Fiery Chariot +18
- **Sigils** stay, so they count double. But they take a place on the altar for as long

Sigils against one Burden, Relic of Purity and Corrupted Temperance are better than they look here: nobody had a Burden in the test. Sigil of Rituals, Sigil of Tarots, Bounty of Defeat, Tome of Dimensions, Hexed Emperor and Relic of Fortune pay off in later rounds, which this test does not see.

## Each kind by itself

{{taroker kinds}}
### Burdens

S is the one that hurts most. What they cost in one round with 1, 3 and 5 stacks:

| | |
|---|---|
| **S** | Blind (−18, −36, −45) |
| **A** | Cursed (−20, −29, −36) |
| **B** | – |
| **C** | Infected (−11, −18, −25), Sanguine (−11, −18, −25) |
| **D** | Burned (−11, −15, −15) |

### Constellations

They are there for everybody, so none is good or bad for one player. This list says **how much they change a round**, in points, in turns and in how safe a lead is. S turns everything upside down, F feels like any other round. The number is how many points a round brings there; 145 is usual.

{{taroker skies}}

## Everything on one scale

S from +20, A from +11, B from +6.5, C from +3, D from 0. So F here means that it costs more than it brings, in most rounds. Without Burdens and Constellations, because nobody picks those for themselves.

{{taroker full}}
