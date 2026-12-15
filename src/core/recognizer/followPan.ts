import { Observable, type Subscription, timer } from "rxjs";
import type { PointerRecord } from "../utils/events.ts";
import { calculateAxisDistance } from "../utils/geometry.ts";
import { type Direction, directionOf } from "./direction.ts";

/** A record, with the pressed pointers after it, from `trackPointers`. */
type PointersUpdate = PointerRecord & { pointers: PointerEvent[] };

/**
 * The start, moves and end of the gesture that begins with the latest update
 * of `update$`, which `update$` replays. The gesture ends when fewer than
 * `numInputs` fingers stay pressed, or when `end$` emits.
 *
 * The gesture starts `delay` ms after a finger moves `posThreshold` from where
 * it was at the first update, or from where it pressed after. At `delay` 0, it
 * starts in the update that passes the threshold. Else a timer starts it, and
 * so does an update at or after `delay`, before that update: a browser can
 * hold back timers, as Chromium does for about 100 ms after a touch press.
 *
 * With a `direction` other than `"all"`, the finger that passes the threshold
 * must have moved farther on the axis of `direction` than on the other axis.
 * If it moved farther on the other axis, the gesture never starts. If it moved
 * as far on both, the next update of a finger decides.
 */
export const followPan = (
	update$: Observable<PointersUpdate>,
	end$: Observable<unknown>,
	{
		numInputs,
		posThreshold,
		delay,
		direction,
	}: {
		numInputs: number;
		posThreshold: number;
		delay: number;
		direction: Direction;
	},
) =>
	new Observable<{
		type: "start" | "move" | "end";
		event: PointerEvent;
		missedRelease: boolean;
		latestActivePointers: PointerEvent[];
	}>((subscriber) => {
		/**
		 * Where the threshold of each finger counts from: where it was at the
		 * first update, or where it pressed after.
		 */
		const origins = new Map<number, PointerEvent>();
		/** The `timeStamp` from which the gesture starts, once a finger passed the threshold. */
		let startsAt: number | undefined;
		/** Whether a finger passed the threshold along the other axis than `direction`. */
		let ignored = false;
		let started = false;
		let latest: PointersUpdate | undefined;
		let delayTimer: Subscription | undefined;

		const emit = (
			type: "start" | "move" | "end",
			{ event, missedRelease, pointers }: PointersUpdate,
		) =>
			subscriber.next({
				type,
				event,
				missedRelease,
				latestActivePointers: pointers,
			});

		const start = () => {
			started = true;
			delayTimer?.unsubscribe();

			// set, as the threshold passed in an update
			if (latest) {
				emit("start", latest);
			}
		};

		const end = (update: PointersUpdate) => {
			if (started) {
				emit("end", update);
			}

			subscriber.complete();
		};

		const subscription = update$.subscribe({
			next: (update) => {
				const { kind, event, pointers } = update;

				if (!started && startsAt !== undefined && event.timeStamp >= startsAt) {
					// the browser held back the timer: the gesture started before this update
					start();
				}

				if (!latest) {
					for (const pointer of pointers) {
						origins.set(pointer.pointerId, pointer);
					}
				} else if (kind === "press") {
					origins.set(event.pointerId, event);
				}

				latest = update;

				if (pointers.length < numInputs) {
					end(update);
				} else if (started) {
					emit("move", update);
				} else if (startsAt === undefined && !ignored) {
					const origin = origins.get(event.pointerId);

					if (
						origin &&
						kind !== "release" &&
						calculateAxisDistance(origin, event) >= posThreshold
					) {
						const moved = directionOf(event.x - origin.x, event.y - origin.y);

						if (direction === "all" || moved === direction) {
							startsAt = event.timeStamp + delay;

							if (delay === 0) {
								start();
							} else {
								delayTimer = timer(delay).subscribe(start);
							}
						} else if (moved) {
							ignored = true;
						}
					}
				}
			},
			error: (error) => subscriber.error(error),
			complete: () => subscriber.complete(),
		});

		subscription.add(
			end$.subscribe(() => {
				if (latest) {
					end(latest);
				}
			}),
		);

		return () => {
			subscription.unsubscribe();
			delayTimer?.unsubscribe();
		};
	});
