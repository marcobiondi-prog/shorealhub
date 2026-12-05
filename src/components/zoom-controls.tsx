import { IconMinus, IconPlus } from "@/components/icons";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/board-zoom";

export function ZoomControls({
  scale,
  zoomIn,
  zoomOut,
  reset,
}: {
  scale: number;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
}) {
  const btn = "flex size-9 items-center justify-center rounded-lg hover:bg-white/10 disabled:opacity-40";
  return (
    <div
      role="group"
      aria-label="Zoom della lavagna"
      className="absolute top-3 right-3 z-10 flex items-center gap-0.5 rounded-xl border border-accent/20 bg-navy-900/90 p-1 backdrop-blur"
    >
      <button
        type="button"
        aria-label="Riduci"
        title="Riduci"
        onClick={zoomOut}
        disabled={scale <= MIN_ZOOM}
        className={btn}
      >
        <IconMinus size={18} />
      </button>
      <button
        type="button"
        aria-label="Zoom al 100%"
        title="Torna al 100%"
        onClick={reset}
        className="h-9 min-w-14 rounded-lg px-1.5 text-xs font-semibold tabular-nums hover:bg-white/10"
      >
        {Math.round(scale * 100)}%
      </button>
      <button
        type="button"
        aria-label="Ingrandisci"
        title="Ingrandisci"
        onClick={zoomIn}
        disabled={scale >= MAX_ZOOM}
        className={btn}
      >
        <IconPlus size={18} />
      </button>
    </div>
  );
}
