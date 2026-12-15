/**
 * An event of a recognizer. `Source` is the type of the browser event that
 * caused it: a `PointerEvent`, or for a pinch also a `WheelEvent`.
 *
 * A field whose name starts with `delta` counts from the start event, and a
 * field whose name starts with `step` counts from the previous event.
 */
export interface RecognizerEvent<Source extends UIEvent = PointerEvent> {
	center: { x: number; y: number };
	/** The browser event that caused it. */
	event: Source;
	/**
	 * Contain the last known pointer event for each active fingers.
	 * It should contain a unique list, with n being the number of active fingers.
	 */
	pointers: PointerEvent[];
	/** The time since the start event, in ms. */
	deltaTime: number;
	/**
	 * The distance that the center moved on the x axis since the start event,
	 * in px. A finger that touches or lifts doesn't change it.
	 */
	deltaX: number;
	/** The same as `deltaX`, on the y axis. */
	deltaY: number;
	/**
	 * The recent speed of the center on the x axis, in px/ms: the change of
	 * `deltaX` since the oldest event of the last 100 ms, divided by the time
	 * since that event. It can be negative. If no event comes for more than
	 * 40 ms, the fingers stopped: the speed counts only the events after that
	 * pause, and it is 0 at the first event after it. At an end event, it
	 * gives the speed when the fingers lift, for momentum. It is 0 at an event
	 * that a `pointercancel` or a missed release causes, and at an end event
	 * that `failWith` causes.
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
	startTime: number;
	/**
	 * The angle that the fingers turned around their center since the start
	 * event, in degrees. A positive angle is clockwise. It is 0 at the start
	 * event, and a finger that touches or lifts doesn't change it.
	 *
	 * A finger counts more the farther it is from the center, now and at the
	 * last event that changed the fingers. While the same fingers stay, the
	 * angle depends only on where they are and on the whole turns that they
	 * made, not on the order in which they move. If they turn back, the angle
	 * goes back too.
	 */
	rotation: number;
	/**
	 * The average distance between two fingers, over all pairs, in px. It is 0
	 * with one finger, and for a pinch from a wheel.
	 */
	distance: number;
}
