#!/usr/bin/env bun
import { main } from "./cli";

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
