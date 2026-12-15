/**
 * The direction of a gesture: `"horizontal"` along the x axis, `"vertical"`
 * along the y axis, and `"all"` along both.
 */
export type Direction = "all" | "horizontal" | "vertical";

/**
 * The direction of a move of `x` on the x axis and `y` on the y axis: the axis
 * on which it is longer. `undefined` if it is as long on both.
 */
export const directionOf = (x: number, y: number) => {
	if (Math.abs(x) > Math.abs(y)) {
		return "horizontal";
	}

	if (Math.abs(y) > Math.abs(x)) {
		return "vertical";
	}

	return undefined;
};
