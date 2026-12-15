import { filter, type Observable } from "rxjs";

export function isDefined<T>(
	arg: T | null | undefined,
): arg is T extends null | undefined ? never : T {
	return arg !== null && arg !== undefined;
}

/**
 * `values` without the ones that aren't set: `undefined`, as forwarding an
 * optional value passes, or `NaN`, as `parseInt` gives for an empty field.
 * Spread over defaults or current values, they then leave them alone.
 */
export const omitUnset = <T extends object>(values: T | undefined) =>
	Object.fromEntries(
		Object.entries(values ?? {}).filter(
			([, value]) => value !== undefined && !Number.isNaN(value),
		),
	) as Partial<T>;

export const hasAtLeastOneItem = <T>(events: T[]): events is [T, ...T[]] =>
	events.length > 0;

export const filterNotEmpty = <T>(
	stream: Observable<T[]>,
): Observable<[T, ...T[]]> => stream.pipe(filter(hasAtLeastOneItem));

/**
 * Avoid division by zero
 * Calculate velocity in pixels per millisecond
 */
export const calculateVelocity = (
	deltaTime: number,
	deltaX: number,
	deltaY: number,
) => {
	const velocityX = deltaTime > 0 ? deltaX / deltaTime : 0;
	const velocityY = deltaTime > 0 ? deltaY / deltaTime : 0;

	return {
		velocityX,
		velocityY,
	};
};
