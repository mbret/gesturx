/**
 * Type-checks the packed package with the oldest TypeScript that README.md
 * supports, in a new ES module project with skipLibCheck off. The
 * declarations come from TypeScript 7, so a type that they infer can need a
 * newer TypeScript, such as MapIterator from TypeScript 5.6. Run it after
 * `npm run build:lib`.
 */
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const readme = readFileSync(join(root, "README.md"), "utf8");
const minimum = readme.match(/types need TypeScript (\d+\.\d+) or later/)?.[1];

if (!minimum) {
	throw new Error(
		'README.md has no "types need TypeScript X.Y or later" to read the minimum from',
	);
}

const { types, peerDependencies } = JSON.parse(
	readFileSync(join(root, "package.json"), "utf8"),
);

if (!existsSync(join(root, types))) {
	throw new Error(`${types} is missing: run npm run build:lib first`);
}

const consumer = `import { PanRecognizer, Recognizable, TapRecognizer } from "gesturx";

const pan = new PanRecognizer();
const tap = new TapRecognizer({ options: { maxTaps: 3 }, failWith: [pan] });
const recognizable = new Recognizable({ recognizers: [pan, tap] });

recognizable.events$.subscribe(({ event }) => {
	if (event.type === "tap") {
		const taps: number = event.taps;
		console.log(taps);
	}

	if (event.type === "panMove") {
		const deltaX: number = event.deltaX;
		console.log(deltaX);
	}
});

recognizable.update({ container: document.body });
`;

const resolutions = {
	bundler: { module: "esnext", moduleResolution: "bundler" },
	nodenext: { module: "nodenext", moduleResolution: "nodenext" },
};

// outside the repo, so that nothing resolves from its node_modules
const dir = mkdtempSync(join(tmpdir(), "gesturx-typescript-"));

try {
	execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", dir], {
		cwd: root,
		stdio: ["ignore", "ignore", "inherit"],
	});

	// npm 12 changed the output of npm pack --json, so read the name from dir
	const tarball = readdirSync(dir).find((file) => file.endsWith(".tgz"));

	writeFileSync(
		join(dir, "package.json"),
		JSON.stringify({ private: true, type: "module" }),
	);
	execFileSync(
		"npm",
		[
			"install",
			"--ignore-scripts",
			"--no-audit",
			"--no-fund",
			"--no-package-lock",
			join(dir, tarball),
			`typescript@${minimum}`,
			`rxjs@${peerDependencies.rxjs}`,
		],
		{ cwd: dir, stdio: "inherit" },
	);
	writeFileSync(join(dir, "index.ts"), consumer);

	const tsc = join(dir, "node_modules", ".bin", "tsc");
	const { version } = JSON.parse(
		readFileSync(
			join(dir, "node_modules", "typescript", "package.json"),
			"utf8",
		),
	);

	for (const [name, options] of Object.entries(resolutions)) {
		const tsconfig = join(dir, `tsconfig.${name}.json`);

		writeFileSync(
			tsconfig,
			JSON.stringify({
				compilerOptions: {
					...options,
					target: "ES2020",
					lib: ["ES2020", "DOM", "DOM.Iterable"],
					types: [],
					strict: true,
					skipLibCheck: false,
					noEmit: true,
				},
				files: ["index.ts"],
			}),
		);

		try {
			execFileSync(tsc, ["-p", tsconfig], { stdio: "inherit" });
			console.log(
				`TypeScript ${version} type-checks the package under ${name}`,
			);
		} catch (error) {
			// tsc already printed its errors; anything else is thrown
			if (typeof error.status !== "number") {
				throw error;
			}

			console.error(`TypeScript ${version} fails on the package under ${name}`);
			process.exitCode = 1;
		}
	}
} finally {
	rmSync(dir, { recursive: true, force: true });
}
