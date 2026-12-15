import { Observable, type Subscription, timer } from "rxjs";
import type { RecognizerEventInput } from "../recognizer/scanToRecognizerEvent.ts";
import { WHEEL_PAUSE } from "./wheelPause.ts";

export interface WheelGestureInput extends RecognizerEventInput<WheelEvent> {
	type: "start" | "move" | "end";
}

/**
 * The gesture of the wheel that begins with `first`: a start, then a move for
 * each event of `wheel$`, `first` included, then an end on the latest event.
 * It ends `WHEEL_PAUSE` ms after the latest event, or when `end$` emits.
 * Subscribe while `wheel$` delivers `first`, so that it doesn't give it again.
 */
export const followWheel = (
	first: WheelEvent,
	wheel$: Observable<WheelEvent>,
	end$: Observable<unknown>,
) =>
	new Observable<WheelGestureInput>((subscriber) => {
		let latest = first;
		let pause: Subscription | undefined;

		const emit = (type: WheelGestureInput["type"], event: WheelEvent) =>
			subscriber.next({ type, event, latestActivePointers: [] });

		const end = () => {
			emit("end", latest);
			subscriber.complete();
		};

		const move = (event: WheelEvent) => {
			latest = event;
			pause?.unsubscribe();
			pause = timer(WHEEL_PAUSE).subscribe(end);
			emit("move", event);
		};

		const subscription = wheel$.subscribe({
			next: move,
			error: (error) => subscriber.error(error),
		});

		subscription.add(end$.subscribe(end));

		emit("start", first);
		move(first);

		return () => {
			subscription.unsubscribe();
			pause?.unsubscribe();
		};
	});
