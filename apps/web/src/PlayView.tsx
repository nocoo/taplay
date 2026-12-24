import { useGameHost } from "./viewmodels/use-game-host";

const STATUS_TEXT = {
	loading: "LOADING CARTRIDGE…",
	missing: "NO SUCH CARTRIDGE",
	error: "CARTRIDGE FAILED TO LOAD",
} as const;

export function PlayView({ gameId }: { gameId: string }) {
	const { hostRef, status } = useGameHost(gameId);

	return (
		<div className="play-stage">
			<div ref={hostRef} className="play-host" />
			{status === "ready" ? null : (
				<div className="play-status">
					<p>{STATUS_TEXT[status]}</p>
					{status === "loading" ? null : <a href="/">BACK TO PORTAL</a>}
				</div>
			)}
		</div>
	);
}
