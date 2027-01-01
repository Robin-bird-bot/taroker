# Names in the code and files
The prototype has its pictures built in under these names. The files are in `public/art/warot/`.

| Name | Files |
|---|---|
| `TOMES[spell]`, `TOMEBACK` | `tomes/<spell>.png`, `tomes/back.png` |
| `GEMS[0, 25, 50, 75, 100]`, the pouch | `gems/false, green, blue, purple, gold.png`, `gems/pouch.png` (white cloth, coloured in CSS) |
| `PACKART[pack]`, `PACKN[pack-x-y]`, `PACKD` | `packs/<pack>.png`; `packs/names/<pack>-<how many>-<seen>.png`, the strip along the bottom, 29 pixels high; `src/data/warot-packs.json` |
| `SPART[spoil]` | `spoils/<spoil>.png`, `spoils/back.png` |
| `WRART[item]`, `PLART[item]` | `items/<item>.png` the card, `items/back.png`; `items/signs/<item>.png` the small sign on the table. Battlefields have no picture: the code draws them (`BFLOOK`, `BFX`) |
| `BANART` | `banners/<banner>.png` the cloth, `banners/pole.png`, `pole-dark.png` |
| `LOOT`, `BELLART` | `loot/` |
| `VSWORD[colour]`, `[colour]-s` | `swords/<colour>.png`, the smaller one `-s` |
| `TOMEFX`: `PIC`, `SYM` | `spells/` |
| `SPELLS`, `WARS`, `BF`, `SPOILS`, `PACKS`, `WS0` | `src/data/warot-*.json` |
