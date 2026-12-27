# Phase 0: Foundation

The parts both games share. Nothing is playable yet. This brief is the approval: ask any questions first, all together, then build.

## Build
1. **Project:** TypeScript, Vite, React and Vitest, in the folder layout from `CLAUDE.md`. Commands to run, test and build. Git connected to Wyatt's GitHub repo.
2. **Tarot `Card`:** the pixel card in `docs/UI.md`, matching `design/card-lab.html`, for both games. Fonts follow `docs/FONTS.md`. The look must be swappable.
3. **Playing cards:** the pixel deck for each game, with Jokers, and both kinds of card back. Follow `docs/PLAYING_CARDS.md`. The look must be swappable.
4. **Main menu:** split screen. Left half Taroker in blue, right half Warot in red. Each has its name in the Most Wave lettering, one line of description, a fan of three cards and a Play button that opens a "Coming soon" screen. Along the bottom: Cards, Settings.
5. **Card gallery:** switch between Taroker tarots, Warot tarots and playing cards. On a phone, swipe sideways through the cards. No page scrolling up and down.
6. **Preview:** whole picture on the left, name and full text on the right, with previous and next. Warot also shows the perk slots with their suit names. Aces show the line of text in `docs/PLAYING_CARDS.md`. Hover or click with a mouse; tap or press and hold on a phone.
7. **Settings:** Show card text, on or off. Remembered on the device.
8. **"Turn your phone sideways"** screen when a phone is held upright.
9. **Old build:** if `reference/old-taroker/` exists, find its full lists of Constellations, Rituals, Burdens and Tarots. Save them as Markdown in `docs/rules/source/` and report where they disagree with `docs/rules/TAROKER.md`. Do not change any rules.

## Leave out
Any game rules, star levels, attaching perks, shop, sound, animation beyond simple fades.

## Test
- Every card fits its text in both games, at 60, 90, 230 and 480 px wide
- No picture is cropped
- No smooth corners, blurs or gradients anywhere
- Every screen at 1440x900, 844x390 and 667x331

## Done when
Wyatt can open the gallery on his computer and his phone, read every card, and turn the text band off and on.

## End report
What was built, a short test list for computer and for phone, exact steps for opening it on a phone over the same Wi-Fi, assumptions made, then questions.
