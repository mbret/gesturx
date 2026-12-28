/**
 * An event of a recognizer. `Source` is the type of the browser event that
 * caused it: a `PointerEvent`, or for a pinch also a `WheelEvent`.
 *
 * A field whose name starts with `delta` counts from the start event, and a
 * field whose name starts with `step` counts from the previous event.
 */
export interface RecognizerEvent<Source extends UIEvent = PointerEvent> {
	/**
	 * The center of the fingers, in client coordinates, in px. For a trackpad
	 * pinch, the cursor.
	 */
	center: { x: number; y: number };
	/**
	 * The browser event that caused it. For a tap, the last press. For a
	 * trackpad pinch, the `WheelEvent`.
	 */
	event: Source;
	/**
	 * The latest `PointerEvent` of each finger that is still pressed. An end
	 * event leaves out the finger that released, so a one-finger `panEnd` has
	 * none. A swipe leaves it out too. A tap has the press of each finger of
	 * its last tap. A trackpad pinch has none.
	 */
	pointers: PointerEvent[];
	/** The time since the start event, in ms. */
	deltaTime: number;
	/**
	 * The distance that the center moved on the x axis since the start event,
	 * in px. It is 0 at the start event, which comes after the threshold. A
	 * finger that presses or releases doesn't change it.
	 */
	deltaX: number;
	/** The same as `deltaX`, on the y axis. */
	deltaY: number;
	/**
	 * The recent speed of the center on the x axis, in px/ms. It is the change
	 * of `deltaX` since the oldest event of the last 100 ms, divided by the
	 * time since that event. It can be negative. If no event comes for more
	 * than 40 ms, the fingers stopped. The speed then counts only the events
	 * after that pause, and it is 0 at the first event after it. At an end
	 * event, it gives the speed at the release of the fingers, for momentum.
	 * It is 0 at an event that a `pointercancel` or a missed release causes,
	 * and at an end event that `failWith` causes.
	 */
	velocityX: number;
	/** The same as `velocityX`, on the y axis. */
	velocityY: number;
	/**
	 * The average speed of the center on the x axis since the start event, in
	 * px/ms: `deltaX` divided by `deltaTime`. It can be negative.
	 */
	overallVelocityX: number;
	/** The same as `overallVelocityX`, on the y axis. */
	overallVelocityY: number;
	/** The time of the start event, from `Date.now()`, in ms. */
	startTime: number;
	/**
	 * The angle that the fingers turned around their center since the start
	 * event, in degrees. A positive angle is clockwise. It is 0 at the start
	 * event, and a finger that presses or releases doesn't change it.
	 *
	 * A finger counts more the farther it is from the center, now and at the
	 * last event that changed the fingers. While the same fingers stay, the
	 * angle depends only on where they are and on the whole turns that they
	 * made. The order in which they move doesn't change it. If they turn back,
	 * the angle goes back too.
	 */
	rotation: number;
	/**
	 * The average distance between two fingers, over all pairs, in px. It is 0
	 * with one finger, and for a trackpad pinch.
	 */
	distance: number;
}
