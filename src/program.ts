import { Command, CommanderError, Option } from 'commander';

import type { CliContext } from './context';

import { applyCommon, bindCommandAction, destFlags, wrap } from './command-binding';
import { CliExit, UsageError } from './errors';
import { registerFlowCommands } from './flow-program';
import { handleInit, handleVersion, writeHelp } from './local';
import {
  registerChannelCommands,
  registerProfileCommands,
  registerTemplateCommands,
} from './program-account';
import { registerMessageCommands } from './program-messages';
import { registerOpsCommands } from './program-ops';
import { handleSend } from './send';

/** Compose the Commander command tree and typed handlers; parsing performs no API request until an action runs. */
export function createProgram(ctx: CliContext): Command {
  const program = new Command();
  program.name('1msg');
  program.exitOverride();
  program.showSuggestionAfterError(false);
  program.configureOutput({
    writeOut: (s) => {
      ctx.stdout.write(s);
    },
    writeErr: (s) => {
      ctx.stderr.write(s);
    },
  });
  applyCommon(program, ctx, 'root');
  program.option('-v, --version');

  program.action(
    wrap((opts: { help?: boolean; version?: boolean }) => {
      if (opts.version) {
        handleVersion(ctx);
        return;
      }
      if (opts.help) {
        writeHelp(ctx, 'root');
        throw new CliExit(0);
      }
      writeHelp(ctx, 'root');
      throw new CliExit(1);
    }),
  );

  const init = applyCommon(program.command('init'), ctx, 'init');
  init.option('--name <name>');
  init.option('--token-stdin');
  init.addOption(new Option('--no-verify'));
  bindCommandAction(init, ctx, handleInit);

  const send = applyCommon(program.command('send'), ctx, 'send');
  destFlags(send);
  send.option('--text <body>');
  send.option('--file <path>');
  send.option('--caption <text>');
  send.option('--filename <name>');
  send.option('--media-id <id>');
  send.option('--media-type <type>');
  send.option('--voice');
  bindCommandAction(send, ctx, handleSend);
  registerMessageCommands(program, ctx);
  registerTemplateCommands(program, ctx);
  registerChannelCommands(program, ctx);
  registerProfileCommands(program, ctx);
  registerOpsCommands(program, ctx);
  registerFlowCommands(program, ctx);
  return program;
}

export function translateCommanderError(error: CommanderError): Error {
  const msg = error.message.replace(/^error: /i, '').trim();
  if (/unknown command/i.test(msg)) {
    return new UsageError(msg, '1msg --help');
  }
  return new UsageError(msg);
}
