import type { Overlay } from "@/lib/effects";

/** Grana: rumore SVG, spostato a scatti da un'animazione CSS. */
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * Veli degli effetti continui per l'anteprima (monitor e Player). L'esportazione li ridisegna su canvas
 * con gli stessi valori (src/lib/export.ts).
 */
export function FxOverlay({ overlays }: { overlays: Overlay[] }) {
  if (overlays.length === 0) return null;
  return (
    <>
      {overlays.includes("luce") && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 animate-[reel-leak_6s_ease-in-out_infinite_alternate] mix-blend-screen"
          style={{
            backgroundImage:
              "linear-gradient(115deg, rgb(255 140 60 / 0) 25%, rgb(255 140 60 / 0.55) 50%, rgb(255 80 120 / 0) 75%)",
            backgroundSize: "300% 100%",
          }}
        />
      )}
      {overlays.includes("righe") && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: "repeating-linear-gradient(0deg, rgb(0 0 0 / 0.2) 0 1px, transparent 1px 3px)" }}
        />
      )}
      {overlays.includes("grana") && (
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-[20%] animate-[reel-grain_0.5s_steps(6)_infinite] opacity-25 mix-blend-overlay"
          style={{ backgroundImage: GRAIN }}
        />
      )}
      {overlays.includes("vignetta") && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgb(0 0 0 / 0.6) 100%)" }}
        />
      )}
    </>
  );
}
