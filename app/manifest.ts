import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Capital 50 AI",
    short_name: "Capital 50",
    start_url: "/dashboard.html",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#00A3B3",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
