import { Stack, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import type { PinchEvent } from "../../core/index.ts";
import type { AppRecognizable } from "../useRecognizable.ts";

export const PinchStatus = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	const [event, setEvent] = useState<PinchEvent | undefined>(undefined);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (
				event.type === "pinchEnd" ||
				event.type === "pinchMove" ||
				event.type === "pinchStart"
			) {
				setEvent(event);
			}

			if (event.type === "pinchEnd") {
				setEvent(undefined);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return (
		<Stack gap={0}>
			<Text fontSize="xs">scale: ×{(event?.scale ?? 1).toFixed(2)}</Text>
			<Text fontSize="xs">
				stepScale: ×{(event?.stepScale ?? 1).toFixed(3)}
			</Text>
			<Text fontSize="xs">distance: {(event?.distance ?? 0).toFixed(0)}px</Text>
			<Text fontSize="xs">
				deltaDistance: {(event?.deltaDistance ?? 0).toFixed(0)}px
			</Text>
		</Stack>
	);
};
