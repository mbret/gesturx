import { calculateVelocity } from "../utils/utils.ts";
import type { RecognizerEvent } from "./RecognizerEvent.ts";

/**
 * The end event of a gesture that a `failWith` source stops: its latest
 * event, at the current time. Nothing moved or lifted since that event, so
 * the deltas, `center` and `pointers` stay, the fingers didn't turn, and it
 * gives no speed.
 */
export const failWithEnd = <Event extends RecognizerEvent<UIEvent>>(
	latest: Event,
): Event => {
	const delay = Date.now() - latest.startTime;
	const { velocityX: overallVelocityX, velocityY: overallVelocityY } =
		calculateVelocity(delay, latest.deltaX, latest.deltaY);

	return {
		...latest,
		delay,
		velocityX: 0,
		velocityY: 0,
		overallVelocityX,
		overallVelocityY,
		deltaPointersAngle: 0,
	};
};
