import { Observable, type Subscription, timer } from "rxjs";
import type { PointersUpdate } from "../utils/events.ts";
import { calculateAxisDistance } from "../utils/geometry.ts";

/** The point of `points` that is the closest to `point`, or `point` if there is none. */
const closestTo = (point: PointerEvent, points: PointerEvent[]) => {
	const [closest = point] = [...points].sort(
		(a, b) => calculateAxisDistance(a, point) - calculateAxisDistance(b, point),
	);

	return closest;
};

/**
 * The taps that begin with the latest update of `update$`, which `update$`
 * replays: the press of a finger while no other one is pressed. In a tap,
 * `fingers` fingers press, and then they all release.
 *
 * It emits the taps once, `interval` ms after the last release, if there are
 * `maxTaps` taps or fewer. It completes without them as soon as one of the
 * taps fails:
 *
 * - More or fewer fingers press, or one presses after another one released.
 * - The fingers don't all release within `maxPressTime` of the first press.
 * - A finger moves farther than `tolerance` from its press. In the next taps,
 *   the distance counts from the closest press of the first tap.
 * - A finger releases without a `pointerup`, as at a `pointercancel`.
 */
export const followTaps = (
	update$: Observable<PointersUpdate>,
	{
		fingers,
		maxTaps,
		interval,
		maxPressTime,
		tolerance,
	}: {
		fingers: number;
		maxTaps: number;
		interval: number;
		maxPressTime: number;
		tolerance: number;
	},
) =>
	new Observable<{
		type: "tap";
		taps: number;
		event: PointerEvent;
		latestActivePointers: PointerEvent[];
	}>((subscriber) => {
		let taps = 0;
		/** The presses of the first tap, once its fingers released. */
		let firstPresses: PointerEvent[] = [];
		/** The presses of the latest tap. */
		let presses: PointerEvent[] = [];
		/** Fails the taps after `maxPressTime`, or emits them after `interval`. */
		let timeout: Subscription | undefined;

		const startTimeout = (ms: number, onTimeout: () => void) => {
			timeout?.unsubscribe();
			timeout = timer(ms).subscribe(onTimeout);
		};

		const fail = () => subscriber.complete();

		const end = () => {
			const lastPress = presses[presses.length - 1];

			if (lastPress && taps <= maxTaps) {
				subscriber.next({
					type: "tap",
					taps,
					event: lastPress,
					latestActivePointers: presses,
				});
			}

			subscriber.complete();
		};

		const subscription = update$.subscribe({
			next: ({ kind, event, pointers }) => {
				if (kind === "press") {
					if (pointers.length === 1) {
						presses = [];
						startTimeout(maxPressTime, fail);
					}

					presses = [...presses, event];

					if (presses.length > fingers) {
						fail();

						return;
					}
				}

				const press = presses.find(
					({ pointerId }) => pointerId === event.pointerId,
				);

				if (
					press &&
					calculateAxisDistance(closestTo(press, firstPresses), event) >
						tolerance
				) {
					fail();

					return;
				}

				if (kind !== "release") return;

				const [firstPress = event] = presses;

				if (
					event.type !== "pointerup" ||
					presses.length < fingers ||
					// Chromium holds back the timer for about 100 ms after a touch press
					event.timeStamp - firstPress.timeStamp > maxPressTime
				) {
					fail();

					return;
				}

				if (!pointers.length) {
					taps++;

					if (taps === 1) {
						firstPresses = presses;
					}

					startTimeout(interval, end);
				}
			},
			error: (error) => subscriber.error(error),
			complete: () => subscriber.complete(),
		});

		return () => {
			subscription.unsubscribe();
			timeout?.unsubscribe();
		};
	});
