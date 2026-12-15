import { filter, type Observable } from "rxjs";
import { type Direction, directionOf } from "../recognizer/direction.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export const isRecognizedAsSwipe =
	(escapeVelocity: number, direction: Direction) =>
	(stream: Observable<RecognizerEvent>) =>
		stream.pipe(
			filter(
				({ velocityX, velocityY }) =>
					Math.max(Math.abs(velocityX), Math.abs(velocityY)) >=
						escapeVelocity &&
					(direction === "all" ||
						directionOf(velocityX, velocityY) === direction),
			),
		);
