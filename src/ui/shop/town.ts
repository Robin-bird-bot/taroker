/*
 * The town that burns outside the tent on Warot's side, with a castle and a church. From design/feel/shop-tent.js. Row after
 * row, with a / between them: a letter is one of the seven colours of the sky, darkest first, and the number behind it says how
 * many. z is sky.
 */
const TOWN = (
  'z164/z164/z164/z164/z164/z164/' +
  'z164/z164/z164/z164/z164/z164/' +
  'z164/z164/z164/z164/z164/z164/' +
  'z164/z164/z164/z164/z164/z38daz124/' +
  'z38daz124/z38daz124/z36a2da3z122/z38daz124/z38daz124/z38daz84af2z37/' +
  'z38daz84af5z34/z38daz84af3z36/z39az84az39/z39az84az39/z38a3z83az39/z37aba2z82a3z38/' +
  'z37aba2z82abaz38/z37aba2z82aba2z37/z37aba2z81acba2z37/z37aba2z81ab2a2z37/z37aba2z81ab2a2z37/z37aba3z80acba3z36/' +
  'z36ab2a3z79ab3a3z36/z36acba3z79ab3a3z36/z36ab2a3z79ac2ba3z36/z36ab2a3z79ab3a4z35/z36ab2a3z78ab4a4z35/z36acba3z78ac3ba4z35/' +
  'z36ab2a3z78ab4a4z35/z36ab2a4z63az12ab5a5z34/z35ab3a4z63az12ac4ba5z34/z35ac2ba4z63az12ab5a5z34/z35ab3a4z63az12ab5a5z13af2z18/z35ab3a4z63az11ac5ba6z12af5z15/' +
  'z35ab3a4z63az11ab6a6z12af3z17/z32az2ac2ba4z3az58a3z9a2b6a7z11az20/z32az2ab3a5z2az58abaz8abac5ba6baz10az20/z32azab4a5z2az58aba2z6ab3a11b2az10az20/z32azab3f2a4z2az57ab2a2z6ab3a2b3ab3ab3az9a3z19/z32azac3f2a4z2az57acba2z6ab16az9abaz19/' +
  'z32azab3f2a4z2az57ab2a2z7b17z8ab2a2z18/z32azab3e2a4z2az56ab3a3z5ab17az7ab2a2z18/z31aba2b4a5zabaz55ac2ba3z5ab17az7acba2z18/z30ab2a2c3ba6b2az55ab3a3z5ab17az7ab2a3z17/z30ab2ab5a6b2az55ab3a4z4ab17az6ab3a3z17/z30ab2ab5a6b2az54ac3ba4z4ab17az6ac2ba3z17/' +
  'z30ab2ab5a6b2az54ab4a4z5a17z7ab3a3z17/z29ab3ac4ba6b2a2z53ab4a4z6ac2bcbc2b2ca4z7ab4a4z16/z29a20z46a3za3c4ba8z2ac2b8a4z7ac3ba4z16/z29ab18az45ab3ab2ab5a5b3azac2b8a4z7ab4a4z16/z29ab18az45ab3ab3a10b3azac2b8a4z6ab5a5z15/z29ab18az45ab3ab3a2b2a2b3ab3azac3b2cbcb2a4z6ac4ba5z15/' +
  'z30a18z46ab22ac2b8a4z6ab5a5z15/z31ac2bab6aba3z48b22ac2b3g3b2a4z6ab5a6z14/z31ac2afab4afa4z48ab21ac2b3g3b2a4z4a2c5ba7z13/z31acaf3abcaf3a3z48ab2cbcbcb3c2b6cbcac5g3c2a4z3ab2ab5a6baz12/z31acaf4a2f4a3z34e6z8ab21ac2b3g3b2a4z3ab3a10b2az12/z31a2f5a2f5a2z31e4d4e4z5ab21ac2b3f3b2a4z3ab3ab3ab3ab3az12/' +
  'z31a2f5a2f5a2z29e3d11e3z2ab21ac2b8a4z3ab15az12/z31a2f5a2f5a2z28e2d8cd7e2acbcb6g2b2c2bcb2cbac2b2cbcbcba4z4b15z13/z31a2f5a2f5a2z27ed7cd6cd5ab9g2b10ac2b8a4z3ab15az12/z31a2f5a2f5a2z26ed5cd6cd8ab9f2b10ac2b8a4z3ab15az12/z31a2g5a2g5a2z24e2d3cd6cd6cd4ab21ac2b8a4z3ab15az12/z31a2g5a2g5a2z23e2d8cd6cd6cabc2bcb3c2bcb3c2bcb2ac5b2c2ba4ez2ab15az12/' +
  'z31a2g5a2g5a2z22ed7cd6cd6cd3ab21ac2b8a4dez2a15z13/e3z10e9z9aca5b2a7z21ed5cd6cd6cd6ab5g2b6g2b6ac2b8a4d2e2zac2b7a3z14/d2e12d8e4z5ac2b10a3z20e2d2cd6cd6cd6cd2ab5g2b6g2b6ac2b8a4d4eac2b7a3z14/d17ad8e2z2a18z19ed7cd13cd5acb4f2c2b3cf2b3cbcac2bcbc3b2a4d5ac2b4c3a3z14/d2cd13ada2d8eac18az5a3z9ed5cd20cdab14a3ba4c2b4gb3a4da2da2c2b7a5z2a3za3z3/d6cd6cdada4d8ac18az4ab3az7ed3cd25ab13ab3ab3ac2b4gb3a4db2dbac2b7a3b2a2b3ab3az2/' +
  'd3cd6cd3ada6d2cd5a18z5ab3az6ed8cd21ab13ab3ab3ac2b4gb3a4bdbadac2b3gb3a3b2a2b3ab3ad2/cd6cd5ada2b2a4d5cd2ac2b2cb4c3a3z6ab3ad3z2ed6cd24ac3b5cbcb2ab3ab3ac2bcb2fcbca4bc4ac2bcbgb2ca3b2a2b3ab3ac2/d4cd6cada2b4a4dcd5ac2b10a3z6ab3ac3d6cd27ab13ab7ac2b8a4bdb2dac2b3gb3a3b12c2/dcd6cd2ada2b6a4d4cdac2b10a3z4d2ab3ac6d20ad10ab21ac2b8a4bdb2dac2b3fb3a3b13c/d5cd4ada2b8a4cd4ac2b3a4b3a3z3dc2ab3ac8d17a3d9ab13ab7ac2b8a4b2c6b7a3b12ac/d2cd6ada2b10a4d3cac2b2ae2aeab2a3z2dc3ab3a2c10d13b2a2d9ab3c3bcb5acb4cbac5bcb3a4b2db2dc2bcb5a3b2cb5c2b2ab/' +
  'd6cdada2b3c2bcb2c2ba4d3ac2bae3ae2aba3d2c4ab3a2c3bc5dc3d10a5d8ab13ab7ac2b8a4b2dc5b7a3b12ac/d7ada2b14a4d2ac2bae3ae2aba3dc4dab3a3c6bdac11da6c4d4ab13ab7ac2b8a4b3dbadcb7a3b12ac/d6ada2b16a4dac2bae3ae2aba3c2bcdb2a6c3bc3ba2bc9bab2a4c4d3ab13ab7ac2b8a4b3dbadcb7a3b12ac/d5ada2b18a5c3ae3a2eaba3c4da9c5da4c3bc4da8bc5dadb5c5b2ab2c2b3ac2b5cb2a4bc8b4c2a3bcbcbcb3c2bac/d4ada2b20a4c2bae5a2ba3c3da10c3bcda4bc6bda9c3bc2dab12ab7ac2b8a4b3dbadcb7a3b6db5ac/d3ada3b3c2b4c2bcb3c2bcba3c2bae6aba3bc2bab2aba6c3baba4c3bc2db2ab2a6c4dbab12ab7ac2bg2b5a4b4dacdb7a3b6ab5ac/' +
  'd2ada3b10a2b11a2c2b2ae4ab2a3c2da12c2da7bc4da12c3bda3b11ab7ac2bg2b5a4b4c4b7a3b4da3b4ac/cd2a3b9a2gba2b10ac2bcba4b2ca3cbda13cda8c3bda13c2da5bcbcb2c2bcab2cb2cbac2bf2cb3ca4b2cbdacdc2bgb3a3c2bda4b3cac/cada2b9ag3bg2ab9ac2b10a3cdb2ab2aba7db2aba5bc2dbab2ab2a7cdab2a3b10ab7ac2b8a4b5dc2db2gb3a3b3db2a3b3ac/a4b9abg3bg2bab8ac2b10a3da15da10c2da15da7b9ab7ac2b8a8bc4b2fb3a3b2da7b2ac/ca2cb3c4b2abg3bg2bac2b4cbac2b10a3da14da11bda15da8b9ab7ac2b8a4bfbfadc2db6a3bda9bac/cab10ag2bg2bgbg2ab7ac3b5c3ba2dbab2ab2aba6bab2aba7db2ab2ab2a7b2ab2a5b3c2b2cabc2b2c2ac2b3c3b2a3b6dc2db2c4a3db2ab2a5bac/' +
  'cab10ag3bgb2g3ab7ac2b10a3cab4cb2cb2cbda12da15da10b8ab7ac2b8a3fbfbfbac4b5a3da12c/cab10ag4f2g4ab7ac2b10a3cab2g3b2cb2cda12da16da11b7ab7ac2b8a3fbfbfbadcbdb5a2da13c/cab15f2b12ac2b4f2b4a3cab2g3b2cb3db2ab2aba8b4cb3cb3cdab2ab2a7b6ab7ac2b8a3fbfbfbac4b5adbab2ab2a7c/cacbc3b2c3ag4b2g4ab3cb2cac2b2c2f2b3ca3cab2f3b2cb2da16b3g2b3cb3da14bc5ab2c4bac3bcb2c2ba3b6adc2dcb3cada15/bab10ag3bgb2g3ab7ac2b4f2b4a3cabcb5cb4ab4cbcb2cb3ab2cg2b3cb3da21b7ac2b8a3fbfbfbacdb2db4da12da3/cab4df2b4agbg2bgbgab4f2b2ac2b4f2b4a3cacb6cb4ab2g2b2cb2cb3ab2cf2b3cb2db2ab2ab2a8c5ab7ac2b8a3fbfbfbac5b3dab2ab2ab2a3d2a3/' +
  'cab4df2b4abg3bg2bab4f2b2ac2b4f2b4a3cac12ab2g2b2cb3cb2abcb6cb4ab4cbcbcb3ac3bc2ab7ac2b8a3fbfdfbacdb2db2da13d2a3/cab4d2fb5ag3bg2ab5dfb2ac3b2cf2bcb2a3cab7cb4ab2f2b2cb4cbacb7cb4ab2g2b2cbcb3abc5ac2b2cbcac2b2c4b2a3b3db2acdb2dc4ab4cb3cb3ab3/cab4af2cb3c2a2gba2cb4d2fbcac2b4f2b4a3cab7cb4abcb4cb4cbac13ab2g2b2cb2cb2ac4bcab7ac2b8a3fbfdfbac6b3ab3g2b3cb3ab3/cab4af2b8ab8d2fb2ac2b4e2b4a3cab7cbg3acb5cb5cab8cb4ab2f2b2cb3cbacbc4ab7ac2b8a3fbfafbac2db2db3ab2cg2b3cb3acb2/cab4af2b18afb2ac2b10a3cab7cbg3ac13ab8cb4abcb4cb3cbac5bab7ac2b8a3fbfafbac2db2db3ab2cf2b3cb3abcb/cab4ae2b18aeb2ac5b3c4a3cab7cbf3ab6cb6ab8cb2g2acb5cb4cac6acb2c2b2ac2bcb4cba3b2ab3ac7b2abcb6cb3abcb/' +
  'cab3ab21ab3ac2b10a3cab7cb4ab6cb6ab8cb2g2ac12ac6ab7ac2b8a3fbabfbac2bdb2db2acb7cb3ab2c/cabcbab2c2b5c4b3c2b2cabcbac2b10a3cab7cb4ab6cb2g2b2ab8cb2f2ab6cb5ac6ab7ac2b8a3fbabfbac2bdb2db2ac12ac3/cab3ab21ab3ac2b10a3cab7cb4ab6cb2g2b2ab8cb4ab6cb5ac6ab8a13fbabfba4c4a3b8cb3ab3/cab3ab22ab2ac2b2c5b3c5b7cb4ab6cb2f2b2ab8cb4ab5c4gb2ac6ab3cbc3b3c2bcb2c3ab2ab3acb2cdcbdbab8cb3ab3/c2a40c2a5c2b5cb4ab6cb6ab8cb4ab3c2a4c2bac7a23c2a7dac7b5cb2gab3/ac4ac22ac13a4ba4c2b3cb4ab6cb6ab4c6b3ac3a8c31a3c9a7c2b3cb2gab3/' +
  'a3c2ac4a3c15ac11a13c2a4c6a10ca2c2a6c4a6ba6c26a24ca5fa4/a15c13a19ba7c4a6c13a2ba10ba10bac9a2c13a7ba10ba7c6ac3/a9ba7c9a5ba10ba10ba10ba3c8a10ba10ba20c8a4ba10ba10ba3c5a3/a4ba10ba3c5a2ba10ba10ba10ba10c4a7ba10ba10ba10ba6c3a12ba10ba16/a10ba21ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10/a5ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba10ba4'
)
  .split('/')
  .map((row) => [...row.matchAll(/([a-gz])(\d*)/g)].flatMap(([, letter, count]) => Array<number>(Number(count || 1)).fill(letter === 'z' ? -1 : letter.charCodeAt(0) - 97)))
const MIDDLE = 82

/** Where it burns: from the middle, above the counter, and how large. */
export const FIRES: readonly (readonly [across: number, up: number, size: number])[] = [
  [-62, 42, 8], [-44, 66, 4], [-52, 40, 5], [-26, 44, 7], [3, 42, 6], [17, 46, 6], [24, 64, 5], [38, 42, 6], [64, 56, 7], [59, 41, 5], [74, 34, 8],
]
/** Which colour of the town is there, `across` from the middle and `up` from the counter. Null where there is only sky. */
export const townAt = (across: number, up: number): number | null => {
  const color = TOWN[TOWN.length - 1 - Math.floor(up)]?.[Math.round(across) + MIDDLE] ?? -1
  return color < 0 ? null : color
}
/** How bright the fires make the sky, from 0 to about 1. */
export const glowAbove = (across: number, up: number) =>
  FIRES.reduce((sum, [x, y, size]) => sum + Math.max(0, 1 - Math.hypot(across - x, (up - y - 4) * 0.8) / (size * 4.6)) * 0.3, 0)
