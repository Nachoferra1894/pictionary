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
    <div className="grid h-14 w-14 grid-cols-3 grid-rows-3 gap-1 rounded-xl bg-white p-2.5 shadow-[0_10px_40px_rgba(255,255,255,0.15)] sm:h-16 sm:w-16">
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`rounded-full ${(PIPS[value] ?? []).includes(i) ? "bg-black" : "bg-transparent"}`}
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
