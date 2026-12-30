# Playing together

Decided with Wyatt, 29 December 2026. Both games. Look and clicks: the front door of `design/table-prototype.html`, where the friends are pretend. How to put it online: `docs/ONLINE.md`.

## The front door
- **First screen:** Taroker, Warot, a button with your own name and portrait, and Join a Room
- **After choosing a game:** Alone, or With Friends. Alone goes where it always went: Taroker to its setup screen, Warot straight into a game
- **You:** a name of up to 12 letters, numbers, spaces, `'` and `-`, one of the 22 characters, a colour, and whether you sit at the table in that colour or in the colours of your card. Without a name you are called after your character. Remembered on the device

## A room
- With Friends makes a room at once. It has a **code of four letters** (consonants only, so it never spells a word), a **QR code** and **Copy Link**. All three lead to the same place: `<address>/KWTZ`
- Opening the link or scanning the code goes straight into the room. Someone who has never played gets a name and portrait to change later, not a form to fill in first
- **Seats:** Taroker 2 to 4, Warot 2. Everyone sits at the table with their table portrait. Seats without a person are computer players, shown dark with a small chip. The host can add and remove them. A person who joins takes the place of a computer player, or a new seat if there is one
- **The host** is whoever made the room: a small crown. Only the host changes the settings and starts. The others can open the settings and look, with every button dead. If the host leaves, the person who joined next becomes host
- **Two people can be the same character.** Colours are different for everyone: you get your own colour if it is free, otherwise the next free one, for that room only
- A full room says "That room is full". A room whose game has begun says "That game has already started". A wrong code shakes and empties the boxes
- When a game ends, Play Again brings everyone back to the same room with the same settings

## During a game
- **You always sit on the right of your own screen,** as when playing alone. The others keep the order of turns: the player after you comes first. Your own name reads "You", the others see your name. No text may still say Ash, Vesper or Rook for a person
- Everything secret stays secret: hands, decks and their order, the next Constellation, face-down cards, Subterfuge, what someone is choosing. A player's device is never sent anything it may not show, not even hidden in the data
- **Everyone chooses at once** at the altar and on the theme screen, as in the rules. You only see who is still choosing. The game goes on when the last one is done
- **Computer players** run on the server and think as long as they do now
- **Turn timer:** the server keeps the time (`SETUP.md`). It starts when that player's device has finished showing what came before, or after 8 seconds at most. It also runs while someone chooses in the middle of a turn. Standard: off. In a room without a timer nobody is ever forced to hurry, except when their connection is gone

## Losing the connection
- The device tries again by itself, at once and then every few seconds. The table is dimmed with a plug and "Reconnecting". Coming back shows the game as it is now
- The others see that player's portrait turn grey with a plug beside the name. **After 30 seconds the computer plays on for them,** and the plug becomes a chip. The moment they return, they are back in charge, also in the middle of a turn
- Locking the phone, switching apps and reloading the page all count as losing the connection. Coming back always leads into the same seat
- Leaving on purpose (Back, with a question first) gives the seat to a computer player for the rest of the game
- When nobody is connected the room waits. It is deleted 24 hours after the last action

## Not now
Accounts, friends lists, strangers, watching, joining in the middle of a game, chat, reactions, and carrying coins or decks online.
