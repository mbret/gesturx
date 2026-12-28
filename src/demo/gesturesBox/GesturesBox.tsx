import { Box } from "@chakra-ui/react";
import type { AppRecognizable } from "../useRecognizable.ts";
import { usePan } from "./usePan.tsx";
import { usePinch } from "./usePinch.tsx";
import { useRotate } from "./useRotate.tsx";

export const GesturesBox = ({
	recognizable,
}: {
	recognizable: AppRecognizable;
}) => {
	/**
	 * Move the box with fingers
	 */
	const { position } = usePan({ recognizable });
	/**
	 * Zoom in/out the box
	 */
	const { boxScale } = usePinch({ recognizable });
	/**
	 * Rotate the box
	 */
	const { boxAngle } = useRotate({ recognizable });

	return (
		<Box id="boxContainer" left={`${position.x}px`} top={`${position.y}px`}>
			<Box
				height="148px"
				width="148px"
				bgColor="red"
				style={{
					transform: `rotate(${boxAngle}deg) scale(${boxScale})`,
				}}
			/>
		</Box>
	);
};
