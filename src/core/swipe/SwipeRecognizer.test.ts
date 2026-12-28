import {
	BehaviorSubject,
	buffer,
	first,
	lastValueFrom,
	Subject,
	tap,
	timer,
} from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { type Point, sendPointer, setupGestures } from "../testing/index.ts";
import {
	type SwipeEvent,
	SwipeRecognizer,
	type SwipeRecognizerOptions,
} from "./SwipeRecognizer.ts";

const mouse = { pointerType: "mouse" } as const;

describe("SwipeRecognizer", () => {
	let container = document.createElement("div");

	beforeEach(() => {
		container = document.createElement("div");
		document.body.appendChild(container);
	});

	const createVelocityOfOnePanMoving = async (velocityXThreshold = 0.9) => {
		// Calculate required distance to achieve velocity above threshold
		// velocity = distance/time, so distance = velocity * time
		// We use 20ms as total time (10ms + 10ms)
		const requiredDistance = velocityXThreshold * 20;
		// Add a small buffer to ensure we're above threshold
		const actualDistance = requiredDistance + 4;

		// The velocity comes from Date.now(). This clock only moves when the
		// steps below move it, however long a busy machine takes.
		vi.useFakeTimers({ toFake: ["Date"] });

		try {
			await waitFor(1);

			sendPointer(container, "pointerdown", { x: 0, y: 0 });

			vi.advanceTimersByTime(10);

			sendPointer(container, "pointermove", { x: actualDistance / 2, y: 0 });

			vi.advanceTimersByTime(10);

			sendPointer(container, "pointerup", { x: actualDistance, y: 0 });
		} finally {
			vi.useRealTimers();
		}
	};

	it("should detect a swipe if above threshold", async () => {
		const waitLongEnough$ = timer(100);
		const recognizer = new SwipeRecognizer({
			container,
			options: {
				minVelocity: 0.4,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await createVelocityOfOnePanMoving();
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values).toMatchObject([{ type: "swipe" }]);
	});

	it("should not detect a swipe if below threshold", async () => {
		const waitLongEnough$ = timer(100);
		const recognizer = new SwipeRecognizer({
			container,
			options: {
				minVelocity: 10,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await createVelocityOfOnePanMoving();
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values).toMatchObject([]);
	});

	it("should not start detecting a swipe when failWith is active", async () => {
		const finishSubject = new Subject<void>();
		const failWithRunning$ = new BehaviorSubject(false);

		const recognizer = new SwipeRecognizer({
			container,
			failWith: [{ running$: failWithRunning$ }],
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						// should work
						await createVelocityOfOnePanMoving();

						failWithRunning$.next(true);

						// should not
						await createVelocityOfOnePanMoving();

						finishSubject.next();
					},
				}),
				buffer(finishSubject),
				first(),
			),
		);

		// we should be getting only the first swipe, before the failing subject hit
		expect(values.length).toBe(1);
		expect(values).toMatchObject([{ type: "swipe" }]);
	});

	it("should cancel an in-progress swipe when failWith becomes active", async () => {
		const finishSubject = new Subject<void>();
		const failWithRunning$ = new BehaviorSubject(false);
		const recognizer = new SwipeRecognizer({
			container,
			failWith: [{ running$: failWithRunning$ }],
			options: {
				minVelocity: 0.1,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						// Start the swipe gesture
						await waitFor(1);
						sendPointer(container, "pointerdown", { x: 0, y: 0 });

						await waitFor(10);

						sendPointer(container, "pointermove", { x: 10, y: 0 });

						// Trigger failWith mid-swipe
						failWithRunning$.next(true);

						await waitFor(10);

						// Complete the swipe motion, but it should be cancelled
						sendPointer(container, "pointerup", { x: 20, y: 0 });

						await waitFor(10);

						finishSubject.next();
					},
				}),
				buffer(finishSubject),
				first(),
			),
		);

		expect(values).toMatchObject([]);
	});

	it("doesn't swipe when a source starts and stops before the release", async () => {
		const running$ = new BehaviorSubject(false);
		const recognizer = new SwipeRecognizer({
			container,
			failWith: [{ running$ }],
			options: { minVelocity: 0.1 },
		});

		const swipe = async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(10);
			sendPointer(container, "pointermove", { x: 10, y: 0 });
			await waitFor(10);
			sendPointer(container, "pointerup", { x: 20, y: 0 });
			await waitFor(10);
		};

		const expected = await eventsFor(recognizer.events$, swipe);

		const values = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(10);
			sendPointer(container, "pointermove", { x: 10, y: 0 });
			running$.next(true);
			running$.next(false);
			await waitFor(10);
			sendPointer(container, "pointerup", { x: 20, y: 0 });
			await waitFor(10);
		});

		expect(expected).toMatchObject([{ type: "swipe" }]);
		expect(values).toEqual([]);
	});
});

describe("SwipeRecognizer with the speed at the release", () => {
	/**
	 * The swipes of a finger that presses at x 0, then moves to each `[time,
	 * x]` of `moves` and lifts at `[time, x]` of `release`, on a fake `Date`.
	 */
	const swipesFor = async (
		moves: [number, number][],
		release: [number, number],
	) => {
		const container = createContainer();
		const recognizer = new SwipeRecognizer({ container });
		const swipes: SwipeEvent[] = [];
		const subscription = recognizer.events$.subscribe((event) =>
			swipes.push(event),
		);

		// the speed comes from Date.now()
		vi.useFakeTimers({ toFake: ["Date"] });

		try {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });

			let now = 0;

			for (const [time, x] of moves) {
				vi.advanceTimersByTime(time - now);
				now = time;
				sendPointer(container, "pointermove", { x, y: 0 });
			}

			vi.advanceTimersByTime(release[0] - now);
			sendPointer(container, "pointerup", { x: release[1], y: 0 });
		} finally {
			vi.useRealTimers();
			subscription.unsubscribe();
		}

		return swipes;
	};

	/** A drag at 0.2 px/ms for 400 ms. */
	const slowDrag: [number, number][] = [
		[100, 20],
		[200, 40],
		[300, 60],
		[400, 80],
	];

	it("swipes at a quick flick after a slow drag", async () => {
		const swipes = await swipesFor([...slowDrag, [416, 230]], [416, 230]);

		expect(swipes).toMatchObject([{ type: "swipe", angle: 0 }]);
	});

	it("gives the speed of the last 100 ms in velocityX", async () => {
		const [swipe] = await swipesFor([...slowDrag, [416, 230]], [416, 230]);

		// from the move at 400 ms: (230 - 80) / 16
		expect(swipe?.velocityX).toBeCloseTo(9.375);
		expect(swipe?.velocityY).toBe(0);
	});

	it("measures the speed from the end of a pause of more than 40 ms", async () => {
		// a fast move, a pause of 48 ms, then a move of 2 px just before the release
		const swipes = await swipesFor(
			[
				[16, 150],
				[32, 300],
				[80, 302],
			],
			[81, 302],
		);

		expect(swipes).toEqual([]);
	});

	it("gives the direction of the speed after a flick back", async () => {
		// a slow drag to the right, then a quick flick to the left
		const swipes = await swipesFor(
			[
				[100, 50],
				[200, 100],
				[300, 150],
				[400, 200],
				[416, 140],
				[432, 80],
			],
			[432, 80],
		);

		// from the move at 400 ms: (80 - 200) / 32
		expect(swipes).toMatchObject([{ velocityX: -3.75, velocityY: 0 }]);
		expect(swipes.map(({ angle }) => Math.abs(angle))).toEqual([
			expect.closeTo(180),
		]);
	});

	it("gives the direction of the speed of two fingers", async () => {
		const container = createContainer();
		const recognizer = new SwipeRecognizer({
			container,
			options: { fingers: 2 },
		});

		const swipes = await eventsFor(recognizer.events$, async () => {
			vi.useFakeTimers({ toFake: ["Date"] });

			try {
				sendPointer(
					container,
					"pointerdown",
					{ x: 0, y: 100 },
					{ pointerId: 1 },
				);
				sendPointer(
					container,
					"pointerdown",
					{ x: 0, y: 200 },
					{ pointerId: 2 },
				);

				for (const x of [40, 80, 120, 160, 200]) {
					vi.advanceTimersByTime(8);
					sendPointer(
						container,
						"pointermove",
						{ x, y: 100 },
						{ pointerId: 1 },
					);
					sendPointer(
						container,
						"pointermove",
						{ x, y: 200 },
						{ pointerId: 2 },
					);
				}

				// the second finger, 50 px under their center, stays pressed at the swipe
				sendPointer(
					container,
					"pointerup",
					{ x: 200, y: 100 },
					{ pointerId: 1 },
				);
				sendPointer(
					container,
					"pointerup",
					{ x: 200, y: 200 },
					{ pointerId: 2 },
				);
			} finally {
				vi.useRealTimers();
			}
		});

		expect(swipes).toMatchObject([{ angle: expect.closeTo(0), velocityY: 0 }]);
	});

	it("gives an angle of 0 without speed, as at a pointercancel", async () => {
		const container = createContainer();
		const recognizer = new SwipeRecognizer({
			container,
			options: { minVelocity: 0 },
		});

		const swipes = await eventsFor(recognizer.events$, async () => {
			vi.useFakeTimers({ toFake: ["Date"] });

			try {
				sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);

				for (const y of [40, 80]) {
					vi.advanceTimersByTime(20);
					sendPointer(container, "pointermove", { x: 0, y }, mouse);
				}

				// the finger moved down, and the cancel is far up and left of it
				sendPointer(container, "pointercancel", { x: -500, y: -500 }, mouse);
			} finally {
				vi.useRealTimers();
			}
		});

		expect(swipes).toMatchObject([{ angle: 0, velocityX: 0, velocityY: 0 }]);
	});

	it.each([
		[0.9, 18, 1],
		[0.85, 17, 0],
	])(
		"with the default minVelocity of 0.9 px/ms, a finger at %f px/ms (%i px every 20 ms) gives %i swipe",
		async (_, step, count) => {
			const moves = [1, 2, 3, 4, 5].map((i): [number, number] => [
				20 * i,
				step * i,
			]);

			const swipes = await swipesFor(moves, [100, step * 5]);

			expect(swipes).toHaveLength(count);
		},
	);

	it("doesn't swipe at a slow drag", async () => {
		expect(await swipesFor(slowDrag, [416, 83])).toEqual([]);
	});

	it.each([
		[40, 1],
		[41, 0],
	])(
		"lifted %i ms after the last move, gives %i swipe",
		async (stop, count) => {
			const swipes = await swipesFor(
				[
					[16, 150],
					[32, 300],
				],
				[32 + stop, 300],
			);

			expect(swipes).toHaveLength(count);
		},
	);
});

describe("SwipeRecognizer with a direction", () => {
	/**
	 * The swipes of a finger that presses at 0, 0, moves by `step` three times,
	 * 16 ms apart, and lifts at the last move, on a fake `Date`.
	 */
	const swipesFor = (options: SwipeRecognizerOptions, step: Point) => {
		const container = createContainer();
		const recognizer = new SwipeRecognizer({ container, options });
		const swipes: SwipeEvent[] = [];
		const subscription = recognizer.events$.subscribe((event) =>
			swipes.push(event),
		);

		// the speed comes from Date.now()
		vi.useFakeTimers({ toFake: ["Date"] });

		try {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });

			for (const n of [1, 2, 3]) {
				vi.advanceTimersByTime(16);
				sendPointer(container, "pointermove", { x: step.x * n, y: step.y * n });
			}

			sendPointer(container, "pointerup", { x: step.x * 3, y: step.y * 3 });
		} finally {
			vi.useRealTimers();
			subscription.unsubscribe();
		}

		return swipes;
	};

	it.each([
		// 3 px/ms to the right
		["horizontal" as const, { x: 48, y: 0 }, 1],
		["vertical" as const, { x: 48, y: 0 }, 0],
		// 3 px/ms down: a fast vertical flick
		["horizontal" as const, { x: 0, y: 48 }, 0],
		["vertical" as const, { x: 0, y: 48 }, 1],
		// faster on the x axis, to the left and down
		["horizontal" as const, { x: -48, y: 32 }, 1],
		["vertical" as const, { x: -48, y: 32 }, 0],
		// faster on the y axis, though 2 px/ms on the x axis passes minVelocity
		["horizontal" as const, { x: 32, y: -48 }, 0],
		["vertical" as const, { x: 32, y: -48 }, 1],
		// as fast on both axes
		["horizontal" as const, { x: 32, y: 32 }, 0],
		["vertical" as const, { x: 32, y: 32 }, 0],
		["all" as const, { x: 32, y: 32 }, 1],
	])(
		"%s, at a move of %o each 16 ms, gives %i swipe",
		(direction, step, count) => {
			expect(swipesFor({ direction }, step)).toHaveLength(count);
		},
	);

	it("gives the angle of the speed", () => {
		const [swipe] = swipesFor({ direction: "horizontal" }, { x: -48, y: 32 });

		expect(swipe?.angle).toBeCloseTo((Math.atan2(2, -3) * 180) / Math.PI);
	});

	it("doesn't swipe without speed, even with a minVelocity of 0", () => {
		expect(
			swipesFor({ direction: "horizontal", minVelocity: 0 }, { x: 0, y: 0 }),
		).toEqual([]);
	});
});

describe("SwipeRecognizer with the fingers option", () => {
	const gestures = setupGestures({
		advanceTimers: vi.advanceTimersByTimeAsync,
	});

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	/** A recognizer on a new container, and the swipes that it gives. */
	const setup = (options?: SwipeRecognizerOptions) => {
		const container = createContainer();
		const swipes: SwipeEvent[] = [];

		new SwipeRecognizer({ container, options }).events$.subscribe((event) =>
			swipes.push(event),
		);

		return { container, swipes };
	};

	it.each([
		[undefined, 1, 1],
		[undefined, 2, 0],
		[undefined, 3, 0],
		[2, 1, 0],
		[2, 2, 1],
		[2, 3, 0],
		[3, 3, 1],
		// a value lower than 1 counts as 1
		[0, 1, 1],
	])(
		"with fingers %s, a swipe of %i fingers gives %i swipe",
		async (fingers, pressed, count) => {
			const { container, swipes } = setup({ fingers });

			await gestures.swipe(container, {
				fingers: pressed,
				from: { x: 0, y: 0 },
				to: { x: 300, y: 0 },
			});

			expect(swipes).toHaveLength(count);
		},
	);

	/** Presses two fingers at x 0, and moves them to x 160 at 2.5 px/ms. */
	const flickTwoFingers = async (container: HTMLElement) => {
		for (const pointerId of [1, 2]) {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId });
		}

		for (const x of [40, 80, 120, 160]) {
			await vi.advanceTimersByTimeAsync(16);

			for (const pointerId of [1, 2]) {
				sendPointer(container, "pointermove", { x, y: 0 }, { pointerId });
			}
		}
	};

	it("comes when the first finger releases, with the speed of the fingers", async () => {
		const { container, swipes } = setup({ fingers: 2 });

		await flickTwoFingers(container);
		sendPointer(container, "pointerup", { x: 160, y: 0 });

		expect(swipes).toMatchObject([
			{ angle: 0, velocityX: 2.5, pointers: [{ pointerId: 2 }] },
		]);

		// the other finger is no swipe, however it releases
		await vi.advanceTimersByTimeAsync(16);
		sendPointer(container, "pointermove", { x: 240, y: 0 }, { pointerId: 2 });
		sendPointer(container, "pointerup", { x: 240, y: 0 }, { pointerId: 2 });

		expect(swipes).toHaveLength(1);
	});

	it("doesn't swipe if another finger pressed during the move, even released before the others", async () => {
		const { container, swipes } = setup({ fingers: 2 });

		await flickTwoFingers(container);
		sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 3 });
		sendPointer(container, "pointerup", { x: 0, y: 0 }, { pointerId: 3 });
		sendPointer(container, "pointerup", { x: 160, y: 0 }, { pointerId: 1 });
		sendPointer(container, "pointerup", { x: 160, y: 0 }, { pointerId: 2 });

		expect(swipes).toEqual([]);
	});

	it("doesn't swipe if an update lowers fingers below the ones that are pressed", async () => {
		const container = createContainer();
		const recognizer = new SwipeRecognizer({
			container,
			options: { fingers: 3 },
		});
		const swipes: SwipeEvent[] = [];

		recognizer.events$.subscribe((event) => swipes.push(event));
		sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
		sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 2 });
		recognizer.update({ options: { fingers: 1 } });
		// the gesture starts here, with two fingers
		sendPointer(container, "pointermove", { x: 1, y: 0 }, { pointerId: 1 });
		sendPointer(container, "pointerup", { x: 0, y: 0 }, { pointerId: 2 });

		for (const x of [40, 80, 120]) {
			await vi.advanceTimersByTimeAsync(16);
			sendPointer(container, "pointermove", { x, y: 0 }, { pointerId: 1 });
		}

		sendPointer(container, "pointerup", { x: 120, y: 0 }, { pointerId: 1 });

		expect(swipes).toEqual([]);
	});

	it("doesn't swipe when failWith stops the fingers, even with a minVelocity of 0", async () => {
		const container = createContainer();
		const running$ = new BehaviorSubject(false);
		const swipes: SwipeEvent[] = [];

		new SwipeRecognizer({
			container,
			failWith: [{ running$ }],
			options: { fingers: 2, minVelocity: 0 },
		}).events$.subscribe((event) => swipes.push(event));

		await flickTwoFingers(container);
		running$.next(true);
		sendPointer(container, "pointerup", { x: 160, y: 0 }, { pointerId: 1 });
		sendPointer(container, "pointerup", { x: 160, y: 0 }, { pointerId: 2 });

		expect(swipes).toEqual([]);
	});
});
