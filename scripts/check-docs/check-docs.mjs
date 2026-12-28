/**
 * Checks the documentation of the published API, after `npm run build:lib`:
 *
 * - Each export of the entry points, and each public or protected member of
 *   an exported class, interface or object type, has a doc comment in the
 *   declarations of `dist`. Editors show it on hover.
 * - README.md names each export.
 * - The entry point exports each type that the declarations of its exports
 *   use, so that an app can name it.
 *
 * It reads the declarations with the TypeScript 6 compiler API, because
 * TypeScript 7 doesn't ship an API. That API has its own install in this
 * folder: its dependency `@typescript/old` installs a `tsc`, which would
 * replace the TypeScript 7 `tsc` of the repo.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ts = await import("@typescript/typescript6").then(
	(module) => module.default,
	(error) => {
		if (error.code !== "ERR_MODULE_NOT_FOUND") {
			throw error;
		}

		throw new Error(
			"Install the TypeScript 6 API first: npm ci --prefix scripts/check-docs",
			{ cause: error },
		);
	},
);

const root = join(import.meta.dirname, "..", "..");
const dist = join(root, "dist");
const entries = [join(dist, "index.d.ts"), join(dist, "testing", "index.d.ts")];

for (const entry of entries) {
	if (!existsSync(entry)) {
		throw new Error(`${entry} is missing: run npm run build:lib first`);
	}
}

// the prose of the README, without the code blocks
const readme = readFileSync(join(root, "README.md"), "utf8").replace(
	/^```[\s\S]*?^```$/gm,
	"",
);

const program = ts.createProgram(entries, {
	strict: true,
	noEmit: true,
	allowImportingTsExtensions: true,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	target: ts.ScriptTarget.ES2020,
	lib: ["lib.es2020.d.ts", "lib.dom.d.ts"],
});
const checker = program.getTypeChecker();
// an unresolved import would hide the members of its types
const diagnostics = ts.getPreEmitDiagnostics(program);

if (diagnostics.length > 0) {
	throw new Error(
		ts.formatDiagnostics(diagnostics, {
			getCanonicalFileName: (fileName) => fileName,
			getCurrentDirectory: () => root,
			getNewLine: () => "\n",
		}),
	);
}

const isOwn = (declaration) =>
	!relative(dist, declaration.getSourceFile().fileName).startsWith("..");

const isDocumented = (symbol) =>
	ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim() !==
	"";

const isPrivate = (declaration) =>
	(ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Private) !== 0 ||
	(declaration.name !== undefined && ts.isPrivateIdentifier(declaration.name));

/** The members to check: those that the package declares, except the private ones. */
const membersOf = (symbol) => {
	const declarations = symbol.getDeclarations() ?? [];
	const isTypeLike = declarations.some(
		(declaration) =>
			ts.isClassDeclaration(declaration) ||
			ts.isInterfaceDeclaration(declaration) ||
			ts.isTypeAliasDeclaration(declaration),
	);

	if (!isTypeLike) {
		return [];
	}

	const type = checker.getDeclaredTypeOfSymbol(symbol);
	// a union has as properties only those of every branch: read each branch
	const branches = type.isUnion() ? type.types : [type];
	// a class has its instance members on its type, and its static members on its value
	const statics =
		symbol.flags & ts.SymbolFlags.Class
			? checker
					.getPropertiesOfType(checker.getTypeOfSymbol(symbol))
					.filter((member) => member.name !== "prototype")
			: [];

	return [
		...branches.flatMap((branch) => checker.getPropertiesOfType(branch)),
		...statics,
	].filter((member) => {
		const memberDeclarations = member.getDeclarations() ?? [];

		return (
			memberDeclarations.length > 0 &&
			memberDeclarations.every(isOwn) &&
			!memberDeclarations.some(isPrivate)
		);
	});
};

/** The symbol that `symbol` stands for, through its imports and re-exports. */
const originOf = (symbol) =>
	symbol.flags & ts.SymbolFlags.Alias
		? checker.getAliasedSymbol(symbol)
		: symbol;

/** The top-level symbols of the package that the declarations of `symbol` use. */
const usedBy = (symbol) => {
	const used = new Set();
	const visit = (node) => {
		const found = ts.isIdentifier(node)
			? checker.getSymbolAtLocation(node)
			: undefined;
		const origin = found && originOf(found);
		const declaration = origin?.getDeclarations()?.[0];

		// a member, a parameter or a type parameter has another parent
		if (
			declaration &&
			isOwn(declaration) &&
			(ts.isSourceFile(declaration.parent) ||
				ts.isVariableDeclaration(declaration))
		) {
			used.add(origin);
		}

		ts.forEachChild(node, visit);
	};

	(symbol.getDeclarations() ?? []).forEach(visit);

	return used;
};

const undocumented = [];
const unnamed = [];
const unexported = [];
// a member that many types inherit, as `center`, counts once
const checked = new Set();
let count = 0;

const check = (symbol, name) => {
	const declaration = symbol.getDeclarations()?.[0] ?? symbol;

	if (checked.has(declaration)) {
		return;
	}

	checked.add(declaration);
	count++;

	if (!isDocumented(symbol)) {
		undocumented.push(name);
	}
};

for (const entry of entries) {
	const module = checker.getSymbolAtLocation(program.getSourceFile(entry));
	const label = relative(root, entry);

	const exports = checker.getExportsOfModule(module);
	const origins = new Set(exports.map(originOf));

	for (const exported of exports) {
		const symbol = originOf(exported);

		// in inline code, as `PanEvent` or `offset()`
		if (!new RegExp(`\`${exported.name}\\b`).test(readme)) {
			unnamed.push(`${label}: ${exported.name}`);
		}

		for (const used of usedBy(symbol)) {
			if (!origins.has(used)) {
				unexported.push(`${label}: ${used.name}, used by ${exported.name}`);
			}
		}

		check(symbol, `${label}: ${exported.name}`);

		for (const member of membersOf(symbol)) {
			// named after the type that declares it, as RecognizerEvent for `center`
			const owner =
				member.parent?.flags & ts.SymbolFlags.TypeLiteral
					? exported.name
					: (member.parent?.name ?? exported.name);

			check(member, `${label}: ${owner}.${member.name}`);
		}
	}
}

if (undocumented.length > 0) {
	console.error(
		`These public and protected items have no doc comment, ${undocumented.length} of ${count}:\n${undocumented.join("\n")}`,
	);
	process.exitCode = 1;
}

if (unnamed.length > 0) {
	console.error(
		`README.md doesn't name these exports in inline code:\n${unnamed.join("\n")}`,
	);
	process.exitCode = 1;
}

if (unexported.length > 0) {
	console.error(
		`The declarations use these types, which the entry point doesn't export:\n${unexported.join("\n")}`,
	);
	process.exitCode = 1;
}

if (process.exitCode !== 1) {
	console.log(
		`${count} public and protected items have a doc comment, README.md names each export, and the types that the exports use are exported`,
	);
}
