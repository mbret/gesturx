import { BehaviorSubject, map, merge } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createContainer,
	dragAtTimes,
	eventsFor,
	flickAfterSlowDrag,
	stopAfterFastDrag,
	waitFor,
} from "../../tests/utils.ts";
import { HoldRecognizer } from "../hold/HoldRecognizer.ts";
import { type Point, sendPointer } from "../testing/index.ts";
import {
	type PanEvent,
	PanRecognizer,
	type PanRecognizerOptions,
} from "./PanRecognizer.ts";

const mouse = { pointerType: "mouse" } as const;

describe("PanRecognizer", () => {
	let container = createContainer();

	beforeEach(() => {
		container = createContainer();
	});

	/**
	 * One finger pressed on the first point, moved through the others, and
	 * released on the last, 5 ms apart.
	 */
	const drag = async (points: Point[], id = 1) => {
		const [start = { x: 0, y: 0 }, ...moves] = points;

		sendPointer(container, "pointerdown", start, { pointerId: id });

		for (const point of moves) {
			await waitFor(5);
			sendPointer(container, "pointermove", point, { pointerId: id });
		}

		await waitFor(5);
		sendPointer(container, "pointerup", moves[moves.length - 1] ?? start, {
			pointerId: id,
		});
	};

	const along = (...xs: number[]) => xs.map((x) => ({ x, y: 0 }));

	it("recognizes a drag as a panStart, panMoves and a panEnd", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			drag(along(0, 50, 100)),
		);

		expect(events.map(({ type }) => type)).toEqual([
			"panStart",
			"panMove",
			"panEnd",
		]);
	});

	it("measures the deltas from where the pan started", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			drag([
				{ x: 0, y: 0 },
				{ x: 30, y: 20 },
				{ x: 50, y: 60 },
			]),
		);

		expect(events).toMatchObject([
			{ type: "panStart", center: { x: 30, y: 20 }, deltaX: 0, deltaY: 0 },
			{ type: "panMove", center: { x: 50, y: 60 }, deltaX: 20, deltaY: 40 },
			{ type: "panEnd", deltaX: 20, deltaY: 40 },
		]);
	});

	it("does not start before moving 15px", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			drag(along(0, 10, 14)),
		);

		expect(events).toEqual([]);
	});

	it("starts after moving posThreshold", async () => {
		const recognizer = new PanRecognizer({
			container,
			options: { posThreshold: 5 },
		});

		const events = await eventsFor(recognizer.events$, () => drag(along(0, 5)));

		expect(events.map(({ type }) => type)).toEqual(["panStart", "panEnd"]);
	});

	it("starts in the press with posThreshold 0, and counts the first move", () => {
		const recognizer = new PanRecognizer({
			container,
			options: { posThreshold: 0 },
		});
		const events: PanEvent[] = [];
		const subscription = recognizer.events$.subscribe((event) =>
			events.push(event),
		);

		sendPointer(container, "pointerdown", { x: 100, y: 0 });

		expect(events).toMatchObject([{ type: "panStart", center: { x: 100 } }]);

		sendPointer(container, "pointermove", { x: 150, y: 0 });
		sendPointer(container, "pointermove", { x: 200, y: 0 });
		sendPointer(container, "pointerup", { x: 200, y: 0 });

		expect(events).toMatchObject([
			{ type: "panStart", deltaX: 0 },
			{ type: "panMove", deltaX: 50 },
			{ type: "panMove", deltaX: 100 },
			{ type: "panEnd", deltaX: 100 },
		]);

		subscription.unsubscribe();
	});

	it("follows the center of the fingers without jumping when one is added", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 50, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 60, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 210, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 60, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 210, y: 0 }, { pointerId: 2 });
		});

		expect(events).toMatchObject([
			{ type: "panStart", center: { x: 50 }, deltaX: 0 },
			{ type: "panMove", center: { x: 60 }, deltaX: 10 },
			// the center jumps to (60 + 200) / 2, the delta does not
			{ type: "panMove", center: { x: 130 }, deltaX: 10 },
			// then follows it: (60 + 210) / 2 is 5px further
			{ type: "panMove", center: { x: 135 }, deltaX: 15 },
			// lifting a finger does not jump either
			{ type: "panMove", center: { x: 210 }, deltaX: 15 },
			{ type: "panEnd", deltaX: 15 },
		]);
	});

	it("does not jump when a contextmenu ends one of the fingers", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 50, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "contextmenu", { x: 50, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 200, y: 0 }, { pointerId: 2 });
		});

		expect(events).toMatchObject([
			{ type: "panStart", center: { x: 50 }, deltaX: 0 },
			{ type: "panMove", center: { x: 125 }, deltaX: 0 },
			{ type: "panMove", center: { x: 200 }, deltaX: 0 },
			{ type: "panEnd", deltaX: 0 },
		]);
	});

	describe("with the speed of the finger", () => {
		it("gives the speed of a flick after a slow drag at the panEnd", async () => {
			const recognizer = new PanRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, flickAfterSlowDrag),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({ type: "panEnd", velocityY: 0 });
			// over the last 100 ms, from x 120 to x 320
			expect(end?.velocityX).toBeCloseTo(2);
			// from x 16, where the pan started at 80 ms
			expect(end?.overallVelocityX).toBeCloseTo(304 / 440);
		});

		it("gives no speed at the panEnd when the finger stops before it lifts", async () => {
			const recognizer = new PanRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, stopAfterFastDrag),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({
				type: "panEnd",
				velocityX: 0,
				velocityY: 0,
			});
			// from x 40, where the pan started at 20 ms
			expect(end?.overallVelocityX).toBeCloseTo(360 / 280);
		});

		it("gives the speed of the finger at each panMove", async () => {
			const recognizer = new PanRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, stopAfterFastDrag),
			);

			expect(
				events
					.filter(({ type }) => type === "panMove")
					.map(({ velocityX }) => velocityX),
			).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2]);
		});

		it.each([
			["a pointercancel", "pointercancel" as const, 1],
			["a move with no button pressed", "pointermove" as const, 0],
		])(
			"gives no speed at a panEnd that %s causes",
			async (_, type, buttons) => {
				const recognizer = new PanRecognizer({ container });

				const events = await eventsFor(recognizer.events$, async () => {
					// the speed comes from Date.now()
					vi.useFakeTimers({ toFake: ["Date"] });

					try {
						sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);

						for (const x of [40, 80, 120]) {
							vi.advanceTimersByTime(20);
							sendPointer(container, "pointermove", { x, y: 0 }, mouse);
						}

						vi.advanceTimersByTime(10);
						sendPointer(
							container,
							type,
							{ x: 120, y: 0 },
							{ ...mouse, buttons },
						);
					} finally {
						vi.useRealTimers();
					}
				});

				expect(events.map(({ velocityX }) => velocityX)).toEqual([0, 2, 2, 0]);
			},
		);

		it("measures the speed from the end of a pause of more than 40 ms", async () => {
			const recognizer = new PanRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, {
					moves: [
						[20, 40],
						[80, 60],
						[100, 100],
						[120, 140],
					],
					liftTime: 120,
				}),
			);

			// from x 60 at 80 ms, not from x 40 before the pause
			expect(events).toMatchObject([
				{ type: "panStart" },
				// the first move after the pause has no speed
				{ type: "panMove", velocityX: 0 },
				{ type: "panMove", velocityX: 2 },
				{ type: "panMove", velocityX: 2 },
				{ type: "panEnd", velocityX: 2 },
			]);
		});
	});

	describe("with numInputs", () => {
		const twoFingerDrag = async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 50, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 50, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 2 });
		};

		it("does not start with fewer fingers", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { numInputs: 2 },
			});

			const events = await eventsFor(recognizer.events$, () =>
				drag(along(0, 50, 100)),
			);

			expect(events).toEqual([]);
		});

		it("starts with that many fingers", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { numInputs: 2 },
			});

			const events = await eventsFor(recognizer.events$, twoFingerDrag);

			expect(events).toMatchObject([
				{ type: "panStart", pointers: [{}, {}] },
				{ type: "panEnd" },
			]);
		});

		it("can be set with update()", async () => {
			const recognizer = new PanRecognizer({ container });

			recognizer.update({ options: { numInputs: 2 } });

			const events = await eventsFor(recognizer.events$, () =>
				drag(along(0, 50, 100)),
			);

			expect(events).toEqual([]);
		});
	});

	describe("with a direction", () => {
		const typesFor = async (options: PanRecognizerOptions, points: Point[]) => {
			const recognizer = new PanRecognizer({ container, options });
			const events = await eventsFor(recognizer.events$, () => drag(points));

			return events.map(({ type }) => type);
		};

		it.each([
			["horizontal" as const, { x: 16, y: 10 }, { x: 40, y: 10 }],
			["vertical" as const, { x: 10, y: 16 }, { x: 10, y: 40 }],
		])(
			"%s, starts on a press that passes posThreshold on its axis first",
			async (direction, first, then) => {
				expect(
					await typesFor({ direction }, [{ x: 0, y: 0 }, first, then]),
				).toEqual(["panStart", "panMove", "panEnd"]);
			},
		);

		it.each([
			["horizontal" as const, { x: 10, y: 16 }, { x: 80, y: 16 }],
			["vertical" as const, { x: 16, y: 10 }, { x: 16, y: 80 }],
		])(
			"%s, ignores a press that passes posThreshold on the other axis first",
			async (direction, first, then) => {
				// it then moves far on its axis, too late
				expect(
					await typesFor({ direction }, [{ x: 0, y: 0 }, first, then]),
				).toEqual([]);
			},
		);

		it.each([
			["horizontal" as const, ["panStart", "panMove", "panEnd"]],
			["vertical" as const, []],
		])(
			"%s, counts the axis on which the finger moved farther, if it passes posThreshold on both in one move",
			async (direction, types) => {
				expect(
					await typesFor({ direction }, [
						{ x: 0, y: 0 },
						{ x: 30, y: 20 },
						{ x: 60, y: 20 },
					]),
				).toEqual(types);
			},
		);

		it("waits for the next move if the finger moved as far on both axes", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { direction: "horizontal" },
			});
			const events = await eventsFor(recognizer.events$, () =>
				drag([
					{ x: 0, y: 0 },
					{ x: 20, y: 20 },
					{ x: 40, y: 25 },
					{ x: 60, y: 25 },
				]),
			);

			expect(events).toMatchObject([
				{ type: "panStart", center: { x: 40, y: 25 } },
				{ type: "panMove", deltaX: 20 },
				{ type: "panEnd" },
			]);
		});

		it("ignores the press until the fingers lift", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { direction: "horizontal" },
			});
			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
				await waitFor(5);
				sendPointer(
					container,
					"pointermove",
					{ x: 0, y: 20 },
					{ pointerId: 1 },
				);
				await waitFor(5);
				// a second finger that moves along the x axis doesn't start it either
				sendPointer(
					container,
					"pointerdown",
					{ x: 100, y: 0 },
					{ pointerId: 2 },
				);
				await waitFor(5);
				sendPointer(
					container,
					"pointermove",
					{ x: 150, y: 0 },
					{ pointerId: 2 },
				);
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 0, y: 20 }, { pointerId: 1 });
				await waitFor(5);
				sendPointer(
					container,
					"pointermove",
					{ x: 200, y: 0 },
					{ pointerId: 2 },
				);
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 200, y: 0 }, { pointerId: 2 });
				await waitFor(5);
				await drag(along(0, 50));
			});

			// only the drag after the fingers lifted
			expect(events.map(({ type }) => type)).toEqual(["panStart", "panEnd"]);
		});

		it("doesn't start its delay for a press that moves along the other axis first", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { direction: "horizontal", delay: 20 },
			});
			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 0, y: 20 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 80, y: 20 });
				await waitFor(60);
				sendPointer(container, "pointermove", { x: 100, y: 20 });
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 100, y: 20 });
			});

			expect(events).toEqual([]);
		});

		it("starts at the first move along its axis with posThreshold 0, not at the press", () => {
			const recognizer = new PanRecognizer({
				container,
				options: { direction: "horizontal", posThreshold: 0 },
			});
			const events: PanEvent[] = [];
			const subscription = recognizer.events$.subscribe((event) =>
				events.push(event),
			);

			sendPointer(container, "pointerdown", { x: 100, y: 0 });
			expect(events).toEqual([]);
			sendPointer(container, "pointermove", { x: 101, y: 0 });
			sendPointer(container, "pointerup", { x: 101, y: 0 });
			subscription.unsubscribe();

			expect(events).toMatchObject([
				{ type: "panStart", center: { x: 101 } },
				{ type: "panEnd" },
			]);
		});

		it("follows both axes once it started", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { direction: "horizontal" },
			});
			const events = await eventsFor(recognizer.events$, () =>
				drag([
					{ x: 0, y: 0 },
					{ x: 20, y: 0 },
					{ x: 20, y: 50 },
				]),
			);

			expect(events).toMatchObject([
				{ type: "panStart" },
				{ type: "panMove", deltaX: 0, deltaY: 50 },
				{ type: "panEnd", deltaX: 0, deltaY: 50 },
			]);
		});

		it("can be set with update()", async () => {
			const recognizer = new PanRecognizer({ container });
			recognizer.update({ options: { direction: "vertical" } });
			const events = await eventsFor(recognizer.events$, () =>
				drag(along(0, 50, 100)),
			);

			expect(events).toEqual([]);
		});

		it("starts one of a horizontal and a vertical pan on the same element", async () => {
			const horizontal = new PanRecognizer({
				container,
				options: { direction: "horizontal" },
			});
			const vertical = new PanRecognizer({
				container,
				options: { direction: "vertical" },
			});
			const events = await eventsFor(
				merge(
					horizontal.events$.pipe(map(({ type }) => `horizontal ${type}`)),
					vertical.events$.pipe(map(({ type }) => `vertical ${type}`)),
				),
				async () => {
					await drag([
						{ x: 0, y: 0 },
						{ x: 20, y: 5 },
						{ x: 40, y: 60 },
					]);
					await drag([
						{ x: 0, y: 0 },
						{ x: 5, y: 20 },
						{ x: 60, y: 40 },
					]);
				},
			);

			expect(events).toEqual([
				"horizontal panStart",
				"horizontal panMove",
				"horizontal panEnd",
				"vertical panStart",
				"vertical panMove",
				"vertical panEnd",
			]);
		});
	});

	describe("with a delay", () => {
		it("does not start if released before it", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { delay: 200 },
			});

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 50, y: 0 });
				await waitFor(20);
				sendPointer(container, "pointerup", { x: 50, y: 0 });
			});

			expect(events).toEqual([]);
		});

		it("starts once it elapsed", async () => {
			const recognizer = new PanRecognizer({
				container,
				options: { delay: 50 },
			});

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 50, y: 0 });
				await waitFor(150);
				sendPointer(container, "pointerup", { x: 50, y: 0 });
			});

			expect(events.map(({ type }) => type)).toEqual(["panStart", "panEnd"]);
		});

		it("starts before a move after it, if its timer didn't run", () => {
			const recognizer = new PanRecognizer({
				container,
				options: { posThreshold: 0, delay: 50 },
			});
			const events: PanEvent[] = [];
			const subscription = recognizer.events$.subscribe((event) =>
				events.push(event),
			);

			// the clock of event.timeStamp only, so that no timer runs in this synchronous test
			vi.useFakeTimers({ toFake: ["performance"] });

			try {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				vi.advanceTimersByTime(30);
				sendPointer(container, "pointermove", { x: 10, y: 0 });
				vi.advanceTimersByTime(20);
				sendPointer(container, "pointermove", { x: 40, y: 0 });
				sendPointer(container, "pointerup", { x: 40, y: 0 });
			} finally {
				vi.useRealTimers();
				subscription.unsubscribe();
			}

			// it started where the fingers were when the delay elapsed
			expect(events).toMatchObject([
				{ type: "panStart", center: { x: 10 }, deltaX: 0 },
				{ type: "panMove", center: { x: 40 }, deltaX: 30 },
				{ type: "panEnd", deltaX: 30 },
			]);
		});
	});

	describe("with failWith", () => {
		it("does not start while it is active", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new PanRecognizer({
				container,
				failWith: [{ running$ }],
			});

			const events = await eventsFor(recognizer.events$, async () => {
				running$.next(true);
				await drag(along(0, 50));
				running$.next(false);
				await drag(along(0, 50));
			});

			// only the drag after it ended
			expect(events.map(({ type }) => type)).toEqual(["panStart", "panEnd"]);
		});

		it("ends an ongoing pan once it becomes active", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new PanRecognizer({
				container,
				failWith: [{ running$ }],
			});

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 50, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 60, y: 0 });
				await waitFor(5);
				running$.next(true);
				sendPointer(container, "pointermove", { x: 80, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 80, y: 0 });
			});

			expect(events).toMatchObject([
				{ type: "panStart" },
				{ type: "panMove", deltaX: 10 },
				// on the latest event, with no speed, then nothing more
				{ type: "panEnd", deltaX: 10, velocityX: 0, velocityY: 0 },
			]);
		});

		it("does not start while a HoldRecognizer in failWith runs", async () => {
			const holdContainer = createContainer();
			const hold = new HoldRecognizer({
				container: holdContainer,
				options: { delay: 0 },
			});
			const recognizer = new PanRecognizer({ container, failWith: [hold] });
			// a source runs only while it has a subscriber of its own
			const holding = hold.events$.subscribe();

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(
					holdContainer,
					"pointerdown",
					{ x: 0, y: 0 },
					{ pointerId: 9 },
				);
				await waitFor(5);
				await drag(along(0, 50));
				sendPointer(
					holdContainer,
					"pointerup",
					{ x: 0, y: 0 },
					{ pointerId: 9 },
				);
				await waitFor(5);
				await drag(along(0, 50));
			});

			holding.unsubscribe();

			// only the drag after the hold ended
			expect(events.map(({ type }) => type)).toEqual(["panStart", "panEnd"]);
		});
	});
});
