import { Observable } from "rxjs";
import { failWithEnd } from "./failWithEnd.ts";
import type { RecognizerEvent } from "./RecognizerEvent.ts";

/** An event of a gesture, from its start event to its end event. */
type GestureEvent = RecognizerEvent<UIEvent> & {
	type: "start" | "move" | "end";
};

/**
 * Applies `failWith` to the gesture whose events `gesture$` gives, from its
 * start event to its end event. `running$` tells whether a `failWith` source
 * runs. It must emit its current value when subscribed. Keep `running$`
 * subscribed while a gesture can start, as `pan$` does: else each gesture
 * subscribes to the sources again.
 *
 * - If a source runs at the start event, the gesture gives no event.
 * - If a source starts during the gesture, the gesture ends at once, with an
 *   end event from `failWithEnd()` of its latest event. If the source starts
 *   while an event of the gesture is delivered, as from its handler, the end
 *   event comes after that event.
 *
 * After that, the gesture gives no event until `gesture$` completes.
 */
export const applyFailWith =
	(running$: Observable<boolean>) =>
	<Event extends GestureEvent>(gesture$: Observable<Event>) =>
		new Observable<Event>((subscriber) => {
			let running = false;
			/** The latest event of the gesture, until its end event. */
			let latest: Event | undefined;
			/** Whether `failWith` dropped or stopped the gesture. */
			let blocked = false;
			/**
			 * The events in delivery. A handler can send a pointer event that
			 * gives the next event of the gesture before its own event returns.
			 */
			let depth = 0;
			/** Whether a source started while an event was delivered. */
			let endHeld = false;
			/** Whether `gesture$` completed while the end event was held. */
			let completeHeld = false;

			const end = () => {
				if (!latest) return;

				const event = { ...failWithEnd(latest), type: "end" as const };

				latest = undefined;
				subscriber.next(event);
			};

			const subscription = running$.subscribe({
				next: (value) => {
					running = value;

					if (!running || blocked || !latest) return;

					blocked = true;

					if (depth > 0) {
						endHeld = true;
					} else {
						end();
					}
				},
				error: (error) => subscriber.error(error),
			});

			subscription.add(
				gesture$.subscribe({
					next: (event) => {
						if (blocked) return;

						if (event.type === "start" && running) {
							blocked = true;

							return;
						}

						latest = event.type === "end" ? undefined : event;
						depth++;

						try {
							subscriber.next(event);
						} finally {
							depth--;
						}

						if (endHeld && depth === 0) {
							endHeld = false;
							end();

							if (completeHeld) subscriber.complete();
						}
					},
					error: (error) => subscriber.error(error),
					complete: () => {
						// a handler can release the fingers before its event returns
						if (endHeld) {
							completeHeld = true;
						} else {
							subscriber.complete();
						}
					},
				}),
			);

			return subscription;
		});
