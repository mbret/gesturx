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
 * What the scale and the distance are measured from: a distance between the
 * fingers, and the `scale` and `deltaDistance` reached there.
 */
type Reference = Pick<PinchEvent, "distance" | "scale" | "deltaDistance">;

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
					deltaDistance: acc.deltaDistance,
					stepDistance: 0,
					stepScale: 1,
				};
			}

			const previousPointersLength = acc?.pointers.length ?? 0;
			const hasChangedFingers = previousPointersLength !== curr.pointers.length;
			const previousDistance = acc?.distance ?? curr.distance;

			/**
			 * The reference is reset every time we change fingers, as the average
			 * distance between 3 fingers can't be compared with the one between 2:
			 * the `scale` and `deltaDistance` reached carry over. Otherwise it is the one
			 * of the previous event, from the pinch start.
			 * @important in case of 1 finger, distance will be 0
			 */
			const reference: Reference =
				!hasChangedFingers && acc
					? acc.reference
					: {
							distance: hasChangedFingers ? curr.distance : previousDistance,
							scale: acc?.scale ?? 1,
							deltaDistance: acc?.deltaDistance ?? 0,
						};

			/**
			 * @important When finger is 1, distance is 0
			 */
			const scale =
				reference.distance === 0
					? reference.scale
					: reference.scale * (curr.distance / reference.distance);

			const deltaDistance =
				reference.deltaDistance + (curr.distance - reference.distance);

			const stepDistance = hasChangedFingers
				? 0
				: curr.distance - previousDistance;

			/**
			 * @important When finger is 1, distance is 0
			 * Same when fingers change
			 */
			const stepScale =
				hasChangedFingers || previousDistance === 0
					? 1
					: curr.distance / previousDistance;

			return {
				...curr,
				type,
				reference,
				scale,
				deltaDistance,
				stepDistance,
				stepScale,
			};
		}, undefined),
		map(({ reference, ...rest }): PinchEvent => rest),
	);
