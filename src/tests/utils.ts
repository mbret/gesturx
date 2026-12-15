import {
	buffer,
	first,
	lastValueFrom,
	type Observable,
	Subject,
	tap,
} from "rxjs";
import { vi } from "vitest";
import { sendPointer } from "../core/testing/index.ts";

const realSetTimeout = globalThis.setTimeout;

/**
 * Waits `time` ms on the clock of `setTimeout`. If the test fakes
 * `setTimeout`, it moves the fake clock, and runs the timers due by then.
 */
export const waitFor = async (time: number) => {
	if (globalThis.setTimeout === realSetTimeout) {
		await new Promise((resolve) => setTimeout(resolve, time));
	} else {
		await vi.advanceTimersByTimeAsync(time);
	}
};

export const createContainer = () => {
	const container = document.createElement("div");

	document.body.appendChild(container);

	return container;
};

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

/** The type of each event of `events$` while `gesture` runs, and shortly after. */
export const typesFor = async (
	events$: Observable<{ type: string }>,
	gesture: () => void | Promise<void>,
) => (await eventsFor(events$, gesture)).map(({ type }) => type);

/** Every count that `state$` reports while it's subscribed. */
export const fingersOf = (state$: Observable<{ fingers: number }>) => {
	const fingers: number[] = [];
	const subscription = state$.subscribe((state) => fingers.push(state.fingers));

	return { fingers, unsubscribe: () => subscription.unsubscribe() };
};

/** A point at `degrees` on a circle of radius 100 around (200, 200). */
export const onCircle = (degrees: number) => ({
	x: 200 + 100 * Math.cos((degrees * Math.PI) / 180),
	y: 200 + 100 * Math.sin((degrees * Math.PI) / 180),
});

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
 * `Date` that only the steps move. Each step comes in a task of its own, as
 * in a browser.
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
			sendPointer(container, type, { x, y: 100 * id }, { pointerId: id });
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
