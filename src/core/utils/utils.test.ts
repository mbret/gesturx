import { describe, expect, it } from "vitest";
import { omitUnset } from "./utils.ts";

describe("omitUnset", () => {
	it("leaves out undefined and NaN, and keeps the rest", () => {
		expect(
			omitUnset({ a: undefined, b: Number.NaN, c: 0, d: false, e: 15 }),
		).toEqual({ c: 0, d: false, e: 15 });
	});

	it("gives an empty object for undefined", () => {
		expect(omitUnset(undefined)).toEqual({});
	});
});
