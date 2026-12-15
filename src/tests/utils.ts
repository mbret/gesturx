import {
	buffer,
	first,
	lastValueFrom,
	type Observable,
	Subject,
	tap,
} from "rxjs";
import { vi } from "vitest";

export type Point = { x: number; y: number };

export const waitFor = (time: number) =>
	new Promise((resolve) => setTimeout(resolve, time));

export const createContainer = () => {
	const container = document.createElement("div");

	document.body.appendChild(container);

	return container;
};

const dispatchPointer = (
	target: EventTarget,
	type: string,
	{ x, y }: Point,
	init: PointerEventInit,
) => {
	const event = new PointerEvent(type, { clientX: x, clientY: y, ...init });

	// happy-dom does not derive them from clientX and clientY
	// @ts-expect-error
	event.x = x;
	// @ts-expect-error
	event.y = y;

	target.dispatchEvent(event);

	return event;
};

/**
 * Dispatches a touch pointer event on `container`, from the finger `id`.
 */
export const sendPointer = (
	container: HTMLElement,
	type: "pointerdown" | "pointermove" | "pointerup" | "contextmenu",
	point: Point,
	id = 1,
) =>
	dispatchPointer(container, type, point, {
		pointerId: id,
		pointerType: "touch",
		// a move presses no button
		button: type === "pointermove" ? -1 : 0,
		bubbles: true,
	});

/**
 * Dispatches a mouse pointer event on `target`, with the left button pressed
 * from `pointerdown` until `pointerup` or `pointercancel`, and returns it. Pass
 * `buttons: 0` for a move after a release that the page didn't receive, and
 * `pointerType: "pen"` for a pen. For a move that presses or releases a button
 * while another stays pressed, pass that `button` and the new `buttons`.
 */
export const sendMouse = (
	target: EventTarget,
	type:
		| "pointerdown"
		| "pointermove"
		| "pointerleave"
		| "pointerup"
		| "pointercancel"
		| "contextmenu",
	point: Point,
	{
		buttons = type === "pointerup" || type === "pointercancel" ? 0 : 1,
		pointerType = "mouse",
		button = {
			pointerdown: 0,
			pointerup: 0,
			// the right button opens the context menu
			contextmenu: 2,
			// a move, a leave or a cancel changes no button
			pointermove: -1,
			pointerleave: -1,
			pointercancel: -1,
		}[type],
	}: { buttons?: number; pointerType?: "mouse" | "pen"; button?: number } = {},
) =>
	dispatchPointer(target, type, point, {
		pointerId: 1,
		pointerType,
		button,
		buttons,
		bubbles: type !== "pointerleave",
	});

/**
 * Everything `events$` emits while `gesture` runs, and shortly after.
 */
export const eventsFor = <T>(
	events$: Observable<T>,
	gesture: () => void | Promise<void>,
) => {
	const done$ = new Subject<void>();

	return lastValueFrom(
		events$.pipe(
			tap({
				subscribe: async () => {
					await waitFor(1);

					await gesture();

					await waitFor(20);

					done$.next();
				},
			}),
			buffer(done$),
			first(),
		),
	);
};

/** A move of the fingers: `[time, x]`, the time in ms after the press. */
export type TimedMove = [time: number, x: number];

/** The moves of a gesture, and when its fingers lift. */
export type TimedDrag = { moves: TimedMove[]; liftTime: number };

/**
 * A drag at 0.2 px/ms for 400 ms, then a flick at 2 px/ms for 100 ms. The
 * fingers lift at the last move, at x 320.
 */
export const flickAfterSlowDrag: TimedDrag = {
	moves: [
		...Array.from(
			{ length: 20 },
			(_, i): TimedMove => [20 * (i + 1), 4 * (i + 1)],
		),
		...Array.from(
			{ length: 5 },
			(_, i): TimedMove => [420 + 20 * i, 120 + 40 * i],
		),
		[520, 320],
	],
	liftTime: 520,
};

/**
 * A drag at 2 px/ms for 200 ms. The fingers then stop at x 400, and lift
 * 100 ms later.
 */
export const stopAfterFastDrag: TimedDrag = {
	moves: Array.from(
		{ length: 10 },
		(_, i): TimedMove => [20 * (i + 1), 40 * (i + 1)],
	),
	liftTime: 300,
};

/**
 * Presses the fingers `ids` at x 0, one under the other, moves them together
 * through `moves`, and lifts them at `liftTime`. The time comes from a fake
 * `Date` that only the steps move. Each step waits a task, because a
 * recognizer can start on a timer.
 */
export const dragAtTimes = async (
	container: HTMLElement,
	{ moves, liftTime }: TimedDrag,
	ids = [1],
) => {
	const send = (
		type: "pointerdown" | "pointermove" | "pointerup",
		x: number,
	) => {
		for (const id of ids) {
			sendPointer(container, type, { x, y: 100 * id }, id);
		}
	};

	vi.useFakeTimers({ toFake: ["Date"] });

	try {
		let now = 0;
		let x = 0;

		send("pointerdown", x);
		await waitFor(1);

		for (const [time, moveX] of moves) {
			vi.advanceTimersByTime(time - now);
			now = time;
			x = moveX;
			send("pointermove", x);
			await waitFor(1);
		}

		vi.advanceTimersByTime(liftTime - now);
		send("pointerup", x);
		await waitFor(1);
	} finally {
		vi.useRealTimers();
	}
};
