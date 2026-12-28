import { Stack } from "@chakra-ui/react";
import { Fragment } from "react";
import type { Fields } from "./settingsFields.tsx";

export const OptionFields = <Options extends object>({
	fields,
	options,
	onChange,
}: {
	fields: Fields<Options>;
	options: Options;
	onChange: (options: Options) => void;
}) => (
	<Stack gap={3}>
		{(Object.keys(fields) as (keyof Options & string)[]).map((name) => (
			<Fragment key={name}>
				{fields[name]({
					name,
					value: options[name],
					onChange: (value) => onChange({ ...options, [name]: value }),
				})}
			</Fragment>
		))}
	</Stack>
);
