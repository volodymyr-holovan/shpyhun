/** Counted nouns shared by every game: tn('core.units.player', 5) → "5 гравців". */
export const units = {
  location: { one: 'локація', few: 'локації', many: 'локацій', other: 'локації' },
  player: { one: 'гравець', few: 'гравці', many: 'гравців', other: 'гравця' },
  spy: { one: 'шпигун', few: 'шпигуни', many: 'шпигунів', other: 'шпигуна' },
  module: { one: 'набір', few: 'набори', many: 'наборів', other: 'набору' },
  /** Accusative: «Раунд триває 6 хвилин». */
  minutes: { one: 'хвилину', few: 'хвилини', many: 'хвилин', other: 'хвилини' },
  second: { one: 'секунда', few: 'секунди', many: 'секунд', other: 'секунди' },
};
