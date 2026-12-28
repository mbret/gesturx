import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createContainer,
	dragAtTimes,
	eventsFor,
	flickAfterSlowDrag,
	stopAfterFastDrag,
	waitFor,
} from "../../tests/utils.ts";
import { sendPointer, setupGestures } from "../testing/index.ts";
import {
	type PinchEvent,
	PinchRecognizer,
	type PinchRecognizerOptions,
} from "./PinchRecognizer.ts";

describe("PinchRecognizer", () => {
	let container = createContainer();

	beforeEach(() => {
		container = createContainer();
	});

	/**
	 * A finger pressed at x 100 and another at the first of `xs`, which then
	 * moves through the others. Both are released, the moving one first.
	 */
	const pinch = async (xs: number[]) => {
		const [start = 200, ...moves] = xs;

		sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
		await waitFor(5);
		sendPointer(container, "pointerdown", { x: start, y: 0 }, { pointerId: 2 });

		for (const x of moves) {
			await waitFor(5);
			sendPointer(container, "pointermove", { x, y: 0 }, { pointerId: 2 });
		}

		await waitFor(5);
		const end = moves[moves.length - 1] ?? start;

		sendPointer(container, "pointerup", { x: end, y: 0 }, { pointerId: 2 });
		await waitFor(5);
		sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
	};

	it("needs two fingers", async () => {
		const recognizer = new PinchRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 100, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 100, y: 0 });
		});

		expect(events).toEqual([]);
	});

	it("recognizes two fingers moving as a pinchStart, pinchMoves and a pinchEnd", async () => {
		const recognizer = new PinchRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			pinch([200, 250, 300]),
		);

		expect(events.map(({ type }) => type)).toEqual([
			"pinchStart",
			"pinchMove",
			"pinchMove",
			"pinchEnd",
		]);
	});

	it("scales from the distance between the fingers when it started", async () => {
		const recognizer = new PinchRecognizer({ container });

		// the fingers go from 100 to 150 then 200px apart
		const events = await eventsFor(recognizer.events$, () =>
			pinch([200, 250, 300]),
		);

		expect(events).toMatchObject([
			{ type: "pinchStart", scale: 1, distance: 100, deltaDistance: 0 },
			{ type: "pinchMove", scale: 1.5, distance: 150, deltaDistance: 50 },
			{ type: "pinchMove", scale: 2, distance: 200, deltaDistance: 100 },
			{ type: "pinchEnd" },
		]);
	});

	it("reports the change since the previous event in the steps", async () => {
		const recognizer = new PinchRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			pinch([200, 250, 300]),
		);

		expect(events).toMatchObject([
			{ type: "pinchStart", stepDistance: 0, stepScale: 1 },
			{ type: "pinchMove", stepDistance: 50, stepScale: 1.5 },
			{ type: "pinchMove", stepDistance: 50, stepScale: 200 / 150 },
			// lifting a finger changes nothing
			{ type: "pinchEnd", stepDistance: 0, stepScale: 1 },
		]);
	});

	it.each([
		["spreading", [200, 250, 300], 2],
		["closing", [200, 175, 150], 0.5],
	])("compounds stepScale into the scale when %s", async (_, xs, scale) => {
		const recognizer = new PinchRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () => pinch(xs));

		const compounded = events.reduce(
			(value, { stepScale }) => value * stepScale,
			1,
		);

		expect(compounded).toBeCloseTo(scale);
	});

	it.each([
		["spreading", [200, 250, 300], 2, 100],
		["closing", [200, 175, 150], 0.5, -50],
	])(
		"ends on the scale and deltaDistance it reached when %s",
		async (_, xs, scale, deltaDistance) => {
			const recognizer = new PinchRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () => pinch(xs));

			// even though a lifted finger leaves too few to measure them
			expect(events[events.length - 1]).toMatchObject({
				type: "pinchEnd",
				scale,
				deltaDistance,
			});
		},
	);

	describe("when a finger touches and lifts during the pinch", () => {
		/**
		 * Two fingers 100px apart spread to 200px. A third finger touches, moves
		 * `thirdFingerMove` px down, and lifts. The two then spread to 210px
		 * apart, and lift.
		 */
		const pinchWithAThirdFinger = async (thirdFingerMove: number) => {
			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 300, y: 0 }, { pointerId: 2 });
			await waitFor(5);

			const third = { x: 200, y: 100 + thirdFingerMove };

			sendPointer(
				container,
				"pointerdown",
				{ x: 200, y: 100 },
				{ pointerId: 3 },
			);
			await waitFor(5);
			if (thirdFingerMove) {
				sendPointer(container, "pointermove", third, { pointerId: 3 });
				await waitFor(5);
			}
			sendPointer(container, "pointerup", third, { pointerId: 3 });
			await waitFor(5);

			sendPointer(container, "pointermove", { x: 310, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 310, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
		};

		it("keeps the scale and deltaDistance it reached, and continues from there", async () => {
			const recognizer = new PinchRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				pinchWithAThirdFinger(0),
			);

			expect(events).toMatchObject([
				{ type: "pinchStart", scale: 1, deltaDistance: 0 },
				{ type: "pinchMove", scale: 2, deltaDistance: 100 },
				// the third finger touches
				{
					type: "pinchMove",
					pointers: [{ pointerId: 1 }, { pointerId: 2 }, { pointerId: 3 }],
					scale: 2,
					deltaDistance: 100,
				},
				// it lifts
				{
					type: "pinchMove",
					pointers: [{ pointerId: 1 }, { pointerId: 2 }],
					scale: 2,
					deltaDistance: 100,
				},
				// from 200 to 210px apart
				{ type: "pinchMove", scale: 2.1, deltaDistance: 110 },
				{ type: "pinchEnd", scale: 2.1, deltaDistance: 110 },
			]);
		});

		it("adds up the steps into the scale and deltaDistance, the third finger's move included", async () => {
			const recognizer = new PinchRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				pinchWithAThirdFinger(50),
			);

			expect(events[events.length - 1]?.type).toBe("pinchEnd");

			// at each event, the scale is the product of the steps, and deltaDistance their sum
			let compounded = 1;
			let summed = 0;

			for (const { scale, stepScale, deltaDistance, stepDistance } of events) {
				compounded *= stepScale;
				summed += stepDistance;
				expect(scale).toBeCloseTo(compounded);
				expect(deltaDistance).toBeCloseTo(summed);
			}
		});
	});

	describe("with the speed of the fingers", () => {
		it("gives the speed of a flick after a slow drag at the pinchEnd", async () => {
			const recognizer = new PinchRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, flickAfterSlowDrag, [1, 2]),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({ type: "pinchEnd", velocityY: 0 });
			// over the last 100 ms: from x 100 to x 320, as the oldest sample has only the first finger at x 120
			expect(end?.velocityX).toBeCloseTo(2.2);
			// from x 0, where the pinch started at the press
			expect(end?.overallVelocityX).toBeCloseTo(320 / 520);
		});

		it("gives no speed at the pinchEnd when the fingers stop before they lift", async () => {
			const recognizer = new PinchRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, stopAfterFastDrag, [1, 2]),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({
				type: "pinchEnd",
				velocityX: 0,
				velocityY: 0,
			});
			// from x 0, where the pinch started at the press
			expect(end?.overallVelocityX).toBeCloseTo(400 / 300);
		});
	});

	it("starts after a finger moves `threshold`", async () => {
		const recognizer = new PinchRecognizer({
			container,
			options: { threshold: 20 },
		});

		const events = await eventsFor(recognizer.events$, async () => {
			await pinch([200, 210]);
			await pinch([200, 220]);
		});

		// only the second pinch moved far enough
		expect(events.map(({ type }) => type)).toEqual(["pinchStart", "pinchEnd"]);
	});
});

describe("PinchRecognizer with the fingers option", () => {
	const gestures = setupGestures({
		advanceTimers: vi.advanceTimersByTimeAsync,
	});

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	/** A recognizer on a new container, and the events that it gives. */
	const setup = (options: PinchRecognizerOptions) => {
		const container = createContainer();
		const events: PinchEvent[] = [];

		new PinchRecognizer({ container, options }).events$.subscribe((event) =>
			events.push(event),
		);

		return { container, events };
	};

	it("starts at the third finger with fingers 3, and ends when one releases", async () => {
		const { container, events } = setup({ fingers: 3 });

		await gestures.pinch(container, { fingers: 3, scale: 2 });

		const end = events[events.length - 1];

		expect(events[0]).toMatchObject({
			type: "pinchStart",
			scale: 1,
			pointers: [{ pointerId: 1 }, { pointerId: 2 }, { pointerId: 3 }],
		});
		expect(end).toMatchObject({
			type: "pinchEnd",
			pointers: [{ pointerId: 2 }, { pointerId: 3 }],
		});
		expect(end?.scale).toBeCloseTo(2);
	});

	it("ignores two fingers with fingers 3", async () => {
		const { container, events } = setup({ fingers: 3 });

		await gestures.pinch(container, { scale: 2 });

		expect(events).toEqual([]);
	});

	it("needs two fingers with a lower value", async () => {
		const { container, events } = setup({ fingers: 1 });

		await gestures.pan(container, { to: { x: 100, y: 0 } });

		expect(events).toEqual([]);

		await gestures.pinch(container, { scale: 2 });

		expect(events[0]).toMatchObject({ type: "pinchStart" });
	});

	it("still pinches on a trackpad", async () => {
		const { container, events } = setup({ fingers: 3 });

		await gestures.trackpadPinch(container, { scale: 2 });

		expect(events[0]).toMatchObject({ type: "pinchStart", pointers: [] });
	});
});
