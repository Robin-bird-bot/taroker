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
| 2026-12-26 | Players arrange their own hand by dragging. There is no Sort button. The order is only how the hand is shown, so it is kept on the device and is not a game action. Changed for Taroker in phase 6b: Burdens work on neighbouring cards, so there the order is part of the game |
| 2026-12-26 | The table's edge is plain: one line with notched corners and a thinner line inside it. This replaces the pixel rail |
| 2026-12-26 | Taroker: played hands keep one steady size, with an outline in the player's colour right against the cards |
| 2026-12-26 | The round and the Constellation's name are one quiet line of text in the table's top line |
| 2026-12-26 | Taroker: Rituals are only played at the start of a round, so they are never in the fan. A button opens the ones being held |
| 2026-12-27 | Sorting, suggesting the best hand and previewing a score are no longer planned |
| 2026-12-27 | Taroker: for Constellations, a Joker counts as the card it stands for: beside a Queen it is a Queen, in a Swords flush it is a Sword. Tarots that name a rank or suit skip it. Effects on every card, such as Strength, still reach it |
| 2026-12-27 | Taroker: The Fool's Joker is an extra one. It is gone when the round ends, so decks go back to 54 cards |
| 2026-12-27 | Taroker: the extra hand that decides a tied game reveals a new Constellation, and Tarots can be played in it |
| 2026-12-27 | Taroker: Canis Major's +4 goes to every kind of flush: Flush, Straight Flush and Royal Flush |
| 2026-12-27 | Warot: the Tarots and perks follow `rules/WAROT.md` and `src/data/warot-tarots.json`. They replace both the finished cards and the 2025 document where they differ |
| 2026-12-27 | Warot: players do not normally draw from the discard pile. Only a Tarot or perk that says so uses it |
| 2026-12-27 | Warot: perks that name Hearts and Diamonds mean the red suits, Swords and Pentagrams |
| 2026-12-27 | Warot: if nobody wins a round, both players lost it. Each picks 1 of 5 cards, and Temperance and Judgement work for both |
| 2026-12-27 | Warot: Scout never dies attacking. After a tie where the attacker picks "Both die", the other card dies and Scout stays, with 1 attack and 2 defense less |
| 2026-12-27 | Warot: Lash Out earns no mana for anyone |
| 2026-12-27 | Warot: the discarded card Justice attacks with is already dead. If it loses the fight nothing more happens: it stays on the discard, and no perk or Tarot counts it as killed |
| 2026-12-27 | Warot: Counter is an attack that earns no mana for anyone. Slippery can dodge it, Cautious saves an Ace from it, it sets off a Trap, and The Fool's luck applies |
| 2026-12-27 | Warot: during Organize every card attacks once. Relentless, Commander and The Chariot do nothing in it |
| 2026-12-27 | Warot: when a Lamb dies in place of the card that was attacked, the attacker did not kill a card. Relentless ends, Sanguine does not grow and The Chariot does not ask |
| 2026-12-27 | Warot: a button asks for a draw. When both players have it on, the round ends and nobody wins it. It turns off again at the start of every round |
| 2026-12-27 | Warot: once both decks and both hands are empty, 10 turns in a row without a card dying end the round, and nobody wins it |
| 2026-12-27 | Taroker: the extra hand that settles a tied game has a Ritual phase like any round. The tied players draw Rituals and may play up to 3 |
| 2026-12-27 | Taroker: a Bounty pays for a face-down hand (Relic of Shadows) right away, even though that is a hint about it |
| 2026-12-27 | Taroker: with Relic of Undeath, every card you draw back up can come from the discard pile, one at a time, until you take one from the draw pile. Cards thrown away that same turn do not count |
| 2026-12-27 | Taroker: Potion of the Phoenix and Tome of Escape count cards from discard turns and cards thrown out for a card power. Not what Foresight, Royalstart, Choice or a Tarot makes you discard |
| 2026-12-28 | Taroker: a cure also cures the cards the Burden has changed, not only the Burden |
| 2026-12-28 | Taroker: Celestial Judgement with two cards for the same place adds the first and discards the other |
| 2026-12-28 | Taroker: Corrupted may be the strongest theme for now. If it turns out badly balanced, it changes |
| 2026-12-28 | Taroker: Wheel of Fortune only skips your turn. It costs no hand and no discard turn |
| 2026-12-28 | Taroker: The Sun also discards your own cards of the rank you pick |
| 2026-12-28 | Taroker: whoever wins a tiebreak keeps its Constellation |
| 2026-12-28 | Taroker: with an empty hand on your turn you lose a discard turn, or a hand if none are left |
| 2026-12-28 | Warot: after a draw both agreed on, both keep the cards in their hand |
| 2026-12-29 | Celestial Moon: the cards it shows gain +3, and any of them may be discarded for free |
| 2026-12-29 | Plagued World also draws 3 cards. It should get better with decks that players put together themselves |
| 2026-12-29 | Fiery Chariot: two hands this turn, the second one free, with 3 cards drawn in between. So it differs from Chariot II |
| 2026-12-29 | Hexed Magician: discard your whole hand, then draw until you have guessed the suit right twice. Fiery Sun: the rank burns in every hand and on the table, +2 for each |
| 2026-12-29 | Celestial Hermit: every kind of hand once, High Card included. Celestial Fool and Corrupted Hanged Man stay as they are |
| 2026-12-29 | Warot: after an agreed draw with an empty deck you play on as long as you have cards in your hand |
| 2026-12-29 | Taroker: a setup screen before every game with six windows: Players, Game Rules, Tarots, Rituals, Constellations, Ready. Full rules in docs/rules/SETUP.md |
| 2026-12-29 | Taroker: Constellation rarity models are called Set, Increasing, Ascending and Mixed, with four levels: Calm, Normal, Wild, Chaos |
| 2026-12-29 | Names of computer players: Their Tarot without "The". Taroker: random to start, the player can change name, character and colour. Warot: a new random character and colour every game |
| 2026-12-29 | First screen: Split by a slanted line, no buttons: clicking a side opens that game's main menu. "Click to start" the first time, because sound needs a click |
| 2026-12-29 | Main menus: Singleplayer and Multiplayer as two Tarot cards, your own character behind a table, and Gallery, Shop, Settings. `MENUS.md` |
| 2026-12-29 | Titles: Two flat colours inside a bright outline, chosen from twelve versions |
| 2026-12-29 | Menu backgrounds: Taroker: stars and constellations. Warot: red space, embers and arrows raining down behind the characters. No flames, no mist |
| 2026-12-29 | Warot's table background: The red space with embers. The table itself stays |
| 2026-12-29 | Gallery: Every card from the start, nothing hidden |
| 2026-12-29 | Shop: A closed stall until its own phase |
| 2026-12-29 | Endings: The winner's portrait rises from the glare in Taroker. At the end of a game in both: winner in colour, everyone else grey, the winner's little picture rains down |
| 2026-12-29 | Music: Made for the game. A piece for the first screen, each menu and each table; Taroker's grows with the Constellation. `MUSIC.md` |
| 2026-12-29 | Portraits' edge: A thin edge in the colour of their name, along the shape at the table, as a frame on square ones |
| 2026-12-29 | Warot, head to head: Before a game and between rounds: both characters across from each other, rounds won, cards left ticking up to 30 or down. The score is only for show. In multiplayer both must be ready to go on |
| 2026-12-29 | Jokers, both games: A watching eye with a star in it instead of a skull |
| 2026-12-29 | Warot, card backs: The stone back with a sword in the colour of whoever owns the card |
| 2026-12-29 | Tarot backs, both games: Only the word Tarot, no sword or other picture |
| 2026-12-29 | The rows from "Names of computer players" down come with phase 10b. They win over older rows about the same thing |
| 2026-12-30 | Warot, between rounds: picking a card and attaching perks is one screen and one wait. Slots are large and under their Tarot. A perk that fits an empty slot has an exclamation mark |
| 2026-12-30 | Warot for three or four players is a tournament: rounds for two, everybody meets everybody in turn, and the board comes before every round. A table with three or more seats is called "Warot Tournament" |
| 2026-12-30 | Warot tournament, odd number of players: Nobody rests. The odd one plays the Reaper, a black Death with as many cards, Tarots and perks as they have |
| 2026-12-30 | Warot tournament, board: Wins, losses, cards left, Tarots with their perks |
| 2026-12-30 | Watching: Tables that are being played can be watched, in both games. In a tournament you can watch the other round while you wait. Only what both players can see is shown |
| 2026-12-30 | Updates: Merged, pushed and put online without waiting, once all tests pass |
| 2026-12-30 | Warot, choosing perks: You see how many cards of each rank are left in your deck, never their order |
| 2026-12-30 | Warot, singleplayer: A table for you and one to four bots. From two bots on it is a tournament |
| 2026-12-30 | Portraits: Five colours to choose, 18 schemes, a palette of 180 made from the colours of the cards |

## Proposed, waiting for Wyatt
| Topic | Proposal |
|---|---|
| Structure | One project for both games, chosen from the main menu, with separate rules code |
| Old build | Start fresh and use the old Taroker only to look things up |
| Tarot back design | Settled on 29 December: only the word Tarot, no sword or other picture |
| Original paintings | Kept in the project, not used for now. They could become a card style in the shop |
| Taroker Tarot decks | Everyone has their own: two sets of the 22, plus up to 10 themed Tarots from the themes they switched on. Customizing it further comes with the shop |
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
| Warot: getting Tarots and perks | Each player picks 1 of 3 Tarots at the start. After every round the winner picks 1 of 3 cards and the loser 1 of 5. They are a mix of perks, items (from phase 7) and Tarots, with Tarots the rarest |
| Warot: removing them | Perks and Tarots are never swapped out or moved. Deleting one makes room. Deleting a Tarot deletes the perks on it too |
| Warot: King perks | Where the old text says Hearts and Diamonds, use the red suits, Swords and Pentagrams |
| Warot: items and money | Cards that need them wait for phase 7 |
| Warot: perk look | Perk cards are dark spell cards: suit icon at the top, then a glowing circle with the rank in the suit's colour, the name and the text. No picture, because the rank is what players look for. The circle is in the suit's colour (Swords black and silver, Pentagrams red, Cups blue, Wands purple). Slots on a Tarot have a dark centre in the suit's colour. A card changed by a perk has a wavy film and a moving shine in that colour over its face, staying inside the card. One perk per card; if there are ever two, the film is split. Face down, only its owner sees it. Each Tarot gets its own animation |
| Warot: Tarots, perks and mana | See `rules/WAROT.md`. The auction in phase 7 replaces the picks; the wheel is not used. Spells come later and stay basic; mana is mainly for perks and Tarots |
| Warot: World and Tower | The World adds one lane and reveals nothing. The Tower gives one random lane on your side +2 attack each round, and both players see which. Being tried out; the +2 may change |
| Warot: Sun | A Glowing card turns yellow and has a moving border of fire, instead of an icon |
| Warot: two perks on one number | The player chooses which perk keeps each number. The other only loses that number, and is destroyed if it has none left |
| Warot: the log | Detailed by default, with "Fights" and "Simple" buttons. Cards are shown as only their number and suit. The other side's cards that lived are hidden again, because memory is part of the game |
| Warot: placing cards | Double tap puts a card in the leftmost free lane. In the opening one tap does, and the next lane is outlined |
| Warot: all perks | 10 for each suit on 4 to 10 (Thaw and Shrug Off wait for spells) and one for each suit on Ace, 2, 3, Jack, Queen and King. Exact text in `src/data/warot-perks.json` |
| Warot: perk animations | Only the perks that do something big have their own. The rest flash in their suit's colour with their name |
| Emperor | A crown drops on each King. Number cards only show what they lose |
| Rounds won | Three small stars beside the score. One fills in for each round won. Pointing at them, or tapping, shows the Constellations they were won under |
| Warot opening cards | The table starts empty and both players choose their 3 cards. Clicking one puts it in the leftmost empty lane |
| Warot 2s | Turn into a random card from 3 to Ace, for the rest of the game. The opponent does not see what |
| Computer players' pace | In both games they pause to think before they act, so the player has time to follow and they feel human. Built in phase 3, described in `FEEL.md` |
| Warot Tarot text | The finished cards replace the 2025 document where they differ |
| Taroker: phase 6 split | 6a Rituals, 6b Burdens and themed Tarots, 6c advanced Constellations, 6d star levels |
| Taroker: Ritual decks | Each player has their own full deck of the 80. Changing it comes with the shop |
| Taroker: Sigils and the limit | Three Sigils in play means no room for more Rituals. A Sigil can be thrown away for free at any time in the Ritual phase |
| Taroker: Relic of Stars | The new Constellation is for everyone |
| Taroker: Tome of Martyrs | Kings of Pentagrams and Wands give another play, Kings of Swords and Cups another discard |
| Taroker: newer cards | The Potions, Sigils and Tomes in `rules/source/taroker-square-cards-2026-12.md` replace the April ones, under the April names. Final list: `rules/RITUALS.md`. Chains is therefore +3 for hands of 3 or fewer cards |
| Taroker: Rituals to choose from | A player who did not win the round draws up to 5 Rituals, a winner up to 3. A winner who already holds more than 3 keeps them and draws none. Three can still be played |
| Taroker: throwing Rituals away | At the start of the Ritual phase, for free. They are only replaced at the next round |
| Taroker: changed hands | Changing a card in a played hand never breaks it: it keeps its type and bonus, and only the card's value changes |
| Taroker: Potion names | Spade Ale and Club Soda keep their names. Rules text uses the tarot suits |
| Taroker: playing Rituals | A stone altar with three places rises at the start of the round, and a candle lights for each one filled. Afterwards your Rituals sit at the bottom left and flare when they do something |
| Taroker: Ritual entrances | Potions are drunk, Tomes fall open and show their rank, Relics crash down, Bounties are pressed into hot wax, Sigils burn into the stone |
| Taroker: Ritual art | Pixel versions of Wyatt's own card pictures, in `public/art/rituals/` |
| Taroker: how a Ritual is shown | **While choosing** (altar, lists): only the item, no card behind it, with a slowly turning glow in its colour. **On the altar:** only the item. **In play** (under a player, or at your bottom left): a plain square card with the item filling it. Its colour is its kind: Potion purple, Tome brown, Relic gold, Bounty red, Sigil black, Specialty grey |
| Taroker: Sigils | A plain dark stone with the glowing symbol cut into it, and an animated pixel smoke rising from the symbol (`smoke-*.png`, 24 frames of 72 x 100) |
| Taroker: star patterns | Stretched and turned to run through the whole figure, on the table, in the reveal and on the cards. Coordinates in `src/data/constellations.json` |
| Taroker: Burdens | Start with five: Celestial, Corrupted, Hexed, Fiery and Plagued. The rest are left out for now |
| Taroker: ritual circle | Small stars twinkle behind it, the same as around the table |
| Warot: Subterfuge | The other player is told nothing and sees nothing |
| Taroker: new Burdens | They change cards and stack. Each loses one stack a round. Themed Tarots give 1 to 4. `rules/BURDENS.md` |
| Taroker: themes | Five banners at the start of the game. Any number can be switched on, for your own deck only. At most 10 themed cards among two sets of the 22 |
| Taroker: Corrupted Priestess | The exception to "changed hands keep their type" |
| Taroker: Corrupted Tower | Cards stack on one card of the hand. The preview shows the second hand laid out |
| Taroker: themed Tarot art | Pixel versions of the April cards, animated. Wyatt sends base cards without the moving parts |
| Taroker: themed Tarot entrances | One per theme |
| Both games: hand layout | A round button beside the raised hand switches between the fan and straight rows. Straight: no card covers another. One row while cards stay a good size, then two or three. Remembered between games. See `rowsOf` and `cell` in the prototype |
| Taroker: theme explanations | Pointing at a banner says what the theme is about and what its Burden does. On a phone, tapping it does. Wyatt's texts are in `rules/BURDENS.md` |
| Taroker: Rituals in play | 1 in the first round of a game, 2 in the second, 3 from the third on, so it starts simple and grows |
| Taroker: new Rituals | Kind icons flick past until each is tapped, then it is revealed and its text types itself in the item's colour. Ones already held are just there |
| Taroker: items at work | A small window shows which item is waiting and what to choose. Wyatt asked for this one on purpose; the rule against instruction text still holds elsewhere |
| Taroker: relics | Final, chosen by Wyatt one by one. Undeath, Fortune, Shadows, Foresight, Choice and the Relic Shovel come from his own pictures as 72 x 72 pixel art (Fortune is his coin pouch, 54 x 54). Chance, Time, Expansion, Purity, Swiftness, Stars, Linen Wraps, Relic Map, Restriction and Protection are in the pouch's style: about 46 pixels across, one ramp of six or seven colours for each material, clean bands of light from the upper left, a dark tinted outline, details placed as single pixels. Fortune's light pours from its mouth. Undeath has only a wisp of fire. Expansion is a brown pack with light only in the lines between flap, body and pocket. Protection's cracks glow a quiet red. Time's hands glow white on a dimmed face. Shadows is a hood with one purple eye and smoke. Choice is a moon-blue eye. On the Relic Map only the dotted trail and the red X are magic ink |
| Taroker: choosing Rituals | Everyone chooses at the same time and in secret. After Begin you go to the ritual circle. While anyone is still choosing, you wait at the ritual circle: the players sit round it, white dots over whoever is still choosing, and each new choice comes up out of the portal, shows its name and flies to its owner. Nothing takes effect until all have chosen, then player by player in turn order from the dealer |
| Taroker: Tome of Morphing | You choose the Potion to copy after everyone has chosen. If nobody has one, the Tome goes back to your hand. Agreed by Wyatt, 28 December |
| Taroker: Ritual screen | Items waiting to be chosen float up and down and sway a little, each at its own pace. The shuffling kind icons are white |
| Taroker: bounties | Wax seals, 60 x 60, each in its own dark, oily wax with a sheen of another colour. When one enters play, wax drips and pools and a brass stamp presses it. No posters |
| Phone controls | Hold and slide to browse, let go to keep a card in focus, tap or drag it up to take it out. Details in `TABLES.md`. A Confirm button before a card goes from the hand into play |
| Banners | The figures from the card art are final. The emblem banners and the redrawn figures are kept in `design/sprites/`, the redrawn ones as a start for profile pictures |
| Taroker: someone else wins | Not "Round lost" or "Defeat" but "Ash won the round" (or the game), with the glare and the words in the winner's colour. Every ending shows the winning score and the three stars: light gathers, the new one fills and glows, and a copy flies to the stars beside the winner's name |
| Taroker: rare Constellations | Agreed one by one, 28 and 29 December: `rules/CONSTELLATIONS.md`. Every Ascended one moves in its own way, every Anomaly has its own border, Planets share the rope |
| Taroker: Cloudy Sky | A basic Constellation and the most common one, not an Anomaly |
| Taroker: planets | Turning or still, the player chooses. Still is Wyatt's own flat art |
| Taroker: Burdens setting | Off, Rare, Normal, Common sets how many themed Tarots each deck holds (0, 5, 10, 20). Off also removes the 8 Rituals about Burdens |
| Taroker: Tarot deck setting | 10 points, 1 for each card added or taken away, at most 4 of a card. The same deck for everyone |
| Taroker: after a lost round | Its own setting, 5 Rituals to pick from instead of 3 |
| Taroker: turn timer | Off, or 15 to 120 seconds |
| Taroker: ritual circle | Shows for everyone after choosing, then shows what each player picked. A click skips it. Replaces "if everyone is already done, the round starts at once" |
| Taroker: played hands | Solid. A slider under the eye button makes them see-through |
| Taroker: hand guide | An interactive ladder of the ten hands instead of a table |
| Later: computer difficulty and behavior | Decided when that phase comes. The setup screen keeps a place for them |
| Playing together | Private rooms with a four-letter code, a link and a QR code. Only the host changes settings. Computer players fill seats and take over after 30 seconds without a connection. No accounts, no strangers. `rules/MULTIPLAYER.md` |
| Online service | Cloudflare, free plan. The server holds the cards. Wyatt makes the account himself. `ONLINE.md` |
| Portraits | Two pictures for each of the 22 characters: a square one, and a "table portrait" sitting at the table and looking down at it. Both in the player's colour; at the table a player can choose the colours of the card instead. Wyatt chose the colours. `TABLES.md` |
| The Tower's portrait | The tower itself, with a white eye in its black window and two loose hands |
| Playing a hand | The character leans in and a small pixel picture rises, a different one for each of the 22 |
| Icon in the browser tab | The Magician |
| Same character twice | Allowed. Colours are never shared |
| Order of phases | Multiplayer before the full visual design, 29 December |

### Warot: picked while building phase 5
Small gaps in the rules, filled with the simplest option. Each is easy to change.

**Tarots**
- Every number stops at 0. When it does, the log says so on its own line
- The Lovers count before Strength, the Hermit, the Sun and the perks. The Hermit goes up to +5 while you have 1 card in play
- The Star draws 2 cards while you have exactly 1 card in play
- The Chariot asks only after an attack you won, with 2 or more of your cards in play and the round still going
- Death and the Devil: the card you give up was not killed, so it earns nothing. Death's victims do count for the Hanged Man
- Death, the Devil and Justice can be cancelled until you have chosen. The mana is paid when you choose
- Justice's attack earns 1 red mana like any attack. Its card gets your Tarots and the perk of its number
- The Moon and the Sun never pick a Joker, or the same card. A Hidden card stays hidden in the discard until the next round is dealt
- Temperance is not optional. Judgement is skipped when the other deck has 1 card left
- Both players can have the same Tarot. With a 4th, you must delete one before going on

**Perks**
- Shields do not add up: the higher one counts. The Shield perk works when the card is put in play, also by a Necromancer
- Curse also hits a defender that killed the card, but not after Lash Out, Death, a Mine or Justice
- Infinite is lost for good when the number it had would be 0
- Rallying Cry is +4 once, on your next turn only, however many of them died
- Overcharge starts at +3 and switches at the start of each of your turns. Warm Up counts the turns after the first
- Lash Out at exactly 10 defense: the card survives
- When the other side arms a Mine you see their mana drop by 2, but not which card it is

**Mana and picks**
- Coloured mana is spent before white. White mana that does not fit turns one of your coloured ones white
- What Ash picks, and the perks not yet on a Tarot, can be seen by both
- Between rounds, each at their own pace: Temperance, Judgement, taking a card and placing perks, and the loser says who goes first right after they are ready. Then the cards are dealt
- When both lost, one takes a card back with Temperance before the other looks at that deck with Judgement
- If Judgement discards one of your cards while you are still choosing, your screen stays and says so

### Warot: picked while building phase 5b
Small gaps in the rules, filled with the simplest option. Each is easy to change.

**Fights and choices**
- The Chariot asks once, at the end of the turn. A Counter of yours that kills counts too
- A tie against a Cautious Ace that cannot be killed leaves both cards. A Counter that ties asks "Both stay" or "Both die" as usual
- A Lamb needs another card of yours in play to save. Lambs do not save lambs
- Bodyguard does not ask when there is only one other card. It gets the shield at once
- Ranged's -2 attack only counts when it shoots, not when the card is put in play
- Curse and Poisoner also reach a Ranged card, back in the hand

**How long things last**
- Something that lasts a number of turns ends at the end of its owner's turn
- A copy turns back into the real card whenever it leaves the table. A Taunt, a bomb or a lamb on it stays when it only turns back
- Shapeshifter cannot copy a Joker. Shapeshifter and Devouring can be cancelled for free until a card is picked
- Mighty can be used more than once in a turn, as long as there is mana

**Draws**
- After an agreed draw you draw up to 7, and nothing if you kept 7 or more. Your cards in play are lost. With an empty deck you go on as long as you still have cards in your hand
- The answer "Also add an ask for draw button" was read as the button and the 10-turn rule together. The 10-turn rule can be taken out again in one place
- From 5 quiet turns on, the message in the middle counts down to the draw
- Ash asks for a draw when far behind with cards left in the deck, or when no card has died or been put down for 24 turns

**What the other player learns**
- Demoralizing, Bodyguard and Commander are named to the other player. A Lamb is only "used a perk"
- The log leaves out what would give away a card that lived and turned face down again: bonuses that only count against that card, a tie, and a Scout getting away
- Ash answers what a perk asks at once, so that the time it takes gives nothing away
- Saved Warot games from before phase 5b are dropped, because a saved game has a new shape

### Taroker: picked while building phase 6a
Small gaps in the rules, filled with the simplest option. Each is easy to change.

**The altar**
- Everything still in play from earlier rounds takes one of the three places and can be thrown away: Sigils, and a Relic in Linen Wraps. The Wraps themselves take no place. They are used up after the one extra round
- A Relic found with Relic Shovel or Relic Map can be wrapped too. The Ritual deck is shuffled after Relic Map
- Relic of Chance puts into play what can be played by itself and still fits. The rest goes to your hand of Rituals. A Shovel or Map it finds asks what to look for
- Tome of Rituals must pick one, and it starts at once. It never offers Specialties, Relic of Chance, Eternatome, Permapotion, itself, or Morphing when there is no Potion to copy
- With Eternatome, the Tomes of Traitors, Stonewall, Morphing and Portals keep their first pick. Secrets, Nightmares, Transport and Attraction choose again each round. Tome of Rituals cannot be attached

**Cards and drawing**
- Scouting or Nobility changes a card, not both. Shifting comes after that. They only touch cards drawn from the top of the deck
- Shapeshift works whenever cards come into your hand. Monsters goes first, then Shapeshift
- Dew gives 3 cards on your first turn, and 3 on the first turn that starts with one play left. When that is the same turn, 3 in total
- Royalstart works once, on the hand you hold when it is played. Jokerstart moves a Joker that is in the draw pile to the top. Expense shuffles the draw pile
- Undeath only counts for drawing back up. Choice needs an extra card to draw
- A Tarot deck that runs out is shuffled again from the used ones, also for Bounties
- A rank or suit that is already gone for good cannot be picked again for Antirank or Antisuit

**Scoring**
- A Ritual counts for all your hands of the round, also those played before it came. Two of the same Potion add up
- Potions and Bounties look at what is printed on a card now. Jokers only count for Potion of Funk and Bounty of Jokers
- Protection and Stonewall stop what takes points from a card, not what takes them from a whole hand. Stonewall does not cover Jokers
- War turns around only what your Tarots add, also for Tarots already lying on a hand
- Shapeshift's Jokers ignore a Constellation that replaces a card's value, but do get what one adds
- Only a discard turn breaks Potion of Fire. Potion of Reflection counts every repeat

**Turns, powers and Bounties**
- Swiftness: 3 plays become 4 hands in 2 turns, 4 become 6. With one play left nothing changes. The second hand can be let go with Done. No discarding between the two. Tome of Martyrs gives 2 plays with it
- Bounty of Kings pays once for a turn in which any player used 2 or more Kings. Bounty of Tarots pays at the second Tarot of a turn. Bounty of Commons only looks at discard turns. Bounty of Defeat pays everyone who is tied for lowest
- Sacrifice removes a Tarot that lies on a hand: with a King one of a rival, with a Joker one of your own
- Transport never takes the place of an Ace, a Joker or a card of the same rank. Attraction needs one of your hands with that rank, and never works on a face-down hand
- Thieves needs a card of the same rank, and in a flush also the same suit
- Relic of Stars shows 3 Constellations. The two you leave go to the bottom of the deck

**On the table**
- Rivals' Rituals come in together, stay long enough to read, and then go to their places. Rivals lay out their altar without pausing
- A Ritual that cannot be played is dimmed. A click says why
- With more Rituals than fit an upright phone, the last one shows only half, so it is clear that the list scrolls
- Saved Taroker games from before phase 6a are dropped, because a saved game has a new shape

### Taroker and Warot: picked while building phase 6b

**Warot and phones**
- Subterfuge: a neighbour whose numbers depend on the swapped card really changes with it
- On a phone every card from your hand waits for Confirm, also when only its perk is used. The powers on Rituals in Taroker need no Confirm
- Upright, the Menu and Rituals buttons are hidden while your hand is raised

**Endings**
- A tiebreak gives no star of its own, but its Constellation is shown beside the winner's others. A tie says "Shared with ..."
- The Constellation no longer flies to the winner of a round. Its star does. Warot's endings are as they were

**Choosing Rituals together**
- Your own Rituals come into play right after your Begin. You see the others' only when everyone is ready
- Computer players take about 4 to 14 seconds. Which Rituals still lie face down is part of the saved game
- Relic of Chance follows the places that are open. An Eternatome that holds Tome of Morphing without a Potion comes back to your hand with it
- The window about whatever is at work also shows for the powers on Rituals, and shows the full text of a Tarot. An ordinary Tarot you aim yourself only has its arrow

**Themes**
- Computer players take 0 to 3 random themes. Nobody sees what the others took
- Your last choice is kept on the device and is lit the next time, also for a rematch
- When your deck cannot be split evenly over your themes, chance decides which get one more
- Saved Taroker games from before phase 6b are dropped

**Burdens**
- The order of your cards is part of the game now, because infection and Sanguine work on the cards next to each other. Before, it was only how your hand was shown (2026-12-26). Tarots still lie wherever you put them
- Burdens count after the Constellation and before Potions and Tarots. A burned-out card stays at 0
- Jokers can be cursed and infected. Nothing turns into a Joker
- What happened to a card goes along when it moves to another player, except blindness. A card you keep for the next round loses it, and a cursed one is itself again
- Each sick neighbour has its own chance to infect a card. Infected cards of a player without the Burden go on as with one stack
- Cards you draw in the middle of a turn, through a Tarot or a Ritual, do not go blind. After your last turn nothing goes blind any more
- Playing cards you cannot see: with any of them picked, the box that names your hand shows "?". Cards that turn out not to belong to the hand go to your discard pile, and do not count as discarded for Rituals
- Burdens strike before Rituals that work at the start of a turn
- Stacks fade and new Burdens arrive when you go on to the next round, also before a tiebreak
- Everyone can see each other's Burdens and stacks, and what is on its way
- A tap on a portrait opens the window about its Burdens, not only holding it
- With Relic of Protection, the window of a card says that a Ritual keeps it from losing points

**Themed Tarots**
- Fiery Chariot is played before your first hand of the turn. The 3 cards come right after that hand, and Done skips the second one. With a Ritual that gives two hands each turn, it only makes the second one free
- Fiery Wheel: the neighbour discards as many at random, out of the cards they had. Fiery Lovers: the joined hand has the name of the stronger of the two
- Fiery Sun also burns the rank in the hand it lies on, which keeps its type. It cannot reach a hand that lies face down. Fiery Wheel and other Tarots that make somebody discard never touch cards that are already played
- Celestial Moon: the 3 points stay with a card until the round is over, wherever it goes. Shown twice, it gains 6. Discarding them is no discard turn
- Celestial Hermit: a kind of hand you have played before that turn may be played again, but only once during it
- Hexed Magician: the first right guess may be followed by any number of wrong ones. An empty deck ends it
- Celestial Hermit and Corrupted Hanged Man can only be played before your first hand of the turn, and not together. The Hermit uses up its hand at once
- Celestial Star: new cards you do not keep are discarded. Celestial Judgement: you choose which fitting cards are added, and the game puts each where it adds most
- Celestial Fool: a real Joker in your hand stays open. To swap a face-down one back you need the rank it stands for, and the suit if it stands for one
- Corrupted Priestess: +10 only when the new cards make another type of hand. When they make none, the hand keeps its old type
- Corrupted Tower: the game picks the card you build through, the one that adds most. While you pick, the window says what the cards would make. No cards is an answer too
- Corrupted Temperance counts your Burdens as they are, also those you get later in the round. It cures them only if it still lies on your hand, and Burdens you got this round still arrive
- Plagued Hermit offers the last card discarded before your turn, or one from your deck, each time you fill your hand
- Plagued World and Plagued Death can be used on the hand you are just playing. Its cards go to your discard pile and you get the play back
- Plagued Devil takes the newest cards of your discard pile. Plagued Chariot infects the owner of the hand, at once
- Plagued Death and Hexed Fool never touch hands that lie face down
- Plagued Fool can take the place of a Joker, but then only the rank that Joker stood for gets rid of it
- Hexed Moon stops working if the card you picked leaves the hand. Hexed Star also counts your own other hands, after Hexed Hierophant has swapped
- Hexed Hanged Man can be put on a rival's hand, so you bet their card. A Joker counts as a right guess
- When one card of a hand has to be picked, the hand is shown large in the middle, on every screen

**The 8 Rituals about Burdens**
- A cure turns a cursed card in your hand back. In a hand on the table it keeps its face and only gets its points back, so that no hand breaks up. A card played on fire keeps its +2, and what Sanguine gave stays. Without the Burden itself, a Sigil heals nothing
- With Sigil of Sickness, Plagued Chariot cannot infect you, and you keep the Tarot all the same
- Bounty of Healing also pays for Burdens that are cured at the start of the round, by whichever player. A Burden that a Sigil blocks never came, so it pays nothing
- Relic of Purity stays in your hand when Relic of Chance finds it while you have no Burdens. Tome of Rituals does not offer it then
- With Sigil of Swiftmend the Burden lands before the hand scores. Its player is cured after the round, also of Burdens from earlier rounds

**Computer players**
- They give every Burden a price in points, measured by letting them play thousands of rounds with and without it. A themed Tarot is played when it brings more than that. With the Sigil against that Burden it costs nothing, and near the end of a game it costs less
- They choose none to three themes at random, and a bot does not know what themes you have
- They sort their cards after every move: Sanguine cards side by side, infected ones at one end with the least valuable card beside them. Sorted like that, Sanguine helps them more than it hurts
- They play cards they cannot see along with a hand that has room for them. Those can only make it better
- Celestial Judgement with two cards for the same place, such as two 10s after a straight up to 9: the first one is added and the other is discarded

### Phase 6c: small things chosen while building
**Setting up a game**
- When several players reach the victories to win in the very last round, they still play one more hand. Only players who are level without enough victories share the game
- With so many places locked that a Sigil takes the last one, no other Ritual can be played until it is thrown away
- Switching off every single Ritual is the same as Rituals off: there is no altar
- Rituals to pick from can be more than are left in the game. Then you get what there is

**Turn timer**
- During a question the time runs as well, also against computer players. When it is up, the first allowed answer is given: as few cards as may be picked, from the left
- It keeps running while a panel such as the log or the menu is open, or the window is hidden. Panels close when the time is up
- A question on your turn is part of that turn and gets no time of its own. A question at another moment does
- When a second hand in one turn is free, it is only an offer, so time running out means Done. A second hand that a Ritual makes you play is played, like any other
- Choosing your themes has no timer

**Constellations, in general**
- What a Constellation allows or forbids counts for new hands only. Hands already on the table are never made illegal
- Nobody can get stuck: with no legal hand and no discard left you may discard for a play turn (since 1 January 2027; before, it was free), and with no cards left to draw your round is over. Only cards you can see count for this
- Extra plays, discards and cards also count in a tiebreak
- Relic of Stars swaps everything at once: hand size, plays, discards and changed cards. With a smaller hand size the last cards go back on the draw pile. The two Constellations you did not choose go to the bottom of their bag
- Cards that a Constellation makes you discard (Aries Rising, Boötes) are not a discard turn, so Rituals about discarding do not see them

**Rising and Ascended**
- Boötes: the extra cards come after the altar, also for the first cards of the round, and you discard as many as were extra
- Cancer Rising needs four cards of one suit that you can see. Cancer Ascended changes 0 to 7 cards. Jokers and cursed face-down cards never change
- Aquarius Ascended starts with your second turn
- Aries Rising is skipped when you have no hands left to play
- Monoceros Rising also plays its card after your last turn
- Pisces Rising's 4 cards and Virgo's wish come after drawing back up, and only if you have another turn. A rank that is gone from your pile is made for you
- Pisces Ascended: the free pair draws back up at once and your turn goes on. It does not work together with the turns of Hanged Man and Hermit
- Sagittarius Rising takes off the plain value of the Sword, from a face-up hand. The Sword goes to your discards
- Sagittarius Ascended: one hand each turn until somebody has 100 at the end of a turn, then everyone else gets one more turn. It also ends when the cards run out
- Crux Rising gives back every Tarot of the round, Fools too. Crux Ascended gives them back after every hand you play, without Fools (since 1 January 2027; before, at the start of your next turn). A Tarot that still lies on a hand keeps working there
- Libra Rising: closest to 60. Libra Ascended counts the cards on the table, exactly as many as it says
- Hydrus: a straight of 4 cards scores like any other straight

**Planets and Anomalies**
- Mars: everything you threw away in discard turns, halved and rounded down. Jokers count 10. A score can go below 0
- Venus: 2 counts as King and so on up to King as 2. Aces stay 11
- Pluto: every card becomes a 2, 3, 4 or 5 of its own suit, and Jokers stay
- Saturn doubles only what Tarots add
- Uranus rolls when it is revealed, and everybody sees the roll
- Eclipse: there is no altar, and Rituals wait for the next round. Burdens still work
- Supernova: with fewer than 5 turns, the ten cards come on your last one
- False Star: a Tarot for each full 40 points. In a tiebreak the tie is played again
- Comet and Aurora never give more victories than are needed
- Blood Moon takes a victory and your newest Constellation from everyone under 100, the winner too. In a tiebreak it takes nothing
- Invasion takes up to 3 random Tarots from each winner, back to their deck

**Looks and music of the rare ones**
- When a Constellation does something during a round, it lights up in the table and a few words appear on the portrait: "+1 play turn", "-1 victory"
- What it takes or gives at the end of a round is shown before the winner is
- In the small window with the Constellations somebody won, the text goes below the cards as soon as one of them is rare. On cards that small, long texts do not fit
- Hands on the table are solid, so that the sky does not show through them. The eye button changes that
- The music keeps its own speed. With Speed on fast it starts further on, so that its big moment still lands together with the picture
- Uranus carries its number with it while it rolls in. In the prototype the number waits in the middle

**The eye button and the ritual circle**
- The eye button dims the Constellation's picture. The border of a rare one stays, and so do its reveal and what it does at the end of a round. "None" also leaves out the flash behind the table
- On phones the Log button got smaller to make room for the eye button
- What everyone picked is one show for everybody: player by player, starting left of the dealer. Your own Rituals come from beside you and go back. The others' rise out of the portal, because nobody has seen them yet, and then go to their owner. In the sketch they come out one by one first and are then all shown again
- If you are the last to choose, the circle opens only for this. If nobody picked anything it opens and closes again.

**The hand guide**
- The examples are counted with the plain rules: without the Constellation, Tarots or Rituals. The stars and "Your hand" do count all of those, except Tarots you could still add
- It can be opened at any time. "Your hand" only picks the cards when it is your turn to play; before that it just shows them
- With a mouse, pointing at a hand is enough to see it, as in the sketch

**Computer players**
- Before they throw cards away, they imagine drawing new ones a few times, from the cards they have not seen yet, and only do it when that looks better than what they can play now. They never look at a hidden card. This works under every Constellation, because the rules themselves count the points. It brought them from about 131 to 145 points a round
- Three Constellations have something extra: under Mars they count what throwing away costs, under Supernova they use up their discards before the last hand so that the ten cards come, and under Libra Rising they aim for 60
- Crux Ascended had a hole in its rules: Death gives a discard, and it came back every turn. Settled on 1 January 2027: Tarots only come back after a hand is played
- Fixed: a card hidden by Celestial Fool under Pluto lost what it really was, and its deck had a wrong card afterwards
- Fixed: in the published game (not on Wyatt's own computer) the glow and smoke of Rituals, the candle flames and small icons in Warot were missing. And with Burdens off, the first round began without its Constellation arriving
- How strong each Constellation is, from 2,000 games: `docs/phases/phase-6c-results.md`

### Phase 10: small things chosen while building
**Front door**
- Cards and Settings are small buttons under the first screen. "Continue your game" is on the page with Alone and With Friends. The new design has no subtitles, so "Tarot Poker" and "Tarot War" are gone from the first screen
- Warot has nothing to set up, so Alone starts a game at once
- You can also change yourself in the Players page of the setup, and by tapping your own portrait in a room

**The room**
- On short upright phones the code and Copy Link stand beside the QR code, so that Start stays in sight
- A host's settings in a room are remembered for their next one. Guests see them and cannot change them
- Someone whose connection is gone in a waiting room keeps their seat. After 30 seconds it goes to somebody else, if it is needed. A host who comes back gets the crown back
- Another window with the same person takes over their seat during a game. The old window says so

**At the table**
- The first press on Next Round moves the game on for everyone. Each device can go on looking at its own result for up to 8 seconds
- "Reconnecting" appears after half a second, so a short hiccup does not show
- A phone that goes silent without closing the page is noticed after about 20 seconds. The half minute until the computer plays counts from its last sign of life
- The turn timer runs on while a connection is gone. Otherwise a reload would give more time
- Menus and the log do not stop a game with others
- The browser's Back asks first during a game. Somebody who opened the link and has done nothing else yet leaves the page with it, which counts as a lost connection: the link brings them back
- Pictures and fonts are kept on the device for an hour (`public/_headers`), so nothing is missing while the connection is gone. A changed picture shows an hour later, the second time the page is loaded

### Phase 10b: small things chosen while building
Where these differ from the notes of phase 10 above, these count: the first screen, the main menus and open tables are new.

**Menus and open tables**
- If a game is still going on, Singleplayer asks "Continue" or "New Game"
- Whoever has the link of a table with a password gets in without the password
- Two people may have the same character
- A page that is still open from an older version loads itself again

**Head to head and endings**
- While it waits there is a small Menu button in the head to head
- On short upright phones "Tap to continue" stands above the edge of the table
- With Effects on Calm, the winner of a game is simply there, without the glare and the rain of pictures
- A Warot game saved before the head to head existed is not kept. The menu says so

**Music**
- When the Constellation changes, the music takes about three seconds to follow

**Gallery**
- Up close, the exact rule stands below a Tarot, a perk or an Ace whenever it says more than the card. The sketch shows only the card
- The Tarot back is in Warot's gallery too

**Settings**
- "Text on Tarots" is an extra line that the table in `MENUS.md` does not have. It was in the old settings
- Card size goes from 70% to 130% here. The slider on the table itself still goes further
- Reset only sets back what that window shows
- During a game, Menu has a Settings button that opens the same window

### Phases 10c and 10d: small things chosen while building
**Taroker's turns**
- Glows are drawn in flat steps, like everything else
- Cards that another player throws away fall behind the edge of the table and are not seen below it

**One screen between rounds (Warot)**
- Whoever lost says who goes first right after their own Ready
- When both lost, Judgement waits until the other player has taken their card for Temperance
- If the other player's Judgement discards one of your cards while you are choosing, a line on your screen says so
- On phones the cards shrink until everything fits. A Tarot among the choices goes to the last row

**Tournament (Warot)**
- After a round everybody goes straight to their card choice. The head to head only comes with the next opponent, after the board
- The log starts anew every round, because it is a new opponent. Computer players also forget the cards of whoever they played before
- A round nobody won counts as lost by both when it comes to who goes first. An agreed draw does not
- If the last two players in a round run out together, somebody who only looked on can win
- A round between two computer players goes fast, unless somebody watches it
- While you are on the board before your own round it stands still, even if the others have begun
- The board has a Menu button. On a phone held sideways it is at the bottom, because the rows need the room at the top
- With four players on a short upright phone the names of who meets whom are left out. The pictures stay
- Tournaments are only at a table for now, also against computer players alone. Singleplayer is a game for two, as before (changed in phase 10f)

### Phase 10e: small things chosen while building
**The Reaper and the board (Warot)**
- A tournament is over once every round of that turn is done. So the last player with cards can still lose to the Reaper in it, and then it is a draw
- What somebody chooses between rounds stays hidden until the next round begins, also after they are Ready
- While you choose, the others' small portraits stand beside the Menu button

**Watching**
- Two computer players wait for a watcher's screen before each move, 8 seconds at most. People never do
- When only computer players are left, rounds and the end of a game go on after 8 seconds
- Whoever watches a round or a game sees the result for about 4 seconds more after the players have gone on
- Whoever watches can also open the log (Taroker), the poker hands and the Constellation
- A table with 8 watchers is not on the list
- Whoever watches and loads the page again before the game gets a seat again if one is free
- If a host who only watches loses the connection, the next person is the host
- At a table of Taroker that is being played, the list shows the people and leaves out the computer players

### Phase 10f: small things chosen while building
**Your deck by rank (Warot)**
- It also counts cards that stayed in your hand after an agreed draw, because they go back into the deck
- It does not show while you pick your very first Tarot: every rank is still complete

**Singleplayer (Warot)**
- Rounds you do not watch go on quickly, because nobody sees them. When you watch one it slows down
- Everything on your own table waits while a window covers it or something is being shown. When you leave, everything stands still
- "New Game" opens the table first. The game that is going on is only given up when you press Start
- Only one game of Warot is kept at a time, for two or as a tournament
- Whoever has your character or colour after you change yours becomes somebody else. The other computer players stay
- With four others an upright phone shows "Choose a Tarot" below their portraits

**Your own colours**
- When you change one part, the other four stay exactly as they were, also when they have a colour of the old looks that is not in the palette
- Player Color, Card Colors and Reset take your own colours off. Reset always goes to the look of your player colour
- Schemes and own colours also show on the square portraits. Card Colors only counts at the table, as before
- The pictures of computer players show their second colour in Colors as well, so that you change what you see
- Somebody who leaves a game keeps their colours while the computer plays on for them
- A browser that does not let a page read pictures shows everybody in the look of their player colour
- The number sheet had the collar of the small Hanged Man drawn a little differently from the seven old looks. It now matches them

## 31 December 2026: Warot's items and economy
Rules: `rules/WAROT-ITEMS.md`.

| | |
|---|---|
| Players | 2 to 8, alone and with friends. From six on two auctions at the same time, with changing groups |
| Auction | Every X − 1 rounds, X players at the start. Up to 2 gems a turn, 2 false bids in each auction, passing is final, bids are gone, a tie carries over |
| Auction, look | A cloth over the same table, candles. The war tent stays as a setting |
| Results | Slow, one player at a time; those within 50 of the top in random order |
| Packs | Open at the very end, everybody at once, so that nobody waits |
| Luxury and Deflation | Gems keep colour and place, only what they count for changes |
| False gems | Never have a sound of their own |
| Private Sounds | A setting: secrets make no sound of their own |
| Question marks | Small ? beside settings that need context. The only explanations on screen |
| Spoils | Drawn, not bought: 2 for a loss with up to three players, 1 with more |
| Spells | No fixed number. One empty slot for each tome, three dealt each round, used ones are gone. Others see only how many |
| Chaos | A ninth element with Chaos Bolt, Warp and Mind Control |
| War items | One to start with, up to three a round, played before the first three cards. How many somebody has is secret |
| Hierophant | One more spell slot, and 1 extra charge for every spell |
| Wheel of Fortune | One more perk or Tarot to choose from at every free pick |
| Shrug Off, Thaw | Shrug Off joins: immune to spells. Thaw does not |
| Battlefields | Items that players play, for the side they pick. Golden for both. Never by themselves. Holy for one side since A 1.0 |
| Banners | Three rounds, only for their owner. Numbers +1 since A 1.0, Avenging +1 each time |
| Revelation | The orb that was called Holy Light |
| Ice Block | The same ice as on the Icy Battlefield |
| The Star | Always draws 2 |
| 2s | Turn back into 2s if they survive the round |
| Placing cards | 30 seconds, shown only for the last 10 |
| Balance | Tested once the computer players are good at it. Everything may still change, so nothing is built on today's numbers. Suggestions only; Wyatt decides |

Small things chosen while building it. Easy to change.

| | |
|---|---|
| Settings of Warot | `src/data/warot-economy.json` holds every name, limit, step and usual value. The host changes them, everybody else can look. Tables and saved games from before play on as they were |
| Parts still being built | Switched off for everyone, whatever a table or a save says, and without a window in the settings, until their step is online (`UNFINISHED` in `src/games/warot/settings.ts`) |
| Time to place cards | Random cards go into the lanes that are still empty. "Time ran out" shows for a moment, as in Taroker. Computer players take their own time meanwhile |
| Without Tarots | There are no perks to pick either, because nothing could hold them. If nobody has anything to pick, that step is skipped |
| More mana than usual | The orbs shrink, so that they are never wider than the Tarots beside them |
| Private Sounds | Also the music cues only you would hear: a rare perk or a Tarot turning up when you choose, your Tarots greeting a card you put down, and the small cheer in Taroker when your cards turn into a better hand |
| Settings a part of the game had from the start | Games and tables from before there were auctions are played to their end without one |
| The free pick before an auction | You only take a card. Perks go on your Tarots after the auction, together with what you won there |
| Two auctions at once, from six players on | Everybody sees who sits at the other one, but not what is sold there. Nobody can watch an auction they are not at |
| Tied lots | They come back at the next auction. If one of the two is out of the game by then, or sits at the other table, the lot is gone or waits one more time |
| Cards from packs and lots | They go into your deck, which is shuffled |
| Out of gems | Your turns end, unless you still hold a Fortune spoil |
| Auctions that come rarely | One or two more lots, also with two players |
| False bids | Shown in the purse as a fifth gem worth 0. At home in a game for two you see how the auction ended for as long as you like; whoever only watches goes on after 3.2 seconds |
| Auction on a phone | Bids lie over the lower edge of the cards on short screens, and the lots lie in as many rows as make them largest. A touch on a lot brings up the gems, or you drag a gem onto it |
| Gallery | New tabs for Spells, Spoils and Packs, later for War Items |
| Words on a tome | Put on the blank covers in the app, from `src/data/warot-spells.json`. A changed number, text or cost shows by itself, and a new spell gets the plain cover of its element |
| A book opens slowly | The first time in each game, and once more after the page was reloaded. After that it opens at once |
| Spells aimed at a card face down | Always allowed, also if it turns out to be one that nothing can be done to. Refusing would give the card away |
| Manabolt | Coloured mana goes first. The buttons say how much mana and how much damage |
| Polymorph with two white mana | Both ways: click a card, or the button Random |
| Damage from spells | A card that lies face down shows how much it has taken, for both |
| Enraged | Both see it from the moment the spell is used. In that turn a line says that the card has to attack |
| Effects off | The name of the spell shows for a moment, so that you know what the other side did |
| Choosing War items | Each kind shows once, with ×2 if you have more. One too many and the first you picked makes way, and there is one Battlefield at a time. Nothing is written while the other one still chooses: a thought bubble shows it, and the clock for placing stands still |
| Order as a round begins | War items are turned over first, then the Tarots do their part. So Null also stops what a Tarot does as a round begins |
| A Battlefield arrives | Over the half it lies on, or over both. If both played one, the one that does not count turns grey and goes back to its owner |
| Cards lightning struck | Crackle until the round ends, for both to see |
| Middle Lane | Is always the second lane, also with four or five |
| A fourth banner | Takes the place of the one with the fewest rounds left |
| Enough cards | The weather never takes somebody's last card in play |
| Banners on a phone | Where there is little room they are smaller, beside the cards, or with four and five lanes beside the buttons |
| How smooth it is | Measured on a phone screen with the processor six times slower: with any Battlefield, three banners each and a full hand it stays at 60 pictures a second, and no wait is longer than 33 ms. So nothing had to be made coarser |
| Mouse over a plan, a banner or the name of a Battlefield | Shows what it does. With a finger that is a tap. Morphing is used with a click |

## 31 December 2026: Computer players
Details: `bots/BOTS.md`.

| | |
|---|---|
| Difficulty | Easy, Normal, Hard: memory, planning, how clever and how deceptive. Never an advantage in the game |
| Archetypes | What they like to do. Found in training. Tactical is the strongest, because it always looks for the best move. Easy ones have tunnel vision, hard ones only lean |
| Choosing | For each of them, with Random. Random stays hidden until the game ends |
| Characters | Do not decide how somebody plays yet. Traits are kept apart so that the campaigns can |
| Reactions | Pictures and words, by archetype. Since 1 January 2027 by character |
| Thinking time | Players may read it. Hard ones may use that |
| Bad move | A button for testing, with room to say why |
| Taroker's computer players | Already quite good. Difficulty is about odds, planning hands, Rituals and Tarots; archetypes about risk, and about rivals or oneself |
| Sanguine | Only takes. Once in each played hand, then docile |
| Order | First phase 7 with computer players good enough to test, then this, then the balance test again with all Tarots and perks |

### Phase 7b: small things chosen while building
Easy to change. Say so if you want one of them different.

| | |
|---|---|
| Sanguine's thirst | A card only remembers that it still has to bite while it is in the hand that was played |
| Levels and archetypes | Names, question mark texts and traits are in `src/data/bot-archetypes.json`, one list for each game |
| End of a tournament on a phone held upright | With more than four others there is only room for the archetype under each sword |
| Tables from before | Go on with plain computer players (Normal, Tactical) and show nothing at the end |
| Somebody who lost the connection | Their stand-in plays Normal and Tactical and does not talk. Neither does the Reaper, who plays Hard and Tactical |
| Ice around your own card | You can break it yourself. The rule was there, but the table never offered it |
| A beginner's habit | Easy always lays its strongest first card in the same lane. Which one is different in every game |
| After a shuffle | Easy forgets the cards, Normal thinks it still knows where they are and is often wrong, Hard knows that it is one of these |
| What Hard notices about you | Counts for this game only and is never stored |
| Losing cheaply | A computer player gives up a round it is losing, to keep its cards for the next ones |
| War items of the other one | Computer players imagine that none are played, because nobody can know |
| Taste | Each computer player thinks a little differently about every lot. Easy is off by a lot, Hard hardly |
| What things are worth | Computer players go by `src/data/warot-measured.json`: what every Tarot, perk, spell and War item was really worth in thousands of games. Nothing in the game itself reads it, and it is made anew with one command after every change of a number |
| Thrown away for nothing | Also Easy never attacks a card it knows with one that is sure to lose, as long as anything else is about as good |
| Bad move: what is kept | The whole position, what the computer player knew, its move, the five it thought best, and your words. Names become "Player 1" and so on. The last six moves can be picked |
| Bad move: where | In a free store at Cloudflare, for 120 days, at most 60 an hour. Only somebody logged in to your Cloudflare account can read it. In a game at home the report waits on the device until there is a connection |
| Bad move at a table with friends | Only the server knows what the computer player was thinking. A device is told that there was a move, never what was behind it |
| Reactions | One for each thing that happens, decided from what somebody who only watches would see, and the same for everybody at the table. Hard ones sometimes act scared or smug with nothing behind it |
| Lines for being scared | Were missing and are added. "Slow and steady." said out loud which archetype it is, so it is "Slow and sure." now |
| A big hand in Taroker | 90 points or more, for reactions |
| Thinking time | 0.9 to 3.1 seconds. Easy and Normal: longer the closer their two best moves are. Hard: by chance, and one time in five the opposite of the truth |
| A computer player that fails | Forgets the round and makes a quick move. If that fails too, it makes any move that is allowed. A game never waits for it |
| Where they think | On a device in the background, so that nothing stutters |
| How many levels | Three. In Warot a stronger one than Hard was tried, and thinking longer wins nothing more |
| Warot's archetypes | Tactical, Offensive and Defensive stay. Sly, Thrifty and Mystic are new, each with its own habits. A Warlord who collects War items was tried and played like everybody else |
| Taroker's archetypes | Tactical, Gambler, Steady, Hostile and Builder, as in the brief. Two others were tried and were no better |
| Tactical the strongest | Does not hold up. In both games all archetypes are within a few points of each other on Hard, and the differences are about as large as luck. Nothing was made weaker just to get Tactical ahead |
| Values from two tests | What something is worth to a computer player comes from whole games and from the balance test of one round together. Whole games alone were too rough for rare things |
| Null | Computer players put the Tarot to sleep that matters most in this round, not the one that is worth most in a whole game |
| Hexed Magician with an empty deck | If Tome of Escape draws the last card after the discard, nothing is asked. Before, the game stopped with an error |
| Saving gems | Computer players keep gems for the next auction more readily. Players who spent freely won clearly less |

## 1 January 2027: answers after the night of training
| What | Decision |
|---|---|
| Balance | W1 to W20 and T1 to T11 wait until Wyatt has tested how the games feel with people. Only Temperance changes now |
| Temperance | After a lost round 5 random cards of your discard come up, and you pick one. Before, it was any card |
| Null | Also stops Temperance and Judgement after its round, and the Wheel of Fortune's extra choice at the free pick after it |
| Crux Ascended | Used Tarots come back after every hand you play, no longer at the start of your turn. So Death cannot be used for ever. Each Tarot comes back 3 times in a round at most, and then once more when the round is over |
| No hand to play, no discards left | You may discard, and it counts as a play turn. Holds for every Constellation that limits hands |
| Last player with cards, and the Reaper | If the last cards of both go to the Reaper, the game is a draw, as it was |
| A level below Easy | Not for now. Easy with an archetype may do, and a fourth level must not make Random easier |
| Tactical not being ahead | Is fine |
| Ritual circle | Always shows after Begin. The old sentence in `TABLES.md` is gone |
| Spells on the Warot table | Bigger. While you choose War items the whole screen goes dark, only your hand stays lit |

**Settled by Wyatt:** Under Crux Ascended "returned after the round" means back to the hand, as under Crux Rising, and not into the Tarot deck.

**Assumed:** That holds for every Tarot used in the round that is not in the hand by then, but not for Fools. Under a Ritual that makes you play two hands a turn, discarding without a hand to play costs both. A discard from Death is a real one and costs no play turn.

## 1 January 2027: shop, decks, name colors, stats
Details: `SHOP.md`, `DECKS.md`, `NAME-COLORS.md`, `STATS.md`.

| | |
|---|---|
| Currency | Tarot tickets, one balance for both games, only from playing |
| Bounties | Six a day: for each game an easy, a medium and a hard one |
| Shopkeepers | Righty for Warot, Lefty for Taroker, the Oracle for packs in both. Their lines are Wyatt's |
| Cards | Everybody begins with one of each normal card. Four copies at most |
| Packs | Plain ones, and dearer ones where you draw more and keep some. Nothing you cannot use |
| Burdens | In packs only: one from all of them, or three of the day's to keep one |
| Golden Tarots | Only by luck from packs, only a picture. Switched on for each card (since A 1.0 under You, in the Cards tab), seen in every mode. Diamond ones later, by rank |
| Deck rules | Taroker 21 to 42 Tarots, two regular for each Burden one, 30 Rituals, 40 to 60 playing cards. Warot 11 Tarots, 30 perks, 12 spells, 12 items, 30 playing cards with a strength up to 230 |
| Warot's auction with own decks | A lot has a kind; everybody sees a card of their own deck in it. Packs and playing cards are the same for everyone |
| Modes | Basic, Decks; Ranked and the campaigns later |
| Name colors | Burden ones earned in Taroker, suits and Champion in Warot, worn in both. Diamonds for Ranked |
| What characters say | By character, in both games |
| Stats | To learn from: what you use, what wins, and Warot's lanes |
| Progress | Moves to another device with a code. An account later |
| Looks | Next update. New looks on the current cards, single cards cheap and whole decks dear, chosen card by card under Decks, seen in every mode. Backs come finished. Suits one at a time. The Daily page stays out of stock until then |
| Prices | First guesses, for playtesting |

**Wyatt's answers after phase 9** (1 January 2027, evening):
| | |
|---|---|
| "Win with 5 cards or fewer left" | A whole game won that way |
| "Win a game without a Ritual" | Does not count where Rituals are switched off |
| Two Relics that allow the same thing | The second cannot be played while the first lies there |
| Warot with decks: a spell | The winner gets as many copies as usual, and one card of the deck is used up |
| Tickets for Warot for two | 1.5 times as many as for other games. Tournaments stay as they are. Rounding halves up is assumed |

**Assumed while building phase 9**, all easy to change:
| | |
|---|---|
| The Reaper | Has lines of his own as well. Playing against him counts as against a Hard bot |
| Hands | Count by the name they had when played: Two Pair is not a Pair as well |
| "Beat 3 cards with the same card" | In one round |
| "Turn 8" | The number on the screen, which counts both players' turns |
| "Beat a Normal bot" | Win a game in which a Normal one sits at the table. Easy and Hard ones do not count for it |
| "With a Fiery Tarot in play" | One that you played yourself |
| Several wins in a row | Go on in the next game of the same day |
| A short round of Warot | 12 turns or fewer, of both together |
| Gold, "earn tickets" | The 100 from the beginning are not earned |
| Out of a tournament | Your game is over then and is paid, also if the others still play |
| Away for good | Rounds the computer finished for you still count when you come back, and otherwise not |
| A pack when you have nearly everything | Gives what is left, for the full price. A War Chest leaves out a kind you have all of |
| Another device | Your name, character and colors come along once. After that each device has its own |
| What stands out | A habit is a card that goes to one lane more than half of the time |
| Leaving a game | Leads to the main menu, not back to the choice of modes |
| A game alone that still goes on | Singleplayer asks "Continue" or "New Game" first, and only New Game leads to the modes |
| Several copies of one Ritual | Each one works, so they add up. A second Tome whose effect is already on cannot be played while another lies there |
| A golden Tarot | Is golden for one game: the Sun of Taroker and the Sun of Warot are won one by one. At a table everybody sees it on your cards, also on a hand of somebody else |
| The settings of a game in Decks | The window "Tarots" becomes "Your Deck" and opens the editor. What is about the contents of decks is not shown, since everybody brings their own |
| Somebody at a table whose deck is not ready | Start waits for them. They can open the editor or take the first deck, which lasts until their own is ready |
| Somebody who has never had a profile | Plays with the first deck |
| Warot with decks: the start | The War item everybody begins with comes out of their own deck and is gone from it |
| Warot with decks: minimum bids | Of spells and War items too they go by the cheapest one that anybody sees |
| Warot with decks: a Tarot you already have | Is not shown to you again, however many copies are left. With nothing else left it is any other Tarot |
| Warot with decks: packs | Hold anything there is, also what is in nobody's deck |
| Warot with decks: what the settings say | Which Tarots, perks, spells and War items there are, the number of cards and the Jokers come from the decks. Everything else counts as usual, also packs and spoils that are switched off |
| Warot with decks: tournaments | Work the same way. What you took is gone from your deck until the tournament is over. The Reaper has no deck |
| The shop opens on | Daily the first time, as in the prototype, and after that on the page you were on, until the app is closed |
| No connection in the shop | "There is no connection right now. Nothing was paid." These words are mine, not one of the shopkeepers' lines |
| Something too expensive | The button is dead, so the lines under `tooExpensive` are only heard if the tickets were spent on another device just before |
| A golden card in a pack | Says "Golden" where the others say how many of them you have |
| Names of decks | Up to 24 letters, and up to 60 decks for each game |
| Tickets on the last screen | On a phone held sideways in the corner at the bottom right, because there is no room under the words. In a tournament on the board once you are out, and on the victory screen |
| A player color while a special one is worn | Takes the special one off. Only the Champion stays, because it takes the player color |
| Victory banners | On both sides of whoever has won, for everybody: in the special color, or else in the player color. If several have won, one behind each. In Warot beside the crown when you win |
| The Champion's crown on a victory screen | Left out, because the winner's crown lands there |
| The banner under You | Only there while you wear a special color |
| A special color at a table with others | Can be changed at any time, also in the middle of a game. Everybody sees it at once |
| Computer players | Never have a special color |

## 1 January 2027: A 1.0, New Faces
Details: `PROFILES.md`, `REPORTS.md`, `SHOP.md`, `NAME-COLORS.md`, `MENUS.md`, `bots/BOTS.md`, `phases/update-a1-0.md`.

| | |
|---|---|
| Profiles | Username and a passcode of six digits that the player chooses. Three on a device. A device stays signed in, unless the account is set to ask always |
| Forgotten passcode | New one from a device that is signed in, or the recovery code, or Wyatt |
| Name in the game | Free and separate from the @username |
| Friends | Requests, what they do, a ribbon when one comes online. Parts of a profile can be hidden |
| Versions | Stage, major, minor. A major one has a name. Beta only when everything is ready |
| Bots | Each difficulty has its characters, the Fool is Random. Color names only when there are two |
| Reports | For everybody, from anywhere, with B. Claude Code reads them when Wyatt says so |
| Alternates | The new name of the Burden Tarots. What they do is still a Burden |
| Name colors | Three tasks each, only Hard bots. Later also Ranked above a certain Elo, so that nobody loses on purpose |
| Bounties | Two weekly ones, new on Sunday, 400 tickets |
| Daily page | Four cards, and the day's Alternates, three packs a day |
| Mystery Pack | Off the shelf until it is made anew |
| Cards tab | How cards look is chosen under You, not under Decks |
| Hunter | It stays on the card it found until that card is gone, or until a new card with lower defense enters the field. Then it moves to the new one. It does not move when the defense of cards already in play changes (Wyatt, 1 January 2027) |
| Signing in | Each profile's sign-in is kept in a secure HttpOnly cookie that the server sets, not in localStorage: Safari clears that after seven days without a visit (Wyatt, 1 January 2027) |
| Balance | Intel, Holy, two banners, Blind, Corrupted Hanged Man; Hunter, Doomsayer, Spellsword, Parry |

### A 1.0: assumptions while building
Small, easy to change. Wyatt has not been asked about them one by one.
- **What a bot says** stays its whole time, also when something else moves on the table. Whatever happens meanwhile only delays the next one. A bubble with only a picture stays 2.6 seconds
- **Characters:** in Taroker's settings only characters of its difficulty can be picked for a bot, and another difficulty takes a picked one away. A bot that has to be somebody's double says its color, a person never does. One that somebody picked keeps its character, and whoever else had it makes way. Otherwise the one who was there first keeps it
- **Long names** such as "Yellow Hanged Man" get smaller, and break into two lines before they are too small to read
- **Tome of Martyrs** is a power of its own, as settled in phase 6a: pick one King and press its button, which now says "+1 hand" or "+1 discard". A King that goes with the normal Discard button gives nothing extra. Under Sagittarius Ascended every hand is free until somebody has 100; what a King gave comes on top of the last turn then, also for whoever has the 100
- **What Is New:** "New version" takes the place of the version in the corner. The app looks for one when a menu opens, every ten minutes at most
- **Intel:** the two cards are never the same one. Whoever plays has to take one of them, and while they think the other player only reads "is thinking", as with any choice
- **Hunter** also counts cards that are open already: if one of those has the lowest defense, it shows nothing new. It looks again when the smoke that was in the way has gone. A new card is compared with the defense its card has at that moment, and with the same defense it stays. A 2 that turns into something else is not a new card
- **Doomsayer** goes on showing a card whose attack and defense have dropped below 13 again
- **Smoke** (Smoke Screen and the Smoky Battlefield) and Hidden cards: neither perk shows anything there
- **Spellsword:** the +4 already counts while the card is in the hand, so the number is right before it is played
- **Parry** does not count when Mind Control makes two cards of one player fight
- **Holy** does nothing before the first turn, like every other weather. A Joker only opens, as it has no defense. A card gets its +2 once, also if smoke closes it again
- **Blind:** the limit counts all the cards somebody holds that are blind at that moment. If more are struck, it is chance which ones
- **Name colors:** what somebody had already done stays and counts on toward the larger numbers. "Only Hard bots" means everybody else in the round was one; in a tournament that is the rival of this round, and the Reaper counts as Hard Tactical. "With Burned on you" means it is still there when the round ends. "Still in play" means in a lane when the round ends
- **Kills** (weekly bounty) are cards of the other player that died in a fight, or from your spell, your bomb or Death. What the weather kills counts for nobody
- **Weekly bounties:** they go through the list in order, so none comes back before all six of its game were there. Finished and not collected, they pay by themselves on Sunday, like the daily ones. "Win 4 games against Hard bots" counts as soon as one Hard bot was at the table
- **Daily page:** a single card is never golden. The three packs are counted by day for both games together. A page left open past midnight sells nothing from yesterday and says so
- **Golden Tarots:** one that was won and never worn has the red "!" until it is put on once. The switch is gone from the deck editor; what was golden stays golden
- **Righty's greeting after many games** comes after five finished games since the last visit, of both games together
- **Red flag:** it has the corner at the top right, so what was there (tickets, Bounties) stands a little further in. In the main menu of a phone held sideways it stands beside the list, at a table beside Log. Not on the GitHub page and not without a server: nothing could receive a report there
- **Reports:** in a game alone the computer players wait while the window is open. "Sent" closes it after a moment. Without a connection, and over the limit of a day, it says "Saved", and the report goes out by itself later. A bot move can be sent without words
- **Reports, playing again:** of a game that was running before A 1.0 reached it, only what happened after that can be played again. What the sender could see is worked out from the game when a report is fetched, not sent along
- **Red "!" on Bounties:** every new day and every Sunday, until the board was opened
- **Profiles, wrong tries:** after the 15 minutes five more wrong ones lock it for an hour, and after that five more for a day. The right passcode sets it back to the beginning
- **Always Ask** can be switched on and off on the profile page without typing the passcode, because that page has just been opened with it. It asks once for each window: when it is closed, or after Switch, it asks again. A link to a table asks as well
- **A profile without a username** belongs to the one browser it was made in. If its cookie is deleted there, nobody can open it again; so the menu asks once after the first finished game ("Keep Your Progress"), and the card under "Who is playing?" says "No username yet"
- **Three profiles:** a signed-out one can be taken off the device, and only there. An empty one, with nothing played and nothing chosen, makes room by itself when somebody signs in
- **Profiles are not shared with the page at GitHub:** there is no server there, so it goes on with one profile in the browser
- **"Best win rates"** on the profile page: from ten rounds on. Four of each, over all kinds of cards together
- **What belongs to a profile on a device:** name, character, settings, chosen decks, seats, games that are running alone. Settings come along to another device once, when the profile is opened there for the first time
- **Friends, requests:** if both ask each other they are friends at once. Whoever was declined goes on seeing "Asked" and can ask once more after 30 days. A request can be taken back. Blocking ends a friendship; whoever is blocked only sees that somebody is no friend any more
- **Friends, online:** everybody with a username who has the game open, also in a second window. What somebody does is only shown, never at which table
- **Invite** from the menu opens a new table for Basic in the game you are in, because everybody can play that. At a table, Friends beside Copy Link invites to this one. An invitation stays for ten seconds; during a game with others a tap only closes it
- **The ribbon** looks for a place at the top edge where no card lies, as near to the middle as it can. A tap closes it. Nobody is announced because a new version went online, or because they loaded the page again
- **New week, notification:** on Sunday at ten in the morning by the clock of the device, not at midnight, when the bounties change. Two profiles on one device are told once. A phone that was off for more than half a day hears nothing of it
- **Friends online, notification:** the bell beside a friend switches it off for that one. It is for each device and each profile of its own. Not shown any more a quarter of an hour later. Notify also shows the ribbon in the game
- **A tap on a notification** during a game with others only brings the game to the front, so that nobody leaves it by mistake
- **Names that are not available:** everything with "taroker", "warot", "wyatt", "admin" or "official" in it, single words such as mod or support, and the names of the shopkeepers (`src/profile/usernames.ts`)

## Open
- Needed before star levels are added: Taroker question 7
- Balance: W1 to W20 and T1 to T11 in `docs/balance/2027-01-01-report.md`. Nothing is changed before Wyatt says yes
