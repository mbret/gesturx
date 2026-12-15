import { map, type Observable, scan } from "rxjs";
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
	/**
	 * Whether `event` is the first move after a `pointerup` that the page
	 * didn't receive.
	 */
	missedRelease?: boolean;
	/** The pressed fingers. None for a wheel. */
	latestActivePointers: PointerEvent[];
}

/** Where the center was, as `deltaX` and `deltaY` of an event, and when. */
type Sample = Pick<RecognizerEvent, "delay" | "deltaX" | "deltaY">;

/**
 * What `pointersAngle` counts from: the fingers after the latest event that
 * changed them, by `pointerId`, and the `pointersAngle` of that event.
 */
interface AngleReference {
	pointers: Map<number, PointerEvent>;
	angle: number;
}

/** The angle that the fingers turned, and what it counts from. */
interface AngleState {
	pointersAngle: number;
	angleReference: AngleReference;
}

interface RecognizerEventState extends AngleState {
	startTime: number;
	delay: number;
	center: { x: number; y: number };
	deltaX: number;
	deltaY: number;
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

/** `degrees` brought into [-180, 180] by whole turns. */
const toHalfTurn = (degrees: number) =>
	degrees - 360 * Math.round(degrees / 360);

/**
 * Where each finger of `pointers` was at `reference`, in the same order.
 * `undefined` if `pointers` are not the fingers of `reference`.
 */
const atReference = (
	{ pointers: reference }: AngleReference,
	pointers: PointerEvent[],
) => {
	const points: PointerEvent[] = [];

	for (const { pointerId } of pointers) {
		const point = reference.get(pointerId);

		if (!point) {
			return undefined;
		}

		points.push(point);
	}

	return points.length === reference.size ? points : undefined;
};

/**
 * The angle that the fingers `pointers` turned, from the state of the
 * previous event. It is the angle at the reference, plus the rotation that
 * best fits the move of each finger since the reference. So it depends only
 * on where the fingers are and on the whole turns that they made, and not on
 * the order in which they moved. A finger that touches or lifts doesn't
 * change it: the reference becomes the fingers of this event.
 */
const scanPointersAngle = (
	previous: AngleState | undefined,
	pointers: PointerEvent[],
): AngleState => {
	const before = previous && atReference(previous.angleReference, pointers);

	if (!previous || !before) {
		const angle = previous?.pointersAngle ?? 0;

		return {
			pointersAngle: angle,
			angleReference: {
				pointers: new Map(
					pointers.map((pointer) => [pointer.pointerId, pointer]),
				),
				angle,
			},
		};
	}

	const { pointersAngle, angleReference } = previous;
	const { degreesDelta } = calculateAngleDelta(before, pointers);
	// the fit is known up to whole turns: the fingers turned less than half a turn since the previous event
	const turned = pointersAngle - angleReference.angle;

	return {
		pointersAngle: pointersAngle + toHalfTurn(degreesDelta - turned),
		angleReference,
	};
};

/**
 * Whether the coordinates of the event of `input` can be far from the
 * fingers: the browser took the pointer over, or the page missed its release.
 * The deltas ignore such an event.
 */
const isOutOfSync = ({ event, missedRelease }: RecognizerEventInput) =>
	event.type === "pointercancel" || missedRelease === true;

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
				(hasAddedOrRemovedAFinger && hasAtLeastOneFinger) || isOutOfSync(curr)
					? calculateNewDelta(newCenter, newCenter, prevDeltaX, prevDeltaY)
					: calculateNewDelta(newCenter, prevCenter, prevDeltaX, prevDeltaY);

			// an event out of sync releases its pointer, so it changes the fingers
			const { pointersAngle, angleReference } = scanPointersAngle(
				acc,
				curr.latestActivePointers,
			);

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
				pointersAngle,
				angleReference,
				// the deltas ignore such an event, so the fingers have no known speed there
				samples: isOutOfSync(curr)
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
				pointersAngle,
				angleReference: _angleReference,
				samples,
				missedRelease,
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
				pointersAngle,
				pointersAverageDistance,
			} satisfies RecognizerEvent<T["event"]>;
		}),
	);
};
