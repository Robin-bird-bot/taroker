# Taroker: Burdens

Changed by Wyatt on 28 December 2026. These replace the Burden cards from April. Working version: `design/table-prototype.html`, Test, "Get a Burden". Readable code: `design/feel/taroker-burdens.js` and `taroker-themed-tarots.js`. It is a stand-in for the look and the numbers, not the engine.

## In general
- Themed Tarots give them. Everyone receives theirs together after the round, in one scene that shows every player who got any.
- After every round each Burden loses one stack, before new ones arrive. A Burden with no stacks left is gone. A new game clears them all.
- They stack. Each themed Tarot gives 1 to 4, printed on it and in `src/data/taroker-themed.json`. The odds below stop growing at 5, but more stacks still last longer.
- They act on cards. What happens to a card lasts until the end of the round, because decks are shuffled again, or until the Burden is cured.
- A card's value never goes below 0. Relic of Protection stops every loss. Stonewall does so for its ranks.
- Hovering a card or a portrait opens a window that says what is wrong with it.

| Burden (theme) | What it does | 1 stack | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Burned (Fiery) | Chance per card in hand each turn to catch fire. +2, but burnt and worth 0 if not played that turn | 18% | 30% | 42% | 54% | 65% |
| Blind (Celestial) | Chance per card to be blind until the end of the turn. It can be played unseen. At most 1 card with 1 or 2 stacks, 2 with more (Wyatt, 1 January 2027) | 8% | 12% | 16% | 20% | 24% |
| Sanguine (Corrupted) | One random suit, chosen the first time and kept. Every turn its cards take from cards of other suits beside them, for good. In each played hand they do it once, then they are docile. They give nothing, and gain nothing (Wyatt, 31 December 2026) | -1 | -2 | -3 | -4 | -5 |
| Infected (Plagued) | Chance per card in hand each turn to be infected. -1, and 1 more every turn, in the hand and on the table | 8% | 14% | 19% | 24% | 29% |
| Infected: spreading | Chance to reach each card beside it, every turn | 25% | 30% | 35% | 40% | 45% |
| Cursed (Hexed) | Chance per card in hand each turn to change into another card, -1 each time | 20% | 35% | 48% | 60% | 60% |

## Order at the start of a turn
Fiery cards that were left burn up, infection worsens and spreads, new infections, Sanguine, Cursed, new fires.
Blind is decided while cards are drawn at the end of the turn before, so a new card is never seen first. Blind cards already held go black at once and trade places with each other.

**Sanguine in played hands:** together with the one in the hand, at the start of that player's next turn, for every hand that has not had it yet. Hands of the last turn have it when the round is over, before anything is counted. Cards lie in the order of the hand on the table, highest first. Only cards that were Sanguine when they were played bite. Afterwards their tentacles are faint. If the Burden was cured in between, the hand is docile without a bite. A card between two of them loses twice. Relic of Protection and Stonewall stop it as always.

## Playing blind cards
The game shows "?" instead of the kind of hand. If the cards make no hand, the best hand among them counts and the rest are discarded. `viewFor` must not send the player their own blind cards.

## What the odds cost
Simulated, 12,000 rounds each, by a simple player: one stack of Burned, Infected or Blind costs very roughly 5 to 13% of a round's points, Cursed about 3%. Sanguine as it was until 31 December paid about 5% if the cards were arranged well. Since then it costs 5, 8, 11, 13 and 15% with one to five stacks when they are, and about twice that when they are left where they fall. **Measured again on 1 January 2027** with computer players on Hard, who plan their hands ahead (`docs/balance/taroker-2027-01.md`): one, three and five stacks cost, in points of a round that brings about 145: Cursed 20, 29 and 36, Blind 18, 36 and 45, Infected 11, 18 and 25, Sanguine 11, 18 and 25, Burned 11, 15 and 15. So Cursed is one of the two dearest, not the cheapest.

## Curing
- A cure also heals the cards of whoever is cured, in the hand, in their piles and in hands on the table (Wyatt, 28 December). Burnt cards count again, infection and everything Sanguine took is gone, blind cards can be seen, and a cursed card in the hand is what it was again. Fires in the hand go out. *Assumed:* in a hand on the table a cursed card keeps its new face and only gets its points back, so a cure never breaks up a hand, and a card that was played on fire keeps its +2.
- Sigils 39 to 43 remove the stacks of their Burden when they come into play, and block it while they stay.
- Relic of Purity (245, new) cures everything. Corrupted Temperance cures everything after the round.
- Sigil of Swiftmend (47): Burdens arrive the moment the Tarot is played, and all are gone after the round.
- Bounty of Healing (102) draws a Tarot each time any player's Burden ends, however it ends.

## Tarot decks
Each player has their own: two sets of the 22, plus up to 10 themed cards. The themes are picked at the start of the game with five banners, any number of them, and count only for that player's deck. If the chosen themes hold more than 10 cards, take an even number from each at random. With fewer, take them all (one theme: 8). Later the shop lets players choose how many and which.

## The 40 themed Tarots
Texts, stacks and how each is played: `src/data/taroker-themed.json`. Art: `public/art/themed/`, 100 x 165 pixel cards, `move-<theme>.png` (16 frames, laid over the card) and `move-glare.png` for Celestial. The moving layers, and the Corrupted, Infected and Hexed layers on playing cards and portraits, are made from Wyatt's own pieces. `wheel.png` and `vortex.png` turn behind the Hexed and Corrupted entrances. The lightning-shaped rune is left out on purpose: two next to each other look like a Nazi emblem.

Readings that the April texts left open, chosen in the prototype:
- Plagued World and Plagued Death: the hand you give up may be played again.
- Corrupted Hanged Man: up to 2 hands (3 until 1 January 2027). The second does not use up a play.
- Celestial Hermit: the whole thing uses one play. Every kind of hand can be played once, a High Card too (Wyatt, 29 December). "Done" ends it and your own hand returns.
- Fiery Lovers: the joined hand keeps both bonuses, all Tarots, and the name of the better hand.
- Celestial Empress: a straight flush doubles its bonus, not its cards.
- Hexed Fool: only rivals lose cards of that rank.
- Plagued Hermit lasts until the round ends. Plagued Chariot infects its owner at once.
- Corrupted Tower: up to four cards from the hand, making a real poker hand with one card already there. That card's points are not counted twice.

## Names and explanations (Wyatt, 28 December)
The Burden of Corrupted Tarots is called **Sanguine**, and that of Hexed Tarots **Cursed**. The others are Burned, Blind and Infected.

| Theme | What it is about |
|---|---|
| Fiery | Focused on scoring, heating up your cards to increase your scored points |
| Celestial | Grant premonition, letting you look into your deck and plan your hands ahead |
| Corrupted | Bend the rules, twisting your hands into things they should not be |
| Plagued | Offensive, rotting your rivals' hands and digging through discards |
| Hexed | Risky, creating the potential for big plays, or big failures |

- Sanguine: a suit becomes bloodthirsty, and drains the value of cards with other suits next to it.
- Infected: cards may become sick, losing 1 value every turn, and infecting their neighbors.
- Cursed: cards may randomly change into others, losing value when they do.

## Banners
`public/art/burdens/figure-<theme>.png`, 96 x 180, 32 frames, 3.6 seconds: a figure from the cards that slowly rises and falls. Fiery Devil (thin, sharp flames stand in front of him), Celestial High Priestess, Corrupted Hierophant, Plagued Hermit, Hexed Magician. At the foot of each: Fiery flames in chunkier pixels, Celestial a starry night sky at the hem of her robe, Corrupted crimson smoke with eyes that open in it, Plagued ooze with bubbles that pop, Hexed a small vortex in each corner. The Celestial Priestess exists only on the banner. She is not a card.
