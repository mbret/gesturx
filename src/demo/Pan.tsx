import { Stack, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

export const Pan = ({
	containerRef,
	preventsContextMenu,
	children,
}: {
	containerRef: React.Dispatch<
		React.SetStateAction<HTMLElement | null | undefined>
	>;
	/** Without it, the context menu ends the gestures of the secondary button. */
	preventsContextMenu: boolean;
	children: ReactNode;
}) => {
	return (
		<Stack
			flex={1}
			alignItems="center"
			justifyContent="center"
			position="relative"
			overflow="hidden"
			touchAction="none"
			ref={containerRef}
			onContextMenu={(event) => {
				if (preventsContextMenu) {
					event.preventDefault();
				}
			}}
		>
			<Text color="white">Select me to cancel pan/swipe</Text>
			<img src="/image.jpg" height={100} width={100} alt="" />
			{children}
		</Stack>
	);
};
