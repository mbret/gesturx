import { followPresses } from "../utils/events.ts";

/**
 * Each press in `container` that `startsGesture` accepts, then the events of
 * its pointer until the release of its button, also outside the container,
 * each with its kind.
 */
export const getPointerRecords = ({
	container,
	afterEventReceived,
	startsGesture,
}: {
	container: HTMLElement;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
	/** Whether a press, as `afterEventReceived` changed it, starts a gesture. */
	startsGesture: (press: PointerEvent) => boolean;
}) =>
	followPresses({
		target: container,
		afterEventReceived,
		startsGesture,
	});
