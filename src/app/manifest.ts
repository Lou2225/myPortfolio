import type { MetadataRoute } from "next";
import { DEFAULT_APPEARANCE } from "@/data/appearance";
import { getPortfolioContent } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let name = "Portfolio";
  let shortName = "Portfolio";
  let description = "";
  let canvasHex = DEFAULT_APPEARANCE.defaultTheme === "light" ? "#f5f2eb" : "#08080a";

  try {
    const db = await getPortfolioContent();
    const shortTitle = [db.profile.name, db.profile.lastName]
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .join(" ");
    if (shortTitle || db.profile.headline) {
      name = [shortTitle, db.profile.headline].filter(Boolean).join(" — ");
    }
    shortName = (db.profile.monogram || shortTitle || "Portfolio").slice(0, 12);
    description = db.profile.bio || "";
    canvasHex = db.appearance.defaultTheme === "light" ? "#f5f2eb" : "#08080a";
  } catch {
    // Keep neutral manifest defaults if DB read is temporarily unreachable
  }

  return {
    id: "/",
    name,
    short_name: shortName,
    description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: canvasHex,
    theme_color: canvasHex,
    categories: ["portfolio", "developer", "technology"],
    shortcuts: [
      {
        name: "Selected Projects",
        short_name: "Projects",
        url: "/#projects",
      },
      {
        name: "Contact & Inquiries",
        short_name: "Contact",
        url: "/#contact",
      },
    ],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
