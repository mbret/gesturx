import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultSettings, updateInterval } from "./settings.ts";

const readme = readFileSync("README.md", "utf8");

/** The default of each option in the table of the README section `title`. */
const readmeDefaults = (title: string) => {
	const section = readme
		.split(/^### /m)
		.find((section) => section.startsWith(`${title}\n`));
	const rows = section?.matchAll(/^\| `(\w+)` +\| `([^`]+)`/gm) ?? [];

	return Object.fromEntries(
		[...rows].map(([, name, value = ""]) => [name, JSON.parse(value)]),
	);
};

describe("defaultSettings", () => {
	const { interval, ...tap } = defaultSettings.tap;

	it.each([
		["Tap", tap],
		["Pan", defaultSettings.pan],
		["Pinch", defaultSettings.pinch],
		["Rotate", defaultSettings.rotate],
		["Swipe", defaultSettings.swipe],
		["Hold", defaultSettings.hold],
	])("has the defaults of the README for %s", (title, options) => {
		expect(readmeDefaults(title)).toMatchObject(options);
	});
});

describe("updateInterval", () => {
	const { tap } = defaultSettings;
	// the README gives the default for 2 taps or more first
	const { interval } = readmeDefaults("Tap");
	const doubleTap = { ...tap, maxTaps: 2, interval };

	it("follows maxTaps while the interval is the default", () => {
		expect(updateInterval(tap, { ...tap, maxTaps: 2 })).toEqual(doubleTap);
		expect(updateInterval(doubleTap, { ...doubleTap, maxTaps: 1 })).toEqual(
			tap,
		);
	});

	it("keeps the interval that the user sets", () => {
		const edited = { ...tap, interval: 200 };

		expect(updateInterval(tap, edited)).toEqual(edited);
		expect(updateInterval(edited, { ...edited, maxTaps: 2 })).toEqual({
			...edited,
			maxTaps: 2,
		});
	});
});
