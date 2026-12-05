"use client";

import { useEffect } from "react";
import { haptic } from "@/lib/haptics";

/**
 * Vibrazioni automatiche: ogni cursore (input range) scatta a ogni passo, con uno scatto più deciso al minimo,
 * al massimo e al valore neutro (1 = 100%); le scelte (pulsanti, schede, opzioni) nelle aree con
 * `data-haptics` danno un tocco. Le azioni importanti (inserire, tagliare, eliminare) chiamano `haptic` da sé.
 */
export function HapticsListener() {
  useEffect(() => {
    const onInput = (e: Event) => {
      const el = e.target as HTMLInputElement;
      if (el.type !== "range") return;
      const v = Number(el.value);
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      const neutral = min < 1 && max > 1 && v === 1;
      haptic(v === min || v === max || neutral ? "snap" : "tick");
    };
    // In cattura, prima dei gestori dei pulsanti: così una loro vibrazione più forte prende il posto di questa.
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(
        "button, [role=button], [role=radio], [role=tab], [role=switch]",
      );
      if (!el || !el.closest("[data-haptics]") || el.matches(":disabled, [aria-disabled=true]")) return;
      haptic("select");
    };
    document.addEventListener("input", onInput, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return null;
}
