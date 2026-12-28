import {
	animationFrames,
	Observable,
	type OperatorFunction,
	type Subscription,
} from "rxjs";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";
import type { Point } from "../utils/geometry.ts";
import {
	clamp,
	type Interval,
	ordered,
	rubberband,
	unrubberband,
} from "./bounds.ts";
import { glide, glideAt } from "./inertia.ts";

export type { Interval };

/**
 * The events that `offset()` takes: those of a gesture that starts, moves and
 * ends, as a pan, a pinch or a rotation. It refuses the events of a gesture
 * without moves, as a hold, because the inertia emits moves.
 *
 * Use it to constrain the events of a function that calls `offset()`, as in
 * `<E extends GestureEvent<E>>`.
 */
export type GestureEvent<E extends { type: string }> = RecognizerEvent<
	PointerEvent | WheelEvent
> & {
	/** The name of the event. */
	type: Extract<E["type"], `${string}Move`> extends never
		? never
		: `${string}Start` | `${string}Move` | `${string}End`;
};

/**
 * The limits of the offset, each `[min, max]`. A `min` greater than `max`
 * swaps with it, so that `[0, box - content]` holds content that is smaller
 * or larger than its box.
 */
export interface OffsetBounds {
	/** The limits of `offsetX`, in px. */
	x?: Interval;
	/** The limits of `offsetY`, in px. */
	y?: Interval;
	/** The limits of `offsetScale`. */
	scale?: Interval;
	/** The limits of `offsetRotation`, in degrees. */
	rotation?: Interval;
}

/** The options of `offset()`. */
export interface OffsetOptions {
	/**
	 * Where the `transform-origin` of the content is on the screen without the
	 * transform, in client coordinates, or a function that returns it. The
	 * function runs at each start event, so that the origin can follow the
	 * layout.
	 *
	 * With it, a pinch scales the content around the center of the fingers, or
	 * around the cursor for a trackpad pinch: `offsetX` and `offsetY` move so
	 * that the point of the content there stays there. Without it, the content
	 * scales around its `transform-origin`, and that point slides away. The
	 * content still turns around its `transform-origin` with `offsetRotation`.
	 *
	 * The bounds apply after it: `x` and `y` bounds that are too narrow for the
	 * new scale move that point away from the fingers.
	 */
	origin?: { x: number; y: number } | (() => { x: number; y: number });
	/**
	 * The limits of the offset, or a function that returns them. The function
	 * runs at each start event, so that the bounds can follow the layout. At
	 * the end event, the offset goes back inside them, unless the next gesture
	 * stops the inertia before it gets there.
	 */
	bounds?: OffsetBounds | (() => OffsetBounds);
	/**
	 * How far `offsetX` and `offsetY` go past their bounds during a gesture,
	 * from 0 to 1. At a bound, the offset moves this share of the move of the
	 * fingers. Farther out, it moves less and less, and it never goes past the
	 * bound by more than the width of the bounds. Bounds with an infinite side
	 * keep the same share at any distance. At 0, or with bounds whose `min`
	 * and `max` are equal, the offset stops at the bound. `offsetScale` and
	 * `offsetRotation` always stop at theirs.
	 *
	 * @default 0
	 */
	rubberband?: number;
	/**
	 * Keeps `offsetX` and `offsetY` moving after the release of the fingers,
	 * at the speed that the fingers had. The speed drops at a constant
	 * `deceleration`, until the offset stops. It doesn't go past a bound: it
	 * slows down faster to stop there. An offset past a bound goes back to
	 * it. A move comes at each animation frame, and the end event when the
	 * offset stops. The next event of a gesture stops the inertia. `true` uses
	 * the default `deceleration`.
	 *
	 * @default false
	 */
	inertia?:
		| boolean
		| {
				/**
				 * How fast the speed drops, in px/ms². It must be more than 0.
				 *
				 * @default 0.002
				 */
				deceleration?: number;
		  };
}

/** An event `E` of a gesture, with the offset fields that `offset()` adds. */
export type OffsetEvent<E> = E & {
	/**
	 * Where the gestures moved the content on the x axis, in px: the `deltaX`
	 * of the gesture, added to where the previous one ended. The origin, the
	 * bounds, the rubber band and the inertia change it.
	 */
	offsetX: number;
	/** The same as `offsetX`, on the y axis. */
	offsetY: number;
	/**
	 * The `scale` of the pinch, multiplied by where the previous gesture
	 * ended. It starts at 1, and stays inside the bounds.
	 */
	offsetScale: number;
	/**
	 * The `rotation` of the gesture, in degrees, added to where the previous
	 * gesture ended. It starts at 0, and stays inside the bounds. Every
	 * gesture with two fingers or more turns it, as a pinch or a pan.
	 */
	offsetRotation: number;
	/**
	 * `true` for the events that the inertia emits after the release of the
	 * fingers. It emits a move at each animation frame, then the end event
	 * when the offset stops. Their other fields are the ones of the end event
	 * at the release.
	 */
	inertia: boolean;
};

interface Values {
	x: number;
	y: number;
	scale: number;
	rotation: number;
}

const DEFAULT_DECELERATION = 0.002;

const phaseOf = (type: string) =>
	type.endsWith("Start") ? "start" : type.endsWith("End") ? "end" : "move";

/**
 * Keeps the deltas of the gestures across gestures, so that a gesture
 * continues where the previous one ended. It adds them to the events as
 * `offsetX`, `offsetY`, `offsetScale` and `offsetRotation`. Pipe it the events
 * of a pan, a pinch or a rotation, or of several recognizers whose gestures
 * never overlap. Each subscription keeps its own offset.
 */
export const offset =
	<E extends GestureEvent<E>>(
		options: OffsetOptions = {},
	): OperatorFunction<E, OffsetEvent<E>> =>
	(source) =>
		new Observable((subscriber) => {
			const { rubberband: factor = 0, inertia = false } = options;
			const deceleration =
				(typeof inertia === "object" ? inertia.deceleration : undefined) ??
				DEFAULT_DECELERATION;

			let bounds: OffsetBounds | undefined;
			let origin: Point | undefined;
			/**
			 * The offset of the latest event, before the bounds. Past a bound, the
			 * rubber band shows it shrunk.
			 */
			let current: Values = { x: 0, y: 0, scale: 1, rotation: 0 };
			/**
			 * The offset that the deltas of the gesture add to: the one at its start
			 * event, moved by `scaleAroundCenter`.
			 */
			let base = current;
			/** The latest scale that `scaleAroundCenter` moved `base` for. */
			let followedScale = current.scale;
			/** The inertia after the release, and the end event it holds. */
			let release: { end: E; frames: Subscription } | undefined;
			let sourceComplete = false;

			const emit = (event: E, values: Values, afterLift: boolean) => {
				current = values;

				subscriber.next({
					...event,
					offsetX: rubberband(values.x, bounds?.x, factor),
					offsetY: rubberband(values.y, bounds?.y, factor),
					offsetScale: clamp(values.scale, bounds?.scale),
					offsetRotation: clamp(values.rotation, bounds?.rotation),
					inertia: afterLift,
				});
			};

			const inBounds = (values: Values): Values => ({
				x: clamp(values.x, bounds?.x),
				y: clamp(values.y, bounds?.y),
				scale: clamp(values.scale, bounds?.scale),
				rotation: clamp(values.rotation, bounds?.rotation),
			});

			/**
			 * Moves `base` for a change of the shown scale to `scale`, so that the
			 * point of the content under the center of the fingers stays there.
			 */
			const scaleAroundCenter = (event: E, scale: number) => {
				// a scale of 0 shows nothing, and no ratio leads from it to the next one
				if (!origin || scale === 0) {
					return;
				}

				const { center, deltaX, deltaY } = event;
				const ratio = scale / followedScale;

				followedScale = scale;
				base = {
					...base,
					x: base.x + (1 - ratio) * (center.x - origin.x - base.x - deltaX),
					y: base.y + (1 - ratio) * (center.y - origin.y - base.y - deltaY),
				};
			};

			/** Ends the inertia where it got to. */
			const stopRelease = () => {
				if (!release) {
					return;
				}

				const { end, frames } = release;

				release = undefined;
				frames.unsubscribe();
				emit(end, current, true);

				if (sourceComplete) {
					subscriber.complete();
				}
			};

			/**
			 * Moves the offset on after the release of the fingers, from where it
			 * shows. The frames move what shows, and keep in `current` the offset
			 * that the rubber band shows there, so that the next gesture starts
			 * there.
			 */
			const startRelease = (end: E, values: Values) => {
				const fromX = rubberband(values.x, bounds?.x, factor);
				const fromY = rubberband(values.y, bounds?.y, factor);
				const speed = Math.hypot(end.velocityX, end.velocityY);
				const glideX = glide(
					fromX,
					end.velocityX,
					speed,
					bounds?.x,
					deceleration,
				);
				const glideY = glide(
					fromY,
					end.velocityY,
					speed,
					bounds?.y,
					deceleration,
				);
				const duration = Math.max(glideX.duration, glideY.duration);
				const at = (x: number, y: number): Values => ({
					...inBounds(values),
					x: unrubberband(x, bounds?.x, factor),
					y: unrubberband(y, bounds?.y, factor),
				});

				if (duration === 0) {
					emit(end, at(fromX, fromY), false);

					return;
				}

				const move: E = {
					...end,
					type: end.type.replace(/End$/, "Move") as E["type"],
				};

				current = at(fromX, fromY);
				release = {
					end,
					frames: animationFrames().subscribe(({ elapsed }) => {
						const values = at(
							glideAt(glideX, elapsed),
							glideAt(glideY, elapsed),
						);

						if (elapsed < duration) {
							emit(move, values, true);
						} else {
							current = values;
							stopRelease();
						}
					}),
				};
			};

			const subscription = source.subscribe({
				next: (event) => {
					// the next gesture stops the inertia of the previous one
					stopRelease();

					const phase = phaseOf(event.type);

					if (phase === "start" || !bounds) {
						let read: OffsetBounds;

						try {
							read =
								typeof options.bounds === "function"
									? options.bounds()
									: (options.bounds ?? {});
							origin =
								typeof options.origin === "function"
									? options.origin()
									: options.origin;
						} catch (error) {
							// to the subscriber, as rxjs operators do with a function that throws
							subscriber.error(error);

							return;
						}

						bounds = {
							x: ordered(read.x),
							y: ordered(read.y),
							scale: ordered(read.scale),
							rotation: ordered(read.rotation),
						};
					}

					if (phase === "start") {
						base = current;
					}

					const { scale: gestureScale } = event as { scale?: unknown };
					const scale =
						typeof gestureScale === "number"
							? base.scale * gestureScale
							: base.scale;

					scaleAroundCenter(event, clamp(scale, bounds.scale));

					const values: Values = {
						x: base.x + event.deltaX,
						y: base.y + event.deltaY,
						scale,
						rotation: base.rotation + event.rotation,
					};

					if (phase !== "end") {
						emit(event, values, false);
					} else if (inertia) {
						startRelease(event, values);
					} else {
						emit(event, inBounds(values), false);
					}
				},
				error: (error) => subscriber.error(error),
				complete: () => {
					sourceComplete = true;

					if (!release) {
						subscriber.complete();
					}
				},
			});

			return () => {
				subscription.unsubscribe();
				release?.frames.unsubscribe();
			};
		});
