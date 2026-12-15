import { followPresses } from "../utils/events.ts";

/**
 * Each press of the primary button in `container`, then the events of its
 * pointer until its release, also outside the container.
 */
export const getPointerEvents = ({
	container,
	afterEventReceived,
}: {
	container: HTMLElement;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
}) =>
	followPresses({
		target: container,
		// the document of the press, as the container can move to another one
		document: container.ownerDocument,
		afterEventReceived,
	});
