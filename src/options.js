'use strict';

const SCOPES = ['project', 'global'];
const STACKS = ['nextjs', 'nestjs', 'python'];
const PARTS = ['global', 'agents', 'skills', 'hooks', 'stack'];
const DEFAULT_TEAM_NAME = 'your company';

const USAGE = `Usage: install [options]

  --scope project|global   Where to install. project = <target>/.claude (default), global = ~/.claude
  --target <path>          Project folder (default: current folder). Project scope only.
  --stack ${STACKS.join('|')}  Also write that stack's CLAUDE.md to the project root. Project scope only.
  --name "<team name>"     Team name used in the agents (default: "${DEFAULT_TEAM_NAME}")
  --only <parts>           Comma list of: ${PARTS.join(', ')}
  --dry-run                Show what would change. Write nothing.
  --force                  Replace files you changed (a backup is kept)
  --uninstall              Remove what the kit installed and you did not change
  --help                   Show this help`;

class UsageError extends Error {}

function takeValue(argv, i, flag) {
  const v = argv[i + 1];
  if (v === undefined || (v.startsWith('--') && v !== '')) {
    throw new UsageError(`${flag} needs a value.`);
  }
  return v;
}

function parseArgs(argv) {
  const opts = {
    scope: 'project',
    target: null,
    stack: null,
    name: DEFAULT_TEAM_NAME,
    nameNote: null,
    only: PARTS.slice(),
    dryRun: false,
    force: false,
    uninstall: false,
    help: false,
  };
  let nameGiven = false;
  let onlyGiven = false;

  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i];
    let inline = null;
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq > 0) {
      inline = arg.slice(eq + 1);
      arg = arg.slice(0, eq);
    }
    const value = () => {
      if (inline !== null) return inline;
      const v = takeValue(argv, i, arg);
      i++;
      return v;
    };
    switch (arg) {
      case '--scope': opts.scope = value(); break;
      case '--target': opts.target = value(); break;
      case '--stack': opts.stack = value(); break;
      case '--name': opts.name = value(); nameGiven = true; break;
      case '--only': opts.only = value().split(',').map((s) => s.trim()).filter(Boolean); onlyGiven = true; break;
      case '--dry-run': opts.dryRun = true; break;
      case '--force': opts.force = true; break;
      case '--uninstall': opts.uninstall = true; break;
      case '--help': case '-h': opts.help = true; break;
      default:
        throw new UsageError(`Unknown option "${argv[i]}".`);
    }
  }

  if (!SCOPES.includes(opts.scope)) {
    throw new UsageError(`Bad --scope "${opts.scope}". Valid values: ${SCOPES.join(', ')}.`);
  }
  if (opts.stack !== null && !STACKS.includes(opts.stack)) {
    throw new UsageError(`Bad --stack "${opts.stack}". Valid values: ${STACKS.join(', ')}.`);
  }
  if (onlyGiven) {
    const bad = opts.only.filter((p) => !PARTS.includes(p));
    if (bad.length || opts.only.length === 0) {
      throw new UsageError(`Bad --only part "${bad.join(', ') || '(empty)'}". Valid parts: ${PARTS.join(', ')}.`);
    }
  }
  if (opts.scope === 'global' && opts.stack !== null) {
    throw new UsageError('--stack only works with --scope project (a stack template belongs to one project).');
  }
  if (opts.scope === 'global' && opts.target !== null) {
    throw new UsageError('--target only works with --scope project. Global installs go to ~/.claude.');
  }
  if (nameGiven && opts.name.trim() === '') {
    opts.name = DEFAULT_TEAM_NAME;
    opts.nameNote = `Empty --name, using "${DEFAULT_TEAM_NAME}".`;
  } else {
    opts.name = opts.name.trim();
  }
  opts.nameGiven = nameGiven && opts.nameNote === null;
  return opts;
}

module.exports = { parseArgs, UsageError, USAGE, SCOPES, STACKS, PARTS, DEFAULT_TEAM_NAME };
