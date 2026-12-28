import { merge } from "rxjs";
import { describe, expect, it } from "vitest";
import {
	createContainer,
	hasTouch,
	mouse,
	pointerTypes,
	touch,
} from "../../tests/browser/input.ts";
import { eventsFor, waitFor } from "../../tests/utils.ts";
import { TapRecognizer } from "./TapRecognizer.ts";

/**
 * Presses the left button of the mouse, or a finger, at (100, 100) at each
 * time of `presses`, and releases it 50 ms later.
 */
const taps = (pointerType: "mouse" | "touch", presses: number[]) =>
	pointerType === "mouse"
		? mouse([
				{ at: 0, type: "move", x: 100, y: 100 },
				...presses.flatMap((at) => [
					{ at, type: "down" as const },
					{ at: at + 50, type: "up" as const },
				]),
			])
		: touch(
				presses.flatMap((at) => [
					{
						at,
						type: "touchStart" as const,
						points: [{ id: 1, x: 100, y: 100 }],
					},
					{ at: at + 50, type: "touchEnd" as const, points: [] },
				]),
			);

/**
 * A browser under load can take the release 100 ms or more after the test sent
 * it, so a press can last longer than the default of 150 ms.
 */
const maxPressTime = 1000;

/**
 * The tap waits with timers, which Chromium holds back after a touch press.
 */
describe.each(pointerTypes)("Given a %s", (pointerType) => {
	it("taps once, in a timer after the release", async () => {
		const recognizer = new TapRecognizer({
			container: createContainer(),
			options: { maxPressTime },
		});

		const events = await eventsFor(recognizer.events$, () =>
			taps(pointerType, [0]),
		);

		expect(events.map(({ type, taps }) => [type, taps])).toEqual([["tap", 1]]);
	});

	it("counts two taps with maxTaps 2, after the default interval", async () => {
		const recognizer = new TapRecognizer({
			container: createContainer(),
			options: { maxTaps: 2, maxPressTime },
		});

		const events = await eventsFor(recognizer.events$, async () => {
			await taps(pointerType, [0, 130]);
			// the default interval of maxTaps 2 is 300 ms
			await waitFor(400);
		});

		expect(events.map(({ type, taps }) => [type, taps])).toEqual([["tap", 2]]);
	});
});

/**
 * Chromium holds back timers for about 100 ms after a touch press, so the
 * release comes before the timer of `maxPressTime`.
 */
it.runIf(hasTouch)(
	"a touch longer than maxPressTime is no tap, even with a late timer",
	async () => {
		const recognizer = new TapRecognizer({
			container: createContainer(),
			options: { maxPressTime: 40 },
		});

		const events = await eventsFor(recognizer.events$, () =>
			touch([
				{ at: 0, type: "touchStart", points: [{ id: 1, x: 100, y: 100 }] },
				{ at: 80, type: "touchEnd", points: [] },
			]),
		);

		expect(events).toEqual([]);
	},
);

it.runIf(hasTouch)(
	"two fingers tap with fingers 2 only, though they press and release one after the other",
	async () => {
		const container = createContainer();
		const oneFinger = new TapRecognizer({
			container,
			options: { maxPressTime },
		});
		const twoFingers = new TapRecognizer({
			container,
			options: { fingers: 2, maxPressTime },
		});
		const left = { id: 1, x: 100, y: 100 };
		const right = { id: 2, x: 200, y: 100 };

		const events = await eventsFor(
			merge(oneFinger.events$, twoFingers.events$),
			() =>
				touch([
					{ at: 0, type: "touchStart", points: [left] },
					{ at: 20, type: "touchStart", points: [left, right] },
					{ at: 60, type: "touchEnd", points: [left] },
					{ at: 80, type: "touchEnd", points: [] },
				]),
		);

		expect(
			events.map(({ pointers, center }) => [pointers.length, center]),
		).toEqual([[2, { x: 150, y: 100 }]]);
	},
);
