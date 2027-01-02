# Tickets, bounties, the shop and packs

Decided with Wyatt, 1 January 2027. Both games share one balance, one shop and one collection. How it looks, moves and sounds: `design/table-prototype.html`, copy it. Code: `design/feel/shop.js`, `shop-tent.js`, `shop-pack-opening.js`, `shop.css`. Pictures: `design/phase-9/`. All prices and amounts: `src/data/shop.json`, and nowhere else, because **they will be tuned in playtesting.**

## Tickets
Tarot tickets, "tickets" on screen. **Only earned by playing. Never for real money.** No text may hint at that.

| For | Tickets |
|---|---|
| Finishing a game, either game, also a lost one | 10 |
| Winning it | 20 more |
| The strongest opponent at the table **[assumed: once for each game, not for each opponent]** | Easy bot 0, Normal bot 5, Hard bot 15, a person 15 |
| Warot for two (Wyatt, 1 January 2027) | 1.5 times as many of all of these: 15 for finishing, 30 more for winning, 0, 8, 23 or 23 for the opponent. Halves are rounded up. Tournaments bring the usual number |
| A bounty | easy 20, medium 45, hard 90, weekly 400 |
| The very beginning **[assumed]** | 100, enough for a first pack |

- A game counts when it ends by its rules. Leaving early earns nothing. If the computer took over for you and you came back, it counts
- After a game the amount flies into the balance on the last screen, with the coin sound. Bounties that were finished say so there too, in one short line each
- Balance in the menu, top right, and in the shop

## The bounty board
Opens from the main menu, top right, with a small green number for those that can be collected. Six notes a day on a wooden board: for each game one easy, one medium, one hard. New ones at midnight of the player's own time. The lists: `src/data/bounties.json`. `{a}` is an archetype from `bot-archetypes.json`; take the names from there, because training may have changed them.
- **Weekly** (Wyatt, 1 January 2027): two more on a board of their own above the others, one for each game, much bigger and much better paid. New ones every Sunday at midnight of the player's own time. `weekly` in the data
- **A red ! on the button flashes when there are new ones,** until the board was opened. The green number for those to collect stays
- The same ones for everybody: they come from the date
- They count by themselves while you play, in every mode, alone and with friends. Bounties with a number show a bar
- **Collect** pays. What was not collected by midnight is paid out by itself the next time the app opens **[assumed]**
- Every text on the list needs a rule that counts it, and a test. If one cannot be counted exactly as it is written, ask Wyatt, do not bend it

## Where things are kept
Everything you own, your tickets, decks, looks and stats together are your **profile.**
- **On the server,** one small Durable Object for each profile, found by a long random number that the device made up and keeps together with a secret. No account, no email, no password. The device keeps a copy, so that the menu opens without a connection
- **The server decides** what costs what, what is in a pack, whether something is golden, and what you own. The device only asks. So nobody gets tickets twice by reloading, and nothing is lost when the connection breaks while buying: the answer to the same request is the same
- Games alone run on the device. It reports how they ended, and the server pays at most for as many games as could have been played since the last report **[assumed limit: one a minute]**. Without a connection the reports wait on the device. That can be cheated by somebody who tries; for now that is fine, because nothing in it touches other people. **Ranked will need more, so keep that part in one place**
- **Moving to another device:** with a username and a passcode, `PROFILES.md`. The code of eight letters is gone
- Free plan: save once after a game and once after a purchase, never while playing. Check what is used per day against `ONLINE.md` and write it in the report

## The shop
A tent at night, a counter with candles, and one of three who sell. Four signs at the top: **Daily, Unlocks, Cosmetics, Packs.** Warot is red, with a burning town outside where small figures fight; Taroker is purple, with the moon.

**Righty** sells for Warot, **Lefty** for Taroker, on Daily, Unlocks and Cosmetics. **The Oracle,** an old carnival machine, sells the packs in both. Names are never written on the screen **[assumed]**.
- Pictures: `public/art/shop/keepers/`, sheets of 7 frames of 176 x 160: four at rest, one with eyes shut, two for talking. Righty has five poses, Lefty four. A new pose each time the shop opens, somebody buys, or somebody clicks. The smoke and the twinkle around the ball are drawn on top (`keeperUp`)
- The Oracle has two sheets for each game: how she looks without light, and where the glow is. Her eyes and the ball take the color of the pack the mouse is on
- **Changing between Packs and the other two:** the old one sinks behind the counter, then the new one comes up, a little too high and back. About 0.9 seconds, then the greeting. Daily to Unlocks: the same one stays, no new greeting (`shopTab`, `SHP.sl`)
- **The bell** on the counter wobbles, rings, and brings a new greeting. It also lets go of what was chosen
- **What they say:** `src/data/shopkeeper-lines.json`, Wyatt's words, do not change them. `{character}` is a random Tarot without a capital The, `{player}` **the name the player has chosen,** never the character, unless they have none, `{gibberish}` random letters, `{oddName}` one from the list. Typed out letter by letter. Never the same line twice in a row, and most of a list is used before one comes again (`sayK`). The Oracle has a voice: a broken engine that shapes the words (`orcVoice`)
- `boughtSpecial` is for the special name colors under Unlocks
- `afterManyGames` (Righty): one of these as the greeting when somebody has played five or more games since the last visit **[assumed: five]**
- Righty's sheets `k-party-back.png` and `k-party-wrist.png` are new: her hand under the chin is now Lefty's, mirrored

**Daily** (open since A 1.0): four cards for decks, the same for everybody of that game, new at midnight of the player's own time. Warot: a Tarot, a perk, a spell, a War item. Taroker: a Tarot, a Ritual, an Alternate, a playing card. Prices: `single`. As often as you like until you have four of it.
In Taroker below them **the day's Alternates,** the pack of that day's Burden, **at most three a day** (Wyatt; `dayPack`). "3 left today", then Sold Out. The server counts. A pack where the choice is still open opens again on Daily too.
**Unlocks** has only the special name colors: `NAME-COLORS.md`.
**Cosmetics** has a tab of its own. Empty shelves and the swinging sign "Out of Stock" until the next update (`open.cosmetics`). Later they change every week, on a Wednesday, not together with the bounties.
**Packs:** below.

- Everything can be bought with one click on the thing and one on Buy. The shopkeeper's speech bubble says what it is and holds the button. Too few tickets: the button is dead
- No button in the app starts with "Test". Those are only in the prototype

## Packs
**No Mystery Pack and no art packs for now** (Wyatt): they wait for the cosmetics. The day's Alternates have moved to Daily.
Rows of four, scrolled up and down; a small arrow on the frame as long as there is more below. `shop.json` has them all, `shelf` says which in what order.
- **Wrappers:** `public/art/shop/packs/`, one file for each, frames of 112 x 190 side by side. Packs with more than one picture fade from one to the next, about every three seconds, each at its own time. Show them only in whole steps of their size, so that the pixels stay square
- **What can be inside:** only cards you can still have more of. **Four copies of each card at most,** counted with the ones in the same pack. If nothing is left the pack cannot be bought, and she says so
- `draw` and `keep`: you see all of them and keep some. **Until you have chosen, the pack waits:** after a reload the same cards are there again, when Packs is opened
- **Alternate Pack** (was Burden Pack): one Alternate of any Burden. **The day's Alternates,** on the Daily page: draw three of that Burden, keep one. It goes round by date: `burdenOrder`
- **Suit** and **Quads:** first luck picks the suit or the rank, then the cards
- **War Chest:** one of each kind
- **Golden:** one Tarot in twenty, from any pack with Tarots, is golden. It counts as a normal copy, and its golden picture is yours from then on. Only packs have them. `DECKS.md` says where it is switched on. Diamond ones come with Ranked, later

### Opening one
Code: `shop-pack-opening.js`. Pictures: `design/phase-9/pack-opening.jpg` (Tarot with a golden one, Hexed, War Chest, Item).
1. It flies off the shelf, turns over once and lands. It floats until it is clicked
2. It shakes, harder and harder, and things fly into it. **With a golden Tarot inside, the light turns golden halfway**
3. It tears along the top. Light comes out, a wave runs over the screen
4. The cards come out face down and fly to their places, the empty pack drops away
5. One after the other is turned over, each a note higher. A golden one, or the only one in a pack, trembles first
6. Packs with a choice now ask for it
- Every kind has its own sky, symbols and sound: `OPKIND`. In an Alternate Pack the light goes through all five colors until it tears, then it shows which one it is
- **A second click skips everything.** With Effects off, or less motion: no show at all
- The show decides nothing. What is inside was saved before it begins

## How it is built
Everything is in `src/ui/shop/`. What can be bought and what is in a pack is decided in `src/profile/`, on the server.
- `Shop.tsx`: the screen. `places.ts`: where everything in the tent is. `shop.css`, `opening.css`
- `tent.ts`: the tent, the night, the counter and its candles, painted nine times a second. `town.ts` and `siege.ts`: the burning town and who fights there
- `keepers.ts`: whoever sells, with a clock of their own. `lines.ts`: which line comes next. `Says.tsx`: the speech bubble
- `packLooks.ts`, `PackPicture.tsx`: names, colors and wrappers. The day's Burden is worked out here
- `Opening.tsx`: a pack is opened. `openingSky.ts`: the light and the signs around it, with one entry for each kind. `faces.tsx`: cards from the front and from behind
- Sounds: `src/ui/feel/shopSounds.ts`

**A new pack:** an entry in `packs` and a place in `shelf`, both in `shop.json`, its wrapper in `public/art/shop/packs/`, and what it may hold in `src/profile/packs.ts`. If its wrapper has a new name, give it a show in `openingSky.ts`.

**Without a connection** nothing is sold, and the shopkeeper says so. If the connection breaks after the pack was paid, it waits under Packs and is opened there the next time.

**Tests:** `src/browser/journey.test.ts` goes through all of it in a real browser: a game, a bounty, a pack, a deck, a game with that deck, a name color, another device. `src/browser/shop.test.ts` buys and opens packs in a real browser, with the rules of the real server: every kind of reload, lost requests, lost answers, Effects off. A phone that is four times slower than this computer shows 60 pictures a second in the shop and while a pack opens (1 January 2027).
