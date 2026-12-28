import { Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { IoArrowForward } from "react-icons/io5";
import type { AppRecognizable } from "../useRecognizable.ts";

export const RotateStatus = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	const [rotation, setRotation] = useState(0);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "rotateMove") {
				setRotation(event.rotation);
			}

			if (event.type === "rotateEnd") {
				setRotation(0);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return (
		<Text fontSize="xs" display="flex" alignItems="center" gap={1}>
			rotation: {rotation.toFixed(0)} deg
			<IoArrowForward size="16" transform={`rotate(${rotation})`} />
		</Text>
	);
};
