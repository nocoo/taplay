import {
	countPlayableGames,
	type GameSlot,
	INITIAL_GAME_SLOTS,
} from "@taplay/shared";

export interface PortalState {
	slots: readonly GameSlot[];
	selectedSlotId: string;
	playableCount: number;
}

export function createInitialPortalState(
	slots: readonly GameSlot[] = INITIAL_GAME_SLOTS,
): PortalState {
	return {
		slots,
		selectedSlotId: slots[0]?.id ?? "",
		playableCount: countPlayableGames(slots),
	};
}

export function selectSlotById(
	state: PortalState,
	slotId: string,
): PortalState {
	const exists = state.slots.some((slot) => slot.id === slotId);
	if (!exists || state.selectedSlotId === slotId) {
		return state;
	}
	return {
		...state,
		selectedSlotId: slotId,
	};
}

export function selectSlotByKey(state: PortalState, key: string): PortalState {
	const index = Number(key) - 1;
	if (!Number.isInteger(index) || index < 0 || index >= state.slots.length) {
		return state;
	}
	const target = state.slots[index];
	return target ? selectSlotById(state, target.id) : state;
}

export function getSelectedSlot(state: PortalState): GameSlot | undefined {
	return state.slots.find((slot) => slot.id === state.selectedSlotId);
}
