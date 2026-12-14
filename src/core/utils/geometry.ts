export type Point = { x: number; y: number };

export function calculateDistance(pointA: Point, pointB: Point): number {
	return Math.sqrt((pointB.x - pointA.x) ** 2 + (pointB.y - pointA.y) ** 2);
}

/**
 * The distance from `pointA` to `pointB` on the axis where it is larger. The
 * distance thresholds and the tap `tolerance` measure this distance.
 */
export function calculateAxisDistance(pointA: Point, pointB: Point): number {
	return Math.max(Math.abs(pointB.x - pointA.x), Math.abs(pointB.y - pointA.y));
}

export function calculateAverageDistance(pointerEvents: Point[]): number {
	const n = pointerEvents.length;
	if (n < 2) return 0; // No distance if fewer than 2 pointers

	const totalDistance = pointerEvents.reduce((sum, event1, i) => {
		return (
			sum +
			pointerEvents.slice(i + 1).reduce((innerSum, event2) => {
				return innerSum + calculateDistance(event1, event2);
			}, 0)
		);
	}, 0);

	// Number of pairs is n choose 2: n * (n - 1) / 2
	const numberOfPairs = (n * (n - 1)) / 2;
	return totalDistance / numberOfPairs;
}

export function calculateRadianAngleBetweenPoints(
	pointerA: Point,
	pointerB: Point,
): number {
	// Calculate the differences in coordinates
	const deltaX = pointerB.x - pointerA.x;
	const deltaY = pointerB.y - pointerA.y;

	// Calculate the angle in radians
	const angleInRadians = Math.atan2(deltaY, deltaX);

	// Return the angle in degrees
	return angleInRadians;
}

export function calculateCentroid(points: Point[]) {
	const sum = points.reduce(
		(acc, point) => {
			acc.x += point.x;
			acc.y += point.y;

			return acc;
		},
		{ x: 0, y: 0 },
	);

	const numPoints = points.length || 1;

	return {
		x: sum.x / numPoints,
		y: sum.y / numPoints,
	};
}

/**
 * The rotation around their centroid that fits the move of the points best,
 * in [-PI, PI]. A point counts more the farther it is from the centroid, so a
 * point near the centroid barely changes the result.
 */
export function calculateAngleDelta(
	initialPoints: Point[],
	newPoints: Point[],
) {
	if (initialPoints.length !== newPoints.length) {
		throw new Error("Initial and new points arrays must have the same length.");
	}

	const initialCentroid = calculateCentroid(initialPoints);
	const newCentroid = calculateCentroid(newPoints);

	let cross = 0;
	let dot = 0;

	initialPoints.forEach((initialPoint, index) => {
		const newPoint = newPoints[index] ?? initialPoint;
		const ax = initialPoint.x - initialCentroid.x;
		const ay = initialPoint.y - initialCentroid.y;
		const bx = newPoint.x - newCentroid.x;
		const by = newPoint.y - newCentroid.y;

		cross += ax * by - ay * bx;
		dot += ax * bx + ay * by;
	});

	const radianDelta = Math.atan2(cross, dot);
	const degreesDelta = radianDelta * (180 / Math.PI);

	return { radianDelta, degreesDelta };
}
