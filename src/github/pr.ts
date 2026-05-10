import type { SandboxBackend } from "../sandbox/interface";

export interface PullRequestResult {
  url: string;
  owner: string;
  repo: string;
  branch: string;
}

export async function openPullRequestFromSandbox(input: {
  sandbox: SandboxBackend;
  title: string;
  body: string;
  token: string;
}): Promise<PullRequestResult> {
  const remote = await input.sandbox.exec("git remote get-url origin", { timeoutSec: 30 });
  if (remote.exitCode !== 0) throw new Error(`cannot determine git remote: ${remote.stderr || remote.stdout}`);
  const repo = parseGitHubRemote(remote.stdout.trim());

  const branchResult = await input.sandbox.exec("git branch --show-current", { timeoutSec: 30 });
  const branch = branchResult.stdout.trim();
  if (!branch || branch === "main" || branch === "master") {
    throw new Error("refuse to open a PR from main/master");
  }

  const status = await input.sandbox.exec("git status --porcelain", { timeoutSec: 30 });
  if (status.stdout.trim()) {
    const commit = await input.sandbox.exec(`git add . && git commit -m ${shellQuote(input.title)}`, { timeoutSec: 120 });
    if (commit.exitCode !== 0 && !/nothing to commit/i.test(`${commit.stdout}\n${commit.stderr}`)) {
      throw new Error(`commit failed: ${commit.stderr || commit.stdout}`);
    }
  }

  const push = await input.sandbox.exec(`git push -u origin ${shellQuote(branch)}`, { timeoutSec: 300 });
  if (push.exitCode !== 0) throw new Error(`push failed: ${push.stderr || push.stdout}`);

  const defaultBranch = await fetchDefaultBranch(repo.owner, repo.repo, input.token);
  const response = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.repo}/pulls`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: input.title,
      head: branch,
      base: defaultBranch,
      body: input.body,
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub PR create failed ${response.status}: ${await response.text()}`);
  }
  const json = (await response.json()) as { html_url?: string };
  return { url: json.html_url ?? "", owner: repo.owner, repo: repo.repo, branch };
}

export function parseGitHubRemote(remote: string): { owner: string; repo: string } {
  const match =
    remote.match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?$/) ??
    remote.match(/^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?$/);
  if (!match) throw new Error(`unsupported GitHub remote: ${remote}`);
  return { owner: match[1]!, repo: match[2]!.replace(/\.git$/, "") };
}

async function fetchDefaultBranch(owner: string, repo: string, token: string): Promise<string> {
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) return "main";
  const json = (await response.json()) as { default_branch?: string };
  return json.default_branch || "main";
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}
