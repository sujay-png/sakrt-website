// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";

export default defineConfig({
  site: "https://sakrt.in",
  trailingSlash: "always",
  integrations: [sitemap()],
  output: "server",
  adapter: vercel({
    isr: {
      expiration: 300,
    },
  }),
  redirects: {
    "/biodegradable-water-bottles-mangalore": "/",
  },
});
