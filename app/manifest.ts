import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Mi Closet", short_name: "Mi Closet", description: "Tu closet, sin internet y con sugerencias según el clima",
    lang: "es", start_url: "/", display: "standalone", background_color: "#f7f5f1", theme_color: "#1f3d36",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
