import type { Command } from 'commander';

import type { CliContext } from './context';

import { applyCommon, bindCommandAction, destFlags } from './command-binding';
import { destStringPhone, requireDest } from './dest';
import { ok, printSent, withClient } from './execute';
import { globalsFrom } from './local';

type InformationRequestOptions = { to?: string; chatId?: string; quote?: string; text?: string };

const REQUESTS = [
  ['location-request', 'sendLocationRequest'],
  ['contact-info', 'sendContactInfo'],
] as const;

/** Send a location or contact information request through the SDK and print the result. */
async function sendInformationRequest(
  ctx: CliContext,
  cmd: Command,
  opts: InformationRequestOptions,
  operation: (typeof REQUESTS)[number][1],
): Promise<number> {
  requireDest(opts, `1msg message ${cmd.name()} --help`);
  const payload = { ...destStringPhone(opts), body: opts.text };
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging[operation](client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Register the commands that ask the recipient to share a location or a phone number. */
export function registerInformationRequests(message: Command, ctx: CliContext): void {
  for (const [name, operation] of REQUESTS) {
    const command = applyCommon(message.command(name), ctx, `message ${name}`);
    destFlags(command);
    command.option('--text <body>');
    bindCommandAction(
      command,
      ctx,
      /** Send this information request. */ (context, target, opts: InformationRequestOptions) =>
        sendInformationRequest(context, target, opts, operation),
    );
  }
}
