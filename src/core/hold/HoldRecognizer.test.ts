import { BehaviorSubject } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createContainer,
	dragAtTimes,
	eventsFor,
	flickAfterSlowDrag,
	stopAfterFastDrag,
	waitFor,
} from "../../tests/utils.ts";
import { sendPointer } from "../testing/index.ts";
import { HoldRecognizer } from "./HoldRecognizer.ts";

describe("HoldRecognizer", () => {
	let container = createContainer();

	beforeEach(() => {
		container = createContainer();
	});

	/** Fingers `ids` pressed together, released after `duration`. */
	const hold = async (duration: number, ids = [1]) => {
		for (const id of ids) {
			sendPointer(
				container,
				"pointerdown",
				{ x: id * 100, y: 0 },
				{ pointerId: id },
			);
		}

		await waitFor(duration);

		for (const id of ids) {
			sendPointer(
				container,
				"pointerup",
				{ x: id * 100, y: 0 },
				{ pointerId: id },
			);
		}
	};

	it("recognizes a press as a holdStart and its release as a holdEnd", async () => {
		const recognizer = new HoldRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () => hold(20));

		expect(events.map(({ type }) => type)).toEqual(["holdStart", "holdEnd"]);
	});

	it("goes on at the contextmenu of a long press, if the page prevents it", async () => {
		container.addEventListener("contextmenu", (event) =>
			event.preventDefault(),
		);
		const recognizer = new HoldRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendPointer(container, "contextmenu", { x: 0, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 0, y: 0 });
		});

		expect(events.map(({ type, event }) => [type, event.type])).toEqual([
			["holdStart", "pointerdown"],
			["holdEnd", "pointerup"],
		]);
	});

	it("starts in the press, before any timer runs", () => {
		const recognizer = new HoldRecognizer({ container });
		const types: string[] = [];
		const subscription = recognizer.events$.subscribe(({ type }) =>
			types.push(type),
		);

		sendPointer(container, "pointerdown", { x: 100, y: 0 });

		expect(types).toEqual(["holdStart"]);

		sendPointer(container, "pointerup", { x: 100, y: 0 });

		expect(types).toEqual(["holdStart", "holdEnd"]);

		subscription.unsubscribe();
	});

	describe("with a delay", () => {
		/**
		 * The types of the events of a press released after `duration`, while
		 * the timers can't run, as in Chromium after a touch press.
		 */
		const holdWithoutTimers = (delay: number, duration: number) => {
			const recognizer = new HoldRecognizer({
				container,
				options: { delay },
			});
			const types: string[] = [];
			const subscription = recognizer.events$.subscribe(({ type }) =>
				types.push(type),
			);

			// the clock of event.timeStamp only, so that no timer runs in this synchronous test
			vi.useFakeTimers({ toFake: ["performance"] });

			try {
				sendPointer(container, "pointerdown", { x: 100, y: 0 });
				vi.advanceTimersByTime(duration);
				sendPointer(container, "pointerup", { x: 100, y: 0 });
			} finally {
				vi.useRealTimers();
				subscription.unsubscribe();
			}

			return types;
		};

		it("starts at a release after it, if its timer didn't run", () => {
			expect(holdWithoutTimers(50, 50)).toEqual(["holdStart", "holdEnd"]);
		});

		it("does not start at a release before it, if its timer didn't run", () => {
			expect(holdWithoutTimers(50, 49)).toEqual([]);
		});

		it("does not start if released before it", async () => {
			const recognizer = new HoldRecognizer({
				container,
				options: { delay: 200 },
			});

			const events = await eventsFor(recognizer.events$, () => hold(20));

			expect(events).toEqual([]);
		});

		it("starts once it elapsed", async () => {
			const recognizer = new HoldRecognizer({
				container,
				options: { delay: 50 },
			});

			const events = await eventsFor(recognizer.events$, () => hold(150));

			expect(events.map(({ type }) => type)).toEqual(["holdStart", "holdEnd"]);
		});
	});

	describe("with numInputs", () => {
		it("does not start with fewer fingers", async () => {
			const recognizer = new HoldRecognizer({
				container,
				options: { numInputs: 2 },
			});

			const events = await eventsFor(recognizer.events$, () => hold(20));

			expect(events).toEqual([]);
		});

		it("starts with that many fingers and ends when one is lifted", async () => {
			const recognizer = new HoldRecognizer({
				container,
				options: { numInputs: 2 },
			});

			const events = await eventsFor(recognizer.events$, () =>
				hold(20, [1, 2]),
			);

			expect(events).toMatchObject([
				{ type: "holdStart", pointers: [{}, {}] },
				{ type: "holdEnd", pointers: [{}] },
			]);
		});
	});

	describe("with the speed of the finger", () => {
		it("gives the speed of a flick after a slow drag at the holdEnd", async () => {
			const recognizer = new HoldRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, flickAfterSlowDrag),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({ type: "holdEnd", velocityY: 0 });
			// over the last 100 ms, from x 120 to x 320
			expect(end?.velocityX).toBeCloseTo(2);
			// from x 0, where the hold started at the press
			expect(end?.overallVelocityX).toBeCloseTo(320 / 520);
		});

		it("gives no speed at the holdEnd when the finger stops before it lifts", async () => {
			const recognizer = new HoldRecognizer({ container });

			const events = await eventsFor(recognizer.events$, () =>
				dragAtTimes(container, stopAfterFastDrag),
			);
			const end = events[events.length - 1];

			expect(end).toMatchObject({
				type: "holdEnd",
				velocityX: 0,
				velocityY: 0,
			});
			// from x 0, where the hold started at the press
			expect(end?.overallVelocityX).toBeCloseTo(400 / 300);
		});
	});

	it("can be updated", async () => {
		const recognizer = new HoldRecognizer({ container });

		recognizer.update({ options: { delay: 200 } });

		const events = await eventsFor(recognizer.events$, () => hold(20));

		expect(events).toEqual([]);
	});

	describe("with failWith", () => {
		it("does not start while it is active", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new HoldRecognizer({
				container,
				failWith: [{ running$ }],
			});

			const events = await eventsFor(recognizer.events$, async () => {
				running$.next(true);
				await hold(20);
				running$.next(false);
				await hold(20);
			});

			// only the hold after it ended
			expect(events.map(({ type }) => type)).toEqual(["holdStart", "holdEnd"]);
		});

		it("ends an ongoing hold once it becomes active", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new HoldRecognizer({
				container,
				failWith: [{ running$ }],
			});
			const types: string[] = [];
			const subscription = recognizer.events$.subscribe(({ type }) =>
				types.push(type),
			);

			await waitFor(1);
			sendPointer(container, "pointerdown", { x: 100, y: 0 });
			await waitFor(10);
			running$.next(true);

			expect(types).toEqual(["holdStart", "holdEnd"]);

			await waitFor(5);
			sendPointer(container, "pointerup", { x: 100, y: 0 });
			await waitFor(10);

			// not again once released
			expect(types).toEqual(["holdStart", "holdEnd"]);

			subscription.unsubscribe();
		});

		it("ends a hold that moved where its latest move left the finger", async () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new HoldRecognizer({
				container,
				failWith: [{ running$ }],
			});

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 40, y: 30 });
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 80, y: 60 });
				await waitFor(5);
				running$.next(true);
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 80, y: 60 });
			});

			expect(events).toMatchObject([
				{ type: "holdStart", deltaX: 0, deltaY: 0, center: { x: 0, y: 0 } },
				{
					type: "holdEnd",
					deltaX: 80,
					deltaY: 60,
					center: { x: 80, y: 60 },
					pointers: [{ x: 80, y: 60 }],
					// the finger didn't lift
					velocityX: 0,
					velocityY: 0,
				},
			]);
		});
	});
});
