"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  color: string;
  size: number;
  erase: boolean;
  points: Point[];
}

const LOGICAL_W = 800;
const LOGICAL_H = 600;
const COLORS = ["#111111", "#e11d48", "#2563eb", "#16a34a", "#eab308"];
const SIZES = [4, 10, 22];
const ERASER_SIZE = 34;

/**
 * Drawing surface using pointer events (works with touch and mouse).
 * Strokes are kept in memory; undo pops the last one, clear removes all.
 */
export function DrawCanvas({ lang }: { lang: Lang }) {
  const s = t(lang);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentRef = useRef<Stroke | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(SIZES[1]);
  const [erasing, setErasing] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);
  const isCustomColor = !(COLORS as readonly string[]).includes(color);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of strokesRef.current) {
      drawStroke(ctx, stroke);
    }
  }, []);

  useEffect(() => {
    redraw();
  }, [redraw]);

  function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
    ctx.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    const pts = stroke.points;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fillStyle = stroke.color;
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  function toPoint(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    currentRef.current = { color, size: erasing ? ERASER_SIZE : size, erase: erasing, points: [toPoint(e)] };
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && currentRef.current) drawStroke(ctx, currentRef.current);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const stroke = currentRef.current;
    if (!stroke) return;
    stroke.points.push(toPoint(e));
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      // Redraw only the current stroke for eraser correctness.
      if (stroke.erase) redraw();
      drawStroke(ctx, stroke);
    }
  }

  function onPointerUp() {
    if (!currentRef.current) return;
    strokesRef.current.push(currentRef.current);
    currentRef.current = null;
    setStrokeCount(strokesRef.current.length);
  }

  function undo() {
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redraw();
  }

  function clear() {
    strokesRef.current = [];
    setStrokeCount(0);
    redraw();
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => {
              setColor(c);
              setErasing(false);
            }}
            aria-label={`#${c}`}
            aria-pressed={color === c && !erasing}
            className={`h-8 w-8 cursor-pointer rounded-full border-2 transition ${
              color === c && !erasing
                ? "scale-110 border-white shadow-[0_0_12px_rgba(255,255,255,0.35)]"
                : "border-white/20 hover:border-white/60"
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
        <label
          className={`relative h-8 w-8 cursor-pointer rounded-full border-2 transition ${
            isCustomColor
              ? "scale-110 border-white shadow-[0_0_12px_rgba(255,255,255,0.35)]"
              : "border-white/20 hover:border-white/60"
          }`}
          style={{
            background:
              "conic-gradient(#f43f5e, #f59e0b, #a3e635, #06b6d4, #6366f1, #d946ef, #f43f5e)",
          }}
        >
          <input
            type="color"
            value={color}
            onChange={(e) => {
              setColor(e.target.value);
              setErasing(false);
            }}
            aria-label={s.turn.customColor}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <span className="mx-1 h-6 w-px bg-white/15" aria-hidden />
        {SIZES.map((sz) => (
          <button
            key={sz}
            onClick={() => setSize(sz)}
            aria-label={`${sz}`}
            aria-pressed={size === sz && !erasing}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition ${
              size === sz && !erasing
                ? "border-white bg-white/10 shadow-[0_0_12px_rgba(255,255,255,0.25)]"
                : "border-white/15 hover:border-white/50"
            }`}
          >
            <span className="block rounded-full bg-zinc-200" style={{ width: sz / 2 + 3, height: sz / 2 + 3 }} />
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-white/15" aria-hidden />
        <button
          onClick={() => setErasing(!erasing)}
          aria-pressed={erasing}
          className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
            erasing
              ? "border-white bg-white text-black shadow-[0_0_12px_rgba(255,255,255,0.25)]"
              : "border-white/15 text-zinc-300 hover:border-white/50 hover:text-white"
          }`}
        >
          {s.turn.eraser}
        </button>
        <button
          onClick={undo}
          disabled={strokeCount === 0}
          className="cursor-pointer rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-white/50 hover:text-white disabled:opacity-40"
        >
          {s.turn.undo}
        </button>
        <button
          onClick={clear}
          disabled={strokeCount === 0}
          className="cursor-pointer rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-white/50 hover:text-white disabled:opacity-40"
        >
          {s.turn.clear}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        className="w-full touch-none rounded-2xl bg-white shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_20px_60px_rgba(0,0,0,0.8)]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      />
    </div>
  );
}
