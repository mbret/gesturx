import { map, type Observable, scan } from "rxjs";
import type { RecognizerPanEvent } from "../recognizer/Recognizer.ts";
import type { PinchEvent } from "./PinchRecognizerInterface.ts";

/** The type of the pinch event for each event of a gesture. */
export const pinchTypes = {
	start: "pinchStart",
	move: "pinchMove",
	end: "pinchEnd",
} as const satisfies Record<string, PinchEvent["type"]>;

/**
 * What the scale and distance are measured from: an average distance between
 * the fingers, and the scale and distance reached there.
 */
type Reference = Pick<
	PinchEvent,
	"pointersAverageDistance" | "scale" | "distance"
>;

/** The pinch events of a gesture of the fingers, from its start to its end. */
export const scanPanEventToPinchEvent = (
	stream: Observable<RecognizerPanEvent>,
) =>
	stream.pipe(
		scan<
			RecognizerPanEvent,
			PinchEvent & {
				reference: Reference;
			},
			undefined
		>((acc, curr) => {
			const type = pinchTypes[curr.type];

			/**
			 * It ends where it got to: lifting a finger leaves too few to measure
			 * the distance.
			 */
			if (acc && curr.type === "end") {
				return {
					...curr,
					type,
					reference: acc.reference,
					scale: acc.scale,
					distance: acc.distance,
					deltaDistance: 0,
					deltaDistanceScale: 1,
				};
			}

			const previousPointersLength = acc?.pointers.length ?? 0;
			const hasChangedFingers = previousPointersLength !== curr.pointers.length;
			const previousPointersAverageDistance =
				acc?.pointersAverageDistance ?? curr.pointersAverageDistance;

			/**
			 * The reference is reset every time we change fingers, as the average
			 * distance between 3 fingers can't be compared with the one between 2:
			 * the scale and distance reached carry over. Otherwise it is the one
			 * of the previous event, from the pinch start.
			 * @important in case of 1 finger, distance will be 0
			 */
			const reference: Reference =
				!hasChangedFingers && acc
					? acc.reference
					: {
							pointersAverageDistance: hasChangedFingers
								? curr.pointersAverageDistance
								: previousPointersAverageDistance,
							scale: acc?.scale ?? 1,
							distance: acc?.distance ?? 0,
						};

			/**
			 * @important When finger is 1, distance is 0
			 */
			const scale =
				reference.pointersAverageDistance === 0
					? reference.scale
					: reference.scale *
						(curr.pointersAverageDistance / reference.pointersAverageDistance);

			const distance =
				reference.distance +
				(curr.pointersAverageDistance - reference.pointersAverageDistance);

			const deltaDistance = hasChangedFingers
				? 0
				: curr.pointersAverageDistance - previousPointersAverageDistance;

			/**
			 * @important When finger is 1, distance is 0
			 * Same when fingers change
			 */
			const deltaDistanceScale =
				hasChangedFingers || previousPointersAverageDistance === 0
					? 1
					: curr.pointersAverageDistance / previousPointersAverageDistance;

			return {
				...curr,
				type,
				reference,
				scale,
				distance,
				deltaDistance,
				deltaDistanceScale,
			};
		}, undefined),
		map(({ reference, ...rest }): PinchEvent => rest),
	);
