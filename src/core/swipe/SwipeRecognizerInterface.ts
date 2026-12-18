import type { Direction } from "../recognizer/direction.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/** An event of `SwipeRecognizer`. */
export interface SwipeEvent extends RecognizerEvent {
	/** `swipe`, the only event of a swipe. */
	type: "swipe";
	/**
	 * The direction of `velocityX` and `velocityY`, the speed at the release
	 * of the finger, in degrees. It is 0 if the finger has no speed.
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
	 * The speed on the x axis or the y axis that the finger must have at its
	 * release, in px/ms. `velocityX` and `velocityY` of the swipe give it.
	 *
	 * @default 0.9
	 */
	minVelocity?: number;
	/**
	 * The direction of the swipes to recognize. With `"horizontal"`, the finger
	 * must also move faster on the x axis than on the y axis at its release.
	 * So `angle` is less than 45 degrees from the x axis. `"vertical"` does the same on the
	 * y axis. A finger without speed swipes in no direction but `"all"`.
	 *
	 * @default "all"
	 */
	direction?: Direction;
}
