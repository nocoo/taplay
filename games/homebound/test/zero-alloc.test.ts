import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const SIM = resolve(import.meta.dir, "../src/sim");
const HOT_PATH = [
	join(SIM, "step.ts"),
	join(SIM, "math.ts"),
	...readdirSync(join(SIM, "systems"))
		.filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
		.map((name) => join(SIM, "systems", name)),
];

const ALLOCATING_SYNTAX: readonly [string, RegExp][] = [
	["new object", /\bnew\s+[A-Z]/],
	["closure", /=>/],
	["nested function", /\bfunction\b/],
	["template string", /`/],
	[
		"array helper",
		/\.(map|filter|reduce|slice|concat|flatMap|splice|join|split|from|of)\(/,
	],
	["spread", /\.\.\./],
	["object literal", /[=:,(]\s*\{/],
	["array literal", /[=:,(]\s*\[/],
];

describe("zero-allocation hot path (design 9.3)", () => {
	test("step and systems allocate only at module load", () => {
		const offences: string[] = [];
		for (const file of HOT_PATH) {
			const lines = readFileSync(file, "utf8").split("\n");
			let depth = 0;
			lines.forEach((line, index) => {
				const insideFunction = depth > 0 && /^\t/.test(line);
				if (insideFunction) {
					for (const [label, pattern] of ALLOCATING_SYNTAX) {
						if (pattern.test(line)) {
							offences.push(
								`${file.slice(SIM.length + 1)}:${index + 1} ${label}`,
							);
						}
					}
				}
				if (/^export function|^function/.test(line)) depth = 1;
				if (/^}/.test(line)) depth = 0;
			});
		}
		expect(offences).toEqual([]);
		expect(HOT_PATH.length).toBeGreaterThan(6);
	});
});
