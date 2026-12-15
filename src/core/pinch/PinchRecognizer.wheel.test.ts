import { BehaviorSubject, type Observable, type Subscription } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createContainer } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { type Point, sendPointer, sendWheel } from "../testing/index.ts";
import { PinchRecognizer } from "./PinchRecognizer.ts";

/** The scale of a wheel event of `deltaY` px. */
const scaleOf = (deltaY: number) => Math.exp(-deltaY / 100);

/** The time without a wheel event after which a pinch from a wheel ends. */
const PAUSE = 150;

describe("PinchRecognizer with a wheel", () => {
	let container = createContainer();
	let subscriptions: Subscription[] = [];

	beforeEach(() => {
		container = createContainer();
		subscriptions = [];
		vi.useFakeTimers();
	});

	afterEach(() => {
		for (const subscription of subscriptions) {
			subscription.unsubscribe();
		}

		vi.useRealTimers();
	});

	/** Everything `source$` emits from now on, until the test ends. */
	const record = <T>(source$: Observable<T>) => {
		const values: T[] = [];
		const subscription = source$.subscribe((value) => {
			values.push(value);
		});

		subscriptions.push(subscription);

		return { values, subscription };
	};

	const types = (events: { type: string }[]) => events.map(({ type }) => type);

	const cursor: Point = { x: 50, y: 50 };

	/** Wheel events with `ctrlKey`, 10 ms apart, one for each `deltaY`. */
	const pinchWithWheel = (deltas: number[], target: EventTarget = container) =>
		deltas.map((deltaY, index) => {
			if (index > 0) {
				vi.advanceTimersByTime(10);
			}

			return sendWheel(target, cursor, { deltaY });
		});

	it("emits pinchStart and a pinchMove at the first wheel event with ctrlKey, a pinchMove at each next one, and pinchEnd after a pause", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		pinchWithWheel([-10, -10, 5]);

		expect(types(events)).toEqual([
			"pinchStart",
			"pinchMove",
			"pinchMove",
			"pinchMove",
		]);

		vi.advanceTimersByTime(PAUSE - 1);

		expect(events).toHaveLength(4);

		vi.advanceTimersByTime(1);

		expect(types(events)).toEqual([
			"pinchStart",
			"pinchMove",
			"pinchMove",
			"pinchMove",
			"pinchEnd",
		]);
	});

	it("multiplies the scale by Math.exp(-deltaY / 100) at each wheel event", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		pinchWithWheel([-10, -10, 5]);
		vi.advanceTimersByTime(PAUSE);

		expect(events).toMatchObject([
			{ type: "pinchStart", scale: 1, stepScale: 1 },
			{
				type: "pinchMove",
				scale: expect.closeTo(scaleOf(-10)),
				stepScale: expect.closeTo(scaleOf(-10)),
			},
			{
				type: "pinchMove",
				scale: expect.closeTo(scaleOf(-20)),
				stepScale: expect.closeTo(scaleOf(-10)),
			},
			{
				type: "pinchMove",
				scale: expect.closeTo(scaleOf(-15)),
				stepScale: expect.closeTo(scaleOf(5)),
			},
			// it ends where it got to
			{
				type: "pinchEnd",
				scale: expect.closeTo(scaleOf(-15)),
				stepScale: 1,
			},
		]);
	});

	it("compounds stepScale into the scale", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		pinchWithWheel([-30, 12, -7, 40]);
		vi.advanceTimersByTime(PAUSE);

		const compounded = events.reduce(
			(value, { stepScale }) => value * stepScale,
			1,
		);

		expect(events[events.length - 1]?.scale).toBeCloseTo(compounded);
		expect(compounded).toBeCloseTo(scaleOf(15));
	});

	it.each([
		["lines", 1, 2, 80],
		["pages", 2, 0.1, 80],
	])("counts a deltaY in %s as px", (_, deltaMode, deltaY, pixels) => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		sendWheel(container, cursor, { deltaY, deltaMode });

		expect(events[1]?.scale).toBeCloseTo(scaleOf(pixels));
	});

	it("starts a new pinch from a scale of 1 after a pause", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		pinchWithWheel([-10]);
		vi.advanceTimersByTime(PAUSE);
		pinchWithWheel([-20]);
		vi.advanceTimersByTime(PAUSE);

		expect(events).toMatchObject([
			{ type: "pinchStart", scale: 1 },
			{ type: "pinchMove", scale: expect.closeTo(scaleOf(-10)) },
			{ type: "pinchEnd", scale: expect.closeTo(scaleOf(-10)) },
			{ type: "pinchStart", scale: 1 },
			{ type: "pinchMove", scale: expect.closeTo(scaleOf(-20)) },
			{ type: "pinchEnd", scale: expect.closeTo(scaleOf(-20)) },
		]);
	});

	it("has the WheelEvent as event, no fingers, and the cursor as center", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		const [wheelEvent] = pinchWithWheel([-10]);
		vi.advanceTimersByTime(PAUSE);

		for (const event of events) {
			expect(event).toMatchObject({
				event: wheelEvent,
				pointers: [],
				center: cursor,
				distance: 0,
				deltaDistance: 0,
				stepDistance: 0,
				rotation: 0,
			});
		}
	});

	it("follows the cursor in the deltas", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		sendWheel(container, { x: 50, y: 50 }, { deltaY: -10 });
		vi.advanceTimersByTime(10);
		sendWheel(container, { x: 60, y: 45 }, { deltaY: -10 });

		expect(events[events.length - 1]).toMatchObject({
			center: { x: 60, y: 45 },
			deltaX: 10,
			deltaY: -5,
		});
	});

	it("ends on its latest wheel event, at the time of the pause, without speed", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		sendWheel(container, { x: 50, y: 50 }, { deltaY: -10 });
		vi.advanceTimersByTime(10);
		const latest = sendWheel(container, { x: 60, y: 50 }, { deltaY: -10 });
		vi.advanceTimersByTime(PAUSE);

		expect(events[events.length - 1]).toMatchObject({
			type: "pinchEnd",
			event: latest,
			center: { x: 60, y: 50 },
			deltaX: 10,
			deltaTime: 10 + PAUSE,
			velocityX: 0,
			velocityY: 0,
			overallVelocityX: 10 / (10 + PAUSE),
		});
	});

	it("listens to the wheel events of the elements in the container", () => {
		const child = document.createElement("div");
		container.appendChild(child);
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		pinchWithWheel([-10], child);

		expect(types(events)).toEqual(["pinchStart", "pinchMove"]);
	});

	describe("the default action of the wheel events", () => {
		it("is prevented with ctrlKey, so that the browser doesn't zoom the page", () => {
			const recognizer = new PinchRecognizer({ container });
			record(recognizer.events$);

			const [pinchEvent] = pinchWithWheel([-10]);

			expect(pinchEvent?.defaultPrevented).toBe(true);
		});

		it("is left without ctrlKey, and the event ignored, so that the page scrolls", () => {
			const recognizer = new PinchRecognizer({ container });
			const { values: events } = record(recognizer.events$);

			const scrollEvent = sendWheel(container, cursor, {
				deltaY: 10,
				ctrlKey: false,
			});
			vi.advanceTimersByTime(PAUSE);

			expect(scrollEvent.defaultPrevented).toBe(false);
			expect(events).toEqual([]);
		});

		it("is left once nothing listens to the recognizer", () => {
			const recognizer = new PinchRecognizer({ container });
			record(recognizer.events$).subscription.unsubscribe();

			const [pinchEvent] = pinchWithWheel([-10]);

			expect(pinchEvent?.defaultPrevented).toBe(false);
		});
	});

	it("pinches with a wheel whatever pointerTypes and buttons accept, which filter the pointer events only", () => {
		const recognizer = new PinchRecognizer({
			container,
			pointerTypes: ["touch"],
			buttons: ["middle"],
		});
		const { values: events } = record(recognizer.events$);

		const [pinchEvent] = pinchWithWheel([-10]);
		vi.advanceTimersByTime(PAUSE);

		expect(pinchEvent?.defaultPrevented).toBe(true);
		expect(types(events)).toEqual(["pinchStart", "pinchMove", "pinchEnd"]);
	});

	describe("with the wheel option off", () => {
		it("ignores the wheel events and leaves their default action", () => {
			const recognizer = new PinchRecognizer({
				container,
				options: { wheel: false },
			});
			const { values: events } = record(recognizer.events$);

			const [pinchEvent] = pinchWithWheel([-10]);
			vi.advanceTimersByTime(PAUSE);

			expect(pinchEvent?.defaultPrevented).toBe(false);
			expect(events).toEqual([]);
		});

		it("ends a pinch from a wheel in progress when an update turns it off, and pinches again when one turns it on", () => {
			const recognizer = new PinchRecognizer({ container });
			const { values: events } = record(recognizer.events$);

			pinchWithWheel([-10]);
			recognizer.update({ options: { wheel: false } });

			expect(types(events)).toEqual(["pinchStart", "pinchMove", "pinchEnd"]);

			const [ignored] = pinchWithWheel([-10]);
			vi.advanceTimersByTime(PAUSE);

			expect(ignored?.defaultPrevented).toBe(false);
			expect(events).toHaveLength(3);

			recognizer.update({ options: { wheel: true } });
			pinchWithWheel([-10]);

			expect(types(events.slice(3))).toEqual(["pinchStart", "pinchMove"]);
		});
	});

	it("ends a pinch from a wheel when the container changes, and listens on the new one", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);
		const other = createContainer();

		pinchWithWheel([-10]);
		recognizer.update({ container: other });

		expect(types(events)).toEqual(["pinchStart", "pinchMove", "pinchEnd"]);

		const [onPrevious] = pinchWithWheel([-10]);
		const [onNew] = pinchWithWheel([-10], other);

		expect(onPrevious?.defaultPrevented).toBe(false);
		expect(onNew?.defaultPrevented).toBe(true);
		expect(types(events.slice(3))).toEqual(["pinchStart", "pinchMove"]);
	});

	it("ends a pinch from a wheel when the container is removed", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: events } = record(recognizer.events$);

		pinchWithWheel([-10]);
		recognizer.update({ container: null });

		expect(types(events)).toEqual(["pinchStart", "pinchMove", "pinchEnd"]);
	});

	it("runs from pinchStart to pinchEnd, with no fingers", () => {
		const recognizer = new PinchRecognizer({ container });
		const { values: running } = record(recognizer.running$);
		const { values: states } = record(recognizer.state$);
		record(recognizer.events$);

		pinchWithWheel([-10, -10]);

		expect(running).toEqual([false, true]);

		vi.advanceTimersByTime(PAUSE);

		expect(running).toEqual([false, true, false]);
		expect(states).toEqual([{ fingers: 0 }]);
	});

	it("blocks a recognizer that has it in failWith while it runs", () => {
		const pinch = new PinchRecognizer({ container });
		const pan = new PanRecognizer({ container, failWith: [pinch] });
		record(pinch.events$);
		const { values: panEvents } = record(pan.events$);

		pinchWithWheel([-10]);
		sendPointer(container, "pointerdown", { x: 0, y: 0 });
		sendPointer(container, "pointermove", { x: 50, y: 0 });
		sendPointer(container, "pointerup", { x: 50, y: 0 });

		expect(panEvents).toEqual([]);
	});

	describe("with failWith", () => {
		it("doesn't start while a source runs, and still prevents the zoom of the page", () => {
			const running$ = new BehaviorSubject(true);
			const recognizer = new PinchRecognizer({
				container,
				failWith: [{ running$ }],
			});
			const { values: events } = record(recognizer.events$);

			const [pinchEvent] = pinchWithWheel([-10, -10]);
			vi.advanceTimersByTime(PAUSE);

			expect(events).toEqual([]);
			expect(pinchEvent?.defaultPrevented).toBe(true);
		});

		it("drops a wheel gesture that started while a source ran, until a pause", () => {
			const running$ = new BehaviorSubject(true);
			const recognizer = new PinchRecognizer({
				container,
				failWith: [{ running$ }],
			});
			const { values: events } = record(recognizer.events$);

			pinchWithWheel([-10]);
			running$.next(false);
			pinchWithWheel([-10]);

			expect(events).toEqual([]);

			vi.advanceTimersByTime(PAUSE);
			pinchWithWheel([-10]);

			expect(types(events)).toEqual(["pinchStart", "pinchMove"]);
		});

		it("ends a pinch from a wheel when a source starts to run, on the scale it reached and without speed", () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new PinchRecognizer({
				container,
				failWith: [{ running$ }],
			});
			const { values: events } = record(recognizer.events$);

			pinchWithWheel([-10, -10]);
			running$.next(true);
			running$.next(false);
			// the same wheel gesture
			pinchWithWheel([-10]);
			vi.advanceTimersByTime(PAUSE);

			expect(events).toMatchObject([
				{ type: "pinchStart" },
				{ type: "pinchMove" },
				{ type: "pinchMove" },
				{
					type: "pinchEnd",
					scale: expect.closeTo(scaleOf(-20)),
					stepScale: 1,
					velocityX: 0,
					velocityY: 0,
				},
			]);
		});

		it("ends a pinch from a wheel after its start event, for every subscriber, when the start handler starts a source", () => {
			const running$ = new BehaviorSubject(false);
			const recognizer = new PinchRecognizer({
				container,
				failWith: [{ running$ }],
			});
			const handled: string[] = [];

			subscriptions.push(
				recognizer.events$.subscribe(({ type }) => {
					handled.push(type);

					if (type === "pinchStart") running$.next(true);
				}),
			);

			const { values: events } = record(recognizer.events$);
			const { values: running } = record(recognizer.running$);

			pinchWithWheel([-10, -10]);
			vi.advanceTimersByTime(PAUSE);

			expect(handled).toEqual(["pinchStart", "pinchEnd"]);
			expect(types(events)).toEqual(handled);
			expect(running).toEqual([false, true, false]);
		});
	});

	describe("with fingers", () => {
		it("doesn't start a pinch from the fingers during a pinch from a wheel", () => {
			const recognizer = new PinchRecognizer({ container });
			const { values: events } = record(recognizer.events$);

			pinchWithWheel([-10]);
			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointermove", { x: 250, y: 0 }, { pointerId: 2 });
			vi.advanceTimersByTime(PAUSE);
			// the fingers that pressed during the pinch from the wheel still pinch nothing
			sendPointer(container, "pointermove", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });

			expect(types(events)).toEqual(["pinchStart", "pinchMove", "pinchEnd"]);
			expect(events.every(({ event }) => event.type === "wheel")).toBe(true);
		});

		it("doesn't start a pinch from a wheel during a pinch from the fingers, and still prevents the zoom of the page", () => {
			const recognizer = new PinchRecognizer({ container });
			const { values: events } = record(recognizer.events$);

			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			const [pinchEvent] = pinchWithWheel([-10]);
			sendPointer(container, "pointermove", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
			vi.advanceTimersByTime(PAUSE);

			expect(events).toMatchObject([
				{ type: "pinchStart", scale: 1 },
				{ type: "pinchMove", scale: 2 },
				{ type: "pinchEnd", scale: 2 },
			]);
			expect(pinchEvent?.defaultPrevented).toBe(true);
		});

		it("pinches with each input in turn once the other one's pinch ended", () => {
			const recognizer = new PinchRecognizer({ container });
			const { values: events } = record(recognizer.events$);

			pinchWithWheel([-10]);
			vi.advanceTimersByTime(PAUSE);
			sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointerdown", { x: 200, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointermove", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 300, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: 1 });
			pinchWithWheel([-10]);
			vi.advanceTimersByTime(PAUSE);

			expect(events.map(({ type, event }) => `${type} ${event.type}`)).toEqual([
				"pinchStart wheel",
				"pinchMove wheel",
				"pinchEnd wheel",
				"pinchStart pointerdown",
				"pinchMove pointermove",
				"pinchEnd pointerup",
				"pinchStart wheel",
				"pinchMove wheel",
				"pinchEnd wheel",
			]);
		});
	});
});
