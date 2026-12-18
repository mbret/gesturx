import { calculateVelocity } from "../utils/utils.ts";
import type { RecognizerEvent } from "./RecognizerEvent.ts";

/**
 * The end event of a gesture that a `failWith` source stops: its latest
 * event, at the current time. Nothing moved or released since that event, so
 * the deltas, `rotation`, `distance`, `center` and `pointers` stay, and it gives no
 * speed.
 */
export const failWithEnd = <Event extends RecognizerEvent<UIEvent>>(
	latest: Event,
): Event => {
	const deltaTime = Date.now() - latest.startTime;
	const { velocityX: overallVelocityX, velocityY: overallVelocityY } =
		calculateVelocity(deltaTime, latest.deltaX, latest.deltaY);

	return {
		...latest,
		deltaTime,
		velocityX: 0,
		velocityY: 0,
		overallVelocityX,
		overallVelocityY,
	};
};
