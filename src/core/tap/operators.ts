import {
	filter,
	mergeMap,
	type Observable,
	takeUntil,
	takeWhile,
	timer,
} from "rxjs";
import { filterPointerOff } from "../recognizer/operators.ts";
import { isPointerOffEvent, matchPointer } from "../utils/events.ts";
import { calculateAxisDistance } from "../utils/geometry.ts";

export const takeWhenPressedTooLong =
	({
		timeout,
		pointerEvent$,
	}: {
		timeout: number;
		pointerEvent$: Observable<PointerEvent>;
	}) =>
	(stream: Observable<PointerEvent>) =>
		stream.pipe(
			mergeMap((pointerDown) =>
				timer(timeout).pipe(
					takeUntil(
						pointerEvent$.pipe(filterPointerOff, matchPointer(pointerDown)),
					),
				),
			),
		);

export const takeWhenOutsideThreshold =
	({
		initialPointerEvent,
		pointerEvent$,
		tolerance,
	}: {
		initialPointerEvent: PointerEvent;
		tolerance: number;
		pointerEvent$: Observable<PointerEvent>;
	}) =>
	(stream: Observable<PointerEvent>) =>
		stream.pipe(
			mergeMap((pointerDown) =>
				pointerEvent$.pipe(
					matchPointer(pointerDown),
					takeWhile((event) => !isPointerOffEvent(event), true),
					filter(
						(event) =>
							calculateAxisDistance(initialPointerEvent, event) >= tolerance,
					),
				),
			),
		);
