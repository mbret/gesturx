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
	 * Scale since the pinch started: the product of `stepScale`. From
	 * fingers, the average distance between them divided by the one at the
	 * start. A finger touching or lifting doesn't change it.
	 */
	scale: number;
	/**
	 * The change of `distance` since the pinch started, in px: the sum of
	 * `stepDistance`. A finger touching or lifting doesn't change it. It is 0
	 * for a pinch from a wheel.
	 */
	deltaDistance: number;
	/**
	 * The change of `distance` since the previous event, in px. It is 0 when
	 * a finger touches or lifts, and for a pinch from a wheel.
	 */
	stepDistance: number;
	/**
	 * The change of `scale` since the previous event: `scale` is their
	 * product. At a `pinchMove` from a wheel, it is `Math.exp(-deltaY / 100)`
	 * of its `WheelEvent`, with `deltaY` in px. It is 1 at `pinchStart` and
	 * `pinchEnd`, and when a finger touches or lifts.
	 */
	stepScale: number;
}

export interface PinchRecognizerOptions {
	/**
	 * The distance that a finger moves before the pinch starts, in px. At 0,
	 * the pinch starts when the second finger touches. A pinch from a wheel
	 * starts at its first event.
	 *
	 * @default 0
	 */
	threshold?: number;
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
