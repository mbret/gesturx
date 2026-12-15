import {
	defer,
	EMPTY,
	filter,
	finalize,
	fromEvent,
	map,
	merge,
	mergeMap,
	type Observable,
	of,
	scan,
	takeWhile,
} from "rxjs";

export function matchPointer(pointer: PointerEvent) {
	return (stream: Observable<PointerEvent>) =>
		stream.pipe(
			filter((newPointer) => newPointer.pointerId === pointer.pointerId),
		);
}

/**
 * Whether the browser's `event` releases its pointer. A mouse or pen move
 * without the primary button releases it too. The browser sends that move for
 * the release while another button stays pressed. It is also the first move
 * after a `pointerup` that the page didn't receive.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 */
const releasesPointer = (event: PointerEvent) =>
	event.type === "pointerup" ||
	event.type === "pointercancel" ||
	event.type === "contextmenu" ||
	(event.type === "pointermove" &&
		(event.pointerType === "mouse" || event.pointerType === "pen") &&
		(event.buttons & 1) === 0);

/**
 * The releases that `followPointer` found, as `afterEventReceived` changed
 * them. A changed event can lose the fields that tell a release.
 */
const releases = new WeakSet<PointerEvent>();

/** Whether `event`, from `followPointer`, releases its pointer. */
export const isPointerOffEvent = (event: PointerEvent) => releases.has(event);

/**
 * Whether the browser's `event` is the first move after a `pointerup` that the
 * page didn't receive. The move that releases the primary button while another
 * button stays pressed changes that button, so its `button` is 0.
 */
const followsMissedRelease = (event: PointerEvent) =>
	event.type === "pointermove" && event.button !== 0 && releasesPointer(event);

/** The moves after a missed release that `followPointer` found, as `releases`. */
const missedReleases = new WeakSet<PointerEvent>();

/**
 * Whether `event`, from `followPointer`, is the first move after a `pointerup`
 * that the page didn't receive.
 */
export const isMissedReleaseEvent = (event: PointerEvent) =>
	missedReleases.has(event);

/**
 * Whether the browser's `event` is a mouse or pen move that presses the
 * primary button while another button stays pressed. The browser sends that
 * move, not a `pointerdown`, for the press.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 */
const isChordedPress = (event: PointerEvent) =>
	event.type === "pointermove" &&
	(event.pointerType === "mouse" || event.pointerType === "pen") &&
	event.button === 0 &&
	(event.buttons & 1) === 1;

/**
 * A press of the primary button: a left click, a finger or a pen's tip. A
 * right click is for the context menu, a middle click for the browser, and a
 * pen's barrel button or eraser for the app.
 *
 * @see https://w3c.github.io/pointerevents/#the-button-property
 */
const isPrimaryButtonPress = (event: PointerEvent) => event.button === 0;

/**
 * The presses that `followPresses` found, as `afterEventReceived` changed them.
 * A changed event can lose the fields that tell a press.
 */
const presses = new WeakSet<PointerEvent>();

/** Whether `event`, from `followPresses`, presses its pointer. */
export const isPointerDownEvent = (event: PointerEvent) => presses.has(event);

/**
 * The events of the pointer `pointerId` on `document`, as `afterEventReceived`
 * changes them, until its release.
 */
const followPointer = ({
	document,
	pointerId,
	afterEventReceived,
}: {
	document: Document;
	pointerId: number;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
}) =>
	merge(
		// in the capture phase, so that an element that stops their propagation can't hide them
		...["pointerdown", "pointermove", "pointerup", "pointercancel"].map(
			(type) => fromEvent<PointerEvent>(document, type, { capture: true }),
		),
		// in the bubble phase, so that an element that stops its propagation keeps the gesture
		fromEvent<PointerEvent>(document, "contextmenu"),
	).pipe(
		filter(
			(event) =>
				event.pointerId === pointerId &&
				// a prevented contextmenu opens no menu, so the pointer keeps its events
				!(event.type === "contextmenu" && event.defaultPrevented),
		),
		// a new press of the pointer cancels the press whose release the page missed
		map((event) =>
			event.type === "pointerdown"
				? new PointerEvent("pointercancel", event)
				: event,
		),
		takeWhile((event) => !releasesPointer(event), true),
		map((event) => {
			const received = afterEventReceived(event);

			if (releasesPointer(event)) {
				releases.add(received);
			}

			if (followsMissedRelease(event)) {
				missedReleases.add(received);
			}

			return received;
		}),
	);

/**
 * Each press of the primary button on `target`, as `afterEventReceived` changes
 * it, then the events of its pointer on `document` until its release. A press
 * is a `pointerdown`, or a move while another button stays pressed.
 */
export const followPresses = ({
	target,
	document,
	afterEventReceived,
}: {
	target: EventTarget;
	document: Document;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
}): Observable<PointerEvent> =>
	defer(() => {
		/** The pointers whose events a press follows. */
		const followed = new Set<number>();

		return merge(
			fromEvent<PointerEvent>(target, "pointerdown"),
			fromEvent<PointerEvent>(target, "pointermove").pipe(
				// WebKit repeats the `button` of such a press on the next move, so it presses only a pointer that no press follows
				filter(
					(event) => isChordedPress(event) && !followed.has(event.pointerId),
				),
			),
		).pipe(
			mergeMap((event) => {
				const { pointerId } = event;
				const press = afterEventReceived(event);

				if (!isPrimaryButtonPress(press)) {
					return EMPTY;
				}

				presses.add(press);
				followed.add(pointerId);

				return merge(
					of(press),
					followPointer({ document, pointerId, afterEventReceived }),
				).pipe(
					// a new `pointerdown` of the pointer ends its previous press first, in the capture phase
					finalize(() => followed.delete(pointerId)),
				);
			}),
		);
	});

type TrackedPointers = {
	event?: PointerEvent;
	pointers: Record<number, PointerEvent>;
};

/**
 * The pressed pointers after each event of `pointerEvent$`, which has each
 * press, then the events of its pointer until its release. It skips the
 * events of a pointer pressed before it subscribed.
 */
export const trackPointers = (pointerEvent$: Observable<PointerEvent>) =>
	pointerEvent$.pipe(
		scan<PointerEvent, TrackedPointers>(
			({ pointers }, event) => {
				if (!isPointerDownEvent(event) && !(event.pointerId in pointers)) {
					return { pointers };
				}

				const { [event.pointerId]: _previous, ...others } = pointers;

				return {
					event,
					pointers: isPointerOffEvent(event)
						? others
						: { ...others, [event.pointerId]: event },
				};
			},
			{ pointers: {} },
		),
		filter(
			(tracked): tracked is Required<TrackedPointers> =>
				tracked.event !== undefined,
		),
		map(({ event, pointers }) => ({
			event,
			pointers: Object.values(pointers),
		})),
	);
