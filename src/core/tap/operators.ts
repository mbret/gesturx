import {
	filter,
	mergeMap,
	type Observable,
	takeUntil,
	takeWhile,
	timer,
} from "rxjs";
import { filterPointerOff } from "../recognizer/operators.ts";
import { matchPointer, type PointerRecord } from "../utils/events.ts";
import { calculateAxisDistance } from "../utils/geometry.ts";

export const takeWhenPressedTooLong =
	({
		timeout,
		pointerRecord$,
	}: {
		timeout: number;
		pointerRecord$: Observable<PointerRecord>;
	}) =>
	(stream: Observable<PointerEvent>) =>
		stream.pipe(
			mergeMap((pointerDown) =>
				timer(timeout).pipe(
					takeUntil(
						pointerRecord$.pipe(filterPointerOff, matchPointer(pointerDown)),
					),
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
