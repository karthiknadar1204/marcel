import { useEffect, useState } from "react";
import {
  IconBalloon,
  IconBuildingLighthouse,
  IconFish,
  IconPlane,
  IconSailboat,
  IconStar,
  IconQuestionMark,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { recordActivity } from "@/lib/world/challenges";
import { columns, rows, computerMove, drop, emptyBoard, winningRun } from "@/lib/world/four";

type Props = { w: WorldState };

export function FourInARow({ w }: Props) {
  const [board, setBoard] = useState(emptyBoard);
  const [solo, setSolo] = useState(true);
  const line = winningRun(board);
  const player = board.filter(Boolean).length % 2 === 0 ? 1 : 2;
  const finished = !!line || board.every(Boolean);
  const thinking = !finished && solo && player === 2;
  const names = ["empty", solo ? "You" : "Coral", solo ? "Computer" : "Gold"];
  const winner = line && names[board[line[0]]];
  const playerId = w.me?.id ?? "guest";

  useEffect(() => {
    if (!thinking) return;
    const timer = window.setTimeout(() => setBoard(computerMove), 380);
    return () => window.clearTimeout(timer);
  }, [thinking]);

  useEffect(() => {
    if (finished) recordActivity(playerId, "four");
  }, [finished, playerId]);

  function switchMode(single: boolean) {
    if (single === solo) return;
    setBoard(emptyBoard());
    setSolo(single);
  }

  return (
    <section>
      <div className="mw-tabs" role="group" aria-label="Opponent">
        <button aria-pressed={solo} onClick={() => switchMode(true)}>
          Computer
        </button>
        <button aria-pressed={!solo} onClick={() => switchMode(false)}>
          Two players
        </button>
      </div>
      <div className="mw-round-status">
        <b role="status">
          {winner
            ? winner === "You"
              ? "You win!"
              : winner + " wins!"
            : finished
              ? "Draw"
              : thinking
                ? "Computer’s turn"
                : solo
                  ? "Your turn"
                  : names[player] + "’s turn"}
        </b>
        <button className="mw-secondary" onClick={() => setBoard(emptyBoard())}>
          {finished ? "Play again" : "Restart"}
        </button>
      </div>
      <div className="mw-four" data-turn={player}>
        {Array.from({ length: columns }, (_, col) => (
          <button
            key={col}
            aria-label={"Column " + (col + 1)}
            aria-describedby={"mw-column-" + col}
            disabled={finished || thinking || !!board[col]}
            onClick={() => setBoard(drop(board, col, player))}
          >
            <span className="sr-only" id={"mw-column-" + col}>
              Bottom to top,{" "}
              {board
                .filter((_, i) => i % columns === col)
                .reverse()
                .map((disc) => names[disc])
                .join(", ")}
            </span>
            {Array.from({ length: rows }, (_, row) => {
              const i = row * columns + col;
              return <span key={row} data-disc={board[i]} data-win={line?.includes(i)} />;
            })}
          </button>
        ))}
      </div>
      <p>
        {solo ? "You play coral." : "Pass the device after each turn."} Pick a column to drop a disc. Line up
        four across, down or diagonally to win.
      </p>
    </section>
  );
}

const symbols = [
  ["Star", IconStar],
  ["Fish", IconFish],
  ["Boat", IconSailboat],
  ["Plane", IconPlane],
  ["Lighthouse", IconBuildingLighthouse],
  ["Balloon", IconBalloon],
] as const;

function shuffled() {
  const cards = [...symbols, ...symbols];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function Pairs({ w }: Props) {
  const [deck, setDeck] = useState(shuffled);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const complete = matched.length === deck.length;

  useEffect(() => {
    if (open.length < 2) return;
    const timer = window.setTimeout(() => setOpen([]), 850);
    return () => window.clearTimeout(timer);
  }, [open]);

  function flip(index: number) {
    if (!open.length) return setOpen([index]);
    setTurns(turns + 1);
    if (deck[open[0]] !== deck[index]) return setOpen([...open, index]);
    setMatched([...matched, open[0], index]);
    setOpen([]);
    w.sound()?.collect();
    if (matched.length + 2 === deck.length) recordActivity(w.me?.id ?? "guest", "pairs");
  }

  function reset() {
    setDeck(shuffled());
    setOpen([]);
    setMatched([]);
    setTurns(0);
  }

  return (
    <section>
      <div className="mw-round-status">
        <b role="status">
          {complete ? "All pairs found!" : matched.length / 2 + " / " + symbols.length + " pairs"} · {turns}{" "}
          turns
        </b>
        <button className="mw-secondary" onClick={reset}>
          {complete ? "Play again" : "Restart"}
        </button>
      </div>
      <div className="mw-pairs">
        {deck.map(([name, Icon], index) => {
          const shown = matched.includes(index) || open.includes(index);
          return (
            <button
              key={index}
              aria-label={"Card " + (index + 1) + (shown ? ", " + name : "")}
              data-matched={matched.includes(index)}
              data-shown={shown}
              disabled={shown || open.length === 2}
              onClick={() => flip(index)}
            >
              {shown ? <Icon size={30} /> : <IconQuestionMark />}
            </button>
          );
        })}
      </div>
      <p>Turn over two cards at a time. Match all six pairs in as few turns as possible.</p>
    </section>
  );
}
