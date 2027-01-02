# Special name colors

Decided with Wyatt, 1 January 2027. Fifteen of them. Each changes your **name, the frame of your picture, your victory banner, your eyes, something around your character,** and gives **nine shades** to color the character with. They work in the prototype: main menu, your character, and the squares under the eight player colors. Code: `design/feel/name-colors.js`, `name-colors-warot.js`, `.css`. All at once: `design/phase-9/name-colors-all.jpg`. Data: `src/data/name-colors.json`.

## How to get them
In the shop under **Unlocks:** first the tasks, then the price. Each task has a bar. Harder since A 1.0 (Wyatt): three tasks each.

| | Earned in | Tasks | Tickets |
|---|---|---|---|
| Fiery, Corrupted, Plagued, Hexed, Celestial | Taroker | 50 Alternates of that kind played in rounds you win; 20 rounds won with one of them in play; 30 rounds won while you have that Burden | 3,000 |
| Pentagrams, Cups, Swords, Wands | Warot | 250 cards killed with that suit; 50 times put a perk of that suit on a card; 30 rounds won with a card of that suit still alive in play | 3,000 |
| Champion | Warot | 100 rounds won against Hard Tactical bots; 25 rounds of 1v1 won against Hard bots; 25 rounds won in tournaments of 4 or more against Hard bots | 5,000 |
| Gold | either | 10,000 tickets earned in all | 5,000 |
| Prismatic | either | **All five of Taroker's, or all five of Warot's** | 10,000 |
| Diamond, Pink Diamond, Blue Diamond | | A prize for Ranked. Shown with a lock, not for sale | |

- **Only rounds and games where every opponent is a Hard bot count,** for every one of these tasks (Wyatt). People do not count, so that nobody can lose on purpose for a friend. **Once there is Ranked, games there above a certain Elo will count.** Keep "does this round count?" in one function
- Prismatic is bought on the side where the five were earned, and worn on both
- Whoever has a color already keeps it
- Once yours, a color can be worn in both games
- The page of each game shows its own, then Gold and Prismatic, then the three for Ranked
- Under You, a square for each one you own, below the eight player colors. A click puts it on, another takes it off

## What each one does
| | Around the character | Eyes |
|---|---|---|
| Prismatic | a rainbow runs along the outline, twinkles | |
| Gold, the three Diamonds | twinkles | |
| Fiery | flames along the outline | burn |
| Corrupted | dark red smoke, lightning inside it | drip and spark |
| Plagued | bubbles | run over |
| Hexed | two turning rings with signs | wisps |
| Celestial | rays, stars that go round | one large glare |
| Pentagrams | a ritual circle with runes and a candle flame on each point of its star, coins that rise | embers |
| Cups | **the outline itself is water,** with waves; bubbles | tears |
| Swords | a fan of swords | a glint that runs out |
| Wands | sparks that come off the figure, like the embers of the home screen; also in front of it | lightning |
| Champion | a crown with five flames, rays, small flames along the outline | flames to the side, see below |

- Nothing is ever drawn below the character's own lower edge
- **Champion takes the player color** you have chosen, in everything, and is the only one that leaves the eight player colors lit. When that color changes, its nine shades change at once in the palette, in your five colors and on the character (`champUp`), each for the one in the same place
- **The Champion's eye flames** lie over everything, also wings and arms. Only the Hierophant holds his staff in front of them. Out of both eyes, away from each other: Magician, High Priestess, Empress, Emperor, Hierophant, Lovers, Chariot, Sun, Judgement. Out of one eye for everybody else; for Fool, Justice and World across the face, for the rest outward (`CHBOTH`, `CHBACK`, `eyeLays`)
- Eyes: where they are for each of the 22 is in `src/ui/feel/dyes/eyes.json`, for the table portrait and the square one

## Where they are seen
- **Everywhere you are:** name, frame, eyes, shades of the character. In the menu, at tables, in the log, on the board. Others see yours and you see theirs: the color's name goes with the seat, like portrait and colors do now
- **Around the character:** main menu, You, head to head, and the victory screen. Not at the table during a game, where it would be too much, and too slow **[assumed]**
- **The banner:** on the victory screens of both games, under or behind the winner
- It must never be unclear whose cards are whose. Card backs and the edge of the table keep the plain player color
- Everything that moves stops with Effects off, and when the device asks for less motion. Then the plain color stands in (`plain` in the data)
- Speed: each of them draws 14 small pictures a second, only while it is seen. Two at once on a head to head screen have to stay smooth on a phone

## Choosing colors for the character
Under You, **Colors** (`design/feel/color-picker.js`, pictures `design/phase-9/you-*`). Replaces the field of color without gaps:
- **Palette:** separate squares, a row for each hue, light to dark. On top the square you have, its name and its code, which can be typed too. Every color has a name
- **Color Wheel:** a second page with a wheel and a slider for brightness. Also with the arrow keys. A mixed color says "Near" and the closest name
- Below the palette, a row of nine for each special color you own. Those shades move on the character. Saved as `#color~name`
- On an upright phone your character, the player colors and the tabs stay on top while the rest scrolls

## As built
- `src/data/name-colors.json`: names, tasks, prices, shades and the plain color of each. `src/profile/colors.ts`: what counts for the tasks, and `dressed`, which says what others see of somebody
- `src/ui/feel/dyes/`: everything that is drawn. `patterns.ts` names and frames, `films.ts` what moves over a character, `eyes.ts`, `around.ts`, `banner.ts`. `wardrobe.ts` paints each of them once, when it is first needed, and `Dyed.tsx` has the pieces the screens use: `Dyed` for a name, `Around`, `Banner`, `Swatch`. In the code a special color is called a dye, because "color" is the player color
- A table never believes a device about a special color. It looks it up in the profile, and a shade that somebody does not own stands still on them. Tests: `src/online/dyes.test.ts`, `src/profile/colors.test.ts`, and `src/browser/colors.test.ts` with a real browser
- A player color takes off a special one, except for the Champion **[assumed]**
- The banners hang on both sides of whoever has won. If several have won together, each has one behind the head. In Warot they hang on both sides of the crown when you win, and behind the picture of the other when they do. In the hall at the end of a tournament all five are the winner's. Somebody without a special color has banners in their player color **[assumed]**
- On the victory screen the Champion's own crown is left out, because the winner's crown lands there **[assumed]**
- Measured on a phone with a slow processor (four times slower than this computer): 60 pictures a second with two special colors in a head to head, and on the page Unlocks
