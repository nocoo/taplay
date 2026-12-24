import { useCallback, useEffect, useState } from "react";

import {
	createInitialPortalState,
	getSelectedSlot,
	selectSlotById,
	selectSlotByKey,
} from "./portal-state";

export function usePortalViewModel() {
	const [state, setState] = useState(() => createInitialPortalState());

	const selectSlot = useCallback((slotId: string) => {
		setState((prev) => selectSlotById(prev, slotId));
	}, []);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			setState((prev) => selectSlotByKey(prev, event.key));
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	return {
		slots: state.slots,
		selectedSlotId: state.selectedSlotId,
		selectedSlot: getSelectedSlot(state),
		playableCount: state.playableCount,
		selectSlot,
	};
}
