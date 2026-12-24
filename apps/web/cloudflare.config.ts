import { bindings, defineConfig } from "cf/config";

const ACCOUNT_ID = "d51a8fde361e4be31db17d8c56737c1f";

export default defineConfig((ctx) => {
	const base = {
		compatibilityDate: "2026-09-24",
		compatibilityFlags: ["global_fetch_strictly_public"],
		entrypoint: "worker/index.ts",
		workersDev: false,
		previewUrls: false,
		observability: {
			enabled: true,
		},
		assets: {
			notFoundHandling: "single-page-application" as const,
			runWorkerFirst: true,
		},
	};

	switch (ctx.mode) {
		case "dev":
			return {
				accountId: ACCOUNT_ID,
				worker: {
					...base,
					name: "taplay-dev",
					domains: [],
					env: {
						APP_ENV: bindings.text("dev"),
						ASSETS: bindings.assets(),
					},
				},
			};
		case "test":
			return {
				accountId: ACCOUNT_ID,
				worker: {
					...base,
					name: "taplay-test",
					domains: [],
					env: {
						APP_ENV: bindings.text("test"),
						ASSETS: bindings.assets(),
					},
				},
			};
		default:
			return {
				accountId: ACCOUNT_ID,
				worker: {
					...base,
					name: "taplay",
					domains: ["taplay.app", "www.taplay.app"],
					env: {
						APP_ENV: bindings.text("production"),
						ASSETS: bindings.assets(),
					},
				},
			};
	}
});
