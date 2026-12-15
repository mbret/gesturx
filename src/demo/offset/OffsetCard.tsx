import { Box, Text } from "@chakra-ui/react";
import { useEffect, useRef } from "react";
import { offset, PanRecognizer } from "../../core/index.ts";

/**
 * A card that moves in its box: the offset keeps it where the previous drag
 * left it, the bounds keep it in the box with a rubber band, and the inertia
 * keeps it moving after a flick.
 */
export const OffsetCard = () => {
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
			options: { posThreshold: 0 },
		});
		const subscription = pan.events$
			.pipe(
				offset({
					bounds: () => ({
						x: [0, box.clientWidth - card.offsetWidth],
						y: [0, box.clientHeight - card.offsetHeight],
					}),
					rubberband: 0.15,
					inertia: true,
				}),
			)
			.subscribe(({ offsetX, offsetY }) => {
				card.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
			});

		return () => {
			subscription.unsubscribe();
			box.removeEventListener("pointerdown", stopPress);
		};
	}, []);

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
				offset() with bounds, a rubber band and inertia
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
