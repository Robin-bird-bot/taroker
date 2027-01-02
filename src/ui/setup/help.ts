/*
 * What the little question marks say, by the name on the screen: what the setting is, and then what each choice does.
 * A setting that explains itself has none. Wyatt's words, from design/feel/question-marks.js.
 */
export interface Help {
  what: string
  choices?: readonly (readonly [name: string, does: string])[]
}
export const HELP: Record<string, Help> = {
  // ---------- The settings of this device ----------
  'Private Sounds': {
    what: 'For playing next to each other. Decides if your sounds can give away your secrets.',
    choices: [['Off', 'Sounds may differ, like a higher note for a better gem.'], ['On', 'Anything only you should know, like gems and hidden perks, sounds the same or stays silent.']],
  },
  Effects: { what: 'How much moves on the screen.', choices: [['Full', 'Every particle, flash and shake.'], ['Calm', 'Fewer particles and softer flashes.'], ['Off', 'No moving effects.']] },
  'Bot reactions': { what: 'How computer players react to what happens.', choices: [['Off', 'They keep quiet.'], ['Pictures', 'A small picture beside them.'], ['Both', 'A picture and a few words.']] },
  'Your cards': { what: 'How your hand lies on the screen.', choices: [['Fan', 'Curved, like in a real hand.'], ['Row', 'Straight, side by side.']] },
  'Played hands': { what: 'How solid played hands look. Lower lets more of the sky show through.' },
  Sky: { what: 'How bright the constellation behind the table is.' },
  Planets: { what: 'How planets look in the sky.', choices: [['Turning', 'They slowly spin.'], ['Still', 'They look like the drawings on the cards.']] },

  // ---------- Taroker ----------
  'Last round': { what: 'The game ends after this round, and whoever has the most victories wins.', choices: [['Off', 'The game goes on until someone has enough victories.']] },
  'Turn timer': { what: 'How long a turn may take. When it runs out, the cards you picked are played, or your best single card.' },
  Alternates: { what: 'Tarots of another kind. Each does something else, and gives you a Burden.', choices: [['Off', 'None of them, and no Burdens.'], ['Rare, Normal, Common', 'How many Alternates are in the deck.']] },
  Points: { what: 'Each point adds or removes one copy of a Tarot in everyone’s deck.' },
  'Rituals to pick from': { what: 'How many Rituals you hold after winning a round.' },
  'After a lost round': { what: 'How many Rituals you hold after losing a round.' },
  'Altar places': { what: 'When the three places for Rituals open.', choices: [['One by one', 'One more each round.'], ['All open', 'All of them from the first round.']] },
  'Places that stay locked': { what: 'Altar places that never open in this game.' },
  'How the chances move': {
    what: 'How the chances change during a game.',
    choices: [['Set', 'The same every round.'], ['Increasing', 'Rarer kinds get likelier each round.'], ['Ascending', 'Any constellation may turn into a rarer kind.'], ['Mixed', 'Both together.']],
  },
  'How wild the sky is': { what: 'How often rare constellations come.', choices: [['Calm', 'Almost never.'], ['Normal', 'Now and then.'], ['Wild', 'Often.'], ['Chaos', 'Almost every round.']] },

  // ---------- Warot ----------
  'Cards per player': { what: 'Each deck is this many random cards from a full deck of your own.' },
  'Mana limit': { what: 'The most mana you can hold at once, all colors together.' },
  'Winner picks from': { what: 'After winning a round you keep one perk or Tarot out of this many.' },
  'Loser picks from': { what: 'After losing a round you keep one perk or Tarot out of this many.' },
  'Time to place cards': { what: 'When it runs out, random cards are placed for you. The bar shows for the last 10 seconds.' },
  'Tarots at once': { what: 'How many Tarots you can have active. A new one after that replaces an old one.' },
  'Empty slots per spell': { what: 'Each spell you own also adds this many empty slots. More empty slots mean fewer spells each round.' },
  'Spells each round': { what: 'How many slots you draw each round. A slot holds a spell or is empty.' },
  Place: { what: 'Where the auction is held. Only the look changes.' },
  'How often': { what: 'How many rounds pass between auctions.', choices: [['Everyone once', 'After everyone has played everyone else once.']] },
  'Lots with two players': { what: 'How many things are for sale. Each extra player adds one more.' },
  'Minimum bids': { what: 'Each lot needs a total bid of at least this much.', choices: [['Off', 'Any bid can win.'], ['On', 'A lot below its minimum is not sold.']] },
  'Bids per turn': { what: 'How many gems you can bid before the next player’s turn.' },
  'False bids': { what: 'Bids worth 0 that look real to everyone else. You get this many each auction.' },
  Spoils: { what: 'Cards you get for losing a round. They are played during the auction.' },
  'Spoils for a loss': { what: 'How many Spoils a lost round gives.', choices: [['Auto', 'Two with up to three players, one with more.']] },
  'War items': { what: 'Plans, banners and battlefields. They are used once, before cards are placed.' },
  'War items at the start': { what: 'How many random War items everyone begins with.' },
  'War items each round': { what: 'How many War items you can play in one round.' },

  // ---------- The stats ----------
  'Win rate': {
    what: 'How many of the rounds you used it in were won.',
    choices: [['The line', 'Your average over all rounds.'], ['Faded', 'Used fewer than 10 times, so it says little yet.'], ['Best win rate', 'The more rounds behind a rate, the more it counts for the order.']],
  },
  Lanes: {
    what: 'Where you put your cards.',
    choices: [['How often', 'Where each card goes. A row adds up to 100%.'], ['Win rate', 'Rounds won with that card in that lane. Orange is above your average, blue below.']],
  },
}
