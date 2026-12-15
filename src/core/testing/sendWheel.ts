import type { Point } from "./sendPointer.ts";

/** The fields of a `WheelEvent` that `sendWheel` takes beside its point. */
export type SendWheelInit = Omit<WheelEventInit, "clientX" | "clientY">;

/** The modifier keys of a `WheelEvent`. */
const modifierKeys = ["ctrlKey", "shiftKey", "altKey", "metaKey"] as const;

/**
 * Dispatches a `wheel` event with the cursor at `point` on `target`, as a
 * browser does, and returns it. `init` sets the other fields of the event,
 * as `deltaY`. The ones that it leaves out are those of a trackpad pinch:
 *
 * - `ctrlKey` is `true`.
 * - `deltaX`, `deltaY` and `deltaZ` are 0, in px: `deltaMode` is 0.
 * - The event bubbles, can be canceled, and leaves a shadow root.
 *
 * A negative `deltaY` spreads the fingers, and a positive one pinches them.
 * Pass `ctrlKey: false` for a scroll. In happy-dom, which sets neither the
 * modifier keys nor the coordinates of a `WheelEvent`, it sets them.
 */
export const sendWheel = (
	target: EventTarget,
	{ x, y }: Point,
	init: SendWheelInit = {},
) => {
	const fields: WheelEventInit = {
		ctrlKey: true,
		bubbles: true,
		cancelable: true,
		composed: true,
		...init,
		clientX: x,
		clientY: y,
	};
	const event = new WheelEvent("wheel", fields);
	const expected = {
		...Object.fromEntries(modifierKeys.map((key) => [key, !!fields[key]])),
		clientX: x,
		clientY: y,
		x,
		y,
	};

	// in a browser, they are equal already
	for (const [key, value] of Object.entries(expected)) {
		if (event[key as keyof WheelEvent] !== value) {
			Object.defineProperty(event, key, { value });
		}
	}

	target.dispatchEvent(event);

	return event;
};
