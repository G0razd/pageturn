const { en } = await import("../src/i18n/messages/en.ts");
const { MESSAGES } = await import("../src/i18n/messages/index.ts");

const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const verbose = process.argv.includes("--keys") || only.length > 0;

const keys = Object.keys(en);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const rows = Object.entries(MESSAGES)
  .filter(([code]) => code !== "en" && (only.length === 0 || only.includes(code)))
  .map(([code, messages]) => ({
    code,
    missing: keys.filter((key) => !(key in messages)),
    english: keys.filter((key) => key in messages && same(messages[key], en[key])),
    extra: Object.keys(messages).filter((key) => !(key in en)),
  }));

if (rows.length === 0) {
  console.error(`No locale ${only.join(", ")}. Known: ${Object.keys(MESSAGES).join(", ")}`);
  process.exit(1);
}

console.log(`${keys.length} keys in en.ts\n`);
console.log("locale  missing  same as English  extra");
for (const row of rows) {
  console.log(
    `${row.code.padEnd(6)}  ${String(row.missing.length).padStart(7)}  ${String(row.english.length).padStart(15)}  ${String(row.extra.length).padStart(5)}`,
  );
}

if (verbose) {
  for (const row of rows) {
    for (const [label, list] of [
      ["missing", row.missing],
      ["same as English", row.english],
      ["extra", row.extra],
    ]) {
      if (list.length > 0) console.log(`\n${row.code} ${label}:\n  ${list.join("\n  ")}`);
    }
  }
}

process.exitCode = rows.some((row) => row.missing.length > 0 || row.extra.length > 0) ? 1 : 0;
