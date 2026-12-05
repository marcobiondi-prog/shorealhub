// Calcola una volta le descrizioni (testo) con cui l'analisi AI confronta le inquadrature.
// Così nel browser serve solo il modello delle immagini. Uso: node scripts/ai-prompts.mjs
// (oppure MODELS_DIR=/percorso node scripts/ai-prompts.mjs, senza scaricare nulla).
import { writeFileSync } from "node:fs";
import { AutoTokenizer, CLIPTextModelWithProjection, env } from "@huggingface/transformers";

// Facoltativo: cartella con i file del modello già scaricati (MODELS_DIR/Xenova/clip-vit-base-patch32/...).
if (process.env.MODELS_DIR) {
  env.localModelPath = process.env.MODELS_DIR;
  env.allowRemoteModels = false;
}

const MODEL = "Xenova/clip-vit-base-patch32";
const PROMPTS = {
  matrimonio: [
    "a wedding ceremony",
    "a bride and groom",
    "a bride in a white dress",
    "wedding rings and flowers",
    "a wedding reception party",
  ],
  commercial: [
    "a product advertisement",
    "a commercial shot of a product",
    "a person using a product",
    "a close-up of a product on a table",
    "a coffee cup advertisement",
  ],
  musica: [
    "a concert on stage with lights",
    "a musician playing an instrument",
    "a singer with a microphone",
    "a crowd at a music festival",
    "a music video scene",
  ],
  sport: ["an athlete in action", "a sports competition", "a cyclist racing", "a runner sprinting", "a soccer match"],
  viaggi: [
    "a beautiful landscape",
    "an aerial view of mountains",
    "a travel destination by the sea",
    "a historic city street",
    "a sunset over nature",
  ],
  documentario: [
    "an interview with a person",
    "a documentary scene of daily life",
    "a craftsman working with his hands",
    "a portrait of a person talking",
    "people in a real environment",
  ],
  moda: [
    "a fashion model posing",
    "a fashion photo shoot",
    "a model on a runway",
    "elegant clothes in a studio",
    "a close-up portrait with makeup",
  ],
  immobiliare: [
    "a modern house interior",
    "a living room with large windows",
    "a building exterior",
    "a luxury kitchen",
    "an aerial view of a villa",
  ],
  social: [
    "a person talking to the camera",
    "a trendy lifestyle shot",
    "friends having fun",
    "a vertical selfie video",
    "a colorful street food scene",
  ],
};
const AESTHETIC = {
  good: [
    "a stunning cinematic shot",
    "a beautiful professional photograph",
    "an award winning cinematography frame",
    "a well composed dramatic image",
  ],
  bad: [
    "a blurry low quality photo",
    "a boring dull image",
    "an amateur badly framed shot",
    "a dark underexposed picture",
  ],
};

const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const model = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: "q8" });
async function embed(texts) {
  const inputs = tokenizer(texts, { padding: true, truncation: true });
  const { text_embeds } = await model(inputs);
  const [n, d] = text_embeds.dims;
  const data = text_embeds.data;
  return Array.from({ length: n }, (_, i) => {
    const v = Array.from(data.slice(i * d, (i + 1) * d));
    const norm = Math.hypot(...v);
    return v.map((x) => Math.round((x / norm) * 1e4) / 1e4);
  });
}
const out = { model: MODEL, categories: {}, aesthetic: {} };
for (const [k, list] of Object.entries(PROMPTS)) out.categories[k] = await embed(list);
for (const [k, list] of Object.entries(AESTHETIC)) out.aesthetic[k] = await embed(list);
writeFileSync(new URL("../src/lib/ai-prompts.json", import.meta.url), JSON.stringify(out));
console.log("ok", Object.keys(out.categories).length, "categorie");
