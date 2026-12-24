export type PortalRoute = { kind: "home" } | { kind: "play"; gameId: string };

const PLAY_PATH = /^\/play\/([a-z0-9-]+)\/?$/;

export function resolveRoute(pathname: string): PortalRoute {
	const gameId = PLAY_PATH.exec(pathname)?.[1];
	return gameId ? { kind: "play", gameId } : { kind: "home" };
}
