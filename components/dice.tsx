"use client";

import { useEffect, useState } from "react";

/** Dice pips layout per face. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ value }: { value: number }) {
  return (
    <div className="grid h-12 w-12 grid-cols-3 grid-rows-3 gap-1 rounded-lg bg-white p-2 shadow dark:bg-zinc-100">
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`rounded-full ${(PIPS[value] ?? []).includes(i) ? "bg-zinc-900" : "bg-transparent"}`}
        />
      ))}
    </div>
  );
}

/**
 * Dice display. While `spinning`, faces cycle randomly; `values` are the
 * pre-generated outcome shown once the spin settles.
 */
export function Dice({ count, values, spinning }: { count: 1 | 2; values: number[]; spinning: boolean }) {
  // While spinning, faces cycle randomly; otherwise the settled values render.
  const [randomFaces, setRandomFaces] = useState<number[]>(Array(count).fill(1));
  const faces = spinning ? randomFaces : values.length === count ? values : Array(count).fill(1);

  useEffect(() => {
    if (!spinning) return;
    const id = setInterval(() => {
      setRandomFaces(Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6)));
    }, 80);
    return () => clearInterval(id);
  }, [spinning, count]);

  return (
    <div className="flex items-center justify-center gap-3" aria-live="polite">
      {faces.map((v, i) => (
        <Die key={i} value={v} />
      ))}
    </div>
  );
}
