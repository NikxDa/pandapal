import { defineConfig } from "astro/config";
import node from "@astrojs/node";

const publicOrigin = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL) : undefined;

export default defineConfig({
  security: {
    allowedDomains: publicOrigin
      ? [
          {
            hostname: publicOrigin.hostname,
            protocol: publicOrigin.protocol.slice(0, -1),
            port: publicOrigin.port || undefined,
          },
        ]
      : [],
  },
  output: "server",
  adapter: node({ mode: "standalone", bodySizeLimit: 6 * 1024 * 1024 }),
});
