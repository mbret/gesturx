import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/**
 * An event of a pinch. A pinch from a trackpad or a wheel comes from `wheel`
 * events: its `event` is a `WheelEvent`, it has no `pointers`, and its
 * `center` is the cursor.
 */
export interface PinchEvent extends RecognizerEvent<PointerEvent | WheelEvent> {
	type: "pinchStart" | "pinchMove" | "pinchEnd";
	/**
	 * Scale since the pinch started: the product of `deltaDistanceScale`. From
	 * fingers, the average distance between them divided by the one at the
	 * start. A finger touching or lifting doesn't change it.
	 */
	scale: number;
	/**
	 * Change in the average distance between the fingers since the pinch
	 * started, in px. A finger touching or lifting doesn't change it. It is 0
	 * for a pinch from a wheel.
	 */
	distance: number;
	/**
	 * Change in the average distance between the fingers since the previous
	 * event, in px. It is 0 for a pinch from a wheel.
	 */
	deltaDistance: number;
	/**
	 * Change in scale since the previous event. At a `pinchMove` from a wheel,
	 * it is `Math.exp(-deltaY / 100)` of its `WheelEvent`, with `deltaY` in px.
	 * It is 1 at `pinchStart` and `pinchEnd`.
	 */
	deltaDistanceScale: number;
}

export interface PinchRecognizerOptions {
	/**
	 * The distance that a finger moves before the pinch starts, in px. A
	 * pinch from a wheel starts at its first event.
	 */
	posThreshold?: number;
	/**
	 * Whether a `wheel` event with `ctrlKey` on the container pinches, as a
	 * trackpad pinch sends, and a mouse wheel with the Ctrl key. The
	 * recognizer then prevents the default action of these events, so the
	 * browser doesn't zoom the page. Turning it off ends a pinch from a wheel
	 * in progress. Default `true`.
	 */
	wheel?: boolean;
}

export interface PinchRecognizerInterface
	extends Recognizer<PinchRecognizerOptions, PinchEvent> {
	events$: Observable<PinchEvent>;

	update(options: RecognizerConfig<PinchRecognizerOptions>): void;
}
