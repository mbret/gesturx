import { BehaviorSubject } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createContainer,
	dragAtTimes,
	eventsFor,
	flickAfterSlowDrag,
	onCircle,
	stopAfterFastDrag,
	typesFor,
	waitFor,
} from "../../tests/utils.ts";
import { sendPointer, setupGestures } from "../testing/index.ts";
import { type RotateEvent, RotateRecognizer } from "./RotateRecognizer.ts";

describe("RotateRecognizer", () => {
	let container = createContainer();

	beforeEach(() => {
		container = createContainer();
	});

	/**
	 * Two fingers facing each other on the circle, turned through `angles`
	 * one finger after the other, then released.
	 */
	const turn = async (angles: number[]) => {
		const [start = 0, ...steps] = angles;
		const end = steps[steps.length - 1] ?? start;

		sendPointer(container, "pointerdown", onCircle(start), { pointerId: 1 });
		await waitFor(5);
		sendPointer(container, "pointerdown", onCircle(start + 180), {
			pointerId: 2,
		});

		for (const angle of steps) {
			await waitFor(5);
			sendPointer(container, "pointermove", onCircle(angle), { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointermove", onCircle(angle + 180), {
				pointerId: 2,
			});
		}

		await waitFor(5);
		sendPointer(container, "pointerup", onCircle(end), { pointerId: 1 });
		await waitFor(5);
		sendPointer(container, "pointerup", onCircle(end + 180), { pointerId: 2 });
	};

	it.each([undefined, 1])(
		"needs two fingers with fingers %s",
		async (fingers) => {
			const recognizer = new RotateRecognizer({
				container,
				options: { fingers },
			});

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", onCircle(0));

				for (const angle of [30, 60, 90]) {
					await waitFor(5);
					sendPointer(container, "pointermove", onCircle(angle));
				}

				await waitFor(5);
				sendPointer(container, "pointerup", onCircle(90));
			});

			expect(events).toEqual([]);
		},
	);

	it("recognizes two fingers turning as a rotateStart, rotateMoves and a rotateEnd", async () => {
		const recognizer = new RotateRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			turn([0, 30, 60, 90]),
		);

		const types = events.map(({ type }) => type);

		expect(types[0]).toBe("rotateStart");
		expect(types[types.length - 1]).toBe("rotateEnd");
		expect(types.slice(1, -1)).toContain("rotateMove");
		expect(types.slice(1, -1).every((type) => type === "rotateMove")).toBe(
			true,
		);
	});

	it.each([
		["clockwise", [0, 30, 60, 90], 90],
		["counterclockwise", [0, -30, -60], -60],
	])("accumulates the angle turned %s", async (_, angles, turned) => {
		// without a threshold, it starts before the fingers turn
		const recognizer = new RotateRecognizer({
			container,
			options: { threshold: 0 },
		});

		const events = await eventsFor(recognizer.events$, () => turn(angles));

		const start = events[0];
		const end = events[events.length - 1];

		expect(start).toMatchObject({
			type: "rotateStart",
			rotation: 0,
			stepRotation: 0,
		});
		expect(end?.type).toBe("rotateEnd");
		expect(end?.rotation).toBeCloseTo(turned);

		// at each event, the rotation is the sum of the steps
		let sum = 0;

		for (const { rotation, stepRotation } of events) {
			sum += stepRotation;
			expect(rotation).toBeCloseTo(sum);
		}
	});

	it("does not start before a finger moves 15px", async () => {
		const recognizer = new RotateRecognizer({ container });

		// 4 degrees moves each finger by about 7px
		const events = await eventsFor(recognizer.events$, () => turn([0, 4, 8]));

		expect(events).toEqual([]);
	});

	it("starts when a finger moves 15px", async () => {
		const recognizer = new RotateRecognizer({ container });

		const types = await typesFor(recognizer.events$, async () => {
			sendPointer(
				container,
				"pointerdown",
				{ x: 300, y: 200 },
				{ pointerId: 1 },
			);
			sendPointer(
				container,
				"pointerdown",
				{ x: 100, y: 200 },
				{ pointerId: 2 },
			);
			await waitFor(5);
			sendPointer(
				container,
				"pointermove",
				{ x: 300, y: 215 },
				{ pointerId: 1 },
			);
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 300, y: 215 }, { pointerId: 1 });
			sendPointer(container, "pointerup", { x: 100, y: 200 }, { pointerId: 2 });
		});

		expect(types).toEqual(["rotateStart", "rotateEnd"]);
	});

	it("starts for a pinch that doesn't turn, with a rotation near 0", async () => {
		const recognizer = new RotateRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(
				container,
				"pointerdown",
				{ x: 180, y: 200 },
				{ pointerId: 1 },
			);
			sendPointer(
				container,
				"pointerdown",
				{ x: 220, y: 200 },
				{ pointerId: 2 },
			);

			for (const spread of [10, 20, 30]) {
				await waitFor(5);
				sendPointer(
					container,
					"pointermove",
					{ x: 180 - spread, y: 200 },
					{ pointerId: 1 },
				);
				sendPointer(
					container,
					"pointermove",
					{ x: 220 + spread, y: 200 },
					{ pointerId: 2 },
				);
			}

			await waitFor(5);
			sendPointer(container, "pointerup", { x: 150, y: 200 }, { pointerId: 1 });
			sendPointer(container, "pointerup", { x: 250, y: 200 }, { pointerId: 2 });
		});

		expect(events[0]?.type).toBe("rotateStart");
		expect(events[events.length - 1]?.type).toBe("rotateEnd");

		for (const { rotation } of events) {
			expect(Math.abs(rotation)).toBeLessThan(1);
		}
	});

	it("can require more fingers with the `fingers` option", async () => {
		const recognizer = new RotateRecognizer({
			container,
			options: { fingers: 3 },
		});

		const events = await eventsFor(recognizer.events$, () =>
			turn([0, 30, 60, 90]),
		);

		expect(events).toEqual([]);
	});

	describe("with the speed of the fingers", () => {
		it("gives the speed of a flick after a slow drag at the rotateEnd", async () => {
			const recognizer = new RotateRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, flickAfterSlowDrag, [1, 2]),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({ type: "rotateEnd", velocityY: 0 });
			// over the last 100 ms: from x 100 to x 320, as the oldest sample has only the first finger at x 120
			expect(end?.velocityX).toBeCloseTo(2.2);
			// from x 16, where the rotation started at 80 ms
			expect(end?.overallVelocityX).toBeCloseTo(304 / 440);
		});

		it("gives no speed at the rotateEnd when the fingers stop before they lift", async () => {
			const recognizer = new RotateRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, stopAfterFastDrag, [1, 2]),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({
				type: "rotateEnd",
				velocityX: 0,
				velocityY: 0,
			});
			// from x 20: the rotation started at 20 ms, when the first finger passed
			// the threshold and the second one had not moved yet
			expect(end?.overallVelocityX).toBeCloseTo(380 / 280);
		});
	});

	it("keeps its angle when a third finger touches near the center and moves", async () => {
		const recognizer = new RotateRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 100 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(
				container,
				"pointerdown",
				{ x: 100, y: 100 },
				{ pointerId: 2 },
			);
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 0, y: 120 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(
				container,
				"pointermove",
				{ x: 100, y: 120 },
				{ pointerId: 2 },
			);
			await waitFor(5);
			sendPointer(
				container,
				"pointerdown",
				{ x: 50, y: 120 },
				{ pointerId: 3 },
			);
			await waitFor(5);
			sendPointer(
				container,
				"pointermove",
				{ x: 50, y: 121 },
				{ pointerId: 3 },
			);
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 0, y: 120 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 100, y: 120 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 50, y: 121 }, { pointerId: 3 });
		});

		const withThirdFinger = events.findIndex(
			({ pointers }) => pointers.length === 3,
		);
		const beforeThirdFinger = events[withThirdFinger - 1];

		// the second finger moved down by 20px across 100px
		expect(beforeThirdFinger?.rotation).toBeCloseTo(11.31, 1);
		expect(events[events.length - 1]?.type).toBe("rotateEnd");
		for (const { rotation } of events.slice(withThirdFinger)) {
			expect(rotation).toBeCloseTo(beforeThirdFinger?.rotation ?? 0);
		}
	});

	describe("with fingers that move one after the other, as a browser sends them", () => {
		const gestures = setupGestures({
			advanceTimers: vi.advanceTimersByTimeAsync,
		});

		beforeEach(() => {
			vi.useFakeTimers();
		});

		afterEach(() => {
			vi.useRealTimers();
		});

		/** The events of a rotation without a threshold, while `gesture` runs. */
		const eventsOf = async (gesture: () => Promise<void>) => {
			const events: RotateEvent[] = [];
			const subscription = new RotateRecognizer({
				container,
				options: { threshold: 0 },
			}).events$.subscribe((event) => events.push(event));

			await gesture();
			subscription.unsubscribe();

			return events;
		};

		it.each([2, 3, 4])(
			"gives a whole turn of %s fingers in small steps as 360 degrees",
			async (fingers) => {
				// 72 steps of 5 degrees
				const events = await eventsOf(() =>
					gestures.rotate(container, {
						rotation: 360,
						fingers,
						duration: 72 * 16,
					}),
				);
				const end = events[events.length - 1];

				expect(end?.type).toBe("rotateEnd");
				expect(end?.rotation).toBeCloseTo(360);
			},
		);

		it.each([2, 3, 4])(
			"gives 0 again when %s fingers turn back to where they started",
			async (fingers) => {
				// 36 steps of 5 degrees to 180 degrees, and 36 back
				const events = await eventsOf(() =>
					gestures.move(container, {
						path: (progress) =>
							Array.from({ length: fingers }, (_, index) =>
								onCircle(
									180 * (1 - Math.abs(2 * progress - 1)) +
										(360 * index) / fingers,
								),
							),
						duration: 72 * 16,
					}),
				);
				const rotations = events.map(({ rotation }) => rotation);

				expect(Math.max(...rotations)).toBeCloseTo(180);
				expect(events[events.length - 1]?.type).toBe("rotateEnd");
				expect(events[events.length - 1]?.rotation).toBeCloseTo(0);
			},
		);
	});

	describe("with failWith", () => {
		it("does not start while it is active", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new RotateRecognizer({
				container,
				options: { threshold: 0 },
				failWith: [{ running$ }],
			});

			const events = await eventsFor(recognizer.events$, async () => {
				running$.next(true);
				await turn([0, 30, 60]);
				running$.next(false);
				await turn([0, 30, 60]);
			});

			// only the turn after it ended
			expect(events.map(({ type }) => type)).toEqual([
				"rotateStart",
				"rotateMove",
				"rotateMove",
				"rotateMove",
				"rotateMove",
				"rotateEnd",
			]);
		});

		it("ends an ongoing rotation once it becomes active", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new RotateRecognizer({
				container,
				options: { threshold: 0 },
				failWith: [{ running$ }],
			});

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", onCircle(0), { pointerId: 1 });
				await waitFor(5);
				sendPointer(container, "pointerdown", onCircle(180), { pointerId: 2 });
				await waitFor(5);
				sendPointer(container, "pointermove", onCircle(30), { pointerId: 1 });
				await waitFor(5);
				sendPointer(container, "pointermove", onCircle(210), { pointerId: 2 });
				await waitFor(5);
				running$.next(true);
				sendPointer(container, "pointermove", onCircle(60), { pointerId: 1 });
				await waitFor(5);
				sendPointer(container, "pointerup", onCircle(60), { pointerId: 1 });
				sendPointer(container, "pointerup", onCircle(210), { pointerId: 2 });
			});

			expect(events.map(({ type }) => type)).toEqual([
				"rotateStart",
				"rotateMove",
				"rotateMove",
				"rotateEnd",
			]);
			// on the angle it reached, then nothing more
			// the fingers didn't lift, so it gives no speed
			expect(events[3]).toMatchObject({
				stepRotation: 0,
				velocityX: 0,
				velocityY: 0,
			});
			expect(events[3]?.rotation).toBeCloseTo(30);
		});
	});
});
