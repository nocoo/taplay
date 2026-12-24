import { describe, expect, test } from "bun:test";

import { resolveRoute } from "./route";

describe("resolveRoute", () => {
	test("maps play paths to a game id", () => {
		expect(resolveRoute("/play/homebound")).toEqual({
			kind: "play",
			gameId: "homebound",
		});
		expect(resolveRoute("/play/homebound/")).toEqual({
			kind: "play",
			gameId: "homebound",
		});
	});

	test("falls back to the portal home", () => {
		expect(resolveRoute("/")).toEqual({ kind: "home" });
		expect(resolveRoute("/play/")).toEqual({ kind: "home" });
		expect(resolveRoute("/play/Home Bound")).toEqual({ kind: "home" });
		expect(resolveRoute("/play/homebound/extra")).toEqual({ kind: "home" });
	});
});
