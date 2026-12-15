import { clamp, type Interval, overshoot } from "./bounds.ts";

/**
 * The move of a value on one axis after the release of the fingers, from
 * `from` to `to` in `duration` ms. Its speed drops at a constant rate, to 0
 * at `to`.
 */
export interface Glide {
	from: number;
	to: number;
	duration: number;
}

/**
 * The glide of a value at `from` that the fingers release at `velocity` on
 * its axis, and at `speed` in all, both in px/ms.
 *
 * The speed drops by `deceleration` px/ms² along the direction of the
 * release, so that both axes stop together. A value that would stop past
 * `interval` stops at its bound: it slows down faster. A value that starts past
 * `interval` goes back to its bound, at least as fast as the deceleration
 * brings it to a stop there.
 */
export const glide = (
	from: number,
	velocity: number,
	speed: number,
	interval: Interval | undefined,
	deceleration: number,
): Glide => {
	const to = clamp(from + (velocity * speed) / (2 * deceleration), interval);

	if (to === from) {
		return { from, to, duration: 0 };
	}

	const towardTo =
		Math.sign(velocity) === Math.sign(to - from) ? Math.abs(velocity) : 0;
	const back = Math.sqrt(2 * deceleration * overshoot(from, interval));

	// at a constant deceleration, the average speed is half the start speed
	return {
		from,
		to,
		duration: (2 * Math.abs(to - from)) / Math.max(towardTo, back),
	};
};

/** Where the glide is `time` ms after the release of the fingers. */
export const glideAt = ({ from, to, duration }: Glide, time: number) =>
	time >= duration ? to : to - (to - from) * (1 - time / duration) ** 2;
