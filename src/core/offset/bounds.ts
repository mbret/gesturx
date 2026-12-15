/** The limits of a value: `[min, max]`. */
export type Interval = readonly [min: number, max: number];

/** `interval` with its smaller value first. */
export const ordered = (
	interval: Interval | undefined,
): Interval | undefined =>
	interval && interval[0] > interval[1] ? [interval[1], interval[0]] : interval;

export const clamp = (value: number, interval: Interval | undefined) =>
	interval ? Math.min(Math.max(value, interval[0]), interval[1]) : value;

/** How far `value` is past `interval`. */
export const overshoot = (value: number, interval: Interval | undefined) =>
	interval ? Math.max(interval[0] - value, value - interval[1], 0) : 0;

/**
 * Moves `distance` past a bound with a resistance: at the bound it moves
 * `factor` of it, and farther out less and less, up to `span`. With an
 * infinite `span`, it moves `factor` of it at any distance. A `factor` of 0,
 * or a `span` of 0, holds it at the bound.
 */
const stretch = (distance: number, span: number, factor: number) => {
	if (factor === 0 || span === 0) {
		return 0;
	}

	return span === Number.POSITIVE_INFINITY
		? distance * factor
		: (distance * span * factor) / (span + factor * distance);
};

/** The distance past a bound that `stretch` shows as `shown`. */
const unstretch = (shown: number, span: number, factor: number) =>
	span === Number.POSITIVE_INFINITY
		? shown / factor
		: (shown * span) / (factor * (span - shown));

/**
 * `value`, with what goes past `interval` shrunk by a rubber band. A `factor`
 * of 0 clamps it.
 */
export const rubberband = (
	value: number,
	interval: Interval | undefined,
	factor: number,
) => {
	if (!interval) {
		return value;
	}

	const [min, max] = interval;

	if (value < min) {
		return min - stretch(min - value, max - min, factor);
	}

	if (value > max) {
		return max + stretch(value - max, max - min, factor);
	}

	return value;
};

/**
 * The value that `rubberband` shows as `shown`. A value that it holds at a
 * bound gives the bound.
 */
export const unrubberband = (
	shown: number,
	interval: Interval | undefined,
	factor: number,
) => {
	if (!interval || factor === 0) {
		return shown;
	}

	const [min, max] = interval;

	if (shown < min) {
		return min - unstretch(min - shown, max - min, factor);
	}

	if (shown > max) {
		return max + unstretch(shown - max, max - min, factor);
	}

	return shown;
};
