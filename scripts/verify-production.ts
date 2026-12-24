const baseUrl = (process.env.DEPLOY_URL ?? "https://taplay.app").replace(
	/\/+$/,
	"",
);

async function verify(): Promise<void> {
	const homeRes = await fetch(`${baseUrl}/`, {
		headers: { Accept: "text/html" },
	});
	if (homeRes.status !== 200) {
		throw new Error(`GET ${baseUrl}/ returned ${homeRes.status}`);
	}
	const html = await homeRes.text();
	if (!html.includes("Taplay")) {
		throw new Error(`GET ${baseUrl}/ response missing expected title`);
	}

	const liveRes = await fetch(`${baseUrl}/api/live`, {
		headers: { Accept: "application/json" },
	});
	if (liveRes.status !== 200) {
		throw new Error(`GET ${baseUrl}/api/live returned ${liveRes.status}`);
	}
	const live = (await liveRes.json()) as {
		status?: string;
		name?: string;
		version?: string;
		revision?: string;
	};
	if (live.status !== "ok" || live.name !== "taplay.app") {
		throw new Error(`Unexpected /api/live payload: ${JSON.stringify(live)}`);
	}

	console.log(
		`Verified ${baseUrl} (version=${live.version ?? "unknown"}, revision=${live.revision ?? "unknown"})`,
	);
}

await verify();

export {};
