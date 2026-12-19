export const routes = [
  "the last ferry leaves the pier at dawn and sails past the lanterns on the bay",
  "follow the curve of the coast to the old tower and turn north at the square",
  "skate past the garden and catch the green tram to the arcade before sunset",
  "a tiny plane circles the island as the lights come on across the harbour",
  "meet me at the fountain when the clock strikes six and the stars come out",
];

export function wordsPerMinute(characters: number, milliseconds: number) {
  if (milliseconds <= 0) return 0;
  return Math.round((characters * 12000) / milliseconds);
}

export function progressAt(target: string, typed: string) {
  let cursor = 0;
  while (cursor < typed.length && typed[cursor] === target[cursor]) cursor++;
  return cursor;
}
