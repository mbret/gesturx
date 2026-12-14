import { filter, type Observable } from "rxjs";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export const isRecognizedAsSwipe =
	(escapeVelocity: number) => (stream: Observable<RecognizerEvent>) =>
		stream.pipe(
			filter((event) => {
				return (
					Math.abs(event.velocityX) >= escapeVelocity ||
					Math.abs(event.velocityY) >= escapeVelocity
				);
			}),
		);
