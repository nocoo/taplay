import { describe, expect, test } from "bun:test";

import {
	createInitialPortalState,
	getSelectedSlot,
	selectSlotById,
	selectSlotByKey,
} from "./portal-state";

describe("portal state", () => {
	test("initializes with first cartridge selected", () => {
		const state = createInitialPortalState();
		expect(state.slots.length).toBe(3);
		expect(state.playableCount).toBe(0);
		expect(getSelectedSlot(state)?.id).toBe("cartridge-01");
	});

	test("handles empty slots safely", () => {
		const state = createInitialPortalState([]);
		expect(state.selectedSlotId).toBe("");
		expect(getSelectedSlot(state)).toBeUndefined();
	});

	test("selects a valid slot by id and ignores unknown or unchanged ids", () => {
		const initial = createInitialPortalState();
		const next = selectSlotById(initial, "cartridge-02");
		expect(next.selectedSlotId).toBe("cartridge-02");
		expect(selectSlotById(next, "cartridge-02")).toBe(next);
		expect(selectSlotById(next, "missing")).toBe(next);
	});

	test("selects a slot by numeric shortcut key", () => {
		const initial = createInitialPortalState();
		expect(selectSlotByKey(initial, "3").selectedSlotId).toBe("cartridge-03");
		expect(selectSlotByKey(initial, "9")).toBe(initial);
		expect(selectSlotByKey(initial, "a")).toBe(initial);
	});
});
