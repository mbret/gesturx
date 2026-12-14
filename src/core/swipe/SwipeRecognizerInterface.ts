import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface SwipeEvent extends RecognizerEvent {
	type: "swipe";
	/**
	 * The direction of the speed when the finger lifts, in degrees:
	 * `Math.atan2(velocityY, velocityX)`. It is 0 if the finger has no speed.
	 *
	 *             (-90)
	 * (+/-180) <-   |   -> (+/-0)
	 *             (+90)
	 */
	angle: number;
}

export interface SwipeRecognizerOptions {
	/**
	 * The speed (px/ms) on the x axis or the y axis that the finger must have
	 * when it lifts, as `velocityX` and `velocityY` of the swipe give it.
	 *
	 * @default 0.9
	 */
	escapeVelocity?: number;
}

export interface SwipeRecognizerInterface
	extends Recognizer<SwipeRecognizerOptions, SwipeEvent> {
	events$: Observable<SwipeEvent>;

	update(options: RecognizerConfig<SwipeRecognizerOptions>): void;
}
