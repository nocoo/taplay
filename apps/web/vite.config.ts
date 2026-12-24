import { execFileSync } from "node:child_process";

import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import manifest from "./package.json" with { type: "json" };

function resolveRevision(): string {
	const fromEnv = process.env.RELEASE_REVISION ?? process.env.GITHUB_SHA;
	if (fromEnv) return fromEnv;
	try {
		return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
			encoding: "utf8",
		}).trim();
	} catch {
		return "dev";
	}
}

export default defineConfig({
	plugins: [react(), cloudflare()],
	define: {
		__APP_VERSION__: JSON.stringify(manifest.version),
		__APP_REVISION__: JSON.stringify(resolveRevision()),
	},
	build: {
		target: "es2022",
	},
});
