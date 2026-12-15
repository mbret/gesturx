import { playwright } from "@vitest/browser-playwright";
import { configDefaults, defineConfig } from "vitest/config";
import {
	ctrlWheel,
	mouse,
	touch,
	trackpadPinch,
} from "./src/tests/browser/commands.ts";

export default defineConfig({
	test: {
		coverage: {},
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					environment: "happy-dom",
					exclude: [...configDefaults.exclude, "**/*.browser.test.ts"],
				},
			},
			{
				extends: true,
				test: {
					name: "browser",
					include: ["src/**/*.browser.test.ts"],
					browser: {
						enabled: true,
						headless: true,
						// a picture of an empty container tells nothing
						screenshotFailures: false,
						provider: playwright({
							contextOptions: { hasTouch: true },
						}),
						instances: [
							{ browser: "chromium" },
							{ browser: "firefox" },
							{ browser: "webkit" },
						],
						commands: { mouse, touch, ctrlWheel, trackpadPinch },
					},
				},
			},
		],
	},
});
