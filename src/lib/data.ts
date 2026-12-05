// Dati di esempio usati finché non c'è un backend.

import type { Curve } from "./moments";
import type { Work } from "./history";
import type { AiInfo } from "./vision-ai";

export type Clip = {
  id: string;
  name: string;
  tags: string;
  score: number;
  /** Punteggi parziali (0-100) usati dai preset. */
  breakdown?: { quality: number; motion: number; variety: number };
  seconds: number;
  /** Durata esatta in secondi (le clip di esempio usano `seconds`). */
  duration?: number;
  /** Due colori per la miniatura segnaposto. */
  colors: [string, string];
  /** URL temporaneo della miniatura (solo clip caricate). */
  thumbUrl?: string;
  /** Percorso del file nel bucket (solo clip caricate). */
  storagePath?: string;
  /** Voto dei tratti della clip, per scegliere il momento migliore. */
  curve?: Curve | null;
  /** Lavoro (cliente, tipo, data) a cui appartiene la clip. */
  work?: Work | null;
  /** Clip ricavata da una foto: immagine ferma, a cui si dà un movimento lento. */
  photo?: boolean;
  /** Impronta della scena dall'analisi AI (facoltativa). */
  ai?: AiInfo | null;
};

export const clips: Clip[] = [
  {
    id: "c1",
    breakdown: { quality: 96, motion: 70, variety: 95 },
    name: "Drone sulle Dolomiti",
    tags: "Paesaggio · 4K",
    score: 94,
    seconds: 12,
    colors: ["#2e5a7a", "#9cc3d9"],
  },
  {
    id: "c2",
    breakdown: { quality: 95, motion: 80, variety: 90 },
    name: "Spot Caffè Nero",
    tags: "Commercial · volto",
    score: 91,
    seconds: 8,
    colors: ["#5a3a2a", "#c58a5a"],
  },
  {
    id: "c3",
    breakdown: { quality: 78, motion: 98, variety: 90 },
    name: "Backstage concerto",
    tags: "Live · movimento",
    score: 88,
    seconds: 10,
    colors: ["#3a1e4f", "#c1527a"],
  },
  {
    id: "c4",
    breakdown: { quality: 90, motion: 60, variety: 95 },
    name: "Intervista atelier",
    tags: "Doc · volto",
    score: 83,
    seconds: 6,
    colors: ["#3d3a33", "#b8a98a"],
  },
  {
    id: "c5",
    breakdown: { quality: 70, motion: 99, variety: 85 },
    name: "Gara ciclismo",
    tags: "Sport · movimento",
    score: 81,
    seconds: 9,
    colors: ["#20402a", "#7bb36a"],
  },
  {
    id: "c6",
    breakdown: { quality: 88, motion: 45, variety: 85 },
    name: "Matrimonio Lago",
    tags: "Evento · volto",
    score: 77,
    seconds: 11,
    colors: ["#4a4a52", "#d6d2c4"],
  },
  {
    id: "c7",
    breakdown: { quality: 60, motion: 55, variety: 85 },
    name: "Timelapse Milano",
    tags: "Città · notte",
    score: 64,
    seconds: 7,
    colors: ["#141c3a", "#5d74c9"],
  },
  {
    id: "c8",
    breakdown: { quality: 40, motion: 20, variety: 70 },
    name: "Test luce studio",
    tags: "Prova · statico",
    score: 42,
    seconds: 5,
    colors: ["#2a2a2e", "#5e5e66"],
  },
  {
    id: "c9",
    breakdown: { quality: 88, motion: 0, variety: 90 },
    name: "Ritratto sposa",
    tags: "Foto · Verticale",
    score: 84,
    seconds: 6,
    colors: ["#e8d9c8", "#8c6b55"],
    photo: true,
  },
];

export const thumb = (c: { colors: [string, string]; thumbUrl?: string }) =>
  c.thumbUrl
    ? `center / cover no-repeat url("${c.thumbUrl}"), linear-gradient(135deg, ${c.colors[0]}, ${c.colors[1]})`
    : `linear-gradient(135deg, ${c.colors[0]}, ${c.colors[1]})`;

// Pesi del punteggio: devono restare allineati a SCORE_WEIGHTS in src/lib/analysis.ts.
export const weights = [
  { id: "quality", label: "Qualità tecnica", value: 50 },
  { id: "motion", label: "Movimento ed energia", value: 30 },
  { id: "variety", label: "Varietà tra le clip", value: 20 },
] as const;

export type Plan = {
  id: "free" | "studente" | "pro" | "studio";
  name: string;
  yearly: number;
  monthly: number;
  description: string;
  cta: string;
  features: string[];
  featured?: boolean;
};

// Le restrizioni vere stanno in src/lib/plans.ts e nel database (public.plan_limits).
export const plans: Plan[] = [
  {
    id: "free",
    name: "Free",
    yearly: 0,
    monthly: 0,
    description: "Per provare Reelhub.",
    cta: "Inizia gratis",
    features: [
      "1 showreel al mese",
      "Export fino a 720p",
      "Generatore automatico a tempo di musica",
      "Importa da telefono, Google Drive, Foto e Vimeo",
      "Community: leggi, voti e mi piace",
    ],
  },
  {
    id: "studente",
    name: "Studente",
    yearly: 4,
    monthly: 5,
    description: "Per iniziare a costruire il portfolio.",
    cta: "Inizia",
    features: [
      "3 showreel al mese",
      "Export fino a 1080p",
      "Scrivi nelle discussioni e messaggi vocali",
      "1 lavagna di coworking tua",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    yearly: 12,
    monthly: 15,
    description: "Per freelance che cercano clienti e visibilità.",
    cta: "Passa a Pro",
    featured: true,
    features: [
      "Showreel illimitati",
      "Export 4K, tutti i formati",
      "Funzioni AI: analisi avanzata delle scene",
      "Editor stile Premiere: timeline multitraccia, lama, testi, overlay, forme e audio",
      "Pubblicazione in classifica",
      "3 lavagne di coworking tue",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    yearly: 39,
    monthly: 49,
    description: "Per team e studi che collaborano su progetti.",
    cta: "Contatta il team",
    features: ["Tutto il piano Pro, con 4K e funzioni AI", "Lavagne di coworking illimitate"],
  },
];

export const leaderboard = [
  {
    name: "Marco Bellini",
    title: "Reel commercial 2026",
    votes: 1284,
    colors: ["#5a3a2a", "#c58a5a"] as [string, string],
    trend: "+2",
    category: "Commercial",
  },
  {
    name: "Sara Okafor",
    title: "Documentari brevi",
    votes: 1167,
    colors: ["#20402a", "#7bb36a"] as [string, string],
    trend: "=",
    category: "Documentario",
  },
  {
    name: "Luca Ferri",
    title: "Music video",
    votes: 1093,
    colors: ["#3a1e4f", "#c1527a"] as [string, string],
    trend: "+1",
    category: "Commercial",
  },
  {
    name: "Elena Conti",
    title: "Wedding film",
    votes: 912,
    colors: ["#4a4a52", "#d6d2c4"] as [string, string],
    trend: "+3",
    category: "Documentario",
  },
  {
    name: "Davide Russo",
    title: "Sport e outdoor",
    votes: 874,
    colors: ["#20402a", "#7bb36a"] as [string, string],
    trend: "−1",
    category: "Commercial",
  },
  {
    name: "Giulia Rinaldi",
    title: "Showreel 2026",
    votes: 821,
    colors: ["#2e5a7a", "#9cc3d9"] as [string, string],
    trend: "+6",
    category: "Commercial",
  },
  {
    name: "Tommaso Greco",
    title: "Fashion",
    votes: 790,
    colors: ["#3d3a33", "#b8a98a"] as [string, string],
    trend: "=",
    category: "Studenti",
  },
  {
    name: "Aya Nakamura",
    title: "Motion e 3D",
    votes: 755,
    colors: ["#141c3a", "#5d74c9"] as [string, string],
    trend: "−2",
    category: "Studenti",
  },
];

export const channels = [
  { id: "generale", topic: "Presentati e chiacchiera con la community", unread: 0 },
  { id: "feedback-showreel", topic: "Condividi il tuo reel e ricevi critiche costruttive", unread: 4 },
  { id: "modellazione-3d", topic: "Tecniche, software e render", unread: 0 },
  { id: "motion-design", topic: "Animazione, titoli e transizioni", unread: 0 },
  { id: "opportunità-lavoro", topic: "Offerte, call e collaborazioni", unread: 0 },
];

export const voiceRooms = [
  { id: "review-live", name: "Review live", people: 3 },
  { id: "lounge", name: "Lounge", people: 5 },
];

export type Message = {
  id: string;
  author: string;
  initials: string;
  color: string;
  time: string;
  text: string;
  likes?: number;
  reel?: { title: string; meta: string; duration: string };
};

export const initialMessages: Message[] = [
  {
    id: "m1",
    author: "Marco Leone",
    initials: "ML",
    color: "#9c5468",
    time: "10:42",
    text: "Ho rigenerato il reel con più peso sulla dinamicità. Il secondo stacco vi convince?",
    reel: { title: "Neon District · v4", meta: "8 clip · 1080p", duration: "1:30" },
  },
  {
    id: "m2",
    author: "Giulia Rinaldi",
    initials: "GR",
    color: "#5c6478",
    time: "10:45",
    text: "Il passaggio dalla luce al colore funziona bene. Accorcerei l'intro di circa due secondi.",
    likes: 6,
  },
  {
    id: "m3",
    author: "Studio Bluehour",
    initials: "SB",
    color: "#3e7f6a",
    time: "10:47",
    text: "Alle 15:00 facciamo una review live nel canale vocale: chi vuole può portare il proprio reel.",
  },
];

export const currentUser = { name: "Giulia Rinaldi", initials: "GR", role: "Videomaker", plan: "Piano Pro" };
