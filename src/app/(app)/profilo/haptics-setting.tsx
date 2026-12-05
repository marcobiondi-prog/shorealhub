"use client";

import { useSyncExternalStore } from "react";
import { Card } from "@/components/ui";
import { haptic, hapticsEnabled, hapticsSupported, setHapticsEnabled } from "@/lib/haptics";

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** Preferenza del dispositivo: vibrazioni sì o no (salvata nel browser). */
export function HapticsSetting() {
  const on = useSyncExternalStore(subscribe, hapticsEnabled, () => true);
  const supported = useSyncExternalStore(subscribe, hapticsSupported, () => true);
  const toggle = () => {
    setHapticsEnabled(!on);
    listeners.forEach((f) => f());
  };
  return (
    <Card className="flex max-w-2xl items-center justify-between gap-4 p-6 max-md:p-4">
      <div className="flex flex-col gap-1">
        <span className="font-semibold">Vibrazioni</span>
        <span className="text-sm text-muted">
          {supported
            ? "Un tocco leggero quando muovi i cursori, la timeline si aggancia o inserisci effetti e livelli."
            : "Questo dispositivo non può vibrare: le vibrazioni funzionano sui telefoni Android e su iPhone con iOS 18 o successivo."}
        </span>
        {on && supported && (
          <button
            type="button"
            onClick={() => {
              haptic("tick");
              window.setTimeout(() => haptic("snap"), 400);
              window.setTimeout(() => haptic("success"), 900);
            }}
            className="mt-1 self-start rounded-lg border border-line-strong px-3 py-1.5 text-[13px] font-medium hover:bg-white/10"
          >
            Prova la vibrazione
          </button>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Vibrazioni"
        onClick={toggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-white/15"}`}
      >
        <span
          className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`}
        />
      </button>
    </Card>
  );
}
