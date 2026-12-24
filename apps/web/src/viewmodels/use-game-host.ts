import { useEffect, useRef, useState } from "react";

export interface GameModule {
	mount(
		el: HTMLElement,
		opts?: { onExit?: () => void; debug?: boolean },
	): () => void;
}

export type GameHostStatus = "loading" | "ready" | "missing" | "error";

const GAME_LOADERS: Readonly<Record<string, () => Promise<GameModule>>> = {
	homebound: () => import("@taplay/homebound"),
};

export function useGameHost(gameId: string) {
	const hostRef = useRef<HTMLDivElement>(null);
	const [status, setStatus] = useState<GameHostStatus>("loading");

	useEffect(() => {
		const load = GAME_LOADERS[gameId];
		if (!load) {
			setStatus("missing");
			return;
		}
		setStatus("loading");
		let cancelled = false;
		let unmount: (() => void) | undefined;
		load()
			.then((game) => {
				const host = hostRef.current;
				if (cancelled || !host) return;
				unmount = game.mount(host, {
					onExit: () => window.location.assign("/"),
					debug: import.meta.env.DEV,
				});
				setStatus("ready");
			})
			.catch(() => {
				if (!cancelled) setStatus("error");
			});
		return () => {
			cancelled = true;
			unmount?.();
		};
	}, [gameId]);

	return { hostRef, status };
}
