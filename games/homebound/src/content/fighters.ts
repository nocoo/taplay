export const ZONE = {
	engine: 0,
	cockpit: 1,
	wingLeft: 2,
	wingRight: 3,
} as const;

export const ZONE_COUNT = 4;

export const FIGHTER_TYPE = {
	bf109: 0,
	fw190: 1,
} as const;

export interface FighterType {
	readonly id: string;
	readonly name: string;
	readonly wingspan: number;
	readonly airspeed: readonly [number, number];
	readonly durability: number;
	readonly zoneHits: readonly [number, number, number, number];
	readonly totalHits: number;
	readonly spheres: readonly number[];
	readonly boundRadius: number;
	readonly vertices: readonly number[];
	readonly edges: readonly number[];
	readonly engineHz: number;
}

export const BF109: FighterType = {
	id: "bf109g",
	name: "BF 109 G",
	wingspan: 9.9,
	airspeed: [150, 170],
	durability: 1,
	zoneHits: [6, 3, 10, 10],
	totalHits: 18,
	spheres: [
		2.8, 0, -0.2, 1.15, 0.6, 0, 0.85, 1.05, 0.3, -2.1, -0.1, 1.7, 0.3, 2.1,
		-0.1, 1.7,
	],
	boundRadius: 5.2,
	vertices: [
		4.6, 0, 0, 0.8, 0, 0.85, -4.4, 0, 0.2, -4.3, 0, 1.7, 0.2, -4.95, 0.25, 0.2,
		4.95, 0.25, 1.6, -0.6, -0.35, 1.6, 0.6, -0.35, -0.6, -0.6, -0.35, -0.6, 0.6,
		-0.35, -4, -1.5, 0.4, -4, 1.5, 0.4,
	],
	edges: [
		0, 1, 1, 3, 3, 2, 0, 2, 0, 6, 0, 7, 6, 4, 4, 8, 7, 5, 5, 9, 8, 9, 2, 10, 2,
		11, 10, 11,
	],
	engineHz: 118,
};

export const FW190: FighterType = {
	id: "fw190a",
	name: "FW 190 A",
	wingspan: 10.5,
	airspeed: [155, 175],
	durability: 1.4,
	zoneHits: [6, 3, 10, 10],
	totalHits: 18,
	spheres: [
		2.6, 0, -0.1, 1.3, 0.4, 0, 0.85, 1.05, 0.3, -2.25, -0.15, 1.8, 0.3, 2.25,
		-0.15, 1.8,
	],
	boundRadius: 5.5,
	vertices: [
		4, 0, 0.65, 4, 0, -0.65, 4, -0.68, 0, 4, 0.68, 0, 0.3, 0, 0.95, -4.1, 0,
		0.25, -4, 0, 1.75, 0.3, -5.25, 0.2, 0.3, 5.25, 0.2, -0.8, 0, -0.45, -3.8,
		-1.6, 0.45, -3.8, 1.6, 0.45,
	],
	edges: [
		0, 2, 2, 1, 1, 3, 3, 0, 0, 4, 4, 6, 6, 5, 5, 9, 9, 1, 2, 7, 7, 9, 3, 8, 8,
		9, 5, 10, 5, 11, 10, 11,
	],
	engineHz: 104,
};

export const FIGHTER_TYPES: readonly FighterType[] = [BF109, FW190];
