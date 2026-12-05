import type { MetadataRoute } from "next";

/** Manifest della web app: permette di installare Reelhub su telefono e computer. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Reelhub",
    short_name: "Reelhub",
    description: "Showreel generati dall'AI a partire dal tuo archivio video.",
    lang: "it",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#26282d",
    theme_color: "#1a2a52",
    categories: ["photo", "productivity", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // "Condividi" dalle altre app (Galleria, YouTube, Instagram…) verso Reelhub installata: Android/Chrome.
    share_target: {
      action: "/condividi",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [{ name: "media", accept: ["video/*", "image/*"] }],
      },
    },
    shortcuts: [
      { name: "Generatore", url: "/generatore", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Editor", url: "/editor", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Discussioni", url: "/discussioni", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
