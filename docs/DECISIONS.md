# Decisions

## Settled
| Date | Decision |
|---|---|
| 2026-12-26 | Both games playable on a computer or a phone, held sideways or upright. This replaces "sideways only" |
| 2026-12-26 | Cards are redesigned around the art, with text drawn by the game |
| 2026-12-26 | Built in phases: basic mechanics first, advanced mechanics in their own stages, then interface, shop, multiplayer and a separate campaign for each game |
| 2026-12-26 | Claude Code never needs a plan approved. Questions come at the very start or very end of a phase; only urgent ones interrupt |
| 2026-12-26 | Taroker Tarots use the three star levels in Section I of the May 2026 document. Stronger levels are unlocked, with a limit per deck |
| 2026-12-26 | A full house is worth +8 |
| 2026-12-26 | The shop uses only coins earned by playing. No real money |
| 2026-12-26 | Both games use tarot suits. Hearts = Pentagrams, Clubs = Cups, Spades = Swords, Diamonds = Wands |
| 2026-12-26 | Taroker colours: Pentagrams red, Cups blue, Swords black, Wands purple |
| 2026-12-26 | Warot colours: Swords and Pentagrams red, Cups and Wands black. Red wins ties |
| 2026-12-26 | Tarot pictures are never cropped. The card may be made taller if needed. A text band may cross the lower part if players can turn it off |
| 2026-12-26 | The same suit may have different colours in the two games |
| 2026-12-26 | The main menu sketch is fine for now. Graphics get updated later |
| 2026-12-26 | Star levels are left out until a later phase. Once added, the preview always shows all of them |
| 2026-12-26 | Other playing card designs and card backs are sold in the shop later |
| 2026-12-26 | Wyatt handles art licensing himself |
| 2026-12-26 | The whole game is gothic pixel art, tarot pictures included. Tarots show the full picture with the title at the bottom |
| 2026-12-26 | Tarot cards have pixelated corners, not smooth ones |
| 2026-12-26 | Fonts: Most Wave for titles and ranks, with pixel fonts Wyatt supplied (Alagard, Edit Undo, DotGothic16) for other text |
| 2026-12-26 | Playing cards are one colour each. Corners show the suit's own symbol under the number. The middle uses plain marks: diamonds for Swords, circles for Cups, stars for Pentagrams, crosses for Wands |
| 2026-12-26 | Taroker face cards show 11, 12 or 13 marks. Its Aces have the big symbol in a ring of 11 marks |
| 2026-12-26 | Warot face cards are side-on figures split by a slanted sash. Its Aces show only a broken crown |
| 2026-12-26 | Each game has its own playing card back, a pixel pattern and border with an empty middle |
| 2026-12-26 | Tarots have their own backs with the word Tarot on them |
| 2026-12-26 | The GitHub repo stays public |
| 2026-12-26 | Taroker's Jack, Queen and King have a bar with 11, 12 or 13 across the middle, and that many marks around it |
| 2026-12-26 | The menu names are Taroker and Warot, with the smaller subtitles Tarot Poker and Tarot War |
| 2026-12-26 | Card text stays in text files that the game draws, so wording can change without new art. Small slips in it may be fixed as long as no card does anything different |
| 2026-12-26 | Alagard's capital T stays as it is, even though it looks like a C |
| 2026-12-26 | Taroker: each player's deck is 52 cards plus 2 Jokers |
| 2026-12-26 | Taroker: 2 to 4 players, with bots filling seats |
| 2026-12-26 | Taroker: every tied player wins the round. If that puts more than one on 3 wins, each plays one more hand to decide the game |
| 2026-12-26 | Taroker: the order for effects is still right. Add to cards, multiply cards, add up the hand, multiply the hand, then add the bonus |
| 2026-12-26 | Taroker: only the ten listed hands exist, each with exactly its number of cards. No spare cards, no five of a kind, and straights do not wrap around |
| 2026-12-26 | Taroker: a pair of Jokers scores 10 each everywhere, also inside a full house. Three Queens and two Jokers score 36 + 20 + 8 = 64 |
| 2026-12-26 | Taroker: discards are face down. Other players see only how many cards were discarded |
| 2026-12-26 | Warot: each player draws 30 random cards from their own 52 plus 2 Jokers, and that is their deck for the game |
| 2026-12-26 | Warot: after placing 3 cards a player keeps the other 4 and does not draw back up. There is no hand limit |
| 2026-12-26 | Warot: a coin flip decides who starts the first round. After that the loser of the round picks who goes first |
| 2026-12-26 | Warot: a card that survives a fight turns face down again. Players may always look at their own face-down cards |
| 2026-12-26 | Warot: any lane can attack any lane |
| 2026-12-26 | Warot: discarded cards are gone for good unless an ability brings them back |
| 2026-12-26 | Warot: a player whose deck runs out mid-round finishes the round, and starts a round short if they have fewer than 7 cards. Losing a round with no cards left in the deck loses the game |
| 2026-12-26 | Warot: using a card in play that has an ability takes the whole turn. In the basic game only Jokers have one; more are coming, such as 2s |
| 2026-12-26 | Warot: a Joker is placed in a lane like any other card. Using it reveals all of the opponent's cards in play, but not their hand. Those cards turn face down again and the Joker is discarded |
| 2026-12-26 | Warot: in a fight a Joker loses to every other card. Two Jokers are an ordinary tie |
| 2026-12-26 | Warot: remembering seen cards is part of the game. Nothing on screen may show or hint at a card once it is face down again: no "Seen" labels, and no ranks in the log |
| 2026-12-26 | The table layouts will change. Each table is its own component and stylesheet, given ready-made data and actions, so swapping it never touches game code |
| 2026-12-26 | The tables follow `docs/TABLES.md` and `design/table-prototype.html`. The earlier layouts A, B and C are dropped |
| 2026-12-26 | Taroker: a Joker makes the highest scoring hand by default, but the player can choose another hand the same cards make. 2 2 Joker Joker is Two Pair (24), or Four of a Kind (18) if chosen |
| 2026-12-26 | Taroker: the score is never shown before a hand is played, only the name of the hand |
| 2026-12-26 | Taroker: Tarots are played as part of a hand and stay with it. A hand can have any number of them |
| 2026-12-26 | A picked card stays behind the card to its right, so that card's number is never hidden |
| 2026-12-26 | Portraits are large and square, because players and opponents will later pick a tarot character as their picture |
| 2026-12-26 | Warot: if both players lose their last card together, nobody wins the round and both discard their hands. A player with no deck left then loses the game; if neither has one, it is a draw. Otherwise a coin flip decides who goes first next |
| 2026-12-26 | Warot: using a Joker that is your last card in play loses you the round |
| 2026-12-26 | Warot: a player can have up to 3 Tarots active at once |
| 2026-12-26 | Taroker: 2 discard turns per round. Each can discard any number of cards and uses one turn however many that is |
| 2026-12-26 | Players arrange their own hand by dragging. There is no Sort button. The order is only how the hand is shown, so it is kept on the device and is not a game action |
| 2026-12-26 | The table's edge is plain: one line with notched corners and a thinner line inside it. This replaces the pixel rail |
| 2026-12-26 | Taroker: played hands keep one steady size, with an outline in the player's colour right against the cards |
| 2026-12-26 | The round and the Constellation's name are one quiet line of text in the table's top line |
| 2026-12-26 | Taroker: Rituals are only played at the start of a round, so they are never in the fan. A button opens the ones being held |
| 2026-12-27 | Sorting, suggesting the best hand and previewing a score are no longer planned |
| 2026-12-27 | Taroker: for Constellations, a Joker counts as the card it stands for: beside a Queen it is a Queen, in a Swords flush it is a Sword. Tarots that name a rank or suit skip it. Effects on every card, such as Strength, still reach it |
| 2026-12-27 | Taroker: The Fool's Joker is an extra one. It is gone when the round ends, so decks go back to 54 cards |
| 2026-12-27 | Taroker: the extra hand that decides a tied game reveals a new Constellation, and Tarots can be played in it |
| 2026-12-27 | Taroker: Canis Major's +4 goes to every kind of flush: Flush, Straight Flush and Royal Flush |

## Proposed, waiting for Wyatt
| Topic | Proposal |
|---|---|
| Structure | One project for both games, chosen from the main menu, with separate rules code |
| Old build | Start fresh and use the old Taroker only to look things up |
| Tarot back design | The word Tarot over each game's sword |
| Original paintings | Kept in the project, not used for now. They could become a card style in the shop |
| Taroker Tarot decks | Everyone has their own full deck of 22 for now. Customizing it, like a trading card game, comes with the shop |
| Constellation reveal | Stars appear in a dark sky, lines join them, and the figure glows into view |
| Table during a Constellation | The table keeps its own colour. The figure is a shadow in it with its outline in the Constellation's colour, and the stars and lines in the table's own blue. Every figure is shown whole. Only Orion, who is cut at the waist, dissolves into loose pixels at the bottom. Only the starry background glows |
| Tarot effects | Each of the 22 has its own short animation |
| Constellation texts | The December 2026 cards replace the April ones: `rules/source/taroker-constellation-cards-2026-12.md` |
| Tarot attacks | A red arrow from the rival's portrait, then the Tarot lands with a light hit |
| Who bots attack | Usually the leader, or a player their Tarot can do a lot of damage to |
| Fool | Poofs into a Joker in multicoloured smoke |
| Judgement | A deep, foreboding horn and music notes. The table tears open under each card, and hands like the ones in its art reach out of the holes, grab the cards and pull the points out |
| On and with | Tarots that help a hand go "on or with". Devil, Moon and Judgement are only put on a hand already on the table |
| Reveal by tier | Basic Constellations keep the simple reveal. Rising, Ascended, Planets and Anomalies get more powerful ones in phase 6 |
| The World | Its +5 is only for the cards of the player who owns that hand |
| Constellation figures | Wyatt's complete figures replace the cropped ones, on the cards, in the reveal and on the table |
| High Priestess | A circle of blue magic with her crescent moon. Three cards take shape out of the light |
| Empress | Flowers open on Queens. Thorned vines drag number cards down |
| Strength | The front of a lion's head, from Wyatt's art in the card's colours, in the middle of the hand. His eyes catch fire, then he roars |
| Temperance | One long wave of the pink and orange water from its art, curling into a whirlpool that the two cards take shape in |
| Devil | The hand goes up in green and yellow fire, as in its art |
| Moon | Rises far away across the table, and a wide shaft of moonlight reaches the hand |
| Endings | "Click to continue" under the text replaces the Next button in both games. Round won bobs up and down with twinkling stars around it. Victory keeps its confetti and wobble |
| Emperor | A crown drops on each King. Number cards only show what they lose |
| Rounds won | The winner keeps the Constellation, shown as a tiny card by their portrait |
| Warot opening cards | The table starts empty and both players choose their 3 cards. Clicking one puts it in the leftmost empty lane |
| Warot 2s | Turn into a random card from 3 to Ace, for the rest of the game. The opponent does not see what |
| Computer players' pace | In both games they pause to think before they act, so the player has time to follow and they feel human. Built in phase 3, described in `FEEL.md` |
| Warot Tarot text | The finished cards replace the 2025 document where they differ |

## Open
- Needed before star levels are added: Taroker question 7
- Needed before phase 5: Warot questions 10 and 11: do the finished Tarot cards win over the 2025 document, and how does a player normally draw from the discard pile
- Needed before phase 5: some Warot perks still name old suits. The King of Swords and King of Cups perks split Hearts and Diamonds from Spades and Clubs. Follow the new red and black groups, or the suit conversion?
- Needed before phase 6: full lists of the current Rituals and Burdens. They are on the card images in Wyatt's Drive
