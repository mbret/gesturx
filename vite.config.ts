import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import externals from "rollup-plugin-node-externals";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
	const libMode = process.env.LIB_MODE === "true";

	return {
		// public/ holds demo assets, keep them out of the published library.
		publicDir: libMode ? false : "public",
		build: {
			// The bundler of the app minifies the library. A minified library only
			// hides its names, such as the class names, from the developer of the app.
			minify: !libMode,
			cssMinify: true,
			...(libMode && {
				// Vite 7+ defaults to "baseline-widely-available". Keep Vite 6's default
				// target so the published bundles still support the same browsers.
				target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
				lib: {
					entry: {
						index: resolve(import.meta.dirname, "src/core/index.ts"),
						"testing/index": resolve(
							import.meta.dirname,
							"src/core/testing/index.ts",
						),
					},
					formats: ["es"],
					fileName: (_format, entryName) => `${entryName}.js`,
				},
			}),
			emptyOutDir: mode !== "development",
			sourcemap: true,
		},
		plugins: [
			react(),
			{
				enforce: "pre",
				...externals({
					peerDeps: libMode,
					deps: libMode,
					devDeps: libMode,
				}),
			},
		],
	};
});
