import type { Observable } from "rxjs";
import type { Direction } from "../recognizer/direction.ts";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface SwipeEvent extends RecognizerEvent {
	type: "swipe";
	/**
	 * The direction of `velocityX` and `velocityY`, the speed when the finger
	 * lifts, in degrees. It is 0 if the finger has no speed.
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
	/**
	 * The direction of the swipes to recognize. With `"horizontal"`, the finger
	 * must also lift faster on the x axis than on the y axis, so `angle` is
	 * less than 45 degrees from the x axis. `"vertical"` does the same on the
	 * y axis. A finger without speed swipes in no direction but `"all"`.
	 *
	 * @default "all"
	 */
	direction?: Direction;
}

export interface SwipeRecognizerInterface
	extends Recognizer<SwipeRecognizerOptions, SwipeEvent> {
	events$: Observable<SwipeEvent>;

	update(options: RecognizerConfig<SwipeRecognizerOptions>): void;
}
