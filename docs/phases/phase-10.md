# Phase 10: playing together, and the characters

Wyatt wants to test with friends on 30 December. **Work in the order below and stop at any checkpoint if time runs out:** after every step there is something online that works. There is no plan to approve, so do not use plan mode. Ask Wyatt questions whenever something is unclear, also in the middle.

If phase 6c is not finished: finish the step you are on, commit, tell Wyatt which steps are left, and start here. Go back to them after step 5.

## Files
| What | Where |
|---|---|
| Rules for rooms, seats, lost connections | `docs/rules/MULTIPLAYER.md` |
| Cloudflare: Wyatt's part, configuration, limits | `docs/ONLINE.md` |
| Portraits: sizes, movement, where they sit | `docs/TABLES.md`, "Portraits" |
| The new screens | `docs/TABLES.md`, "The front door and the room" |
| Portrait pictures | `public/art/portraits/` |
| Readable code from the prototype | `design/feel/front-door-and-room.js` and `.css`, `portraits.js` and `.css` |
| Pictures | `design/phase-10/` |

The prototype opens on the front door. Its friends are pretend: two of them walk in after you make a room, and the code for Join a Room is always KWTZ. In a game, the Test panel can make someone lose their connection.

## Build
### 1. Put today's version online
Follow `docs/ONLINE.md` with only the app, no rooms yet. Ask Wyatt for his part right at the start, so it does not hold things up later. Open the address on a computer and a phone. **Checkpoint: this is the safety net for tomorrow.** Everyone can open the link and play against the computer.

### 2. Characters and front door
- The 22 characters and six colours, the table portraits with their movement, square portraits everywhere else
- What a character does when they play a hand: leaning in, and the little picture that rises. In a room everyone sees it
- The Magician as the icon in the browser tab
- First screen, Alone or With Friends, You, Join a Room, the room itself, still without a server
- Put it online. **Checkpoint**

### 3. The room server
- `src/online/room.ts`: the room as plain TypeScript without anything from Cloudflare: who sits where, host, settings, starting, whose answer is awaited, what each player may see, computer players, time. Input is a message, a clock and a random seed; output is the new state and messages to send. This is where the tests go
- `server/index.ts`: a thin shell around it. The Worker makes rooms and passes connections on. The Durable Object holds the sockets, the clock and the storage
- Making, joining, leaving, seats, host, settings, colours. **Checkpoint: friends can sit in a room together**

### 4. Taroker online
- The server runs the same rules as the app. Devices send actions and get back what `viewFor` gives them
- **One seam in the app:** the table talks to a game through one small interface with two versions, one that runs on the device and one that talks to a room. The table must not know which it has
- Go through every place where someone chooses: altar, themes, targets, Tome of Morphing, Sigils, giving cards, deciding hands after a tie. **Checkpoint: this is what matters most for tomorrow**

### 5. Lost connections
- Coming back, 30 seconds, computer takes over, host leaves, room sleeps and wakes. The turn timer on the server. **Checkpoint**

### 6. Warot online
- The same room and seam, two seats. Placing cards, choices during the other player's turn, picking cards between rounds. **Checkpoint**

## How it talks
- One WebSocket per device. Messages are small JSON objects with a `type`. Suggested: from the device `hello`, `seat`, `settings`, `start`, `action`, `shown`, `leave`; from the server `room`, `view`, `refused`
- Every state has a number that goes up. An `action` names the number it was made for, so a double tap or a late message is refused instead of played twice
- A `view` carries what this player may see and what has happened since the last one, so the device can animate it. A device that falls behind plays its waiting animations faster and jumps to the end when more than three are waiting
- `shown` tells the server that the animations are over. Only the turn timer and the thinking time of computer players look at it, and they never wait longer than 8 seconds
- On joining, a device gets a secret random key for its seat and keeps it with the room code. The key brings it back to its seat. If that seat is connected right now, for example from another tab, the new one joins as a new person; that also makes testing on one computer possible
- `hello` carries the version of the app. If it differs from the server's, the device reloads itself once

## Rules that are easy to get wrong
- **Never trust the device.** The server checks whose turn it is, whether the action is allowed, that settings come from the host and are within the limits in `SETUP.md`. Names are cut to 12 allowed characters and always shown as text, never as HTML. Refuse messages over 16 KB and more than 20 a second
- **Never send too much.** The prototype and an early version may hide a card on screen while it is still in the data. Test the data, not the screen
- **The log is seen by others too.** Each line must exist in a version for the player it concerns and one for the rest. What a card was discarded or looked at must not leak that way, nor through the seed: the seed never leaves the server
- **Random numbers** only from the seed in the state, also on the server
- **Names.** Search both games for texts with Ash, Vesper, Rook, You or "your opponent" and build them from the seat. "You won the round" on one screen is "Sam won the round" on another
- **Everything that depended on one person at the table:** skipping a show, the pause until you click, speed, fan size. These belong to a device, not to the game. Skipping on one phone must not skip on another, and nobody waits for someone who has not clicked
- **Computer players and alarms:** an object has one alarm. Keep a list of what is due in the state and set the alarm for the first. A sleeping or restarted room must carry on where it was: nothing important may live only in memory
- **A new version while people play** can cut connections. They must come back into the same game. Do not deploy during Wyatt's test
- **Phones:** keep the screen awake during a game where the browser allows it. When the page becomes visible again, connect at once instead of waiting for the next try

## Test
- 200 whole online games of each kind without Cloudflare, by computer players acting as devices, with random lost connections, double and late messages, and players who leave. All finish, and no device ever has a different idea of the score than the server
- **Secrets:** give every card in a game a mark, then look for the marks of hidden cards in every message to every player, over 200 games with all Tarots, Rituals and Constellations
- Two, three and four windows on one computer (`npm run online`), then the real thing: a computer and at least two phones, one of them not on Wi-Fi
- Lock a phone during its turn, during someone else's turn, at the altar and during a reveal. Close the tab. Reload. Turn off Wi-Fi for ten seconds and for a minute
- The host leaves in the room and during a game
- Alone still works as before, also without a connection

## Leave out
Everything under "Not now" in `MULTIPLAYER.md`, computer difficulty and behavior, the final look of menus and endings, tutorials.

## Done when
Four people in one room, on their own phones and computers, scan the code, play a whole game of Taroker, and one of them can lock their phone and come back. The same for two people in Warot.

## End report
The address, what was built and which checkpoint was reached, a short test list for tomorrow, what is known not to work yet, assumptions made, then questions.
