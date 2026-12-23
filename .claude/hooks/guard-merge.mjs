// PreToolUse(Bash | MCP merge tools): agents commit, push and open PRs, but only the user merges.
// A merge to main deploys to production (AGENTS.md § Git). Blocks PR merges (gh, the API, MCP),
// auto-merge, `git merge`, and pushes to main. It reads command text, so it stops mistakes, not a
// determined bypass; the ruleset on GitHub (.github/rulesets/) is the backstop.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8'));
const tool = String(input.tool_name ?? '');
const command = String(input.tool_input?.command ?? '').replace(/\\\n/g, ' ');

function block(what) {
  console.error(
    `Blocked: ${what}. Agents never merge in this repo; a merge to main deploys to production. ` +
      'Push the task branch, open or update the PR, and tell the user it is ready to merge. ' +
      'If this only mentions a merge in a message, pass the message from a file (-F / --body-file).',
  );
  process.exit(2);
}

if (/^mcp__.*merge/i.test(tool)) block(tool);

if (/\bgh\b[^\n;&|]*\bpr\s+merge\b/.test(command)) block('`gh pr merge`');
if (
  /\bgh\s+api\b/.test(command) &&
  /\/merges?\b|\/merge-queue\b|mergePullRequest|mergeBranch|enablePullRequestAutoMerge|enqueuePullRequest/.test(
    command,
  )
) {
  block('a merge through the GitHub API');
}

// git, then any global options (`-C dir`, `-c k=v`, `--no-pager`), then the subcommand's arguments.
const GIT =
  /(?:^|[\s;&|()`'"/])git((?:\s+(?:-[Cc]\s+\S+|--?[\w-]+(?:=\S+)?))*)\s+(merge|push)(?=$|[\s;&|)'"`])([^\n;&|]*)/g;
for (const [, options, subcommand, rest] of command.matchAll(GIT)) {
  const args = rest
    .replace(/['"`()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (subcommand === 'merge') {
    if (!args.some((arg) => ['--abort', '--quit', '--ff-only'].includes(arg))) {
      block('`git merge` (update a branch with `git rebase origin/main`)');
    }
    continue;
  }
  if (args.some((arg) => ['--all', '--branches', '--mirror'].includes(arg))) {
    block('`git push` of every branch, main included');
  }
  const [, ...refs] = args.filter((arg) => !arg.startsWith('-') && !/^\d*>/.test(arg));
  const targets = refs.map((ref) => ref.replace(/^\+/, '').split(':').pop());
  if (targets.some((ref) => /^(?:refs\/heads\/)?main$/.test(ref))) block('a push to main');
  if (refs.length === 0 || targets.includes('HEAD')) {
    const dir = options.match(/-C\s+(\S+)/)?.[1];
    const cwd = input.cwd ?? process.cwd();
    const head = spawnSync('git', [...(dir ? ['-C', dir] : []), 'branch', '--show-current'], {
      cwd,
      encoding: 'utf8',
    });
    if (head.stdout?.trim() === 'main') block('a push to main (main is checked out)');
  }
}
