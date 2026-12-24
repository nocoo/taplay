import { describe, expect, test } from "bun:test";

import worker, { buildLivePayload, handleRequest } from "./index";

function createMockEnv(
	overrides: Partial<Env> = {},
	assetHandler?: (request: Request) => Response,
): Env {
	const handler =
		assetHandler ??
		(() =>
			new Response("<!doctype html><html><body>Taplay</body></html>", {
				status: 200,
				headers: { "Content-Type": "text/html; charset=utf-8" },
			}));
	return {
		APP_ENV: "test",
		ASSETS: {
			fetch: (input: RequestInfo | URL) =>
				Promise.resolve(
					handler(input instanceof Request ? input : new Request(input)),
				),
		} as unknown as Fetcher,
		...overrides,
	};
}

describe("taplay worker", () => {
	test("builds live metadata payload", () => {
		const payload = buildLivePayload("production");
		expect(payload.status).toBe("ok");
		expect(payload.name).toBe("taplay.app");
		expect(payload.env).toBe("production");
	});

	test("redirects www.taplay.app to taplay.app with 301", async () => {
		const env = createMockEnv();
		const res = await handleRequest(
			new Request("https://www.taplay.app/hello?from=www"),
			env,
		);
		expect(res.status).toBe(301);
		expect(res.headers.get("Location")).toBe(
			"https://taplay.app/hello?from=www",
		);
	});

	test("serves /api/live for GET and HEAD", async () => {
		const env = createMockEnv({ APP_ENV: "production" });
		const getRes = await worker.fetch(
			new Request("https://taplay.app/api/live"),
			env,
		);
		expect(getRes.status).toBe(200);
		expect(getRes.headers.get("Cache-Control")).toBe("no-store");
		const body = (await getRes.json()) as {
			status: string;
			name: string;
			env: string;
		};
		expect(body.status).toBe("ok");
		expect(body.name).toBe("taplay.app");
		expect(body.env).toBe("production");

		const headRes = await handleRequest(
			new Request("https://taplay.app/api/live", { method: "HEAD" }),
			env,
		);
		expect(headRes.status).toBe(200);
		expect(await headRes.text()).toBe("");
	});

	test("rejects unsupported methods on /api/live", async () => {
		const env = createMockEnv();
		const res = await handleRequest(
			new Request("https://taplay.app/api/live", { method: "POST" }),
			env,
		);
		expect(res.status).toBe(405);
		expect(res.headers.get("Allow")).toBe("GET, HEAD");
	});

	test("serves static assets with security headers", async () => {
		const env = createMockEnv();
		const res = await handleRequest(new Request("https://taplay.app/"), env);
		expect(res.status).toBe(200);
		expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
		expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
	});

	test("omits same-origin CORP on non-HTML assets", async () => {
		const env = createMockEnv(
			{},
			() =>
				new Response("body{}", {
					status: 200,
					headers: { "Content-Type": "text/css; charset=utf-8" },
				}),
		);
		const res = await handleRequest(
			new Request("https://taplay.app/assets/app.css"),
			env,
		);
		expect(res.status).toBe(200);
		expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
		expect(res.headers.get("Cross-Origin-Resource-Policy")).toBeNull();
	});
});
