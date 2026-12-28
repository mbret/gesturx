import { buffer, first, lastValueFrom, tap, timer } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { sendPointer, setupGestures } from "../testing/index.ts";
import {
	type TapEvent,
	TapRecognizer,
	type TapRecognizerOptions,
} from "./TapRecognizer.ts";

describe("TapGestureRecognizer", () => {
	let container = document.createElement("div");

	beforeEach(() => {
		container = document.createElement("div");
		document.body.appendChild(container);
	});

	it("should detect a single tap", async () => {
		const interval = 5;
		const waitLongEnough$ = timer(100);
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await waitFor(1);

						sendPointer(container, "pointerdown", { x: 0, y: 0 });
						sendPointer(container, "pointerup", { x: 0, y: 0 });
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("should detect a double tap", async () => {
		const interval = 5;
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval,
				maxTaps: 2,
			},
		});

		const values = await eventsFor(recognizer.events$, () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			sendPointer(container, "pointerup", { x: 0, y: 0 });
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 0, y: 0 }, { pointerId: 2 });
		});

		expect(values).toMatchObject([{ type: "tap", taps: 2 }]);
	});

	it("should detect a triple tap", async () => {
		const interval = 5;
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval,
				maxTaps: 3,
			},
		});
		const waitLongEnough$ = timer(100);

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: () => {
						setTimeout(() => {
							sendPointer(container, "pointerdown", { x: 0, y: 0 });
							sendPointer(container, "pointerup", { x: 0, y: 0 });
							sendPointer(container, "pointerdown", { x: 0, y: 0 });
							sendPointer(container, "pointerup", { x: 0, y: 0 });
							sendPointer(container, "pointerdown", { x: 0, y: 0 });
							sendPointer(container, "pointerup", { x: 0, y: 0 });
						});
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values).toMatchObject([{ type: "tap", taps: 3 }]);
	});

	it("should not detect a double tap if the second tap is after threshold", async () => {
		const interval = 5;
		const waitLongEnough$ = timer(100);
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval,
				maxTaps: 2,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await waitFor(1);

						sendPointer(container, "pointerdown", { x: 0, y: 0 });
						sendPointer(container, "pointerup", { x: 0, y: 0 });

						await waitFor(interval + 5);

						sendPointer(
							container,
							"pointerdown",
							{ x: 0, y: 0 },
							{ pointerId: 2 },
						);
						sendPointer(
							container,
							"pointerup",
							{ x: 0, y: 0 },
							{ pointerId: 2 },
						);
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values.length).toBe(2);
		expect(values).toMatchObject([
			{ type: "tap", taps: 1, pointers: [{ pointerId: 1 }] },
			{ type: "tap", taps: 1, pointers: [{ pointerId: 2 }] },
		]);
	});

	it("should not trigger tap if moved too much between down and up", async () => {
		const interval = 5;
		const waitLongEnough$ = timer(100);
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval,
				tolerance: 5,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await waitFor(1);

						sendPointer(container, "pointerdown", { x: 0, y: 0 });

						sendPointer(container, "pointerup", { x: 50, y: 50 });
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values.length).toBe(0);
	});

	it("should not detect a tap if the pointer is held down too long", async () => {
		const interval = 5;
		const maxPressTime = 10;
		const waitLongEnough$ = timer(100);
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval,
				tolerance: 5,
				maxPressTime,
				maxTaps: 1,
			},
		});

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await waitFor(1);

						sendPointer(container, "pointerdown", { x: 0, y: 0 });

						await waitFor(maxPressTime - 5);

						sendPointer(container, "pointerup", { x: 0, y: 0 });

						await waitFor(interval * 2);

						sendPointer(
							container,
							"pointerdown",
							{ x: 0, y: 0 },
							{ pointerId: 2 },
						);

						await waitFor(maxPressTime);

						sendPointer(
							container,
							"pointerup",
							{ x: 0, y: 0 },
							{ pointerId: 2 },
						);
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values.length).toBe(1);
		expect(values).toMatchObject([
			{ type: "tap", taps: 1, pointers: [{ pointerId: 1 }] },
		]);
	});

	it("should ignore one tap if there is more than one tap", async () => {
		const recognizer = new TapRecognizer({
			container,
			options: {
				interval: 10,
				maxTaps: 1,
			},
		});

		const waitLongEnough$ = timer(100);

		const values = await lastValueFrom(
			recognizer.events$.pipe(
				tap({
					subscribe: async () => {
						await waitFor(1);

						sendPointer(container, "pointerdown", { x: 0, y: 0 });
						sendPointer(container, "pointerup", { x: 0, y: 0 });

						await waitFor(1);

						sendPointer(
							container,
							"pointerdown",
							{ x: 0, y: 0 },
							{ pointerId: 2 },
						);
						sendPointer(
							container,
							"pointerup",
							{ x: 0, y: 0 },
							{ pointerId: 2 },
						);
					},
				}),
				buffer(waitLongEnough$),
				first(),
			),
		);

		expect(values.length).toBe(0);
	});
});

describe("TapRecognizer with a press still down when the taps would end", () => {
	/**
	 * Taps once, then presses again and keeps the finger down for `holdFor`
	 * ms, longer than `interval`. Logs the taps, and when the finger
	 * is lifted.
	 */
	const tapThenHold = async (
		options: { maxPressTime: number },
		holdFor: number,
	) => {
		const container = createContainer();
		const recognizer = new TapRecognizer({
			container,
			options: { maxTaps: 2, interval: 50, ...options },
		});
		const log: string[] = [];
		const subscription = recognizer.events$.subscribe(({ taps }) => {
			log.push(`taps: ${taps}`);
		});

		await waitFor(1);
		sendPointer(container, "pointerdown", { x: 0, y: 0 });
		await waitFor(10);
		sendPointer(container, "pointerup", { x: 0, y: 0 });
		await waitFor(10);
		sendPointer(container, "pointerdown", { x: 0, y: 0 });
		await waitFor(holdFor);
		log.push("lifted");
		sendPointer(container, "pointerup", { x: 0, y: 0 });
		await waitFor(200);

		subscription.unsubscribe();

		return log;
	};

	it("counts it once it's lifted", async () => {
		expect(await tapThenHold({ maxPressTime: 5000 }, 100)).toEqual([
			"lifted",
			"taps: 2",
		]);
	});

	it("ignores the taps if it's held longer than maxPressTime", async () => {
		expect(await tapThenHold({ maxPressTime: 100 }, 200)).toEqual(["lifted"]);
	});
});

describe("TapRecognizer with a multi-tap", () => {
	it("gives no speed, as a tap is one event", async () => {
		const container = createContainer();
		const recognizer = new TapRecognizer({
			container,
			options: { maxTaps: 2, interval: 50 },
		});

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 0, y: 0 });
			await waitFor(10);
			sendPointer(container, "pointerdown", { x: 6, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 6, y: 0 });
			await waitFor(150);
		});

		expect(events).toMatchObject([
			{
				taps: 2,
				velocityX: 0,
				velocityY: 0,
				overallVelocityX: 0,
				overallVelocityY: 0,
			},
		]);
	});

	it("reports the finger once, where it last pressed", async () => {
		const container = createContainer();
		const recognizer = new TapRecognizer({
			container,
			options: { maxTaps: 2, interval: 50 },
		});

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 0, y: 0 }, { pointerId: 1 });
			await waitFor(10);
			sendPointer(container, "pointerdown", { x: 6, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 6, y: 0 }, { pointerId: 2 });
			await waitFor(150);
		});

		expect(events).toMatchObject([
			{
				taps: 2,
				pointers: [{ pointerId: 2 }],
				event: { pointerId: 2 },
				center: { x: 6, y: 0 },
			},
		]);
	});
});

describe("TapRecognizer with the default options", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	/** The taps of each tap while `gesture` runs, on fake timers. */
	const tapsFor = (
		maxTaps: number,
		gesture: (container: HTMLElement, taps: number[]) => void,
	) => {
		vi.useFakeTimers();

		const container = createContainer();
		const recognizer = new TapRecognizer({ container, options: { maxTaps } });
		const taps: number[] = [];
		const subscription = recognizer.events$.subscribe((event) =>
			taps.push(event.taps),
		);

		gesture(container, taps);
		subscription.unsubscribe();

		return taps;
	};

	/** A press at (0, 0) of `duration` ms, released at `release`. */
	const press = (
		container: HTMLElement,
		duration: number,
		release = { x: 0, y: 0 },
	) => {
		sendPointer(container, "pointerdown", { x: 0, y: 0 });
		vi.advanceTimersByTime(duration);
		sendPointer(container, "pointerup", release);
	};

	it.each([
		[149, [1]],
		[151, []],
	])(
		"with a maxPressTime of 150 ms, a press of %i ms gives the taps %o",
		(duration, expected) => {
			const taps = tapsFor(1, (container) => {
				press(container, duration);
				vi.advanceTimersByTime(100);
			});

			expect(taps).toEqual(expected);
		},
	);

	it.each([
		[{ x: 10, y: 0 }, [1]],
		[{ x: 0, y: 10 }, [1]],
		[{ x: 11, y: 0 }, [] as number[]],
		[{ x: 0, y: 11 }, [] as number[]],
	])(
		"with a tolerance of 10 px, a release at %o gives the taps %o",
		(release, expected) => {
			const taps = tapsFor(1, (container) => {
				press(container, 20, release);
				vi.advanceTimersByTime(100);
			});

			expect(taps).toEqual(expected);
		},
	);

	it.each([1, 2])(
		"with maxTaps %i, cancels the taps when two fingers are down at the same time",
		(maxTaps) => {
			const taps = tapsFor(maxTaps, (container) => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				sendPointer(
					container,
					"pointerdown",
					{ x: 10, y: 0 },
					{ pointerId: 2 },
				);
				vi.advanceTimersByTime(20);
				sendPointer(container, "pointerup", { x: 0, y: 0 });
				sendPointer(container, "pointerup", { x: 10, y: 0 }, { pointerId: 2 });
				vi.advanceTimersByTime(1000);
			});

			// with maxTaps 2, only the cancel drops the two presses
			expect(taps).toEqual([]);
		},
	);

	it("with maxTaps 2, counts two fingers that press one after the other", () => {
		const taps = tapsFor(2, (container) => {
			press(container, 20);
			vi.advanceTimersByTime(20);
			sendPointer(container, "pointerdown", { x: 10, y: 0 }, { pointerId: 2 });
			vi.advanceTimersByTime(20);
			sendPointer(container, "pointerup", { x: 10, y: 0 }, { pointerId: 2 });
			vi.advanceTimersByTime(1000);
		});

		expect(taps).toEqual([2]);
	});

	it.each([
		[10, [2]],
		[11, [] as number[]],
	])(
		"with a tolerance of 10 px, a second press %i px from the first one gives the taps %o",
		(x, expected) => {
			const taps = tapsFor(2, (container) => {
				press(container, 20);
				sendPointer(container, "pointerdown", { x, y: 0 });
				sendPointer(container, "pointerup", { x, y: 0 });
				vi.advanceTimersByTime(1000);
			});

			expect(taps).toEqual(expected);
		},
	);

	it("counts a double tap at a normal speed", () => {
		const taps = tapsFor(2, (container) => {
			press(container, 80);
			vi.advanceTimersByTime(180);
			press(container, 80);
			vi.advanceTimersByTime(1000);
		});

		expect(taps).toEqual([2]);
	});

	it.each([
		[1, 0],
		[2, 300],
		[3, 300],
	])(
		"with maxTaps %i, waits %i ms after the release of a single tap",
		(maxTaps, wait) => {
			const taps = tapsFor(maxTaps, (container, tapsSoFar) => {
				press(container, 20);

				if (wait > 0) {
					vi.advanceTimersByTime(wait - 1);
					expect(tapsSoFar).toEqual([]);
				}

				vi.advanceTimersByTime(1);
			});

			expect(taps).toEqual([1]);
		},
	);
});

describe("TapRecognizer tolerance", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	/** The taps of a press at (50, 50) that releases at `release`. */
	const tapsFor = (tolerance: number, release: { x: number; y: number }) => {
		vi.useFakeTimers();

		const container = createContainer();
		const recognizer = new TapRecognizer({ container, options: { tolerance } });
		const taps: number[] = [];
		const subscription = recognizer.events$.subscribe((event) =>
			taps.push(event.taps),
		);

		sendPointer(container, "pointerdown", { x: 50, y: 50 });
		vi.advanceTimersByTime(5);
		sendPointer(container, "pointerup", release);
		vi.advanceTimersByTime(100);
		subscription.unsubscribe();

		return taps;
	};

	it.each([
		[0, { x: 50, y: 50 }],
		[10, { x: 50, y: 50 }],
		[10, { x: 60, y: 50 }],
		[10, { x: 50, y: 40 }],
		[10, { x: 60, y: 60 }],
	])("with tolerance %i, taps a release at %o", (tolerance, release) => {
		expect(tapsFor(tolerance, release)).toEqual([1]);
	});

	it.each([
		[0, { x: 51, y: 50 }],
		[0, { x: 50, y: 49 }],
		[10, { x: 61, y: 50 }],
		[10, { x: 50, y: 39 }],
	])("with tolerance %i, fails a release at %o", (tolerance, release) => {
		expect(tapsFor(tolerance, release)).toEqual([]);
	});

	it("fails a move farther than tolerance, even if the release comes back", () => {
		vi.useFakeTimers();

		const container = createContainer();
		const recognizer = new TapRecognizer({
			container,
			options: { tolerance: 10 },
		});
		const taps: number[] = [];
		const subscription = recognizer.events$.subscribe((event) =>
			taps.push(event.taps),
		);

		sendPointer(container, "pointerdown", { x: 50, y: 50 });
		sendPointer(container, "pointermove", { x: 61, y: 50 });
		vi.advanceTimersByTime(5);
		sendPointer(container, "pointerup", { x: 50, y: 50 });
		vi.advanceTimersByTime(100);
		subscription.unsubscribe();

		expect(taps).toEqual([]);
	});
});

describe("TapRecognizer with the fingers option", () => {
	const gestures = setupGestures({
		advanceTimers: vi.advanceTimersByTimeAsync,
	});

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	/** A recognizer on a new container, and the taps that it gives. */
	const setup = (options?: TapRecognizerOptions) => {
		const container = createContainer();
		const events: TapEvent[] = [];

		new TapRecognizer({ container, options }).events$.subscribe((event) =>
			events.push(event),
		);

		/** Sends an event of the finger `pointerId`, `offset` px right of x 50 * `pointerId`. */
		const send = (
			type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
			pointerId: number,
			offset = 0,
		) =>
			sendPointer(
				container,
				type,
				{ x: 50 * pointerId + offset, y: 0 },
				{ pointerId },
			);

		return { container, events, send };
	};

	it.each([
		[undefined, 1, 1],
		[undefined, 2, 0],
		[2, 1, 0],
		[2, 2, 1],
		[2, 3, 0],
		[3, 3, 1],
		// a value lower than 1 counts as 1
		[0, 1, 1],
	])(
		"with fingers %s, a tap of %i fingers gives %i tap",
		async (fingers, pressed, count) => {
			const { container, events } = setup({ fingers });

			await gestures.tap(container, { fingers: pressed });

			expect(events).toHaveLength(count);
		},
	);

	it("gives the press of each finger, and their center", () => {
		const { events, send } = setup({ fingers: 2 });

		send("pointerdown", 1);
		vi.advanceTimersByTime(20);
		send("pointerdown", 2);
		vi.advanceTimersByTime(20);
		send("pointerup", 1, 5);
		vi.advanceTimersByTime(20);
		send("pointerup", 2, 5);
		vi.advanceTimersByTime(1);

		expect(events).toMatchObject([
			{
				taps: 1,
				event: { type: "pointerdown", pointerId: 2 },
				pointers: [
					{ type: "pointerdown", pointerId: 1 },
					{ type: "pointerdown", pointerId: 2 },
				],
				center: { x: 75, y: 0 },
				distance: 50,
			},
		]);
	});

	it.each([
		[149, 1],
		[151, 0],
	])(
		"counts maxPressTime from the first press to the last release: %i ms gives %i tap",
		(duration, count) => {
			const { events, send } = setup({ fingers: 2 });

			send("pointerdown", 1);
			vi.advanceTimersByTime(100);
			send("pointerdown", 2);
			vi.advanceTimersByTime(20);
			send("pointerup", 1);
			vi.advanceTimersByTime(duration - 120);
			send("pointerup", 2);
			vi.advanceTimersByTime(100);

			expect(events).toHaveLength(count);
		},
	);

	it.each([
		[10, 1],
		[11, 0],
	])(
		"measures the tolerance of each finger from its own press: %i px gives %i tap",
		(move, count) => {
			const { events, send } = setup({ fingers: 2 });

			send("pointerdown", 1);
			send("pointerdown", 2);
			// the center moves by half of it
			send("pointermove", 2, move);
			send("pointerup", 1);
			send("pointerup", 2);
			vi.advanceTimersByTime(1);

			expect(events).toHaveLength(count);
		},
	);

	it("doesn't tap if a finger presses after another one released", () => {
		const { events, send } = setup({ fingers: 2 });

		send("pointerdown", 1);
		send("pointerdown", 2);
		send("pointerup", 1);
		send("pointerdown", 1);
		send("pointerup", 1);
		send("pointerup", 2);
		vi.advanceTimersByTime(1);

		expect(events).toEqual([]);
	});

	it("doesn't tap if one of the fingers is cancelled", () => {
		const { events, send } = setup({ fingers: 2 });

		send("pointerdown", 1);
		send("pointerdown", 2);
		send("pointerup", 1);
		send("pointercancel", 2);
		vi.advanceTimersByTime(1);

		expect(events).toEqual([]);
	});

	it("taps again only once every finger of a failed tap released", () => {
		const { events, send } = setup();

		send("pointerdown", 1);
		// longer than maxPressTime
		vi.advanceTimersByTime(200);
		send("pointerdown", 2);
		send("pointerup", 2);
		vi.advanceTimersByTime(1);
		send("pointerup", 1);
		vi.advanceTimersByTime(1);

		expect(events).toEqual([]);

		send("pointerdown", 1);
		send("pointerup", 1);
		vi.advanceTimersByTime(1);

		expect(events).toHaveLength(1);
	});

	it.each([
		// the fingers can press in another order
		[[108, 8], 1],
		[[0, 110], 1],
		[[0, 111], 0],
		[[11, 100], 0],
	])(
		"after a tap at x 0 and 100, a tap at x %o within a tolerance of 10 px gives %i double tap",
		(next, count) => {
			const { container, events } = setup({ fingers: 2, maxTaps: 2 });

			/** Taps once, with a finger at each x of `xs`, which press in that order. */
			const tapAt = (xs: number[]) => {
				for (const type of ["pointerdown", "pointerup"] as const) {
					xs.forEach((x, index) => {
						sendPointer(container, type, { x, y: 0 }, { pointerId: index + 1 });
					});
					vi.advanceTimersByTime(50);
				}
			};

			tapAt([0, 100]);
			tapAt(next);
			vi.advanceTimersByTime(300);

			expect(
				events.map(({ taps, pointers }) => [taps, pointers.map(({ x }) => x)]),
			).toEqual(count ? [[2, next]] : []);
		},
	);

	it("drops the taps if the next tap has another number of fingers", async () => {
		const { container, events } = setup({ fingers: 2, maxTaps: 2 });

		await gestures.tap(container, { fingers: 2 });
		await gestures.tap(container);
		vi.advanceTimersByTime(300);

		expect(events).toEqual([]);
	});
});
