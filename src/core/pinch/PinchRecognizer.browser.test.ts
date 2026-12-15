import { expect, it } from "vitest";
import {
	createContainer,
	ctrlWheel,
	hasTouch,
	hasTrackpad,
	touch,
	trackpadPinch,
} from "../../tests/browser/input.ts";
import { eventsFor, waitFor } from "../../tests/utils.ts";
import { PinchRecognizer } from "./PinchRecognizer.ts";
import { WHEEL_PAUSE } from "./wheelPause.ts";

/**
 * Two fingers that spread from 100 px to 200 px apart. Chromium sends one
 * `pointermove` for each finger of a touch move.
 */
it.runIf(hasTouch)("two fingers that spread are a pinch", async () => {
	const recognizer = new PinchRecognizer({ container: createContainer() });

	const fingers = (spread: number) => [
		{ id: 1, x: 150 - spread, y: 300 },
		{ id: 2, x: 250 + spread, y: 300 },
	];

	const events = await eventsFor(recognizer.events$, () =>
		touch([
			{ at: 0, type: "touchStart", points: fingers(0) },
			...[1, 2, 3, 4, 5].map((i) => ({
				at: 16 * i,
				type: "touchMove" as const,
				points: fingers(10 * i),
			})),
			{ at: 100, type: "touchEnd", points: [] },
		]),
	);

	expect(events.map(({ type, scale }) => ({ type, scale }))).toEqual([
		{ type: "pinchStart", scale: 1 },
		...[1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2].map((scale) => ({
			type: "pinchMove",
			scale,
		})),
		{ type: "pinchEnd", scale: 2 },
	]);
});

/**
 * A real trackpad pinch that doubles the scale. Chromium sends it as `wheel`
 * events with `ctrlKey`. If the recognizer didn't prevent the first one, the
 * page would zoom.
 */
it.runIf(hasTrackpad)(
	"a trackpad pinch is a pinch, and the page doesn't zoom",
	async () => {
		const recognizer = new PinchRecognizer({ container: createContainer() });
		let pageScale = 0;

		const events = await eventsFor(recognizer.events$, async () => {
			pageScale = await trackpadPinch({ x: 200, y: 300 }, 2);
			await waitFor(WHEEL_PAUSE + 50);
		});

		const moves = events.slice(1, -1);
		const end = events[events.length - 1];

		expect(pageScale).toBe(1);
		expect(events[0]?.type).toBe("pinchStart");
		expect(moves.length).toBeGreaterThan(0);
		expect(moves.every(({ type }) => type === "pinchMove")).toBe(true);
		expect(end?.type).toBe("pinchEnd");
		expect(end?.scale).toBeCloseTo(2, 3);
		expect(events.every(({ event }) => event.type === "wheel")).toBe(true);
		expect(events.every(({ pointers }) => pointers.length === 0)).toBe(true);
	},
);

/**
 * A mouse wheel turned with Ctrl sends `wheel` events with `ctrlKey`, as a
 * trackpad pinch does. The browser zooms the page by default.
 */
it("a wheel turned with Ctrl is a pinch, and the recognizer prevents its events", async () => {
	const container = createContainer();
	const recognizer = new PinchRecognizer({ container });
	const wheels: WheelEvent[] = [];

	container.addEventListener("wheel", (event) => wheels.push(event));

	const events = await eventsFor(recognizer.events$, async () => {
		await ctrlWheel([
			{ at: 0, x: 200, y: 300, deltaY: -50 },
			{ at: 16, x: 200, y: 300, deltaY: -50 },
		]);
		await waitFor(WHEEL_PAUSE + 50);
	});

	/** The `deltaY` of each event in px. A line is 40 px, a page 800 px. */
	const pixels = wheels.map(
		({ deltaY, deltaMode }) => deltaY * ([1, 40, 800][deltaMode] ?? 1),
	);
	const scale = pixels.reduce((acc, px) => acc * Math.exp(-px / 100), 1);

	expect(wheels.length).toBeGreaterThan(0);
	expect(wheels.every(({ ctrlKey }) => ctrlKey)).toBe(true);
	expect(wheels.every(({ defaultPrevented }) => defaultPrevented)).toBe(true);
	expect(events.map(({ type }) => type)).toEqual([
		"pinchStart",
		...wheels.map(() => "pinchMove"),
		"pinchEnd",
	]);
	expect(events[events.length - 1]?.scale).toBeCloseTo(scale, 5);
});
