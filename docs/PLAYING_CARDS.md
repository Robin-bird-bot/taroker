# Playing cards and card backs

Pixel art on a 100 x 140 grid, shape 5 : 7. **One flat colour per card**, no shading. See `design/playing-card-suits.png`, and `design/phone-size-test.png` for how they sit beside the tarots.

## Fronts
`public/art/playing/pixel/<game>/<suit>-<rank>.png`, for example `taroker/cups-K.png`. Ranks are A, 2 to 10, J, Q, K.

**Under the number** in each corner is the suit's own symbol: a sword, cup, wand or pentagram. **The middle** uses plain marks that are easier to count: Swords are diamonds, Cups are circles, Pentagrams are stars, Wands are crosses.

- **2 to 10:** as many marks as the rank
- **Taroker Jack, Queen, King:** a bar across the middle with the card's value, 11, 12 or 13, and that many marks split above and below it. No figures
- **Warot Jack, Queen, King:** two figures turned to the side, split by a slanted sash with the suit's marks on it
- **Taroker Ace:** the big suit symbol inside a ring of 11 marks, because it is worth 11
- **Warot Ace:** a broken crown, because it beats every face card
- **Jokers:** a skull, `joker-1.png` (red) and `joker-2.png` (black)

The preview for Aces adds a line of text:
- Taroker: "Worth 11. Plays before a 2 or after a King."
- Warot: "Beats Jacks, Queens and Kings. Loses to every number card."

## Backs
- `<game>/back.png`: playing cards. A pattern and border with an empty middle
- `<game>/tarot-back.png`: tarots, 100 x 165. The word Tarot over the game's sword. `tarot-back-plain.png` has the word only. See `design/tarot-backs.png`
- The two are different so the decks can be told apart face down
- Based on Wyatt's printed backs in `reference/card-backs/`

## Good to know
- **Loose icons** for buttons, perks and labels: `public/art/playing/pixel/icons/<suit>.png`. White on clear; use as CSS masks to colour them. Always use these symbols to name a suit. The plain marks are only for the middle of the cards.
- **Themes:** the look of a deck is a folder of images with these same names. The shop will sell more folders. Game code only ever knows rank and suit.
- Give every card image a text label, such as "7 of Cups".
- `tools/pixel_cards.py` draws all of them and can be changed to make new designs.

| Suit | Was | Taroker | Warot |
|---|---|---|---|
| Pentagrams | Hearts | red `#c51108` | red |
| Cups | Clubs | blue `#1053b2` | black |
| Swords | Spades | black `#2a2532` | red |
| Wands | Diamonds | purple `#7a1fa8` | black |
