// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";

export default defineConfig({
  site: "https://www.sakrt.in",
  trailingSlash: "always",
  integrations: [sitemap()],
  output: "server",
  build: {
    inlineStylesheets: "always",
  },
  adapter: vercel({
    isr: {
      expiration: 60,
    },
  }),
  redirects: {
    "/biodegradable-water-bottles-mangalore": "/",
    "/compostable-products-manufacturer-in-mangaluru": "/",
  },
});
