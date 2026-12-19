import { useEffect, useEffectEvent, useRef, useState } from "react";
import { IconFish } from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { recordActivity } from "@/lib/world/challenges";
import "@/styles/world-fishing.css";

const school = [
  { name: "sun bream", body: "#ffc63e", fin: "#ed6832" },
  { name: "coral trout", body: "#fd8472", fin: "#ba3449" },
  { name: "blue tang", body: "#5aaaff", fin: "#2d4a99" },
  { name: "sea bass", body: "#cce9dd", fin: "#497c89" },
];

export function CatchLog({ fish }: { fish: number }) {
  return <div className="mw-catches">
    {school.map(({ name, body, fin }, i) => {
      const number = Math.floor((fish + school.length - i - 1) / school.length);
      return <span key={name} data-caught={number > 0}>
        <IconFish size={23} color={fin} fill={body} />
        {name}<b>{number}</b>
      </span>;
    })}
  </div>;
}

const limit = 16;
const required = 3;
type Stage = "ready" | "playing" | "caught" | "escaped";

export class FishingRound {
  time = 0;
  caught = 0;
  net = 123;
  fish = 205;
  velocity = 0;
  aligned = false;

  step(dt: number, pull: boolean, pace: number) {
    this.time += dt;
    this.velocity += ((pull ? 186 : -147) - this.velocity) * (1 - Math.exp(-13 * dt));
    this.net = Math.min(348, Math.max(52, this.net + this.velocity * dt));
    const phase = this.time * pace;
    this.fish = 205 + 87 * Math.sin(phase) + 13 * Math.sin(phase * 2.8);
    this.aligned = Math.abs(this.net - this.fish) <= 43;
    if (this.aligned) this.caught = Math.min(required, this.caught + dt);
    if (this.caught >= required) return "caught";
    return this.time >= limit ? "escaped" : "playing";
  }
}

function Shore() {
  return <>
    <defs>
      <linearGradient id="mw-dawn" x2="0" y2="1">
        <stop stopColor="#8cc9e2"/><stop offset="1" stopColor="#ffe2ae"/>
      </linearGradient>
      <linearGradient id="mw-water" x2="0" y2="1">
        <stop stopColor="#4dc3c2"/><stop offset="1" stopColor="#175871"/>
      </linearGradient>
    </defs>
    <rect width="400" height="88" fill="url(#mw-dawn)"/>
    <circle cx="273" cy="55" r="24" fill="#ffeda8"/>
    <path d="M0 70L37 55L78 71L125 56L177 73L210 68L282 82L345 47L400 66V93H0Z" fill="#8bb9b3"/>
    <path d="M0 71L94 72L126 83H0ZM400 63L345 64L289 85H400Z" fill="#598c90"/>
    <path d="M121 27q7-6 14 1q5-9 13-7M158 39q5-4 9 1q4-6 9-3" stroke="#46758a" strokeWidth="2" strokeLinecap="round" fill="none"/>
    <path d="M0 60L51 54L86 70L99 88H0Z" fill="#416d70"/>
    <path d="M28 57L33 22H46L51 59Z" fill="#fff7de"/>
    <path d="M32 30H47L49 42H30ZM30 20H49V24H30ZM31 13L39 6L48 13Z" fill="#f16349"/>
    <path d="M35 14H44V20H35ZM38 59V49H42V59Z" fill="#31405a"/>
    <path d="M187 75L197 56V75ZM199 75V50L214 75Z" fill="#fff8db"/>
    <path d="M185 76H218L213 81H191Z" fill="#df7554"/>
    <rect y="82" width="400" height="138" fill="url(#mw-water)"/>
    <path d="M0 84H400M222 93H307M246 99H279M192 88H218M24 92H82M108 98H133" stroke="#cdf3dc" strokeWidth="2" strokeLinecap="round"/>
    <path d="M353 117V74M386 108V74" stroke="#814946" strokeWidth="11"/>
    <path d="M333 71H400" stroke="#b96b45" strokeWidth="9"/>
    <path d="M333 67H400M348 80H359M381 80H392" stroke="#fed698" strokeWidth="3"/>
    <path d="M0 199L17 190L45 205L78 195L124 213L184 203L227 214L264 201L307 211L359 190L383 197L400 185V220H0Z" fill="#144c5c"/>
    <g stroke="#259787" strokeWidth="5" strokeLinecap="round" fill="none">
      <path d="M22 211Q34 187 19 177M23 206Q29 192 38 190M364 209Q352 192 365 174M361 202Q364 188 373 187"/>
    </g>
    <g className="mw-fish-bubbles" fill="none" stroke="#bbf9ee" opacity=".55">
      <circle cx="38" cy="161" r="3"/><circle cx="51" cy="135" r="5"/><circle cx="359" cy="152" r="4"/><circle cx="347" cy="143" r="2"/>
    </g>
  </>;
}

export function Fishing({ w }: { w: WorldState }) {
  const [stage, setStage] = useState<Stage>("ready");
  const [species, setSpecies] = useState(w.progress.fish % school.length);
  const [seconds, setSeconds] = useState(limit);
  const net = useRef<SVGGElement>(null);
  const fish = useRef<SVGGElement>(null);
  const cord = useRef<SVGLineElement>(null);
  const meter = useRef<HTMLProgressElement>(null);
  const reel = useRef<HTMLButtonElement>(null);
  const held = useRef(false);
  const playing = stage === "playing";
  const catchOfDay = school[species];

  const finish = useEffectEvent((result: "escaped" | "caught") => {
    setStage(result);
    held.current = false;
    if (result === "caught") {
      w.patch({ fish: w.progress.fish + 1 });
      recordActivity(w.me?.id ?? "guest", "fish");
      w.sound()?.collect();
    }
  });

  useEffect(() => {
    if (!playing) return;
    const round = new FishingRound();
    reel.current?.focus({ preventScroll: true });
    let last = 0, frame = 0, facing = 1;
    const release = () => { held.current = false; };
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      if (event.target instanceof HTMLButtonElement && event.target !== reel.current) return;
      event.preventDefault();
      held.current = true;
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.code === "Enter") release();
    };
    function tick(now: number) {
      const dt = last ? Math.min(0.064, (now - last) / 1000) : 0;
      last = now;
      const before = round.fish;
      const second = Math.floor(round.time);
      const result = round.step(dt, held.current, 1 + species * 0.15);
      if (Math.floor(round.time) !== second) setSeconds(Math.max(0, limit - Math.floor(round.time)));
      if (before !== round.fish) facing = round.fish > before ? 1 : -1;
      const y = 147 + 8 * Math.sin(2.39 * round.time);
      fish.current?.setAttribute("transform", "translate(" + round.fish + " " + y + ") scale(" + facing + " 1)");
      net.current?.setAttribute("transform", "translate(" + round.net + " 147)");
      net.current?.classList.toggle("in-range", round.aligned);
      cord.current?.setAttribute("x2", round.net.toString());
      if (meter.current) meter.current.value = round.caught;
      if (result === "playing") frame = requestAnimationFrame(tick);
      else finish(result);
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [playing, species]);

  function cast() {
    setSpecies(w.progress.fish % school.length);
    setSeconds(limit);
    setStage("playing");
    held.current = false;
    if (meter.current) meter.current.value = 0;
  }

  const status = {
    ready: "Ready to cast?",
    playing: seconds + "s left",
    caught: "You caught a " + catchOfDay.name + "!",
    escaped: "The fish slipped away.",
  };

  return <div className="mw-fishing">
    <svg viewBox="0 0 400 220" role="img" aria-label="Fishing net and a swimming fish under the pier">
      <Shore/>
      <line ref={cord} x1="339" y1="71" x2="123" y2="115" stroke="#fff9df" strokeWidth="1.7"/>
      <g ref={net} transform="translate(123 147)" className="mw-net">
        <rect x="-44" y="-32" width="88" height="64" rx="16" strokeWidth="3" fillOpacity=".18"/>
        <path d="M-37-28L-5 28M-19-31L16 30M2-31L35 27M-36 26L-2-31M-14 31L20-29M7 29L38-25"
          strokeWidth="1.6" opacity=".45" fill="none"/>
        <circle cy="-32" r="4" fill="#fffce1" stroke="none"/>
      </g>
      <g ref={fish} transform="translate(205 147)">
        <g className="mw-swimmer">
          <path d="M-13-2L-31-12L-29 0L-31 12L-13 3ZM-7-11L-4-18L8-14L10-9ZM-7 9L3 18L7 10Z" fill={catchOfDay.fin}/>
          <ellipse rx="21" ry="12" fill={catchOfDay.body}/>
          <path d="M-16 4Q-3 9 19 3Q2 21-16 4Z" fill="#fff7d6"/>
          <path d="M-10-10L-7-4M-2-12L1-6" stroke={catchOfDay.fin} strokeWidth="4"/>
          <circle cx="11" cy="-2" r="4" fill="white"/><circle cx="12" cy="-2" r="2.4" fill="#192637"/>
        </g>
      </g>
    </svg>
    <div className="mw-fishing-status">
      <strong role="status">{status[stage]}</strong>
      <span><IconFish size={18}/>{w.progress.fish} caught</span>
    </div>
    <progress ref={meter} aria-label="Catch progress" max={required} value={0}/>
    <p>Hold the button or Space to move the net right. Release to drift left. Keep the fish inside for 3 seconds in total.</p>
    {playing ? <button ref={reel} key="reel" type="button" className="mw-primary mw-reel" aria-keyshortcuts="Space"
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = true;
      }}
      onLostPointerCapture={() => { held.current = false; }}
      onContextMenu={e => e.preventDefault()}>Hold to pull right</button> :
      <button key="cast" type="button" className="mw-primary" onClick={cast}>{stage === "ready" ? "Cast line" : "Cast again"}</button>}
    {!playing && <>
      <CatchLog fish={w.progress.fish}/>
      <button className="mw-secondary" onClick={() => w.setPanel("games")}>All activities</button>
    </>}
  </div>;
}
