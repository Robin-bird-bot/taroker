# Phase 6b: Burdens, themed Tarots, and choosing Rituals together

Start only when phase 6a is done. There is no plan to approve. Ask Wyatt questions whenever something is unclear, also in the middle of the phase. If `CLAUDE.md` still says to hold questions until the end, change it: that was for one overnight update only.

This is a big phase. Do the steps under "Build" in order and commit after each one. The game must be playable after every step.

Everything here works in `design/table-prototype.html`. Open it, press Test, and use "Get a Burden", "Get a Ritual", "Open the altar" or "Choose themes". Copy how it looks, moves and sounds. Its rules code and computer players are stand-ins: the rules are in `docs/rules/`.

## Fix these two first
### 1. Subterfuge must be secret
See `docs/rules/WAROT.md`. Test: the other player's `viewFor` is identical before and after, and no event, log line or animation reaches them.

### 2. Warot cards sometimes ignore a click
They can still be dragged. The prototype had the same fault, with four causes. Check the app for each of them, and write a test that clicks while each one is happening:
- **A window lay over the card.** The hover window with a card's perks took the mouse, so any card beneath it could not be clicked. It must be `pointer-events: none`, with every element inside it, except when it shows a button.
- **The hand was still sliding down.** For about 0.2 seconds after the pointer leaves the hand, its cards still cover the lanes. While the hand is down, ignore its cards when working out what was clicked.
- **The table was drawn again between press and release.** If the element is replaced, the browser sends no click at all. Work out the click from pointerdown and pointerup on the same lane, not from `click`. Keep `click` for the keyboard. In React, also keep lane keys stable.
- **A shaky click counted as a drag.** If a drag ends on the card it began on, treat it as a click and select the card.

## Files
| What | Where |
|---|---|
| Burdens, themes, Tarot decks and their rules | `docs/rules/BURDENS.md` |
| The 40 themed Tarots | `src/data/taroker-themed.json`, art in `public/art/themed/` |
| All 88 Rituals | `docs/rules/RITUALS.md`, `src/data/taroker-rituals.json` |
| What was decided | `docs/DECISIONS.md`, the last lines above "Open" |
| Where things sit, phone controls, the altar and the circle | `docs/TABLES.md` |
| Animation and sound | `docs/FEEL.md`, "Taroker: the ritual circle, themes and Burdens" |
| Burden art | `public/art/burdens/`: `card-*` over a card, `face-*` around a portrait, `figure-*` the banners, `icon-*` the badges |
| Readable code from the prototype | `design/feel/`. Phone controls and hand layouts are in `table-hand-and-phone-controls.js`, all styles in `table.css` |
| Pictures of every new screen | `design/phase-6b/` |

In `taroker-rituals.json`, `foot` is new: how far the picture ends above the bottom of its square, in percent. On the altar, move the picture down by that much so that it stands on the stone.

## What changes in phase 6a
- **All relics, the three Specialties and all bounties have new pictures** under the same names. Bounties are wax seals. Potions and Sigil stones are redrawn and centred. `dagger.png` is no longer used: delete it. `stamp.png` takes its place
- **Picking Rituals is no longer in turn.** Everyone picks at once and in secret
- **Rituals in play:** 1 in the first round of a game, 2 in the second, 3 from the third on
- **Tome of Morphing** picks its Potion after everyone has chosen

## Build
1. **The two Warot fixes** above.
2. **Phone controls** for both games, as in `TABLES.md`. A mouse keeps its own controls. Also the button that switches between the fan and straight rows.
3. **Rounds won as three stars,** with the window that shows the Constellations they were won under, and endings that name the winner when it is somebody else.
4. **Choosing Rituals together.** Each player's choice is its own action, taken in any order. `viewFor` tells the others only that a player is still choosing or ready. When the last one is ready, all choices are shown and take effect player by player, in turn order from the dealer. Use that same order for everyone, so that every player sees the same result. The prototype always does yours last; do not copy that.
5. **Places that open round by round,** with the lock, the face-down draw with white icons, floating items, and the ritual circle with its twinkling stars. A computer player must really take time to choose. Skip the circle when nobody is left to wait for.
6. **The window for items at work,** for every Ritual and Tarot that asks for something.
7. **Themes and Tarot decks.** The banners come before the first Constellation of a new game. The choice counts only for that player's deck. Bots pick their own.
8. **Burdens.** One entry for each, looked up by id, that joins in at certain moments: start of turn in the written order, drawing a card, card value, playing a hand, end of round. What happens to a card is stored on the card and cleared when decks are shuffled. All odds use the seeded random numbers.
9. **The 40 themed Tarots,** one entry each, with pending choices where they ask for something. Do them theme by theme: Fiery, Celestial, Corrupted, Plagued, Hexed.
10. **The 8 new Rituals:** Sigils 39 to 43 and 47, Bounty 102 and Relic 245.
11. **Computer players** use themed Tarots, weigh the Burden against what the card gives, keep Sanguine cards together, keep infected cards apart, and play cards that are on fire.
12. **Test panel:** any Burden, any themed Tarot, change the themes, and a round where all others finish choosing before or after you.

## Leave out
Star levels, advanced Constellations, Tome of Treasures, Sigils 44 to 46, profile pictures, and choosing how many themed cards are in a deck.

## Rules that are easy to get wrong
- **Order after a round:** every Burden loses one stack, then the new ones arrive. A Burden received now is not reduced at once
- **Order at the start of a turn:** fires that were left burn out, infection worsens and spreads, new infections, Sanguine, Cursed, new fires
- **Blind** is settled while cards are drawn. The player's own `viewFor` must not contain a blind card, nor the kind of hand it makes. It counts for the preview, the log and the network too
- **Sanguine** keeps the suit it got first, for as long as the Burden lasts. What it gives and takes stays on the cards until the end of the round
- **Infection goes on in hands already played,** so scores on the table change
- **No card goes below 0.** Relic of Protection stops every loss, Stonewall does for its ranks
- **Several Tarots of one theme** in a round arrive as one Burden with their stacks added up
- **Swiftmend** gives the Burden before the Tarot does its work
- **Corrupted Priestess** is the exception to "a changed hand keeps its type"
- **A Tarot deck can hold the same Tarot twice,** and a player can hold both. Give each card its own id, not its number
- **Bounty of Healing** counts every way a Burden can end, except the start of a new game
- **Morphing** with no Potion to copy returns to the hand and leaves its place empty
- **Tome of Rituals** brings in Rituals later in the round. That is after the secret choosing, so everyone sees it at once

## Mistakes the prototype made
Check the app for each of these.
- A choice that opened during the Ritual phase lay behind the altar and could not be reached
- Begin could be pressed while such a choice was still open
- The game froze when a Burden changed a card that was not drawn on the screen yet
- Throwing a Ritual away while its text was still typing stopped the game
- The window with a card's details disappeared at once, because the table under it closed all windows
- Turning the phone in the middle of an animation skipped the rest and mixed two layouts

## Test
- Every themed Tarot and every new Ritual with at least one worked example
- Each Burden at 1, 3, 5 and 7 stacks, and all five at once
- Pairs that touch the same thing: Protection or Stonewall with every Burden, Shapeshift with Cursed and with Blind, Monsters with Infected, Dimensions with every Burden on a kept card, Shadows with Blind, Swiftmend with each guarding Sigil, Fortune or Healing in the round a game ends
- The steps of every hand always add up to its score, also after infection has changed it
- Ritual choices: nobody's `viewFor` or log gives away a choice before all are ready. Any order of players gives the same result. Reload and turn the phone while choosing, at the circle, and during every question
- 0, 1, 2 and 3 Rituals chosen, by 2, 3 and 4 players
- Phone controls on a real phone or with real touch events in both games, on both ways of holding it: look, select, unselect, reorder, play, and a swipe that starts at the edge of the screen
- No card is lost or doubled
- 1,000 bot-only games for each theme alone, for none and for all five. All finish. Report the points per round with and without each theme, and which themed Tarots win far more or less than the rest

## Done when
Wyatt can play Taroker with themes and Burdens, on his computer and on his phone, and both games are comfortable to play with a finger.

## End report
What was built, a short test list for computer and for phone, how strong each theme is, assumptions made, then questions.
