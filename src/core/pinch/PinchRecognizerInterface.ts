import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/**
 * An event of `PinchRecognizer`. A trackpad pinch comes from `wheel` events:
 * its `event` is a `WheelEvent`, it has no `pointers`, and its `center` is the
 * cursor.
 */
export interface PinchEvent extends RecognizerEvent<PointerEvent | WheelEvent> {
	/**
	 * `pinchStart` when the pinch starts, `pinchMove` at each move, and
	 * `pinchEnd` when it ends.
	 */
	type: "pinchStart" | "pinchMove" | "pinchEnd";
	/**
	 * The scale since the start: the product of `stepScale`. For a pinch with
	 * fingers, the `distance` between them, divided by the one at the start. A
	 * finger that presses or releases doesn't change it.
	 */
	scale: number;
	/**
	 * The change of `distance` since the start, in px: the sum of
	 * `stepDistance`. A finger that presses or releases doesn't change it. It
	 * is 0 for a trackpad pinch.
	 */
	deltaDistance: number;
	/**
	 * The change of `distance` since the previous event, in px. It is 0 when
	 * a finger presses or releases, and for a trackpad pinch.
	 */
	stepDistance: number;
	/**
	 * The change of `scale` since the previous event: `scale` is their
	 * product. At a `pinchMove` of a trackpad pinch, it is
	 * `Math.exp(-deltaY / 100)` of its `WheelEvent`, with `deltaY` in px. It is
	 * 1 at `pinchStart` and `pinchEnd`, and when a finger presses or releases.
	 */
	stepScale: number;
}

/** The options of `PinchRecognizer`. */
export interface PinchRecognizerOptions {
	/**
	 * The fingers that the pinch needs, 2 or more. A lower value counts as 2.
	 * The pinch ends when fewer fingers stay pressed. A trackpad pinch ignores
	 * it.
	 *
	 * @default 2
	 */
	fingers?: number;
	/**
	 * The distance that a finger moves before the pinch starts, in px. At 0,
	 * the pinch starts when the last of its `fingers` presses. A trackpad pinch
	 * starts at its first event.
	 *
	 * @default 0
	 */
	threshold?: number;
	/**
	 * Whether a `wheel` event with `ctrlKey` on the container pinches. A
	 * trackpad pinch sends such events, and so does a mouse wheel turned with
	 * the Ctrl key. The recognizer then prevents the default action of these
	 * events, so that the browser doesn't zoom the page. `false` ends a
	 * trackpad pinch in progress.
	 *
	 * @default true
	 */
	wheel?: boolean;
}
