import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clocked Out", short_name: "Clocked Out", description: "Terrible for productivity. Great for morale.",
    start_url: "/desk", scope: "/", display: "standalone", background_color: "#FFCE32", theme_color: "#171717",
    categories: ["games", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Today's assignment", url: "/play/daily" }, { name: "Join a party", url: "/party" }],
  };
}
