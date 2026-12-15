import { type Observable, scan } from "rxjs";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";
import type { WheelGestureInput } from "./followWheel.ts";
import type { PinchEvent } from "./PinchRecognizerInterface.ts";
import { pinchTypes } from "./scanPanEventToPinchEvent.ts";

/**
 * The px of a line and of a page of `deltaMode`, as normalize-wheel counts
 * them. A mouse wheel in Firefox scrolls in lines.
 */
const PIXELS_PER_LINE = 40;
const PIXELS_PER_PAGE = 800;

const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;

/** The `deltaY` of a wheel event, in px. */
const deltaYInPixels = ({ deltaY, deltaMode }: WheelEvent) => {
	if (deltaMode === DOM_DELTA_LINE) {
		return deltaY * PIXELS_PER_LINE;
	}

	if (deltaMode === DOM_DELTA_PAGE) {
		return deltaY * PIXELS_PER_PAGE;
	}

	return deltaY;
};

/**
 * The scale of a wheel event. Chromium sends a trackpad pinch that scales by
 * `s` as a `deltaY` of `-100 * ln(s)` px, and Firefox sends about the same.
 *
 * @see https://chromium.googlesource.com/chromium/src/+/main/components/input/touchpad_pinch_event_queue.cc
 */
const scaleOf = (event: WheelEvent) => Math.exp(-deltaYInPixels(event) / 100);

export type WheelGestureEvent = RecognizerEvent<WheelEvent> &
	Pick<WheelGestureInput, "type">;

/**
 * The pinch events of a gesture of the wheel, from its start to its end. The
 * scale changes at each move, and a wheel has no fingers to measure a
 * distance.
 */
export const scanWheelEventToPinchEvent = (
	stream: Observable<WheelGestureEvent>,
) =>
	stream.pipe(
		scan<WheelGestureEvent, PinchEvent, undefined>((acc, curr) => {
			const deltaDistanceScale = curr.type === "move" ? scaleOf(curr.event) : 1;

			return {
				...curr,
				type: pinchTypes[curr.type],
				scale: (acc?.scale ?? 1) * deltaDistanceScale,
				distance: 0,
				deltaDistance: 0,
				deltaDistanceScale,
			};
		}, undefined),
	);
