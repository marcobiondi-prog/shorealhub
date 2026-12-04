/** Titoli di apertura e chiusura del reel: condivisi da Editor, Player ed esportazione. */

export type Titles = { enabled: boolean; title: string; subtitle: string; contacts: string };

const FADE = 0.4;

/** Durata dei titoli: 3 secondi, ma mai più di un terzo del reel. */
export const titleSeconds = (total: number) => Math.min(3, total / 3);

/** Opacità (0-1) del titolo di apertura e dei contatti di chiusura all'istante `t`. */
export function titleOpacity(t: number, total: number) {
  const d = titleSeconds(total);
  const ramp = (x: number) => Math.max(0, Math.min(1, x / FADE));
  const open = t < d ? Math.min(ramp(t + FADE * 0.5), ramp(d - t)) : 0;
  const close = t > total - d ? Math.min(ramp(t - (total - d)), ramp(total - t + FADE * 0.5)) : 0;
  return { open, close };
}

/** Disegna i titoli sul fotogramma esportato, con le stesse proporzioni dell'anteprima. */
export function drawTitles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  total: number,
  titles: Titles,
) {
  if (!titles.enabled) return;
  const { open, close } = titleOpacity(t, total);
  const unit = Math.min(w, h);
  // Lo stesso carattere dell'interfaccia (caricato da next/font con un nome generato).
  const family = typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "system-ui";
  const font = (weight: number, size: number) => `${weight} ${Math.round(size)}px ${family}`;

  const line = (text: string, y: number, weight: number, size: number, spacing: number, alpha: number) => {
    if (!text || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = font(weight, size);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = size * 0.35;
    if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing * size}px`;
    ctx.fillText(text, w / 2, y, w * 0.9);
    ctx.restore();
  };

  if (open > 0) {
    const shade = ctx.createLinearGradient(0, h * 0.55, 0, h);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, `rgba(0,0,0,${0.55 * open})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    line(titles.title.toUpperCase(), h * 0.82, 800, unit * 0.075, 0.03, open);
    line(titles.subtitle.toUpperCase(), h * 0.82 + unit * 0.065, 600, unit * 0.03, 0.14, open);
  }
  if (close > 0) {
    ctx.fillStyle = `rgba(0,0,0,${0.6 * close})`;
    ctx.fillRect(0, 0, w, h);
    line(titles.title, h * 0.47, 800, unit * 0.06, 0.02, close);
    line(titles.contacts, h * 0.47 + unit * 0.07, 500, unit * 0.032, 0.02, close);
  }
}
