import type { PointerType } from "../utils/events.ts";

export type { PointerType };

/** A point in client coordinates, in px. */
export type Point = {
	/** The distance from the left of the viewport, in px. */
	x: number;
	/** The distance from the top of the viewport, in px. */
	y: number;
};

/** The events that `sendPointer` dispatches. */
export type PointerEventType =
	| "pointerdown"
	| "pointermove"
	| "pointerup"
	| "pointercancel"
	| "pointerleave"
	| "contextmenu";

/** The fields of a `PointerEvent` that `sendPointer` takes beside its point. */
export type SendPointerInit = Omit<
	PointerEventInit,
	"clientX" | "clientY" | "pointerType"
> & {
	/**
	 * The type of the pointer.
	 *
	 * @default "touch"
	 */
	pointerType?: PointerType;
};

/**
 * The button that each event presses or releases, as a browser sets
 * `button`: 0 is the primary button, and -1 is none.
 *
 * @see https://w3c.github.io/pointerevents/#the-button-property
 */
const changedButton: Record<PointerEventType, number> = {
	pointerdown: 0,
	pointerup: 0,
	// the right button opens the context menu
	contextmenu: 2,
	pointermove: -1,
	pointercancel: -1,
	pointerleave: -1,
};

/**
 * Dispatches the pointer event `type` at `point` on `target`, as a browser
 * does, and returns it. `init` sets the other fields of the event. The ones
 * that it leaves out are those of a finger:
 *
 * - `pointerType` is `"touch"`, and `pointerId` is 1. `isPrimary` is `true`
 *   for the `pointerId` 1 only.
 * - `button` is 0 for `pointerdown` and `pointerup`, 2 for `contextmenu`, and
 *   -1 for the others, which press no button.
 * - `buttons` is 1, the primary button, except 0 for `pointerup` and
 *   `pointercancel`. `pressure` is 0.5 while a button is pressed, else 0.
 * - The event bubbles, and leaves a shadow root, except `pointerleave`.
 *
 * Send the `pointerdown` on the element that the pointer presses. A
 * recognizer reads the other events of that pointer on the document, so send
 * them on any element of the page. In happy-dom, which doesn't derive `x` and
 * `y` from `clientX` and `clientY`, it sets them.
 */
export const sendPointer = (
	target: EventTarget,
	type: PointerEventType,
	{ x, y }: Point,
	init: SendPointerInit = {},
) => {
	const buttons =
		init.buttons ?? (type === "pointerup" || type === "pointercancel" ? 0 : 1);
	const pointerId = init.pointerId ?? 1;
	const event = new PointerEvent(type, {
		pointerId,
		pointerType: "touch",
		isPrimary: pointerId === 1,
		button: changedButton[type],
		buttons,
		pressure: buttons ? 0.5 : 0,
		bubbles: type !== "pointerleave",
		cancelable: type !== "pointercancel" && type !== "pointerleave",
		composed: type !== "pointerleave",
		...init,
		clientX: x,
		clientY: y,
	});

	// in a browser, they are equal already
	if (event.x !== x || event.y !== y) {
		Object.defineProperties(event, { x: { value: x }, y: { value: y } });
	}

	target.dispatchEvent(event);

	return event;
};
