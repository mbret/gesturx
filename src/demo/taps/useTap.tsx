import { Stack, Text } from "@chakra-ui/react";
import { useEffect } from "react";
import { toaster } from "../chakra/ui/toaster.tsx";
import type { AppRecognizable } from "../useRecognizable.ts";

export const useTap = ({ recognizable }: { recognizable: AppRecognizable }) => {
	useEffect(() => {
		const clickSub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "tap") {
				toaster.create({
					title: "Click",
					description: (
						<Stack>
							<Text display="flex" gap={4}>
								Taps: <b>{event.taps}</b>
							</Text>
						</Stack>
					),
				});
			}
		});

		return () => {
			clickSub.unsubscribe();
		};
	}, [recognizable]);
};
