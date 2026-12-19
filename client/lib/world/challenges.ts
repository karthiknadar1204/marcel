const circuits = ["drive", "boat", "flight"] as const;
const arcade = ["sprint", "four", "pairs"] as const;
const skills = ["fish", "stunt"] as const;
export type Challenge = (typeof circuits | typeof arcade | typeof skills)[number];

export function today() {
  return Math.floor(Date.now() / 86400000);
}

export function challenges(day: number): Challenge[] {
  return [circuits[day % circuits.length], arcade[Math.floor(day / 2) % arcade.length], skills[day % 2]];
}

const key = (player: string) => "marcel:world:daily:" + player;

export function completed(player: string, day: number) {
  try {
    const save = JSON.parse(localStorage.getItem(key(player)) ?? "null");
    if (save?.day === day && Array.isArray(save.done)) {
      return challenges(day).filter((game) => save.done.includes(game));
    }
  } catch {
    return [];
  }
  return [];
}

export function recordActivity(player: string, game: Challenge) {
  const day = today();
  if (!challenges(day).includes(game)) return;
  const done = completed(player, day);
  if (done.includes(game)) return;
  try {
    localStorage.setItem(key(player), JSON.stringify({ day, done: [...done, game] }));
  } catch {
    return;
  }
}
