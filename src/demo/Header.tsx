import { Box, Heading, Link } from "@chakra-ui/react";
import { LuExternalLink } from "react-icons/lu";

export const Header = () => (
	<Box as="header" position="absolute" top={4} left={4} zIndex={1}>
		<Heading as="h1" size="lg" color="white">
			gesturx
		</Heading>
		<Link
			href="https://github.com/mbret/gesturx#readme"
			target="_blank"
			fontSize="sm"
			color="whiteAlpha.800"
		>
			README on GitHub <LuExternalLink />
		</Link>
	</Box>
);
