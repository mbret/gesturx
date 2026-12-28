import { useEffect, useState } from "react";
import type { AppRecognizable } from "../useRecognizable.ts";

export const usePinch = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	const [boxScale, setBoxScale] = useState(1);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "pinchStart") {
				setBoxScale((value) => value * event.stepScale);
			}

			if (event.type === "pinchMove") {
				setBoxScale((value) => value * event.stepScale);
			}

			if (event.type === "pinchEnd") {
				setBoxScale((value) => value * event.stepScale);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return { boxScale };
};
