import { describe, expect, test } from "bun:test";

import {
	countPlayableGames,
	formatSlotNumber,
	INITIAL_GAME_SLOTS,
	SITE_METADATA,
} from "./catalog";

describe("catalog", () => {
	test("exposes site metadata for taplay.app", () => {
		expect(SITE_METADATA.name).toBe("Taplay");
		expect(SITE_METADATA.domain).toBe("taplay.app");
	});

	test("formats slot numbers with zero padding", () => {
		expect(formatSlotNumber(1)).toBe("NO.01");
		expect(formatSlotNumber(12)).toBe("NO.12");
		expect(formatSlotNumber(-3)).toBe("NO.00");
	});

	test("counts playable games accurately", () => {
		expect(countPlayableGames(INITIAL_GAME_SLOTS)).toBe(0);
		expect(
			countPlayableGames([
				...INITIAL_GAME_SLOTS,
				{
					id: "demo",
					slotNumber: 4,
					title: "Demo",
					genre: "Arcade",
					tagline: "Playable test entry.",
					status: "playable",
					href: "/play/demo",
				},
			]),
		).toBe(1);
	});
});
