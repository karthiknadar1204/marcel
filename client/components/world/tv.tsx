"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  IconArrowUpRight, IconChevronLeft, IconChevronRight, IconMaximize, IconMoon,
  IconList, IconX, IconPlayerPause, IconPlayerPlay, IconSun, IconVolume, IconVolumeOff,
} from "@tabler/icons-react";
import type { broadcast, BroadcastInfo } from "@/lib/world/broadcast";
import { directoryData } from "@/lib/world/directory";
import { StudioIcon } from "./studio-icon";
import "@/styles/world-tv.css";

export function WorldTV({ origin }: { origin: string }) {
  const scenes = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<ReturnType<typeof broadcast> | null>(null);
  const [info, setInfo] = useState<BroadcastInfo>();
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState(false);
  const [night, setNight] = useState(false);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let disposed = false;
    function fail() { if (!disposed) setFailed(true); }
    void Promise.all([import("@/lib/world/broadcast"), directoryData().catch(() => null)])
      .then(([module, initial]) => {
        if (!disposed) stream.current = module.broadcast(el, origin, initial, setInfo, fail);
      }).catch(fail);
    function shortcut(e: KeyboardEvent) {
      if (scenes.current?.open || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === "ArrowRight") stream.current?.step(1);
      if (e.code === "ArrowLeft") stream.current?.step(-1);
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        stream.current?.hold();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => {
      disposed = true;
      window.removeEventListener("keydown", shortcut);
      stream.current?.dispose();
      stream.current = null;
    };
  }, [origin]);

  return <main className="mw mw-tv">
    <canvas ref={canvas} aria-label="City tour" />
    <header>
      <div><span className="marcel-mark"/> World TV <small>{info?.live ? "Live" : "City tour"}</small></div>
      <Link className="mw-primary" href="/world">Play <IconArrowUpRight size={16}/></Link>
    </header>
    {failed ? <div className="mw-tv-loading">3D view unavailable. <Link href="/world/discover">Browse projects</Link></div> :
      !info ? <div className="mw-tv-loading" role="status">Opening the city…</div> :
        <footer>
          <section key={info.kind + info.name}>
            {info.studio && <StudioIcon studio={info.studio}/>}
            <div>
              <small>{info.kind === "studio" ? "Project studio" : info.kind === "player" ? "Live player" : "Port Marcel"} · {info.index + 1} / {info.count}</small>
              <h1>{info.name}</h1>
              {info.studio && <Link href={"/world/discover/" + info.studio.slug}>Explore project <IconArrowUpRight size={16}/></Link>}
            </div>
          </section>
          <dialog className="mw-panel mw-scenes" ref={scenes} aria-label="Choose a scene">
            <div className="mw-panel-top">
              <h2>Choose a scene</h2>
              <button className="mw-icon" aria-label="Close" onClick={() => scenes.current?.close()}><IconX/></button>
            </div>
            <section className="mw-body">
              {info.scenes.map(({label, key}, index) => (
                <button className="mw-row" key={key} aria-pressed={index === info.index} onClick={() => {
                  stream.current?.choose(key);
                  scenes.current?.close();
                }}>
                  {label}<small>{index + 1}</small>
                </button>
              ))}
            </section>
          </dialog>
          <div role="group" aria-label="Tour controls">
            <button aria-label="Choose a scene" onClick={() => scenes.current?.showModal()}><IconList/></button>
            <button aria-label="Previous scene" onClick={() => stream.current?.step(-1)}><IconChevronLeft/></button>
            <button aria-label={info.paused ? "Resume tour" : "Hold scene"} onClick={() => stream.current?.hold()}>
              {info.paused ? <IconPlayerPlay/> : <IconPlayerPause/>}
            </button>
            <button aria-label="Next scene" onClick={() => stream.current?.step(1)}><IconChevronRight/></button>
            <button aria-label="Dusk" aria-pressed={night} onClick={() => {
              stream.current?.night(!night);
              setNight(!night);
            }}>{night ? <IconSun/> : <IconMoon/>}</button>
            <button aria-label="City radio" aria-pressed={sound} onClick={() => {
              stream.current?.radio(!sound);
              setSound(!sound);
            }}>{sound ? <IconVolume/> : <IconVolumeOff/>}</button>
            <button aria-label="Toggle full screen" onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen?.().catch(() => {});
            }}><IconMaximize/></button>
          </div>
        </footer>}
  </main>;
}
