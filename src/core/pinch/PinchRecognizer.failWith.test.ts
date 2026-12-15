import { BehaviorSubject } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { RotateRecognizer } from "../rotate/RotateRecognizer.ts";
import { sendPointer } from "../testing/index.ts";
import { PinchRecognizer } from "./PinchRecognizer.ts";

describe("PinchRecognizer with failWith", () => {
	let container = createContainer();

	beforeEach(() => {
		container = createContainer();
	});

	/** Two fingers 100px apart, the second moving 50px further, then released. */
	const pinch = async () => {
		sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
		await waitFor(5);
		sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
		await waitFor(5);
		sendPointer(container, "pointermove", { x: 250, y: 0 }, { pointerId: 2 });
		await waitFor(5);
		sendPointer(container, "pointerup", { x: 250, y: 0 }, { pointerId: 2 });
		await waitFor(5);
		sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
	};

	it("does not start while it is active", async () => {
		const running$ = new BehaviorSubject(false);
		const recognizer = new PinchRecognizer({
			container,
			failWith: [{ running$ }],
		});

		const events = await eventsFor(recognizer.events$, async () => {
			running$.next(true);
			await pinch();
		});

		expect(events).toEqual([]);
	});

	it("pinches again once it ended", async () => {
		const running$ = new BehaviorSubject(false);
		const recognizer = new PinchRecognizer({
			container,
			failWith: [{ running$ }],
		});

		const events = await eventsFor(recognizer.events$, async () => {
			running$.next(true);
			running$.next(false);
			await pinch();
		});

		expect(events.map(({ type }) => type)).toEqual([
			"pinchStart",
			"pinchMove",
			"pinchEnd",
		]);
	});

	it("ends an ongoing pinch once it becomes active", async () => {
		const running$ = new BehaviorSubject(false);
		const recognizer = new PinchRecognizer({
			container,
			failWith: [{ running$ }],
		});

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 250, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			running$.next(true);
			sendPointer(container, "pointermove", { x: 300, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
		});

		expect(events.map(({ type }) => type)).toEqual([
			"pinchStart",
			"pinchMove",
			"pinchEnd",
		]);
	});

	it("ends a cancelled pinch on its latest state, without repeating its deltas", async () => {
		const running$ = new BehaviorSubject(false);
		const recognizer = new PinchRecognizer({
			container,
			failWith: [{ running$ }],
		});

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
			await waitFor(5);
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 250, y: 0 }, { pointerId: 2 });
			await waitFor(5);
			running$.next(true);
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 250, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
		});

		expect(events).toMatchObject([
			{ type: "pinchStart" },
			{ type: "pinchMove" },
			// the fingers are still 150px apart, nothing changed since the move
			{
				type: "pinchEnd",
				pointersAverageDistance: 150,
				scale: 1.5,
				distance: 50,
				deltaDistance: 0,
				deltaDistanceScale: 1,
				// the fingers didn't lift
				velocityX: 0,
				velocityY: 0,
			},
		]);

		// so compounding the scale counts the move once: 150 / 100
		const compounded = events.reduce(
			(value, { deltaDistanceScale }) => value * deltaDistanceScale,
			1,
		);

		expect(compounded).toBeCloseTo(1.5);
	});

	it("does not start while a RotateRecognizer in failWith runs", async () => {
		const rotateContainer = createContainer();
		const rotate = new RotateRecognizer({ container: rotateContainer });
		const recognizer = new PinchRecognizer({ container, failWith: [rotate] });
		// a source runs only while it has a subscriber of its own
		const rotating = rotate.events$.subscribe();

		const events = await eventsFor(recognizer.events$, async () => {
			// two fingers, one moving past the rotate's 15px threshold
			sendPointer(
				rotateContainer,
				"pointerdown",
				{ x: 0, y: 0 },
				{ pointerId: 8 },
			);
			sendPointer(
				rotateContainer,
				"pointerdown",
				{ x: 100, y: 0 },
				{ pointerId: 9 },
			);
			await waitFor(5);
			sendPointer(
				rotateContainer,
				"pointermove",
				{ x: 100, y: 30 },
				{ pointerId: 9 },
			);
			await waitFor(5);
			await pinch();
			sendPointer(
				rotateContainer,
				"pointerup",
				{ x: 100, y: 30 },
				{ pointerId: 9 },
			);
			sendPointer(
				rotateContainer,
				"pointerup",
				{ x: 0, y: 0 },
				{ pointerId: 8 },
			);
			await waitFor(5);
			await pinch();
		});

		rotating.unsubscribe();

		// only the pinch after the rotate ended
		expect(events.map(({ type }) => type)).toEqual([
			"pinchStart",
			"pinchMove",
			"pinchEnd",
		]);
	});
});
