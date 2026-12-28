import { Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import type { AppRecognizable } from "../useRecognizable.ts";

export const PanStatus = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	const [isPanning, setIsPanning] = useState(false);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "panStart") {
				setIsPanning(true);
			}

			if (event.type === "panEnd") {
				setIsPanning(false);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return <Text fontSize="xs">panning: {isPanning ? "yes" : "no"}</Text>;
};
