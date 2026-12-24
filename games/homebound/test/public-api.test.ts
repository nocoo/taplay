import { expect, test } from "bun:test";

import { mount } from "../src/index";
import type * as PublicApi from "../src/public-api";

test("implementation conforms to the published mount signature", () => {
	const published: typeof PublicApi.mount = mount;
	expect(typeof published).toBe("function");
});
