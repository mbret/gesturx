import { map, type Observable, scan } from "rxjs";
import { isMissedReleaseEvent } from "../utils/events.ts";
import {
	calculateAngleDelta,
	calculateAverageDistance,
	calculateCentroid,
} from "../utils/geometry.ts";
import { calculateVelocity } from "../utils/utils.ts";
import type { RecognizerEvent } from "./RecognizerEvent.ts";

export interface RecognizerEventInput<
	Source extends PointerEvent | WheelEvent = PointerEvent | WheelEvent,
> {
	event: Source;
	/** The pressed fingers. None for a wheel. */
	latestActivePointers: PointerEvent[];
}

/** Where the center was, as `deltaX` and `deltaY` of an event, and when. */
type Sample = Pick<RecognizerEvent, "delay" | "deltaX" | "deltaY">;

interface RecognizerEventState {
	startTime: number;
	delay: number;
	center: { x: number; y: number };
	deltaX: number;
	deltaY: number;
	deltaPointersAngle: number;
	/** The samples that give the speed at this event, this one last. */
	samples: Sample[];
}

/** The time before an event, in ms, whose moves give its speed. */
const VELOCITY_WINDOW = 100;

/** Fingers that don't move for this long, in ms, have stopped. */
const STOPPED_AFTER = 40;

/**
 * The samples that give the speed at `current`: the ones of its last
 * `VELOCITY_WINDOW` ms, after the last time the fingers stopped for more than
 * `STOPPED_AFTER` ms. `previous` are the samples of the event before.
 */
const recentSamples = (previous: Sample[], current: Sample) => {
	const last = previous[previous.length - 1];

	if (!last || current.delay - last.delay > STOPPED_AFTER) {
		return [current];
	}

	return [
		...previous.filter(({ delay }) => current.delay - delay <= VELOCITY_WINDOW),
		current,
	];
};

const calculateNewDelta = (
	newCenter: { x: number; y: number },
	prevCenter: { x: number; y: number },
	prevDeltaX: number,
	prevDeltaY: number,
) => {
	const deltaX = newCenter.x - prevCenter.x + prevDeltaX;
	const deltaY = newCenter.y - prevCenter.y + prevDeltaY;

	return {
		deltaX,
		deltaY,
	};
};

/**
 * Whether the coordinates of `event` can be far from the fingers: the browser
 * took the pointer over, or the page missed its release. The deltas ignore
 * such an event.
 */
const isOutOfSync = (event: PointerEvent | WheelEvent) =>
	event.type === "pointercancel" || isMissedReleaseEvent(event);

/**
 * The recognizer events of a gesture, from its pointer events, or its wheel
 * events. Each event keeps the other fields of its input, as its `type`.
 * Without fingers, the center is where the event is, as the cursor of a wheel.
 */
export const scanToRecognizerEvent = <T extends RecognizerEventInput>(
	stream: Observable<T>,
) => {
	const getCenterFromData = (data: T) =>
		calculateCentroid(
			!data.latestActivePointers.length
				? [data.event]
				: data.latestActivePointers,
		);

	return stream.pipe(
		scan<T, T & RecognizerEventState, undefined>((acc, curr) => {
			const newCenter = getCenterFromData(curr);
			const prevCenter = acc?.center ?? newCenter;
			const prevDeltaX = acc?.deltaX ?? 0;
			const prevDeltaY = acc?.deltaY ?? 0;
			const prevActivePointersNumber = acc?.latestActivePointers?.length ?? 1;
			const currActivePointersNumber = curr.latestActivePointers?.length ?? 1;

			const hasAddedOrRemovedAFinger =
				prevActivePointersNumber !== currActivePointersNumber;

			const hasAtLeastOneFinger = currActivePointersNumber > 0;

			const { deltaX, deltaY } =
				(hasAddedOrRemovedAFinger && hasAtLeastOneFinger) ||
				isOutOfSync(curr.event)
					? calculateNewDelta(newCenter, newCenter, prevDeltaX, prevDeltaY)
					: calculateNewDelta(newCenter, prevCenter, prevDeltaX, prevDeltaY);

			const { degreesDelta: deltaPointersAngle } =
				prevActivePointersNumber === currActivePointersNumber &&
				prevActivePointersNumber >= 2 &&
				currActivePointersNumber >= 2 &&
				!isOutOfSync(curr.event)
					? calculateAngleDelta(
							acc?.latestActivePointers ?? [],
							curr.latestActivePointers ?? [],
						)
					: { degreesDelta: 0 };

			const now = Date.now();
			const startTime = acc?.startTime ?? now;
			const delay = now - startTime;
			const sample = { delay, deltaX, deltaY };

			return {
				...curr,
				startTime,
				delay,
				center: newCenter,
				deltaX,
				deltaY,
				deltaPointersAngle,
				// the deltas ignore such an event, so the fingers have no known speed there
				samples: isOutOfSync(curr.event)
					? [sample]
					: recentSamples(acc?.samples ?? [], sample),
			};
		}, undefined),
		map((data) => {
			const {
				deltaX,
				deltaY,
				latestActivePointers,
				startTime,
				delay,
				center,
				deltaPointersAngle,
				samples,
				// keeps the type of `event`, which a destructuring widens to the constraint
				...input
			} = data;
			const events = latestActivePointers ?? [];

			const [oldest = { delay, deltaX, deltaY }] = samples;
			const { velocityX, velocityY } = calculateVelocity(
				delay - oldest.delay,
				deltaX - oldest.deltaX,
				deltaY - oldest.deltaY,
			);
			const { velocityX: overallVelocityX, velocityY: overallVelocityY } =
				calculateVelocity(delay, deltaX, deltaY);
			const pointersAverageDistance =
				calculateAverageDistance(latestActivePointers);

			return {
				...input,
				deltaX,
				deltaY,
				velocityX,
				velocityY,
				overallVelocityX,
				overallVelocityY,
				delay,
				center,
				pointers: events,
				startTime,
				deltaPointersAngle,
				pointersAverageDistance,
			} satisfies RecognizerEvent<T["event"]>;
		}),
	);
};
