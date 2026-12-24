export interface LivePayload {
	status: "ok";
	name: string;
	version: string;
	revision: string;
	env: string;
}

const APP_VERSION =
	typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.1.0";
const APP_REVISION =
	typeof __APP_REVISION__ === "string" ? __APP_REVISION__ : "dev";

function applySecurityHeaders(response: Response): Response {
	const headers = new Headers(response.headers);
	headers.set("X-Content-Type-Options", "nosniff");
	headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
	if (headers.get("Content-Type")?.includes("text/html")) {
		headers.set("Cross-Origin-Resource-Policy", "same-origin");
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

export function buildLivePayload(envName: string): LivePayload {
	return {
		status: "ok",
		name: "taplay.app",
		version: APP_VERSION,
		revision: APP_REVISION,
		env: envName,
	};
}

export async function handleRequest(
	request: Request,
	env: Env,
): Promise<Response> {
	const url = new URL(request.url);
	const host = (request.headers.get("Host") ?? url.host)
		.split(":")[0]
		?.toLowerCase();

	if (host === "www.taplay.app") {
		url.hostname = "taplay.app";
		url.protocol = "https:";
		url.port = "";
		return Response.redirect(url.toString(), 301);
	}

	const path = url.pathname.replace(/\/+$/, "") || "/";

	if (path === "/api/live") {
		if (request.method !== "GET" && request.method !== "HEAD") {
			return Response.json(
				{ error: "Method not allowed" },
				{
					status: 405,
					headers: {
						Allow: "GET, HEAD",
						"Cache-Control": "no-store",
						"X-Content-Type-Options": "nosniff",
						"X-Robots-Tag": "noindex",
					},
				},
			);
		}
		const payload = buildLivePayload(env.APP_ENV || "production");
		const headers = {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"X-Robots-Tag": "noindex",
		};
		return new Response(
			request.method === "HEAD" ? null : JSON.stringify(payload),
			{ status: 200, headers },
		);
	}

	const assetResponse = await env.ASSETS.fetch(request);
	return applySecurityHeaders(assetResponse);
}

export default {
	fetch(request: Request, env: Env): Promise<Response> {
		return handleRequest(request, env);
	},
} satisfies ExportedHandler<Env>;
