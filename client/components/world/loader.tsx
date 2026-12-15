"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { directoryData } from "@/lib/world/directory";
import type { World } from "@/lib/world/types";

function Loading() {
  return (
    <main className="mw mw-loading" role="status">
      <span className="marcel-mark" />
      Opening Marcel World…
    </main>
  );
}
const Experience = dynamic(() => import("./world"), { ssr: false, loading: Loading });

export function WorldLoader({ target, origin }: { target: string; origin: string }) {
  const [world, setWorld] = useState<World | null>();
  const initialRequest = useRef<Promise<World> | null>(null);
  useEffect(() => {
    let current = true;
    const fallback = window.setTimeout(() => {
      if (current) setWorld(null);
    }, 4600);
    void import("./world");
    initialRequest.current ??= directoryData();
    initialRequest.current
      .then((value) => {
        if (current) setWorld(value);
      })
      .catch(() => {
        if (current) setWorld(null);
      })
      .finally(() => clearTimeout(fallback));
    return () => {
      current = false;
      clearTimeout(fallback);
    };
  }, []);
  return world === undefined ? (
    <Loading />
  ) : (
    <Experience
      key={world ? (world.me?.id ?? "visitor") : "offline"}
      world={world}
      target={target}
      origin={origin}
    />
  );
}
