import type { Direction } from "../recognizer/direction.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/** An event of `SwipeRecognizer`. */
export interface SwipeEvent extends RecognizerEvent {
	/** `swipe`, the only event of a swipe. */
	type: "swipe";
	/**
	 * The direction of `velocityX` and `velocityY`, the speed at the release,
	 * in degrees. It is 0 without speed.
	 *
	 *             (-90)
	 * (+/-180) <-   |   -> (+/-0)
	 *             (+90)
	 */
	angle: number;
}

/** The options of `SwipeRecognizer`. */
export interface SwipeRecognizerOptions {
	/**
	 * The fingers of the swipe. It comes when the first of them releases. A
	 * gesture that gets more fingers is no swipe.
	 *
	 * @default 1
	 */
	fingers?: number;
	/**
	 * The speed on the x axis or the y axis that the center of the fingers must
	 * have at the release, in px/ms. `velocityX` and `velocityY` of the swipe
	 * give it.
	 *
	 * @default 0.9
	 */
	minVelocity?: number;
	/**
	 * The direction of the swipes to recognize. With `"horizontal"`, the
	 * fingers must also move faster on the x axis than on the y axis at the
	 * release. So `angle` is less than 45 degrees from the x axis. `"vertical"`
	 * does the same on the y axis. Fingers without speed swipe in no direction
	 * but `"all"`.
	 *
	 * @default "all"
	 */
	direction?: Direction;
}
