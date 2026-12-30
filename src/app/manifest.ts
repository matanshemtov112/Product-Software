import type { MetadataRoute } from "next";

// Lets "Add to Home Screen" open the site full-screen with its own icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Supplier Trade",
    short_name: "Supplier Trade",
    description: "השוואת ספקים וסלי רכש לעסקי מזון",
    start_url: "/",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "he",
    background_color: "#faf6ef",
    theme_color: "#0d2b2f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
