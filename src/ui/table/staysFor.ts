/** How long something that is said stays, in milliseconds: long enough to be read, whatever the speed of everything else. */
export const staysFor = (words: string) => 2600 + words.length * 60
