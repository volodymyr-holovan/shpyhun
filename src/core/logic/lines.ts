/** A list as it is written by hand: an entry to a line, empty lines and `#` notes between them. */
export const listOfLines = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
