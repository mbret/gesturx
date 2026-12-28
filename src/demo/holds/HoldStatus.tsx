import { Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import type { AppRecognizable } from "../useRecognizable.ts";

export const HoldStatus = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	const [isHolding, setIsHolding] = useState(false);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "holdStart") {
				setIsHolding(true);
			}

			if (event.type === "holdEnd") {
				setIsHolding(false);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return <Text fontSize="xs">holding: {isHolding ? "yes" : "no"}</Text>;
};
