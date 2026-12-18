import {
	filter,
	mergeMap,
	type Observable,
	takeUntil,
	takeWhile,
	timer,
} from "rxjs";
import { matchPointer, type PointerRecord } from "../utils/events.ts";
import { calculateAxisDistance } from "../utils/geometry.ts";

export const takeWhenPressedTooLong =
	({
		timeout,
		pointerOff$,
	}: {
		timeout: number;
		/** The releases of the pointers. */
		pointerOff$: Observable<PointerEvent>;
	}) =>
	(stream: Observable<PointerEvent>) =>
		stream.pipe(
			mergeMap((pointerDown) =>
				timer(timeout).pipe(
					takeUntil(pointerOff$.pipe(matchPointer(pointerDown))),
				),
			),
		);

export const takeWhenOutsideThreshold =
	({
		initialPointerEvent,
		pointerRecord$,
		tolerance,
	}: {
		initialPointerEvent: PointerEvent;
		tolerance: number;
		pointerRecord$: Observable<PointerRecord>;
	}) =>
	(stream: Observable<PointerEvent>) =>
		stream.pipe(
			mergeMap((pointerDown) =>
				pointerRecord$.pipe(
					filter(({ event }) => event.pointerId === pointerDown.pointerId),
					takeWhile(({ kind }) => kind !== "release", true),
					filter(
						({ event }) =>
							calculateAxisDistance(initialPointerEvent, event) > tolerance,
					),
				),
			),
		);
