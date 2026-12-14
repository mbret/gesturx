import {
	BehaviorSubject,
	buffer,
	first,
	lastValueFrom,
	Subject,
	tap,
	timer,
} from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createContainer,
	eventsFor,
	sendMouse,
	sendPointer,
} from "../../tests/utils.ts";
import { type SwipeEvent, SwipeRecognizer } from "./SwipeRecognizer.ts";

const waitFor = (time: number) =>
	new Promise((resolve) => setTimeout(resolve, time));

describe("SwipeRecognizer", () => {
	let container = document.createElement("div");

	beforeEach(() => {
		container = document.createElement("div");
		document.body.appendChild(container);
	});

	function createPointerEvent({
		type,
		x,
		y,
		identifier,
	}: {
		type: string;
		x: number;
		y: number;
		identifier: number;
	}) {
		const event = new PointerEvent(type, {
			clientX: x,
			clientY: y,
			pointerId: identifier,
			pointerType: "touch",
			bubbles: true,
		});

		// @ts-expect-error
		event.x = x;
		// @ts-expect-error
		event.y = y;

		return event;
	}

	function sendPointerEvent({
		type,
		x,
		y,
		container,
		identifier,
	}: {
		container: HTMLElement;
		type: string;
		x: number;
		y: number;
		identifier: number;
	}) {
		const event = createPointerEvent({
			type,
			x,
			y,
			identifier,
		});

		sendPointerEventFromEvent({ event, container });
	}

	function sendPointerEventFromEvent({
		event,
		container,
	}: {
		event: PointerEvent;
		container: HTMLElement;
	}) {
		container.dispatchEvent(event);
	}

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

			sendPointerEvent({
				container,
				identifier: 1,
				type: "pointerdown",
				x: 0,
				y: 0,
			});

			// the pan starts on a timer
			await waitFor(1);
			vi.advanceTimersByTime(10);

			sendPointerEvent({
				container,
				identifier: 1,
				type: "pointermove",
				x: actualDistance / 2,
				y: 0,
			});

			vi.advanceTimersByTime(10);

			sendPointerEvent({
				container,
				identifier: 1,
				type: "pointerup",
				x: actualDistance,
				y: 0,
			});
		} finally {
			vi.useRealTimers();
		}
	};

	it("should detect a swipe if above threshold", async () => {
		const waitLongEnough$ = timer(100);
		const recognizer = new SwipeRecognizer({
			container,
			options: {
				escapeVelocity: 0.4,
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
				escapeVelocity: 10,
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
				escapeVelocity: 0.1,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						// Start the swipe gesture
						await waitFor(1);
						sendPointerEvent({
							container,
							identifier: 1,
							type: "pointerdown",
							x: 0,
							y: 0,
						});

						await waitFor(10);

						sendPointerEvent({
							container,
							identifier: 1,
							type: "pointermove",
							x: 10,
							y: 0,
						});

						// Trigger failWith mid-swipe
						failWithRunning$.next(true);

						await waitFor(10);

						// Complete the swipe motion, but it should be cancelled
						sendPointerEvent({
							container,
							identifier: 1,
							type: "pointerup",
							x: 20,
							y: 0,
						});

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
			// the pan starts on a timer
			await waitFor(1);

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
		const recognizer = new SwipeRecognizer({ container });

		const swipes = await eventsFor(recognizer.events$, async () => {
			vi.useFakeTimers({ toFake: ["Date"] });

			try {
				sendPointer(container, "pointerdown", { x: 0, y: 100 }, 1);
				// the swipe starts with the first finger, on a timer
				await waitFor(1);
				sendPointer(container, "pointerdown", { x: 0, y: 200 }, 2);

				for (const x of [40, 80, 120, 160, 200]) {
					vi.advanceTimersByTime(8);
					sendPointer(container, "pointermove", { x, y: 100 }, 1);
					sendPointer(container, "pointermove", { x, y: 200 }, 2);
				}

				// the release comes from the second finger, 100 px under the first
				sendPointer(container, "pointerup", { x: 200, y: 100 }, 1);
				sendPointer(container, "pointerup", { x: 200, y: 200 }, 2);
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
			options: { escapeVelocity: 0 },
		});

		const swipes = await eventsFor(recognizer.events$, async () => {
			vi.useFakeTimers({ toFake: ["Date"] });

			try {
				sendMouse(container, "pointerdown", { x: 0, y: 0 });
				// the pan starts on a timer
				await waitFor(1);

				for (const y of [40, 80]) {
					vi.advanceTimersByTime(20);
					sendMouse(container, "pointermove", { x: 0, y });
				}

				// the finger moved down, and the cancel is far up and left of it
				sendMouse(container, "pointercancel", { x: -500, y: -500 });
			} finally {
				vi.useRealTimers();
			}
		});

		expect(swipes).toMatchObject([{ angle: 0, velocityX: 0, velocityY: 0 }]);
	});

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
