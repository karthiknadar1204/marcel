import { useEffect, useRef, useState } from "react";
import { IconFlag, IconSpeedboat } from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { recordActivity, today } from "@/lib/world/challenges";
import { progressAt, routes, wordsPerMinute } from "@/lib/world/sprint";

function Lane({ fraction, name }: { fraction: number; name: string }) {
  return (
    <div className="mw-sprint-lane">
      <span>{name}</span>
      <div>
        <IconSpeedboat size={27} style={{ left: Math.min(1, fraction) * 100 + "%" }} />
      </div>
      <IconFlag size={18} />
    </div>
  );
}

export function TypingRace({ w }: { w: WorldState }) {
  const [route, setRoute] = useState(() => today() % routes.length);
  const [pace, setPace] = useState(40);
  const [typed, setTyped] = useState("");
  const [start, setStart] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const target = routes[route];
  const cursor = progressAt(target, typed);
  const wrong = cursor !== typed.length;
  const done = cursor === target.length;
  const speed = wordsPerMinute(cursor, elapsed);
  const won = pace * elapsed < target.length * 12000;

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    if (start === null || done) return;
    const timer = window.setInterval(() => setElapsed(performance.now() - start), 80);
    return () => window.clearInterval(timer);
  }, [start, done]);

  function type(next: string) {
    if (done || next.length - typed.length > 1) return;
    const now = performance.now();
    if (start === null) setStart(now);
    setTyped(next);
    if (next !== target || start === null) return;
    const time = now - start;
    const wpm = wordsPerMinute(target.length, time);
    setElapsed(time);
    if (wpm > (w.progress.wpm ?? 0) && wpm <= 400) w.patch({ wpm });
    recordActivity(w.me?.id ?? "guest", "sprint");
    w.sound()?.collect();
  }

  function reset() {
    setRoute((route + 1) % routes.length);
    setTyped("");
    setStart(null);
    setElapsed(0);
  }

  return (
    <section className="mw-sprint">
      <div className="mw-round-status">
        <b aria-live="polite">{done ? (won ? "You won!" : "Finished") : "Typing race"}</b>
        <span>
          {elapsed >= 1000 || done ? speed : 0} WPM · {(elapsed / 1000).toFixed(1)}s
        </span>
      </div>
      <div className="mw-sprint-water">
        <Lane fraction={cursor / target.length} name="You" />
        <Lane fraction={(pace * elapsed) / (target.length * 12000)} name={pace + " WPM"} />
      </div>
      <div className="mw-copy" id="mw-passage">
        <span>{target.slice(0, cursor)}</span>
        <mark data-error={wrong}>{target[cursor]}</mark>
        {target.slice(cursor + 1)}
      </div>
      {done ? (
        <button className="mw-primary" onClick={reset}>
          Race again
        </button>
      ) : (
        <input
          ref={input}
          value={typed}
          aria-label="Type the passage"
          aria-describedby="mw-passage"
          aria-invalid={wrong}
          placeholder="Start typing to race"
          autoCorrect="off"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={target.length}
          onPaste={(event) => event.preventDefault()}
          onDrop={(event) => event.preventDefault()}
          onChange={(event) => type(event.currentTarget.value.toLowerCase())}
        />
      )}
      {done ? (
        <p>
          {speed > 400
            ? "Runs over 400 WPM are excluded from records."
            : "Personal best · " + w.progress.wpm + " WPM"}
        </p>
      ) : (
        <>
          <p aria-live="polite">
            {wrong
              ? "Correct the highlighted character to continue."
              : "Type the line exactly to beat the other boat. The clock starts on your first letter."}
          </p>
          {start === null ? (
            <div className="mw-tabs" role="group" aria-label="Opponent speed">
              {[20, 40, 60, 90].map((n) => (
                <button
                  key={n}
                  aria-pressed={n === pace}
                  onClick={() => {
                    setPace(n);
                    input.current?.focus();
                  }}
                >
                  {n} WPM
                </button>
              ))}
            </div>
          ) : (
            <button className="mw-secondary" onClick={reset}>
              Restart race
            </button>
          )}
        </>
      )}
    </section>
  );
}
