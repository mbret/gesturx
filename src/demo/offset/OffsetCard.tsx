import { Box, Text } from "@chakra-ui/react";
import { useEffect, useRef } from "react";
import { offset, PanRecognizer } from "../../core/index.ts";
import type { Settings } from "../settings.ts";

/**
 * A card that a pan drags through `offset()`, which keeps it where the previous
 * drag left it.
 */
export const OffsetCard = ({ settings }: { settings: Settings["offset"] }) => {
	const { bounds, rubberband, inertia, deceleration } = settings;
	const boxRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const box = boxRef.current;
		const card = cardRef.current;

		if (!box || !card) {
			return;
		}

		// the gestures of the page ignore the presses in the box
		const stopPress = (event: PointerEvent) => event.stopPropagation();

		box.addEventListener("pointerdown", stopPress);

		// starts at the press, so that a press stops the inertia
		const pan = new PanRecognizer({
			container: card,
			options: { threshold: 0 },
		});
		const subscription = pan.events$
			.pipe(
				offset({
					bounds: () =>
						bounds
							? {
									x: [0, box.clientWidth - card.offsetWidth],
									y: [0, box.clientHeight - card.offsetHeight],
								}
							: {},
					rubberband,
					inertia: inertia && { deceleration },
				}),
			)
			.subscribe(({ offsetX, offsetY }) => {
				card.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
			});

		return () => {
			subscription.unsubscribe();
			box.removeEventListener("pointerdown", stopPress);
			// each subscription starts its offset at 0
			card.style.transform = "";
		};
	}, [bounds, rubberband, inertia, deceleration]);

	return (
		<Box
			ref={boxRef}
			position="absolute"
			bottom={4}
			left="50%"
			transform="translateX(-50%)"
			width="min(560px, calc(100% - 32px))"
			height="160px"
			border="1px dashed"
			borderColor="whiteAlpha.500"
			borderRadius="md"
		>
			<Text
				position="absolute"
				bottom={1}
				right={2}
				fontSize="xs"
				color="whiteAlpha.700"
				pointerEvents="none"
			>
				offset()
			</Text>
			<Box
				ref={cardRef}
				width="72px"
				height="72px"
				bgColor="teal.400"
				borderRadius="md"
				cursor="grab"
				userSelect="none"
			/>
		</Box>
	);
};
