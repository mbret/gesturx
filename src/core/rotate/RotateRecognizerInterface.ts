import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/**
 * An event of `RotateRecognizer`. Its `rotation` is the angle that the
 * fingers turned since the start, in degrees. A positive angle is clockwise.
 */
export interface RotateEvent extends RecognizerEvent {
	/**
	 * `rotateStart` when the rotation starts, `rotateMove` at each move, and
	 * `rotateEnd` when it ends.
	 */
	type: "rotateMove" | "rotateStart" | "rotateEnd";
	/**
	 * The angle that the fingers turned since the previous event, in degrees.
	 * A positive angle is clockwise. The sum of `stepRotation` over the
	 * rotation is `rotation`. It is 0 at `rotateStart`, and at a `rotateEnd`
	 * that `failWith` causes.
	 */
	stepRotation: number;
}

/** The options of `RotateRecognizer`. */
export interface RotateRecognizerOptions {
	/**
	 * The distance that a finger moves before the rotation starts, in px.
	 *
	 * @default 15
	 */
	threshold?: number;
	/**
	 * The fingers that the rotation needs, 2 or more. A lower value counts as
	 * 2. The rotation ends when fewer fingers stay pressed.
	 *
	 * @default 2
	 */
	fingers?: number;
}
