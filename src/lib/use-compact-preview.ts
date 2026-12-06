"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Sul telefono, scorrendo verso il basso, l'anteprima si riduce per lasciare spazio a ciò che sta sotto;
 * torna grande risalendo in cima. `root` è il contenitore della pagina che scorre (l'anteprima resta ferma),
 * `anchor` è il riquadro dell'anteprima e `spacer` un elemento vuoto in fondo alla pagina: riceve l'altezza
 * persa dall'anteprima, così la pagina non si accorcia (in fondo il browser la farebbe risalire, l'anteprima
 * tornerebbe grande e così via, con uno sfarfallio).
 */
export function useCompactPreview(
  anchor: RefObject<HTMLElement | null>,
  root: RefObject<HTMLElement | null>,
  spacer: RefObject<HTMLElement | null>,
) {
  const [compact, setCompact] = useState(false);
  const fullHeight = useRef(0);

  useEffect(() => {
    const phone = window.matchMedia("(max-width: 767px)");
    let raf = 0;
    const check = () => {
      raf = 0;
      const el = root.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      // Soglie diverse per ridurre e ingrandire: niente sfarfallio vicino al punto di passaggio.
      setCompact((c) => phone.matches && (c ? top < 0 : top < -72));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    // Chrome, quando l'anteprima cambia altezza, sposta lo scorrimento per tenere ferma la pagina
    // («scroll anchoring»): così l'anteprima rimpicciolita tornerebbe subito grande, all'infinito.
    const html = document.documentElement;
    const before = [html.style.overflowAnchor, document.body.style.overflowAnchor];
    html.style.overflowAnchor = "none";
    document.body.style.overflowAnchor = "none";
    check();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    phone.addEventListener("change", check);
    return () => {
      cancelAnimationFrame(raf);
      html.style.overflowAnchor = before[0];
      document.body.style.overflowAnchor = before[1];
      document.removeEventListener("scroll", onScroll, { capture: true });
      phone.removeEventListener("change", check);
    };
  }, [root]);

  useEffect(() => {
    const box = anchor.current;
    const pad = spacer.current;
    if (!box || !pad) return;
    const ro = new ResizeObserver(() => {
      const h = box.offsetHeight;
      if (!compact) {
        fullHeight.current = Math.max(fullHeight.current, h);
        pad.style.height = "";
      } else if (fullHeight.current > h) pad.style.height = `${fullHeight.current - h}px`;
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      pad.style.height = "";
    };
  }, [compact, anchor, spacer]);

  return compact;
}
