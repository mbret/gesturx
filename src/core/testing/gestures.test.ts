import type { Observable, Subscription } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createContainer } from "../../tests/utils.ts";
import { HoldRecognizer } from "../hold/HoldRecognizer.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { PinchRecognizer } from "../pinch/PinchRecognizer.ts";
import { RotateRecognizer } from "../rotate/RotateRecognizer.ts";
import { SwipeRecognizer } from "../swipe/SwipeRecognizer.ts";
import { TapRecognizer } from "../tap/TapRecognizer.ts";
import { setupGestures } from "./index.ts";

let subscriptions: Subscription[] = [];

/** The events that `events$` emits from now on. */
const record = <T>(events$: Observable<T>) => {
	const events: T[] = [];

	subscriptions.push(events$.subscribe((event) => events.push(event)));

	return events;
};

afterEach(() => {
	for (const subscription of subscriptions) {
		subscription.unsubscribe();
	}

	subscriptions = [];
});

describe("Given fake timers", () => {
	let container = createContainer();
	const gestures = setupGestures({
		advanceTimers: vi.advanceTimersByTimeAsync,
	});

	beforeEach(() => {
		container = createContainer();
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	/** Runs `gesture`, and returns the time that it took. */
	const durationOf = async (gesture: Promise<void>) => {
		const start = Date.now();

		await gesture;

		return Date.now() - start;
	};

	describe("tap", () => {
		it("presses for 50 ms on the center of the element, and resolves once the tap is recognized", async () => {
			container.getBoundingClientRect = () => new DOMRect(100, 50, 300, 200);
			const events = record(new TapRecognizer({ container }).events$);

			expect(await durationOf(gestures.tap(container))).toBe(50);
			expect(events).toMatchObject([
				{ type: "tap", taps: 1, center: { x: 250, y: 150 } },
			]);
		});

		it("presses `taps` times, `interval` apart", async () => {
			const events = record(
				new TapRecognizer({ container, options: { maxTaps: 3 } }).events$,
			);

			expect(
				await durationOf(
					gestures.tap(container, { at: { x: 5, y: 5 }, taps: 3 }),
				),
			).toBe(3 * 50 + 2 * 50);

			// a tap of 2 or more comes interval after the last release
			await vi.advanceTimersByTimeAsync(300);

			expect(events).toMatchObject([
				{ type: "tap", taps: 3, center: { x: 5, y: 5 } },
			]);
		});

		it("presses `fingers` around the center", async () => {
			const events = record(
				new TapRecognizer({ container, options: { fingers: 2 } }).events$,
			);

			await gestures.tap(container, {
				at: { x: 100, y: 100 },
				fingers: 2,
				radius: 20,
			});

			expect(events).toMatchObject([
				{
					type: "tap",
					center: { x: 100, y: 100 },
					pointers: [
						{ pointerId: 1, x: 120, y: 100 },
						{ pointerId: 2, x: 80, y: 100 },
					],
				},
			]);
		});

		it("presses for `pressTime`", async () => {
			const events = record(new TapRecognizer({ container }).events$);

			await gestures.tap(container, { pressTime: 200 });

			// longer than maxPressTime
			expect(events).toEqual([]);
		});

		it.each(["mouse", "pen"] as const)(
			"presses with a %s",
			async (pointerType) => {
				const events = record(new TapRecognizer({ container }).events$);

				await gestures.tap(container, { pointerType });

				expect(events).toMatchObject([
					{ type: "tap", event: { type: "pointerdown", pointerType } },
				]);
			},
		);
	});

	describe("hold", () => {
		it("presses for 600 ms, longer than the default delay of a hold", async () => {
			const events = record(new HoldRecognizer({ container }).events$);

			expect(await durationOf(gestures.hold(container))).toBe(600);
			expect(events).toMatchObject([
				{ type: "holdStart", deltaTime: 0 },
				{ type: "holdEnd", deltaTime: 100 },
			]);
		});

		it("presses for `duration`", async () => {
			const events = record(
				new HoldRecognizer({ container, options: { delay: 400 } }).events$,
			);

			await gestures.hold(container, { duration: 300 });

			expect(events).toEqual([]);
		});

		it("presses `fingers` fingers on a circle of `radius` around `at`", async () => {
			const events = record(
				new HoldRecognizer({ container, options: { fingers: 3 } }).events$,
			);

			await gestures.hold(container, {
				at: { x: 100, y: 100 },
				fingers: 3,
				radius: 20,
			});

			const [start] = events;

			expect(start?.type).toBe("holdStart");
			expect(start?.center.x).toBeCloseTo(100);
			expect(start?.center.y).toBeCloseTo(100);
			expect(
				start?.pointers.map(({ pointerId, isPrimary, x, y }) => [
					pointerId,
					isPrimary,
					Math.round(x),
					Math.round(y),
				]),
			).toEqual([
				[1, true, 120, 100],
				[2, false, 90, 117],
				[3, false, 90, 83],
			]);
		});
	});

	describe("pan", () => {
		it("moves at an even speed for 300 ms, and lifts the fingers 50 ms after they stop", async () => {
			const events = record(new PanRecognizer({ container }).events$);
			const swipes = record(new SwipeRecognizer({ container }).events$);

			expect(
				await durationOf(gestures.pan(container, { to: { x: 100, y: 0 } })),
			).toBe(350);

			const moves = events.filter(({ type }) => type === "panMove");

			expect(events[0]).toMatchObject({ type: "panStart" });
			expect(moves.length).toBeGreaterThan(10);
			// at an even speed
			for (const { velocityX } of moves) {
				expect(velocityX).toBeCloseTo(100 / 300);
			}
			expect(events[events.length - 1]).toMatchObject({
				type: "panEnd",
				center: { x: 100, y: 0 },
				velocityX: 0,
				event: { type: "pointerup" },
			});
			expect(swipes).toEqual([]);
		});

		it("moves `fingers` fingers together from `from` to `to`, in `duration`", async () => {
			const events = record(
				new PanRecognizer({ container, options: { fingers: 2 } }).events$,
			);

			expect(
				await durationOf(
					gestures.pan(container, {
						from: { x: 100, y: 100 },
						to: { x: 100, y: 200 },
						duration: 160,
						fingers: 2,
					}),
				),
			).toBe(160 + 50);

			const end = events[events.length - 1];

			expect(events[0]).toMatchObject({ type: "panStart" });
			expect(end).toMatchObject({ type: "panEnd" });
			// the first finger lifted, and the second one is still down
			expect(end?.pointers).toMatchObject([{ x: 50, y: 200 }]);
		});

		it.each(["mouse", "pen"] as const)(
			"moves a %s with its primary button pressed",
			async (pointerType) => {
				const events = record(new PanRecognizer({ container }).events$);

				await gestures.pan(container, { pointerType, to: { x: 100, y: 0 } });

				expect(events[events.length - 1]).toMatchObject({
					type: "panEnd",
					center: { x: 100, y: 0 },
					event: { type: "pointerup", pointerType },
				});
			},
		);
	});

	describe("swipe", () => {
		it("moves at 2 px/ms, and lifts the fingers as they move", async () => {
			const events = record(new SwipeRecognizer({ container }).events$);

			expect(
				await durationOf(gestures.swipe(container, { to: { x: -100, y: 0 } })),
			).toBe(50);
			expect(events).toMatchObject([
				{ type: "swipe", angle: 180, velocityX: -2, velocityY: 0 },
			]);
		});

		it("moves at `velocity`", async () => {
			const events = record(new SwipeRecognizer({ container }).events$);

			await gestures.swipe(container, {
				from: { x: 100, y: 100 },
				to: { x: 100, y: 300 },
				velocity: 0.5,
			});

			// slower than minVelocity
			expect(events).toEqual([]);
		});
	});

	describe("pinch", () => {
		it("moves the fingers apart until their distance is `scale` times the one at the start", async () => {
			const events = record(new PinchRecognizer({ container }).events$);

			expect(await durationOf(gestures.pinch(container, { scale: 2 }))).toBe(
				350,
			);

			expect(events[0]).toMatchObject({
				type: "pinchStart",
				distance: 100,
			});
			expect(events[events.length - 1]).toMatchObject({
				type: "pinchEnd",
				scale: 2,
				deltaX: 0,
				deltaY: 0,
			});
		});

		it("moves `fingers` fingers toward their center", async () => {
			const events = record(
				new PinchRecognizer({ container, options: { threshold: 0 } }).events$,
			);

			await gestures.pinch(container, { scale: 0.5, fingers: 3, radius: 40 });

			expect(events[0]?.pointers).toHaveLength(2);
			expect(events[events.length - 1]).toMatchObject({ type: "pinchEnd" });
			expect(events[events.length - 1]?.scale).toBeCloseTo(0.5);
		});
	});

	describe("trackpadPinch", () => {
		it("sends a wheel event with ctrlKey each frame for 300 ms, and resolves once the pinch ends", async () => {
			const events = record(new PinchRecognizer({ container }).events$);
			const wheels: WheelEvent[] = [];
			container.addEventListener("wheel", (event) => wheels.push(event));

			expect(
				await durationOf(
					gestures.trackpadPinch(container, {
						at: { x: 20, y: 30 },
						scale: 2,
					}),
				),
			).toBe(300 + 150);

			expect(wheels).toHaveLength(19);
			expect(wheels.every(({ ctrlKey }) => ctrlKey)).toBe(true);
			expect(events[0]).toMatchObject({
				type: "pinchStart",
				center: { x: 20, y: 30 },
			});
			expect(events[events.length - 1]).toMatchObject({ type: "pinchEnd" });
			expect(events[events.length - 1]?.scale).toBeCloseTo(2);
		});

		it("closes the fingers in `duration`", async () => {
			const events = record(new PinchRecognizer({ container }).events$);

			expect(
				await durationOf(
					gestures.trackpadPinch(container, { scale: 0.5, duration: 100 }),
				),
			).toBe(100 + 150);
			expect(events[events.length - 1]?.scale).toBeCloseTo(0.5);
		});
	});

	describe("rotate", () => {
		it.each([90, -45])(
			"turns the fingers by %s degrees around their center",
			async (rotation) => {
				const events = record(
					new RotateRecognizer({ container, options: { threshold: 0 } })
						.events$,
				);

				expect(await durationOf(gestures.rotate(container, { rotation }))).toBe(
					350,
				);

				expect(events[0]).toMatchObject({ type: "rotateStart", rotation: 0 });
				expect(events[events.length - 1]?.type).toBe("rotateEnd");
				expect(events[events.length - 1]?.rotation).toBeCloseTo(rotation);
			},
		);

		it.each([270, -400])(
			"turns %s degrees without a duration, in steps of 90 degrees at most",
			async (rotation) => {
				const events = record(
					new RotateRecognizer({ container, options: { threshold: 0 } })
						.events$,
				);

				await gestures.rotate(container, { rotation, duration: 0 });

				expect(events[events.length - 1]?.rotation).toBeCloseTo(rotation);
			},
		);
	});

	describe("move", () => {
		it("moves the pointers through `path`", async () => {
			const events = record(
				new PinchRecognizer({ container, options: { threshold: 0 } }).events$,
			);

			// the first finger stays, and the second one moves away from it
			await gestures.move(container, {
				path: (progress) => [
					{ x: 0, y: 0 },
					{ x: 100 + 100 * progress, y: 0 },
				],
			});

			expect(events[0]).toMatchObject({ type: "pinchStart" });
			expect(events[events.length - 1]).toMatchObject({
				type: "pinchEnd",
				scale: 2,
				velocityX: 0,
			});
		});

		it("lifts the pointers as they move, without `stop`", async () => {
			const events = record(new PanRecognizer({ container }).events$);

			expect(
				await durationOf(
					gestures.move(container, {
						path: (progress) => [{ x: 100 * progress, y: 0 }],
						duration: 100,
						stop: false,
						pointerType: "mouse",
					}),
				),
			).toBe(100);
			expect(events[events.length - 1]?.type).toBe("panEnd");
			expect(events[events.length - 1]?.velocityX).toBeCloseTo(1);
		});
	});

	describe("options out of their range", () => {
		const to = { x: 100, y: 0 };

		it.each<[string, () => Promise<void>, string]>([
			["no tap", () => gestures.tap(container, { taps: 0 }), "taps"],
			[
				"a negative press",
				() => gestures.tap(container, { pressTime: -1 }),
				"pressTime",
			],
			[
				"a negative interval",
				() => gestures.tap(container, { interval: -1 }),
				"interval",
			],
			[
				"a negative duration",
				() => gestures.hold(container, { duration: -1 }),
				"duration",
			],
			[
				"half a finger",
				() => gestures.pan(container, { to, fingers: 1.5 }),
				"fingers",
			],
			[
				"no radius",
				() => gestures.pan(container, { to, fingers: 2, radius: 0 }),
				"radius",
			],
			[
				"no speed",
				() => gestures.swipe(container, { to, velocity: 0 }),
				"velocity",
			],
			["no distance", () => gestures.pinch(container, { scale: 0 }), "scale"],
			[
				"no scale on a trackpad",
				() => gestures.trackpadPinch(container, { scale: 0 }),
				"scale",
			],
			[
				"a negative trackpad pinch",
				() => gestures.trackpadPinch(container, { scale: 2, duration: -1 }),
				"duration",
			],
			[
				"no pointer",
				() => gestures.move(container, { path: () => [] }),
				"path",
			],
			[
				"two mouse pointers",
				() =>
					gestures.move(container, {
						path: () => [to, to],
						pointerType: "mouse",
					}),
				"mouse",
			],
		])("reject %s", async (_, gesture, name) => {
			const events = record(
				new HoldRecognizer({ container, options: { delay: 0 } }).events$,
			);

			await expect(gesture()).rejects.toThrow(
				expect.objectContaining({
					name: "RangeError",
					message: expect.stringContaining(name),
				}),
			);
			expect(events).toEqual([]);
		});
	});
});

describe("Given real timers", () => {
	const gestures = setupGestures();
	let container = createContainer();

	beforeEach(() => {
		container = createContainer();
	});

	it("waits with setTimeout", async () => {
		const events = record(
			new HoldRecognizer({ container, options: { delay: 0 } }).events$,
		);
		const start = Date.now();

		await gestures.hold(container, { duration: 30 });

		expect(Date.now() - start).toBeGreaterThanOrEqual(30);
		expect(events.map(({ type }) => type)).toEqual(["holdStart", "holdEnd"]);
	});

	it("resolves once the tap is recognized", async () => {
		const events = record(new TapRecognizer({ container }).events$);

		await gestures.tap(container);

		expect(events).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("resolves once the tap that a move makes is recognized", async () => {
		const events = record(new TapRecognizer({ container }).events$);

		// it presses and releases at one point, so it taps
		await gestures.move(container, {
			path: () => [{ x: 10, y: 10 }],
			duration: 50,
		});

		expect(events).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("resolves once the tap that a short hold makes is recognized", async () => {
		const events = record(new TapRecognizer({ container }).events$);

		await gestures.hold(container, { duration: 50 });

		expect(events).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("swipes", async () => {
		const events = record(new SwipeRecognizer({ container }).events$);

		await gestures.swipe(container, { to: { x: 100, y: 0 } });

		// not at 2 px/ms exactly, as a timer can fire late
		expect(events).toMatchObject([{ type: "swipe", angle: 0 }]);
	});
});
