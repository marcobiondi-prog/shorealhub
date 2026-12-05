// Allegati e reazioni delle Discussioni, salvati nel testo dei messaggi (senza modificare il database).
// Un carattere invisibile (U+2063) segna le parti che l'app interpreta e non mostra come testo.

export const MARK = "⁣";
const ATT = `${MARK}att`;
const REACT = `${MARK}re:`;
/** Prefisso dei messaggi che sono solo reazioni (per filtrarli nelle query). */
export const REACTION_PREFIX = REACT;

export type Attachment =
  | { kind: "image"; path: string; name: string; w: number; h: number }
  | { kind: "video"; path: string; name: string; size: number }
  | { kind: "doc"; path: string; url: string; name: string; size: number; mime: string };

export type Parsed = { text: string; att: Attachment | null };

export function encodeMessage(text: string, att: Attachment | null) {
  const t = text.trim();
  if (!att) return t;
  return `${t}${t ? "\n" : ""}${ATT}${JSON.stringify(att)}`;
}

export function parseMessage(body: string): Parsed {
  const i = body.indexOf(ATT);
  if (i < 0) return { text: body, att: null };
  try {
    return { text: body.slice(0, i).trimEnd(), att: JSON.parse(body.slice(i + ATT.length)) as Attachment };
  } catch {
    return { text: body.slice(0, i).trimEnd(), att: null };
  }
}

export const reactionBody = (messageId: string, emoji: string) => `${REACT}${messageId}:${emoji}`;
export const isReaction = (body: string) => body.startsWith(REACT);
export function parseReaction(body: string): { target: string; emoji: string } | null {
  if (!isReaction(body)) return null;
  const rest = body.slice(REACT.length);
  const c = rest.indexOf(":");
  if (c < 0) return null;
  return { target: rest.slice(0, c), emoji: rest.slice(c + 1) };
}

/** Breve descrizione per l'anteprima nella lista dei canali. */
export function previewText(body: string, isVoice: boolean) {
  if (isVoice) return "🎤 Messaggio vocale";
  const { text, att } = parseMessage(body);
  if (!att) return text;
  const label = att.kind === "image" ? "📷 Foto" : att.kind === "video" ? "🎬 Video" : `📄 ${att.name}`;
  return text ? `${label} · ${text}` : label;
}

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "🔥", "👏", "😮"];
export const EMOJIS = [
  "😀",
  "😁",
  "😂",
  "🤣",
  "😊",
  "😍",
  "😎",
  "🤩",
  "😉",
  "🙂",
  "🤔",
  "😮",
  "😢",
  "😭",
  "😅",
  "😴",
  "🙏",
  "👍",
  "👎",
  "👏",
  "🙌",
  "💪",
  "👀",
  "🤝",
  "❤️",
  "🔥",
  "✨",
  "🎉",
  "💯",
  "✅",
  "❌",
  "⭐",
  "🎬",
  "🎥",
  "📷",
  "🎞️",
  "🎵",
  "🎧",
  "💡",
  "🚀",
];

export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** Riduce una foto a JPEG (lato lungo massimo 2048 px), formato accettato dal bucket pubblico. */
export async function toJpeg(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Foto non leggibile."))), "image/jpeg", 0.85),
  );
  return { blob, w, h };
}
