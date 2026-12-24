import { formatSlotNumber, SITE_METADATA } from "@taplay/shared";

import { PlayView } from "./PlayView";
import { resolveRoute } from "./viewmodels/route";
import { usePortalViewModel } from "./viewmodels/use-portal-vm";

export function App() {
	const route = resolveRoute(window.location.pathname);
	return route.kind === "play" ? (
		<PlayView gameId={route.gameId} />
	) : (
		<PortalView />
	);
}

function PortalView() {
	const vm = usePortalViewModel();

	return (
		<div className="shell">
			<div className="ambient-glow" aria-hidden="true" />

			<header className="topbar">
				<div className="brand">
					<span className="brand-mark" aria-hidden="true">
						<svg viewBox="0 0 24 24" fill="none">
							<path d="M8 6.5L18.5 12L8 17.5V6.5Z" fill="currentColor" />
						</svg>
					</span>
					<span className="brand-name">{SITE_METADATA.name.toUpperCase()}</span>
					<span className="brand-domain">{SITE_METADATA.domain}</span>
				</div>

				<div className="live-pill" aria-label="Portal status online">
					<span className="live-dot" aria-hidden="true" />
					<span>ONLINE</span>
				</div>
			</header>

			<main className="stage">
				<section className="hero" aria-labelledby="hero-title">
					<p className="eyebrow">HELLO, WORLD · GAME PORTAL</p>
					<h1 id="hero-title" className="hero-title">
						Small games,
						<br />
						<span className="hero-title-accent">ready at a tap.</span>
					</h1>
					<p className="hero-lead">{SITE_METADATA.description}</p>

					<div className="telemetry-bar">
						<div className="telemetry-item">
							<span className="telemetry-label">PLAYABLE</span>
							<span className="telemetry-value">
								{String(vm.playableCount).padStart(2, "0")}
							</span>
						</div>
						<div className="telemetry-divider" aria-hidden="true" />
						<div className="telemetry-item">
							<span className="telemetry-label">CARTRIDGE BAYS</span>
							<span className="telemetry-value">
								{String(vm.slots.length).padStart(2, "0")}
							</span>
						</div>
						<div className="telemetry-divider" aria-hidden="true" />
						<div className="telemetry-item">
							<span className="telemetry-label">SELECTED</span>
							<span className="telemetry-value">
								{vm.selectedSlot
									? formatSlotNumber(vm.selectedSlot.slotNumber)
									: "NONE"}
							</span>
						</div>
					</div>
				</section>

				<section className="deck" aria-label="Upcoming game cartridge bays">
					<div className="deck-header">
						<span className="deck-title">CARTRIDGE DECK</span>
						<span className="deck-hint">PRESS 1 – 3 OR TAP A BAY</span>
					</div>

					<div className="deck-grid">
						{vm.slots.map((slot) => {
							const active = slot.id === vm.selectedSlotId;
							return (
								<button
									key={slot.id}
									type="button"
									className={active ? "cartridge is-active" : "cartridge"}
									aria-pressed={active}
									onClick={() => vm.selectSlot(slot.id)}
								>
									<div className="cartridge-top">
										<span className="cartridge-code">
											{formatSlotNumber(slot.slotNumber)}
										</span>
										<span className="cartridge-genre">{slot.genre}</span>
									</div>

									<div className="cartridge-body">
										<h2 className="cartridge-title">{slot.title}</h2>
										<p className="cartridge-tagline">{slot.tagline}</p>
									</div>

									<div className="cartridge-footer">
										<span className="cartridge-status">
											{slot.status === "playable" ? "READY" : "STANDBY"}
										</span>
										<span className="cartridge-notch" aria-hidden="true" />
									</div>
								</button>
							);
						})}
					</div>
				</section>
			</main>

			<footer className="footer">
				<span>
					{SITE_METADATA.domain} · {SITE_METADATA.tagline}
				</span>
				<span className="footer-meta">
					v{__APP_VERSION__} · {__APP_REVISION__}
				</span>
			</footer>
		</div>
	);
}
