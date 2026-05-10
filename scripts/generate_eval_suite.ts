import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

interface CaseDef {
  id: string;
  category: string;
  file: string;
  before: string;
  after: string;
  task: string;
  verify: string;
}

const root = join(process.cwd(), "eval");
const fixtures = join(root, "fixtures");

const cases: CaseDef[] = Array.from({ length: 30 }, (_, index) => {
  const n = index + 1;
  const id = `local-${String(n).padStart(2, "0")}`;
  const py = n % 3 === 0;
  const md = n % 5 === 0;
  const file = md ? "README.md" : py ? "app.py" : "app.js";
  const before = md
    ? `# Demo ${n}\n\nstatus: pending\n`
    : py
      ? `def label():\n    return "old-${n}"\n\nprint(label())\n`
      : `export function label() {\n  return "old-${n}";\n}\nconsole.log(label());\n`;
  const after = md
    ? `# Demo ${n}\n\nstatus: complete\n`
    : py
      ? `def label():\n    return "new-${n}"\n\nprint(label())\n`
      : `export function label() {\n  return "new-${n}";\n}\nconsole.log(label());\n`;
  const expected = md ? "status: complete" : `new-${n}`;
  return {
    id,
    category: md ? "documentation-edit" : py ? "python-string-fix" : "typescript-string-fix",
    file,
    before,
    after,
    task: `In ${file}, replace the existing ${md ? "status" : "label return value"} so the file contains exactly ${JSON.stringify(expected)} instead of the old value. Verify by reading the file, then finish with a dry-run PR summary.`,
    verify: md
      ? `grep -q 'status: complete' README.md && ! grep -q 'status: pending' README.md`
      : py
        ? `python3 app.py | grep -q 'new-${n}' && ! grep -q 'old-${n}' app.py`
        : `node app.js | grep -q 'new-${n}' && ! grep -q 'old-${n}' app.js`,
  };
});

await rm(root, { recursive: true, force: true });
await mkdir(fixtures, { recursive: true });

const suite: string[] = [];
for (const testCase of cases) {
  const repoDir = join(fixtures, testCase.id);
  await mkdir(repoDir, { recursive: true });
  await writeFile(join(repoDir, testCase.file), testCase.before);
  await writeFile(
    join(repoDir, "TASK.md"),
    [
      `# ${testCase.id}`,
      "",
      testCase.task,
      "",
      "## Expected final content",
      "",
      "```",
      testCase.after.trimEnd(),
      "```",
      "",
    ].join("\n"),
  );
  suite.push(
    JSON.stringify({
      id: testCase.id,
      category: testCase.category,
      repo: `eval/fixtures/${testCase.id}`,
      task: testCase.task,
      verify: testCase.verify,
    }),
  );
}

await writeFile(join(root, "suite.jsonl"), `${suite.join("\n")}\n`);
console.log(`Generated ${cases.length} eval fixtures in ${root}`);
