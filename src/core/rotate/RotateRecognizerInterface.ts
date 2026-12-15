import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface RotateEvent extends RecognizerEvent {
	type: "rotateMove" | "rotateStart" | "rotateEnd";
	/**
	 * The angle that the fingers turned since the previous event, in degrees.
	 * The sum of `stepRotation` over the rotation is `rotation`. It is 0 at
	 * `rotateStart`, and at a `rotateEnd` that `failWith` causes.
	 */
	stepRotation: number;
}

export interface RotateRecognizerOptions {
	/**
	 * The distance that a finger moves before the rotation starts, in px.
	 *
	 * @default 15
	 */
	threshold?: number;
	/**
	 * The fingers that the rotation needs. A value lower than 2 doesn't work.
	 *
	 * @default 2
	 */
	fingers?: number;
}

export interface RotateRecognizerInterface
	extends Recognizer<RotateRecognizerOptions, RotateEvent> {
	events$: Observable<RotateEvent>;

	update(options: RecognizerConfig<RotateRecognizerOptions>): void;
}
