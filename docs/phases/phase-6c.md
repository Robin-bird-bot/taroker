# Phase 6c: rare Constellations and setting up a game

Start only when phase 6b is done. There is no plan to approve, so do not use plan mode. Ask Wyatt questions whenever something is unclear, also in the middle of the phase.

This is a big phase. Do the steps under "Build" in order and commit after each one. The game must be playable after every step.

Everything here works in `design/table-prototype.html`. It opens on the setup screen; Ready starts a game. In a game, press Test: "Game settings" opens the setup screen again, and every Constellation can be started from there. Copy how it looks, moves and sounds. Its rules code and computer players are stand-ins: the rules are in `docs/rules/`.

## Fix these first
### 1. Item art looks blurry
Wyatt sees the Rituals and other items softer in the app than in the prototype. The likely cause is an earlier version of `docs/UI.md`, which said to let the browser smooth every image. That is only right for the large playing card and Tarot pictures. Small pixel art must be drawn with `image-rendering: pixelated`, on images, on `background-image` strips and on canvases. The corrected rule and the list of folders are in `docs/UI.md`. Check that the build does not shrink or convert these files either. Compare the altar beside the prototype at 1440 x 900 and on a phone.

### 2. Four star patterns had lost a line
Ursa Minor, Centaurus, Andromeda and Scorpius. The new `src/data/constellations.json` and their new cards put that right. Replace both.

### 3. Every reveal can be skipped
A click or tap anywhere jumps to the end, also for the basic Constellations.

## Files
| What | Where |
|---|---|
| Rules, readings, chances, looks and sound of the rare Constellations | `docs/rules/CONSTELLATIONS.md` |
| Their texts, titles, colours, borders and plain numbers | `src/data/constellations-advanced.json` |
| Cards, borders, moon, saucer, space station | `public/art/constellations/pixel/` |
| Music and sounds | `public/audio/constellations/` |
| The setup screen and every setting | `docs/rules/SETUP.md` |
| Where things sit | `docs/TABLES.md`, the last section and the parts on the eye button and the ritual circle |
| Animation | `docs/FEEL.md`, "Taroker: the rare Constellations" |
| The hand guide | `docs/UI.md`, last section |
| What was decided | `docs/DECISIONS.md`, the last lines above "Open" |
| Readable code from the prototype | `design/feel/constellations-*.js`, `setup-*.js`, `taroker-hand-guide.js`, `table-eye-button.js`, styles in `table.css` |
| Pictures of every new screen | `design/phase-6c/` |

`<id>-card.png` is the finished still card. For Planets and Anomalies, `<id>-base.png` and `<id>-name.png` are the layers under and over the moving scene. The files in `design/feel/` replace the ones from phase 6b with the same names.

In `constellations-advanced.json`, `rule` holds the plain numbers from the prototype and is a hint, not the whole rule: many cards also need code. The most used ones: `hold`, `hands` and `disc` replace the cards in hand, the hands to play and the discard turns, `size` and `plays` are added to the cards in hand and the hands to play, `worth` is the value of every card, `run` and `runMin` are the longest and shortest straight, `long` lifts the limit for flushes too, `wins` is how many victories the round gives, `tarots` how many Tarots everyone draws at the start, `per` how many points give one Tarot, `steal` how many Tarots the winner loses, `burst` the turn on which ten cards come, `only` the ranks left in the deck. The rest is explained by the code in `constellations-rules.js`. `border` is the number used in `CONSTELLATIONS.md`.

## Build
1. **The three fixes** above.
2. **One settings object for a game,** made before it starts and stored in the game's state, so that saves, replays and online games know it. `SETUP.md` has every setting, its limits and its standard value. Check the limits in the rules code too, not only on the screen. Nothing may still count on 3 victories, 3 hands, 2 discards, 7 cards or 3 altar places.
3. **The setup screen,** from the main menu after choosing Taroker: six windows, their pages, Back, Reset and Ready. The choices are remembered. Difficulty and behavior for computer players stay switched off, with "Later".
4. **What the settings do:** last round, changed Tarot deck, Burdens Off to Common, Rituals switched off, how many to pick from, altar places. Then the turn timer.
5. **Drawing a Constellation:** the four ways, the four levels, own odds, kinds switched off, and Cloudy Sky's own chance. All from the seeded random numbers.
6. **The 25 Rising and 25 Ascended rules,** then **the 12 Planets and 6 Anomalies.** One entry each, looked up by id. They join in at certain moments: start of the round, hand size, which hands are allowed, card value, points for a hand, after a turn, end of the round, who wins, what winning gives. Do not put their names into the turn code.
7. **Borders, tables, cards and reveals:** Rising, Ascended, then the Planets and Anomalies one by one, with their music. Cloudy Sky last.
8. **Planets turning or still,** and the eye button with the hands slider and the four steps for the picture.
9. **The ritual circle for everyone,** ending with what each player picked.
10. **The hand guide.**
11. **Computer players** must find a legal hand under every Constellation, know what is worth more or less this round, throw cards away more freely when it costs nothing and less under Mars, hold on for Supernova's ten cards, and stop chasing points when the round pays nothing.
12. **Test panel:** any Constellation, the setup screen, and a game that starts at any round.

## Leave out
Star levels, computer difficulty and behavior, items, coins and the shop, profile pictures, and changing your own deck.

## Rules that are easy to get wrong
- **Worth, gain and lose are different.** A Constellation that says a card is *worth* something sets its value first. Only the two Ascended bears take a card or a hand below 0
- **Hand size and hand slots are the same thing.** Slots gained during a round last until it ends
- **The next Constellation is secret.** `viewFor` must not contain it, nor the order of the rest. Uranus's number is public once it is revealed
- **Legal hands:** some Constellations forbid most of them. If a player has nothing legal and no discards left, one discard is given. Test this for people, bots and the turn timer
- **Eclipse:** Rituals already in play do nothing this round but stay where they are and work again next round. The altar is skipped
- **Blood Moon** can take a victory from the player who has just won the round, so check for the end of the game after it
- **Comet and Aurora Borealis** give two victories, but never more than are needed to win
- **Supernova:** plays and discards both count as turns. With fewer than five turns in a round, the ten cards come on the last one
- **Mars** counts the value cards have this round, only for discard turns, and rounds down
- **Venus** changes what cards are worth, not their order in a straight
- **Sagittarius Ascended** ends the round in its own way. Make sure it always ends, also for two bots that cannot make points
- **Relic of Stars** swaps the Constellation in the middle of a round. Hand size, hands left and discards must follow, in both directions
- **Sigils and Tomes that last** have to keep working when altar places stay locked
- **Burdens switched off:** no themed Tarot and none of the 8 Rituals may turn up in any way, also not through a card that gives a random one
- **A tie for the last round is shared.** A tie at the victories to win is still played out with one more hand

## Mistakes the prototype made
Check the app for each of these.
- The Constellation picture lay over the played hands on every Anomaly table. Give the picture a layer of its own
- Computer players froze when only flushes were allowed
- Long card texts ran out of the card, and names were hard to read on a bright moon
- With more than three hands under a player they ran off the table
- The number on Uranus sat in the wrong place when the window was not the full width
- Turning the phone during a reveal drew the scene at the old size
- With 9 or 10 Rituals to pick from, the texts lay over each other on a sideways phone

## Test
- Every one of the 69 cards with at least one worked example, and a full round of bots under each
- Pairs that touch the same thing: Protection and Stonewall with both bears, Shapeshift with Gemini and Cancer, Expansion and Hands with Black Hole and Neptune, Traitors and Antirank with Pluto, Swiftness with Comet and Centaurus, Restriction, Size and Cycles with Hydrus, Jupiter and Virgo, Crux with a deck that holds the same Tarot four times
- Each Burden under Mercury, Cancer, Uranus and Black Hole
- The steps of every hand always add up to its score
- Every setting at its lowest and highest value, and all lowest or all highest together. 10,000 draws for each of the 16 combinations of row 1 and row 2 match the chances in `CONSTELLATIONS.md`
- A saved game keeps its settings when the settings are changed afterwards
- The turn timer runs out in every situation: nothing selected, an illegal selection, a Tarot selected, at the altar, during a question, with the window hidden. The game always goes on
- 1,000 bot-only games on Normal and on Chaos, and 200 with random settings. All finish. Report the average points per round for each Constellation, and which ones decide games far more than the others
- Phones: every reveal and table at the sizes in `UI.md`, smooth enough on a real phone, no sound before the first touch. The page still loads quickly: music and planet maps are loaded only when needed

## Done when
Wyatt can set up a game, press Ready, and meet every kind of Constellation, on his computer and on his phone.

## End report
What was built, a short test list for computer and for phone, which Constellations are too strong or too weak, assumptions made, then questions.
