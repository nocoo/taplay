export type GameSlotStatus = "playable" | "upcoming";

export interface GameSlot {
	id: string;
	slotNumber: number;
	title: string;
	genre: string;
	tagline: string;
	status: GameSlotStatus;
	href?: string;
}

export interface SiteMetadata {
	name: string;
	domain: string;
	tagline: string;
	description: string;
}

export const SITE_METADATA: SiteMetadata = {
	name: "Taplay",
	domain: "taplay.app",
	tagline: "Tap in. Play now.",
	description:
		"A curated portal for small, tactile web games — instant to open, crafted to feel good in the hand.",
};

export const INITIAL_GAME_SLOTS: readonly GameSlot[] = [
	{
		id: "cartridge-01",
		slotNumber: 1,
		title: "Cartridge 01",
		genre: "Arcade",
		tagline: "First playable build warming up on the bench.",
		status: "upcoming",
	},
	{
		id: "cartridge-02",
		slotNumber: 2,
		title: "Cartridge 02",
		genre: "Puzzle",
		tagline: "Quiet rules, sharp feedback, zero clutter.",
		status: "upcoming",
	},
	{
		id: "cartridge-03",
		slotNumber: 3,
		title: "Cartridge 03",
		genre: "Experiment",
		tagline: "Reserved slot for the next browser toy.",
		status: "upcoming",
	},
];

export function formatSlotNumber(slotNumber: number): string {
	return `NO.${String(Math.max(0, Math.floor(slotNumber))).padStart(2, "0")}`;
}

export function countPlayableGames(slots: readonly GameSlot[]): number {
	let count = 0;
	for (const slot of slots) {
		if (slot.status === "playable") {
			count += 1;
		}
	}
	return count;
}
