export type Disc = 1 | 2;
export type Board = (Disc | 0)[];
export const columns = 7;
export const rows = 6;

export function emptyBoard(): Board {
  return Array(columns * rows).fill(0);
}

function lines() {
  const runs: number[][] = [];
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      for (const [dx, dy] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
      ]) {
        if (col + dx * 3 >= columns || row + dy * 3 >= rows || row + dy * 3 < 0) continue;
        runs.push([0, 1, 2, 3].map((i) => (row + dy * i) * columns + col + dx * i));
      }
    }
  }
  return runs;
}

const runs = lines();

export function winningRun(board: Board) {
  return runs.find((cells) => board[cells[0]] && cells.every((cell) => board[cell] === board[cells[0]]));
}

export function drop(board: Board, column: number, disc: Disc) {
  if (column < 0 || column >= columns || board[column] || winningRun(board)) return board;
  const next = board.slice();
  for (let i = board.length - columns + column; i >= 0; i -= columns) {
    if (board[i]) continue;
    next[i] = disc;
    break;
  }
  return next;
}

function value(board: Board) {
  const points = [0, 1, 5, 32, 10000];
  let total = 0;
  for (const line of runs) {
    let red = 0;
    let gold = 0;
    for (const cell of line) {
      if (board[cell] === 1) red++;
      if (board[cell] === 2) gold++;
    }
    if (!red) total += points[gold];
    if (!gold) total -= points[red];
  }
  return total;
}

export function computerMove(board: Board) {
  let choice = board;
  let best = -Infinity;
  for (const column of [3, 2, 4, 1, 5, 0, 6]) {
    const next = drop(board, column, 2);
    if (next === board) continue;
    if (winningRun(next)) return next;
    let worst = Infinity;
    for (let reply = 0; reply < columns; reply++) {
      const response = drop(next, reply, 1);
      if (response !== next) worst = Math.min(worst, value(response));
    }
    if (worst > best) {
      best = worst;
      choice = next;
    }
  }
  return choice;
}
