import { useEffect, useState } from "react";
import type { AppRecognizable } from "../useRecognizable.ts";

export const useRotate = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	const [boxAngle, setBoxAngle] = useState(0);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "rotateMove") {
				setBoxAngle((state) => state + event.stepRotation);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return { boxAngle };
};
