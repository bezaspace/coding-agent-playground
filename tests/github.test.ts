import { expect, test } from "bun:test";
import { parseGitHubRemote } from "../src/github/pr";

test("parses common GitHub remote formats", () => {
  expect(parseGitHubRemote("https://github.com/owner/repo.git")).toEqual({ owner: "owner", repo: "repo" });
  expect(parseGitHubRemote("git@github.com:owner/repo.git")).toEqual({ owner: "owner", repo: "repo" });
});
