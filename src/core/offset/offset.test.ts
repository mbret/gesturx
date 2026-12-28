import { merge, type Observable, Subject } from "rxjs";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	expectTypeOf,
	it,
	onTestFinished,
	vi,
} from "vitest";
import { createContainer } from "../../tests/utils.ts";
import type { HoldEvent } from "../hold/HoldRecognizer.ts";
import type { PanEvent } from "../pan/PanRecognizer.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import type { PinchEvent } from "../pinch/PinchRecognizer.ts";
import { PinchRecognizer } from "../pinch/PinchRecognizer.ts";
import type { RotateEvent } from "../rotate/RotateRecognizer.ts";
import type { TapEvent } from "../tap/TapRecognizer.ts";
import { type Point, sendPointer, setupGestures } from "../testing/index.ts";
import {
	type GestureEvent,
	type OffsetEvent,
	type OffsetOptions,
	offset,
} from "./offset.ts";

/** An event of a gesture, with the fields that `offset` reads. */
const gestureEvent = <T extends string>(
	type: T,
	{
		deltaX = 0,
		deltaY = 0,
		velocityX = 0,
		velocityY = 0,
		center = { x: 0, y: 0 },
	}: Partial<
		Pick<PanEvent, "deltaX" | "deltaY" | "velocityX" | "velocityY" | "center">
	> = {},
) => ({
	type,
	deltaX,
	deltaY,
	velocityX,
	velocityY,
	center,
	event: new PointerEvent("pointermove"),
	pointers: [],
	deltaTime: 0,
	startTime: 0,
	overallVelocityX: 0,
	overallVelocityY: 0,
	rotation: 0,
	distance: 0,
});

const pan = (
	type: PanEvent["type"],
	deltaX = 0,
	more: Parameters<typeof gestureEvent>[1] = {},
): PanEvent => gestureEvent(type, { deltaX, ...more });

const pinch = (
	type: PinchEvent["type"],
	scale: number,
	more: Parameters<typeof gestureEvent>[1] = {},
): PinchEvent => ({
	...gestureEvent(type, more),
	scale,
	deltaDistance: 0,
	stepDistance: 0,
	stepScale: 1,
});

const rotate = (type: RotateEvent["type"], rotation: number): RotateEvent => ({
	...gestureEvent(type),
	rotation,
	stepRotation: 0,
});

/** Pipes `offset` to a subject, and collects what it emits. */
const follow = <E extends GestureEvent<E>>(options?: OffsetOptions) => {
	const gesture$ = new Subject<E>();
	const events: OffsetEvent<E>[] = [];
	let complete = false;
	let error: unknown;
	const subscription = gesture$.pipe(offset(options)).subscribe({
		next: (event) => events.push(event),
		error: (caught) => {
			error = caught;
		},
		complete: () => {
			complete = true;
		},
	});

	return {
		send: (...gesture: E[]) => {
			for (const event of gesture) {
				gesture$.next(event);
			}
		},
		gesture$,
		events,
		subscription,
		isComplete: () => complete,
		error: () => error,
	};
};

const offsetsX = (events: { offsetX: number }[]) =>
	events.map(({ offsetX }) => offsetX);

const last = <T>(items: T[]) => items[items.length - 1];

describe("offset", () => {
	it("adds the deltas of a gesture to where the previous gesture ended", () => {
		const { send, events } = follow<PanEvent>();

		send(
			gestureEvent("panStart"),
			gestureEvent("panMove", { deltaX: 30, deltaY: 10 }),
			gestureEvent("panEnd", { deltaX: 50, deltaY: 20 }),
			gestureEvent("panStart"),
			gestureEvent("panMove", { deltaX: -20, deltaY: 5 }),
			gestureEvent("panEnd", { deltaX: -20, deltaY: 5 }),
		);

		expect(events).toMatchObject([
			{ type: "panStart", offsetX: 0, offsetY: 0, inertia: false },
			{ type: "panMove", offsetX: 30, offsetY: 10, inertia: false },
			{ type: "panEnd", offsetX: 50, offsetY: 20, inertia: false },
			{ type: "panStart", offsetX: 50, offsetY: 20 },
			{ type: "panMove", offsetX: 30, offsetY: 25 },
			{ type: "panEnd", offsetX: 30, offsetY: 25 },
		]);
	});

	it("keeps the fields of the events", () => {
		const { send, events } = follow<PanEvent>();
		const start = pan("panStart");

		send(start);

		expect(events).toEqual([
			{
				...start,
				offsetX: 0,
				offsetY: 0,
				offsetScale: 1,
				offsetRotation: 0,
				inertia: false,
			},
		]);
	});

	it("multiplies the scales of the pinches", () => {
		const { send, events } = follow<PinchEvent>();

		send(
			pinch("pinchStart", 1),
			pinch("pinchMove", 2),
			pinch("pinchEnd", 2),
			pinch("pinchStart", 1),
			pinch("pinchMove", 1.5),
			pinch("pinchEnd", 1.5),
		);

		expect(events.map(({ offsetScale }) => offsetScale)).toEqual([
			1, 2, 2, 2, 3, 3,
		]);
	});

	it("adds the rotations of the gestures", () => {
		const { send, events } = follow<RotateEvent>();

		send(
			rotate("rotateStart", 0),
			rotate("rotateEnd", 30),
			rotate("rotateStart", 0),
			rotate("rotateEnd", -50),
		);

		expect(events.map(({ offsetRotation }) => offsetRotation)).toEqual([
			0, 30, 30, -20,
		]);
	});

	it("adds the rotation of the fingers of any gesture, as a pinch or a pan", () => {
		const { send, events } = follow<PanEvent | PinchEvent>();

		send(
			pinch("pinchStart", 1),
			{ ...pinch("pinchEnd", 2), rotation: 20 },
			pan("panStart"),
			{ ...pan("panEnd"), rotation: -5 },
		);

		expect(events).toMatchObject([
			{ offsetScale: 1, offsetRotation: 0 },
			{ offsetScale: 2, offsetRotation: 20 },
			{ offsetScale: 2, offsetRotation: 20 },
			{ offsetScale: 2, offsetRotation: 15 },
		]);
	});

	it("keeps one offset for the gestures of several recognizers", () => {
		const { send, events } = follow<PanEvent | PinchEvent>();

		send(
			pan("panStart"),
			pan("panEnd", 40),
			pinch("pinchStart", 1),
			{ ...pinch("pinchEnd", 2), deltaX: 10 },
			pan("panStart"),
			pan("panEnd", 5),
		);

		expect(events).toMatchObject([
			{ offsetX: 0, offsetScale: 1 },
			{ offsetX: 40, offsetScale: 1 },
			{ offsetX: 40, offsetScale: 1 },
			{ offsetX: 50, offsetScale: 2 },
			{ offsetX: 50, offsetScale: 2 },
			{ offsetX: 55, offsetScale: 2 },
		]);
	});

	describe("with several subscriptions to one pipe", () => {
		type Gesture = PanEvent | PinchEvent;

		const pipe = () => {
			const gesture$ = new Subject<Gesture>();
			const offset$ = gesture$.pipe(offset());

			/** The events of a new subscription to `offset$`, until `unsubscribe()`. */
			const subscribe = () => {
				const events: OffsetEvent<Gesture>[] = [];
				const subscription = offset$.subscribe((event) => events.push(event));

				return { events, unsubscribe: () => subscription.unsubscribe() };
			};

			return { gesture$, subscribe };
		};

		it("starts a new subscription again from an offset of 0 and a scale of 1", () => {
			const { gesture$, subscribe } = pipe();
			const panAndPinch = () => {
				for (const event of [
					pan("panStart"),
					pan("panEnd", 100),
					pinch("pinchStart", 1),
					pinch("pinchEnd", 2),
				]) {
					gesture$.next(event);
				}
			};

			const first = subscribe();
			panAndPinch();
			first.unsubscribe();

			const second = subscribe();
			panAndPinch();
			second.unsubscribe();

			expect(last(first.events)).toMatchObject({
				offsetX: 100,
				offsetScale: 2,
			});
			expect(second.events[0]).toMatchObject({ offsetX: 0, offsetScale: 1 });
			expect(last(second.events)).toMatchObject({
				offsetX: 100,
				offsetScale: 2,
			});
		});

		it("keeps an offset for each subscription that runs at the same time", () => {
			const { gesture$, subscribe } = pipe();

			const first = subscribe();
			gesture$.next(pan("panStart"));
			gesture$.next(pan("panEnd", 100));

			const second = subscribe();
			gesture$.next(pan("panStart"));
			gesture$.next(pan("panEnd", 50));

			first.unsubscribe();
			second.unsubscribe();

			expect(offsetsX(first.events)).toEqual([0, 100, 100, 150]);
			expect(offsetsX(second.events)).toEqual([0, 50]);
		});
	});

	it("accepts only the events of a gesture that starts, moves and ends", () => {
		const tap$ = new Subject<TapEvent>();
		const hold$ = new Subject<HoldEvent>();

		// @ts-expect-error a tap has no start, move or end
		tap$.pipe(offset());
		// @ts-expect-error a hold has no moves, which the inertia emits
		hold$.pipe(offset());
		// @ts-expect-error a function that calls offset() refuses them too
		follow<HoldEvent>();

		expectTypeOf(new Subject<PanEvent>().pipe(offset())).toEqualTypeOf<
			Observable<OffsetEvent<PanEvent>>
		>();
	});

	describe("with bounds", () => {
		it("stops the offset at the bounds, and starts the next gesture there", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [-100, 100] },
			});

			send(
				pan("panStart"),
				pan("panMove", 150),
				pan("panEnd", 150),
				pan("panStart"),
				pan("panMove", -30),
				pan("panEnd", -30),
			);

			// the move back counts at once
			expect(offsetsX(events)).toEqual([0, 100, 100, 100, 70, 70]);
		});

		it("stretches the offset past the bounds with a rubber band, and brings it back at the end event", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 100] },
				rubberband: 0.5,
			});

			send(
				pan("panStart"),
				pan("panMove", 110),
				pan("panMove", 120),
				pan("panMove", 300),
				pan("panEnd", 300),
				pan("panStart"),
			);

			const [, at110 = 0, at120 = 0, at300 = 0, end, next] = offsetsX(events);

			// half of the first px past the bound, less and less farther out
			expect(at110).toBeCloseTo(100 + 500 / 105);
			expect(at120).toBeCloseTo(100 + 1000 / 110);
			expect(at120 - at110).toBeLessThan(at110 - 100);
			expect(at300).toBeLessThan(200);
			expect(end).toBe(100);
			expect(next).toBe(100);
		});

		it("follows the fingers at once when they come back inside the bounds", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 100] },
				rubberband: 0.5,
			});

			send(pan("panStart"), pan("panMove", 150), pan("panMove", 90));

			expect(last(offsetsX(events))).toBe(90);
		});

		it.each([0, 0.15])(
			"holds an axis whose bounds are [0, 0], with a rubber band of %s",
			(rubberband) => {
				const { send, events } = follow<PanEvent>({
					bounds: { y: [0, 0] },
					rubberband,
				});

				send(
					pan("panStart"),
					pan("panMove", 20, { deltaY: 40 }),
					pan("panEnd", 20, { deltaY: 40 }),
				);

				expect(events.map(({ offsetY }) => offsetY)).toEqual([0, 0, 0]);
			},
		);

		it("swaps a min greater than its max, for content larger than its box", () => {
			const { send, events } = follow<PanEvent>({
				// a box 100 px wide, and content 300 px wide
				bounds: { x: [0, 100 - 300] },
				rubberband: 0.5,
			});

			send(
				pan("panStart"),
				pan("panMove", -150),
				pan("panMove", -250),
				pan("panEnd", -250),
			);

			const [start, inside, stretched, end] = offsetsX(events);

			expect([start, inside, end]).toEqual([0, -150, -200]);
			expect(stretched).toBeLessThan(-200);
			expect(stretched).toBeGreaterThan(-250);
		});

		it("stops offsetScale and offsetRotation at their bounds, without a rubber band", () => {
			const scales = follow<PinchEvent>({
				bounds: { scale: [1, 2] },
				rubberband: 0.5,
			});
			const rotations = follow<RotateEvent>({
				bounds: { rotation: [-45, 45] },
				rubberband: 0.5,
			});

			scales.send(
				pinch("pinchStart", 1),
				pinch("pinchMove", 3),
				pinch("pinchEnd", 3),
				pinch("pinchStart", 1),
				pinch("pinchEnd", 0.25),
			);
			rotations.send(rotate("rotateStart", 0), rotate("rotateMove", 90));

			expect(scales.events.map(({ offsetScale }) => offsetScale)).toEqual([
				1, 2, 2, 2, 1,
			]);
			expect(
				rotations.events.map(({ offsetRotation }) => offsetRotation),
			).toEqual([0, 45]);
		});

		it("reads the bounds from a function at each start event", () => {
			let max = 100;
			const bounds = vi.fn(() => ({ x: [0, max] as const }));
			const { send, events } = follow<PanEvent>({ bounds });

			send(pan("panStart"), pan("panMove", 150));
			max = 200;
			send(pan("panEnd", 150), pan("panStart"), pan("panEnd", 150));

			expect(offsetsX(events)).toEqual([0, 100, 100, 100, 200]);
			expect(bounds).toHaveBeenCalledTimes(2);
		});
	});

	describe("with origin", () => {
		const origin = { x: 200, y: 200 };

		/** Where a point of the content shows, from where it is without the transform. */
		const shownAt = (
			point: Point,
			event: OffsetEvent<PinchEvent> | undefined,
		) => ({
			x:
				origin.x +
				(event?.offsetX ?? 0) +
				(event?.offsetScale ?? 1) * (point.x - origin.x),
			y:
				origin.y +
				(event?.offsetY ?? 0) +
				(event?.offsetScale ?? 1) * (point.y - origin.y),
		});

		it("keeps the point of the content under the center of a pinch", () => {
			const { send, events } = follow<PinchEvent>({ origin });
			const center = { x: 300, y: 300 };

			send(
				pinch("pinchStart", 1, { center }),
				pinch("pinchMove", 2, { center }),
				pinch("pinchMove", 4, { center }),
				pinch("pinchEnd", 4, { center: { x: 350, y: 300 } }),
			);

			expect(events).toMatchObject([
				{ offsetX: 0, offsetY: 0, offsetScale: 1 },
				{ offsetX: -100, offsetY: -100, offsetScale: 2 },
				{ offsetX: -300, offsetY: -300, offsetScale: 4 },
				// the finger that stays doesn't move the offset
				{ offsetX: -300, offsetY: -300, offsetScale: 4 },
			]);
		});

		it("keeps that point under the center when the center moves", () => {
			const { send, events } = follow<PinchEvent>({ origin });
			const point = { x: 300, y: 300 };

			send(
				pinch("pinchStart", 1, { center: point }),
				pinch("pinchMove", 1.5, {
					center: { x: 330, y: 290 },
					deltaX: 30,
					deltaY: -10,
				}),
				pinch("pinchMove", 2, {
					center: { x: 350, y: 280 },
					deltaX: 50,
					deltaY: -20,
				}),
			);

			expect(shownAt(point, events[1])).toEqual({ x: 330, y: 290 });
			expect(shownAt(point, events[2])).toEqual({ x: 350, y: 280 });
		});

		it("starts the next pinch from the scale and the offset of the previous one", () => {
			const { send, events } = follow<PinchEvent>({ origin });
			const center = { x: 100, y: 200 };

			send(
				pinch("pinchStart", 1, { center: { x: 300, y: 300 } }),
				pinch("pinchEnd", 2, { center: { x: 300, y: 300 } }),
				// the point at (200, 250) without the transform is at (100, 200)
				pinch("pinchStart", 1, { center }),
				pinch("pinchMove", 1.5, { center }),
			);

			expect(shownAt({ x: 200, y: 250 }, events[2])).toEqual(center);
			expect(shownAt({ x: 200, y: 250 }, events[3])).toEqual(center);
			expect(last(events)?.offsetScale).toBe(3);
		});

		it("scales around the fingers that are left after one of three releases", () => {
			const container = createContainer();
			const events: OffsetEvent<PinchEvent>[] = [];
			const subscription = new PinchRecognizer({ container }).events$
				.pipe(offset({ origin }))
				.subscribe((event) => events.push(event));
			const send = (
				type: "pointerdown" | "pointermove" | "pointerup",
				pointerId: number,
				x: number,
				y: number,
			) => sendPointer(container, type, { x, y }, { pointerId });

			send("pointerdown", 1, 200, 300);
			send("pointerdown", 2, 400, 300);
			send("pointerdown", 3, 300, 600);
			send("pointerup", 1, 200, 300);
			// the distance of the two fingers left doubles, around (350, 450)
			send("pointermove", 2, 450, 150);
			send("pointermove", 3, 250, 750);
			subscription.unsubscribe();

			const center = { x: 350, y: 450 };
			const shown = shownAt(center, last(events));

			expect(last(events)).toMatchObject({ type: "pinchMove", offsetScale: 2 });
			expect(shown.x).toBeCloseTo(center.x);
			expect(shown.y).toBeCloseTo(center.y);
		});

		it("stops the offset when the scale stops at its bound", () => {
			const { send, events } = follow<PinchEvent>({
				origin,
				bounds: { scale: [1, 2] },
			});
			const center = { x: 300, y: 300 };

			send(
				pinch("pinchStart", 1, { center }),
				pinch("pinchMove", 2, { center }),
				pinch("pinchMove", 3, { center }),
				pinch("pinchMove", 1.5, { center }),
			);

			expect(events.slice(1)).toMatchObject([
				{ offsetX: -100, offsetY: -100, offsetScale: 2 },
				{ offsetX: -100, offsetY: -100, offsetScale: 2 },
				{ offsetX: -50, offsetY: -50, offsetScale: 1.5 },
			]);
		});

		it("scales around the fingers when new bounds change the scale at a start event", () => {
			let max = 4;
			const { send, events } = follow<PinchEvent>({
				origin,
				bounds: () => ({ scale: [1, max] }),
			});
			const center = { x: 300, y: 300 };

			send(
				pinch("pinchStart", 1, { center }),
				pinch("pinchEnd", 4, { center }),
			);
			max = 2;
			send(pinch("pinchStart", 1, { center }));

			expect(events.slice(1)).toMatchObject([
				{ offsetX: -300, offsetY: -300, offsetScale: 4 },
				{ offsetX: -100, offsetY: -100, offsetScale: 2 },
			]);
		});

		it("applies the bounds of the offset after the scale", () => {
			const { send, events } = follow<PinchEvent>({
				origin,
				bounds: { x: [-60, 60] },
			});
			const center = { x: 300, y: 200 };

			send(
				pinch("pinchStart", 1, { center }),
				pinch("pinchMove", 2, { center }),
				pinch("pinchMove", 1.5, { center }),
			);

			expect(offsetsX(events)).toEqual([0, -60, -50]);
		});

		it("keeps the point under fingers that meet and part again", () => {
			const { send, events } = follow<PinchEvent>({ origin });
			const center = { x: 300, y: 300 };

			send(
				pinch("pinchStart", 1, { center }),
				pinch("pinchMove", 0, { center }),
				pinch("pinchMove", 2, { center }),
			);

			expect(shownAt(center, last(events))).toEqual(center);
		});

		it("reads the origin from a function at each start event", () => {
			let x = 200;
			const { send, events } = follow<PinchEvent>({
				origin: () => ({ x, y: 0 }),
			});
			const center = { x: 300, y: 0 };

			send(pinch("pinchStart", 1, { center }));
			x = 0;
			send(
				pinch("pinchEnd", 2, { center }),
				pinch("pinchStart", 1, { center }),
				pinch("pinchEnd", 2, { center }),
			);

			// 100 px from the first origin, then 300 + 100 px from the second one
			expect(offsetsX(events)).toEqual([0, -100, -100, -500]);
		});

		it("keeps a photo under the fingers, or the cursor of a trackpad", async () => {
			vi.useFakeTimers();
			onTestFinished(() => {
				vi.useRealTimers();
			});

			const photo = createContainer();
			const gestures = setupGestures({
				advanceTimers: vi.advanceTimersByTimeAsync,
			});
			const pinchRecognizer = new PinchRecognizer({ container: photo });
			const panRecognizer = new PanRecognizer({
				container: photo,
				failWith: [pinchRecognizer],
			});
			const events: OffsetEvent<PanEvent | PinchEvent>[] = [];
			const subscription = merge(panRecognizer.events$, pinchRecognizer.events$)
				.pipe(offset({ origin, bounds: { scale: [1, 4] } }))
				.subscribe((event) => events.push(event));

			await gestures.pinch(photo, { at: { x: 300, y: 300 }, scale: 2 });

			const zoomed = last(events);

			await gestures.trackpadPinch(photo, {
				at: { x: 300, y: 300 },
				scale: 0.5,
			});
			subscription.unsubscribe();

			expect(zoomed).toMatchObject({
				type: "pinchEnd",
				offsetX: expect.closeTo(-100),
				offsetY: expect.closeTo(-100),
				offsetScale: 2,
			});
			expect(last(events)).toMatchObject({
				type: "pinchEnd",
				offsetX: expect.closeTo(0),
				offsetY: expect.closeTo(0),
				offsetScale: expect.closeTo(1),
			});
		});
	});

	it.each(["bounds", "origin"])(
		"gives the error of a function in %s to the subscriber",
		(option) => {
			const broken = new Error("no layout");
			const { send, error } = follow<PanEvent>({
				[option]: () => {
					throw broken;
				},
			});

			send(pan("panStart"));

			expect(error()).toBe(broken);
		},
	);

	describe("with inertia", () => {
		beforeEach(() => {
			// a frame every 16 ms
			vi.useFakeTimers();
		});

		afterEach(() => {
			vi.useRealTimers();
		});

		/** A one-axis drag to `deltaX`, released at `velocityX`. */
		const flick = (deltaX: number, velocityX: number): PanEvent[] => [
			pan("panStart"),
			pan("panMove", deltaX),
			pan("panEnd", deltaX, { velocityX }),
		];

		it("keeps the offset moving after the lift, and slows it down until it stops", () => {
			const { send, events } = follow<PanEvent>({
				inertia: { deceleration: 0.002 },
			});

			send(...flick(50, 1));

			// the end event waits for the inertia
			expect(events.map(({ type }) => type)).toEqual(["panStart", "panMove"]);

			vi.advanceTimersByTime(1000);

			const inertia = events.slice(2);
			const moves = inertia.slice(0, -1);
			const steps = offsetsX(inertia).map(
				(x, i) => x - (offsetsX(events)[i + 1] ?? 0),
			);

			// 1 px/ms slowed by 0.002 px/ms² stops in 500 ms, 250 px farther
			expect(moves).toHaveLength(31);
			expect(
				moves.every(({ type, inertia }) => type === "panMove" && inertia),
			).toBe(true);
			expect(moves[0]?.offsetX).toBeCloseTo(50 + 16 - 0.002 * 16 ** 2 * 0.5);
			expect(steps).toEqual([...steps].sort((a, b) => b - a));
			expect(last(inertia)).toMatchObject({
				type: "panEnd",
				offsetX: 300,
				velocityX: 1,
				inertia: true,
			});
		});

		it("moves both axes along the release, and stops them together", () => {
			const { send, events } = follow<PanEvent>({ inertia: true });

			send(
				pan("panStart"),
				pan("panEnd", 0, { velocityX: 0.6, velocityY: -0.8 }),
			);
			vi.advanceTimersByTime(250);

			const halfway = last(events);

			vi.advanceTimersByTime(1000);

			expect((halfway?.offsetX ?? 0) / (halfway?.offsetY ?? 0)).toBeCloseTo(
				-0.75,
			);
			// 1 px/ms in all stops in 500 ms, 250 px farther
			expect(last(events)).toMatchObject({
				type: "panEnd",
				offsetX: 150,
				offsetY: -200,
			});
			expect(events).toHaveLength(1 + 31 + 1);
		});

		it("stops at a bound that comes first, at the same speed at the lift", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 100] },
				inertia: true,
			});

			send(...flick(0, 1));
			vi.advanceTimersByTime(1000);

			// 100 px from 1 px/ms takes 200 ms
			expect(offsetsX(events).slice(2, 4)).toEqual([
				expect.closeTo(100 - 100 * (1 - 16 / 200) ** 2),
				expect.closeTo(100 - 100 * (1 - 32 / 200) ** 2),
			]);
			expect(Math.max(...offsetsX(events))).toBe(100);
			expect(events).toHaveLength(2 + 12 + 1);
			expect(last(events)).toMatchObject({ type: "panEnd", offsetX: 100 });
		});

		it("brings an offset past the bounds back to them", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 100] },
				rubberband: 0.5,
				inertia: true,
			});

			send(...flick(150, 0));

			const stretched = last(offsetsX(events)) ?? 0;

			vi.advanceTimersByTime(1000);

			const back = offsetsX(events).slice(2);

			expect(stretched).toBeCloseTo(120);
			expect(back[0]).toBeLessThan(stretched);
			expect(back).toEqual([...back].sort((a, b) => b - a));
			expect(last(events)).toMatchObject({ type: "panEnd", offsetX: 100 });

			// 20 px past the bound, as it shows, at 0.002 px/ms², takes 141 ms
			expect(back).toHaveLength(8 + 1);
		});

		it("flies back inside the bounds at the speed of the lift, if it is faster", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 1000] },
				rubberband: 0.5,
				inertia: true,
			});

			send(...flick(-50, 2));

			const stretched = last(offsetsX(events)) ?? 0;

			vi.advanceTimersByTime(16);

			// 2 px/ms for 16 ms, slowed by 0.002 px/ms²
			expect(stretched).toBeLessThan(0);
			expect((last(events)?.offsetX ?? 0) - stretched).toBeCloseTo(
				2 * 16 - 0.002 * 16 ** 2 * 0.5,
			);
		});

		it("ends at once when the fingers lift without speed inside the bounds", () => {
			const { send, events } = follow<PanEvent>({ inertia: true });

			send(...flick(50, 0));

			expect(last(events)).toMatchObject({
				type: "panEnd",
				offsetX: 50,
				inertia: false,
			});
			expect(vi.getTimerCount()).toBe(0);
		});

		it("stops when the next gesture starts, which starts from there", () => {
			const { send, events } = follow<PanEvent>({ inertia: true });

			send(...flick(0, 1));
			vi.advanceTimersByTime(40);

			const reached = last(events)?.offsetX;

			send(pan("panStart"), pan("panMove", 10));
			vi.advanceTimersByTime(1000);

			expect(events.slice(-3)).toMatchObject([
				{ type: "panEnd", offsetX: reached, inertia: true },
				{ type: "panStart", offsetX: reached, inertia: false },
				{ type: "panMove", offsetX: (reached ?? 0) + 10, inertia: false },
			]);
		});

		it("starts the next gesture from inside the rubber band, without a jump", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 100] },
				rubberband: 0.5,
				inertia: true,
			});

			send(...flick(150, 0));
			vi.advanceTimersByTime(20);

			const shown = last(events)?.offsetX ?? 0;

			send(pan("panStart"), pan("panMove", -1));

			const [start, move] = events.slice(-2);

			expect(shown).toBeGreaterThan(100);
			expect(start).toMatchObject({ type: "panStart", offsetX: shown });
			// the rubber band takes less than the 1 px move
			expect(move?.offsetX).toBeLessThan(shown);
			expect(move?.offsetX).toBeGreaterThan(shown - 1);
		});

		it("ends where the next gesture stops it, also past a bound", () => {
			const { send, events } = follow<PanEvent>({
				bounds: { x: [0, 100] },
				rubberband: 0.5,
				inertia: true,
			});

			send(...flick(150, 0));
			vi.advanceTimersByTime(20);

			const shown = last(offsetsX(events)) ?? 0;

			send(pan("panStart"));

			expect(shown).toBeGreaterThan(100);
			expect(events.slice(-2)).toMatchObject([
				{ type: "panEnd", offsetX: shown, inertia: true },
				{ type: "panStart", offsetX: shown },
			]);
		});

		it("stops the frames and gives no end event on an error", () => {
			const { send, gesture$, events, error } = follow<PanEvent>({
				inertia: true,
			});
			const lost = new Error("lost");

			send(...flick(0, 1));
			vi.advanceTimersByTime(40);

			const count = events.length;

			gesture$.error(lost);
			vi.advanceTimersByTime(1000);

			expect(error()).toBe(lost);
			expect(events).toHaveLength(count);
			expect(last(events)?.type).toBe("panMove");
			expect(vi.getTimerCount()).toBe(0);
		});

		it("stops the frames when the last subscriber leaves", () => {
			const { send, subscription } = follow<PanEvent>({ inertia: true });

			send(...flick(0, 1));
			subscription.unsubscribe();

			expect(vi.getTimerCount()).toBe(0);
		});

		it("completes after the inertia, when the gestures complete", () => {
			const { send, gesture$, events, isComplete } = follow<PanEvent>({
				inertia: true,
			});

			send(...flick(0, 1));
			gesture$.complete();

			expect(isComplete()).toBe(false);

			vi.advanceTimersByTime(1000);

			expect(isComplete()).toBe(true);
			expect(last(events)?.type).toBe("panEnd");
		});
	});

	describe("with recognizers", () => {
		let container = createContainer();

		beforeEach(() => {
			container = createContainer();
		});

		it("keeps the offset of the pans of a PanRecognizer", () => {
			const recognizer = new PanRecognizer({
				container,
				options: { threshold: 0 },
			});
			const events: OffsetEvent<PanEvent>[] = [];
			const subscription = recognizer.events$
				.pipe(offset())
				.subscribe((event) => events.push(event));

			for (const x of [0, 100]) {
				sendPointer(container, "pointerdown", { x, y: 0 });
				sendPointer(container, "pointermove", { x: x + 60, y: 30 });
				sendPointer(container, "pointerup", { x: x + 60, y: 30 });
			}

			subscription.unsubscribe();

			expect(events).toMatchObject([
				{ type: "panStart", offsetX: 0, offsetY: 0 },
				{ type: "panMove", offsetX: 60, offsetY: 30 },
				{ type: "panEnd", offsetX: 60, offsetY: 30 },
				{ type: "panStart", offsetX: 60, offsetY: 30 },
				{ type: "panMove", offsetX: 120, offsetY: 60 },
				{ type: "panEnd", offsetX: 120, offsetY: 60 },
			]);
		});

		it("keeps one offset for a pan and a pinch that failWith keeps apart", () => {
			const pinchRecognizer = new PinchRecognizer({ container });
			const panRecognizer = new PanRecognizer({
				container,
				options: { threshold: 0 },
				failWith: [pinchRecognizer],
			});
			const events: OffsetEvent<PanEvent | PinchEvent>[] = [];
			const subscription = merge(panRecognizer.events$, pinchRecognizer.events$)
				.pipe(offset())
				.subscribe((event) => events.push(event));

			// a drag of 50 px, then a second finger that doubles the distance
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointermove", { x: 50, y: 0 }, { pointerId: 1 });
			sendPointer(container, "pointerdown", { x: 150, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointermove", { x: 250, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 250, y: 0 }, { pointerId: 2 });
			sendPointer(container, "pointerup", { x: 50, y: 0 }, { pointerId: 1 });

			subscription.unsubscribe();

			expect(
				events.map(({ type, offsetX, offsetScale }) => ({
					type,
					offsetX,
					offsetScale,
				})),
			).toEqual([
				{ type: "panStart", offsetX: 0, offsetScale: 1 },
				{ type: "panMove", offsetX: 50, offsetScale: 1 },
				// the second finger touches
				{ type: "panMove", offsetX: 50, offsetScale: 1 },
				{ type: "panEnd", offsetX: 50, offsetScale: 1 },
				{ type: "pinchStart", offsetX: 50, offsetScale: 1 },
				// the center moved 50 px, from 100 to 150
				{ type: "pinchMove", offsetX: 100, offsetScale: 2 },
				{ type: "pinchEnd", offsetX: 100, offsetScale: 2 },
			]);
		});
	});
});
