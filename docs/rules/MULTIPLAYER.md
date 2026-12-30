# Playing together

Decided with Wyatt, 29 December 2026. Both games. Look and clicks: the front door of `design/table-prototype.html`, where the friends are pretend. How to put it online: `docs/ONLINE.md`.

## Getting there
- First screen, main menus and every window: `../MENUS.md`
- **Multiplayer** in a game's main menu shows the open tables of that game and a New Table button. When none are open, it makes a new table right away
- **You:** a name of up to 12 letters, numbers, spaces, `'` and `-`, one of the 22 characters, a colour, and whether you sit at the table in that colour or in the colours of your card. Without a name you are called after your character. Remembered on the device

## A table
On screen it is always called a table. In the code, and in the rest of this file where it helps, a table with its people is a room.

- **Open tables:** every table of this game that is waiting for people. Each has the host's name ("Sam's Table") and portrait, the game, a small square portrait for everyone sitting there, and an empty square for every free seat. Touching it sits you down. The list changes by itself while you look at it. Newest at the bottom. With nothing open it says "No open tables yet"
- A table is on the list while its game has not begun, someone is connected, and at least one seat is free. A computer player's seat counts as free. It comes back on the list when a game has ended and everyone is back at the table
- **QR code and Copy Link** are on the table itself, for people who do not have the address yet. Both lead straight to that table: `<address>/t/<id>`, with ten random letters and numbers that nobody has to read or type. There is no code to type anywhere
- **Password:** standard off. The host can type one at the table, up to 12 characters without spaces, any time before the start. The list then shows a lock, and touching the table asks for the password. Capital letters make no difference. A wrong one shakes and empties the box. The QR code and the link go in without it, because the host gave them. People who are already sitting stay
- The password is a party password and is shown as plain letters while typing. It is only ever sent to the host. The list says that there is one, never what it is
- Opening the link for the first time goes straight to the table. Someone who has never played gets a name and portrait to change later, not a form to fill in first
- **Seats:** Taroker 2 to 4, Warot 2 to 4. A new Taroker table begins with three computer players, a new Warot table with one. From three seats on a Warot table is called "Warot Tournament" (`WAROT.md`). In Warot a new person takes the computer player's place first, then a new seat, until four sit there. Everyone sits at the table with their table portrait. Seats without a person are computer players, shown dark with a small chip. They are called after their character (`../TABLES.md`, "Names") and never have the character of somebody at the table; if that person arrives later, the computer player becomes someone else. The host can add and remove them. A person who joins takes the place of a computer player, or a new seat if there is one
- **The host** is whoever made the table: a small crown. Only the host changes the settings and the password, and starts. The others can open the settings and look, with every button dead. If the host leaves, the person who joined next becomes host
- **Two people can be the same character.** Colours are different for everyone: you get your own colour if it is free, otherwise the next free one, for that table only
- Someone who comes too late, by the list or by a link, sees "That table is full", "That game has already started" or "That table is gone", and then the list
- When a game ends, Play Again brings everyone back to the same table with the same settings and password

## During a game
- **You always sit on the right of your own screen,** as when playing alone. The others keep the order of turns: the player after you comes first. Your own name reads "You", the others see your name. No text may still say a computer player's name for a person
- Everything secret stays secret: hands, decks and their order, the next Constellation, face-down cards, Subterfuge, what someone is choosing. A player's device is never sent anything it may not show, not even hidden in the data
- **Everyone chooses at once** at the altar and on the theme screen, as in the rules. You only see who is still choosing. The game goes on when the last one is done
- **Warot starts and goes on only when both are ready.** Before the first Tarot choice and after every round both see the head to head screen (`../FEEL.md`). A click says "I am ready": a small Ready sign appears on that player's side, on both devices. When both are ready it goes on for both at the same moment. A computer player is always ready. Someone who has lost their connection counts as ready once the computer plays for them. Nobody is hurried otherwise
- **What others see of your hand (Taroker):** how many cards you hold and which **places** in your hand are raised, as you raise them (`../FEEL.md`, "Taroker: whose turn, and what the others do"). Only during your own turn. A device sends the places at most five times a second, with the number of the state they are for. This is not part of the game: the server passes it on without storing it, checks only that it is a list of places that exist, and drops it when it is late. **Never which cards they are, and never Tarots.** The places are those of your own order, so moving cards around tells nobody anything
- **Warot Tournament:** two rounds run at the same time in one room. Everyone gets their own round, and of the others only what is on the board: rounds won, cards left, Tarots. Nobody ever gets another round's cards. The board waits for the slower round. A click on the board is only for your own screen; the head to head after it waits until both are ready, as always. A player who leaves is played on by the computer. Someone who is out may leave without anyone noticing
- **Between Warot's rounds** both pick a card and place perks at the same time, on one screen, and wait for each other only once, after Ready (`WAROT.md`, "Between rounds"). You do not see what the other one is doing
- Card backs show whose card it is: every device draws them in the owner's colour
- **Computer players** run on the server and think as long as they do now
- **Turn timer:** the server keeps the time (`SETUP.md`). It starts when that player's device has finished showing what came before, or after 8 seconds at most. It also runs while someone chooses in the middle of a turn. Standard: off. At a table without a timer nobody is ever forced to hurry, except when their connection is gone

## Losing the connection
- The device tries again by itself, at once and then every few seconds. The table is dimmed with a plug and "Reconnecting". Coming back shows the game as it is now
- The others see that player's portrait turn grey with a plug beside the name. **After 30 seconds the computer plays on for them,** and the plug becomes a chip. The moment they return, they are back in charge, also in the middle of a turn
- Locking the phone, switching apps and reloading the page all count as losing the connection. Coming back always leads into the same seat. Opening the address itself also goes straight back into a game you are still part of
- Leaving on purpose (Back, with a question first) gives the seat to a computer player for the rest of the game
- When nobody is connected the room waits. It is deleted 24 hours after the last action

## Not now
Accounts, friends lists, matching with strangers, watching, joining in the middle of a game, chat, reactions, and carrying coins or decks online.
