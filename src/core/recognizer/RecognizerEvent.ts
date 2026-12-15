/**
 * An event of a recognizer. `Source` is the type of the browser event that
 * caused it: a `PointerEvent`, or for a pinch also a `WheelEvent`.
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
	/**
	 * Time since the start event, in ms
	 */
	delay: number;
	deltaX: number;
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
	 * px/ms: `deltaX` divided by `delay`. It can be negative.
	 */
	overallVelocityX: number;
	/** The same as `overallVelocityX`, on the y axis. */
	overallVelocityY: number;
	startTime: number;
	/**
	 * The angle that the fingers turned around their center since the
	 * previous event, in degrees. A finger near the center counts little.
	 *
	 * @important
	 * - It is 0 when the number of fingers changed.
	 */
	deltaPointersAngle: number;
	/**
	 * Average distance between all pointers
	 */
	pointersAverageDistance: number;
}
