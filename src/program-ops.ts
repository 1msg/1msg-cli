import type { Command } from 'commander';

import type { CliContext } from './context';

import { applyCommon, bindCommandAction, wrap } from './command-binding';
import { collect } from './io';
import { handleCompleteQuery, handleCompletion, handleVersion, missingSubcommand } from './local';
import {
  handleCatalogGet,
  handleCatalogSet,
  handleGroupCreate,
  handleGroupDelete,
  handleGroupGet,
  handleGroupInviteLink,
  handleGroupList,
  handleGroupUpdate,
  handleMediaDelete,
  handleMediaGet,
  handleMediaUpload,
  handleUserBlock,
  handleUserBlocked,
  handleWebhookClear,
  handleWebhookGet,
  handleWebhookSet,
} from './rest';
import {
  handleCallConnect,
  handleCallControl,
  handleCallSettings,
  handleCallSettingsSet,
} from './rest-calls';

/** Register media upload, fetch and delete. */
function registerMediaCommands(program: Command, ctx: CliContext): void {
  const media = applyCommon(program.command('media'), ctx, 'media');
  media.action(wrap(() => missingSubcommand(ctx, 'media')));
  const mediaUpload = applyCommon(media.command('upload'), ctx, 'media');
  mediaUpload.option('--file <path>');
  mediaUpload.option('--url <https>');
  bindCommandAction(mediaUpload, ctx, handleMediaUpload);
  const mediaGet = applyCommon(media.command('get'), ctx, 'media');
  mediaGet.option('--id <id>');
  bindCommandAction(mediaGet, ctx, handleMediaGet);
  const mediaDelete = applyCommon(media.command('delete'), ctx, 'media');
  mediaDelete.option('--id <id>');
  bindCommandAction(mediaDelete, ctx, handleMediaDelete);
}

/** Register group lifecycle and invite-link commands. */
function registerGroupCommands(program: Command, ctx: CliContext): void {
  const group = applyCommon(program.command('group'), ctx, 'group');
  group.action(wrap(() => missingSubcommand(ctx, 'group')));
  const groupList = applyCommon(group.command('list'), ctx, 'group');
  groupList.option('--limit <n>');
  groupList.option('--before <cursor>');
  groupList.option('--after <cursor>');
  bindCommandAction(groupList, ctx, handleGroupList);
  const groupCreate = applyCommon(group.command('create'), ctx, 'group');
  groupCreate.option('--name <subject>');
  groupCreate.option('--description <text>');
  bindCommandAction(groupCreate, ctx, handleGroupCreate);
  const groupGet = applyCommon(group.command('get'), ctx, 'group');
  groupGet.argument('[group-id]');
  groupGet.option('--fields <csv>');
  groupGet.action(
    wrap((id: string | undefined, opts: Parameters<typeof handleGroupGet>[3]) =>
      handleGroupGet(ctx, groupGet, id, opts),
    ),
  );
  const groupUpdate = applyCommon(group.command('update'), ctx, 'group');
  groupUpdate.argument('[group-id]');
  groupUpdate.option('--subject <text>');
  groupUpdate.option('--description <text>');
  groupUpdate.option('--picture <url>');
  groupUpdate.action(
    wrap((id: string | undefined, opts: Parameters<typeof handleGroupUpdate>[3]) =>
      handleGroupUpdate(ctx, groupUpdate, id, opts),
    ),
  );
  applyCommon(group.command('delete'), ctx, 'group')
    .argument('[group-id]')
    .action(
      /** Delete the group named by the positional id. */
      wrap(function (this: Command, id: string | undefined) {
        return handleGroupDelete(ctx, this, id);
      }),
    );
  const invite = applyCommon(group.command('invite-link'), ctx, 'group');
  invite.argument('[group-id]');
  invite.action(
    /** Print the current group invite link. */
    wrap(function (this: Command, id: string | undefined) {
      return handleGroupInviteLink(ctx, this, id, false);
    }),
  );
  applyCommon(invite.command('reset'), ctx, 'group')
    .argument('[group-id]')
    .action(
      /** Reset the group invite link and print the replacement. */
      wrap(function (this: Command, id: string | undefined) {
        return handleGroupInviteLink(ctx, this, id, true);
      }),
    );
}

/** Register webhook, blocked-user and catalog commands. */
function registerAccountOps(program: Command, ctx: CliContext): void {
  const webhook = applyCommon(program.command('webhook'), ctx, 'webhook');
  webhook.action(wrap(() => missingSubcommand(ctx, 'webhook')));
  bindCommandAction(applyCommon(webhook.command('get'), ctx, 'webhook'), ctx, handleWebhookGet);
  const webhookSet = applyCommon(webhook.command('set'), ctx, 'webhook');
  webhookSet.option('--url <https>', 'repeatable', collect, [] as string[]);
  bindCommandAction(webhookSet, ctx, handleWebhookSet);
  bindCommandAction(applyCommon(webhook.command('clear'), ctx, 'webhook'), ctx, handleWebhookClear);

  const user = applyCommon(program.command('user'), ctx, 'user');
  user.action(wrap(() => missingSubcommand(ctx, 'user')));
  bindCommandAction(applyCommon(user.command('blocked'), ctx, 'user'), ctx, handleUserBlocked);
  const userBlock = applyCommon(user.command('block'), ctx, 'user');
  userBlock.option('--to <phone>');
  userBlock.action(
    wrap((opts: Parameters<typeof handleUserBlock>[2]) =>
      handleUserBlock(ctx, userBlock, opts, 'block'),
    ),
  );
  const userUnblock = applyCommon(user.command('unblock'), ctx, 'user');
  userUnblock.option('--to <phone>');
  userUnblock.action(
    wrap((opts: Parameters<typeof handleUserBlock>[2]) =>
      handleUserBlock(ctx, userUnblock, opts, 'unblock'),
    ),
  );

  const catalog = applyCommon(program.command('catalog'), ctx, 'catalog');
  catalog.action(wrap(() => missingSubcommand(ctx, 'catalog')));
  bindCommandAction(applyCommon(catalog.command('get'), ctx, 'catalog'), ctx, handleCatalogGet);
  const catalogSet = applyCommon(catalog.command('set'), ctx, 'catalog');
  catalogSet.option('--cart');
  catalogSet.option('--no-cart');
  catalogSet.option('--visible');
  catalogSet.option('--no-visible');
  bindCommandAction(catalogSet, ctx, handleCatalogSet);
}

/** Register calling, completion, version and the hidden completion query. */
function registerCallAndShell(program: Command, ctx: CliContext): void {
  const call = applyCommon(program.command('call'), ctx, 'call');
  call.action(wrap(() => missingSubcommand(ctx, 'call')));
  const callSettings = applyCommon(call.command('settings'), ctx, 'call');
  bindCommandAction(callSettings, ctx, handleCallSettings);
  const callSettingsSet = applyCommon(callSettings.command('set'), ctx, 'call');
  callSettingsSet.option('--from-file <path>');
  bindCommandAction(callSettingsSet, ctx, handleCallSettingsSet);
  const callConnect = applyCommon(call.command('connect'), ctx, 'call');
  callConnect.option('--to <phone>');
  callConnect.option('--sdp-file <path>');
  callConnect.option('--callback-data <str>');
  bindCommandAction(callConnect, ctx, handleCallConnect);
  const callPre = applyCommon(call.command('pre-accept'), ctx, 'call');
  callPre.option('--call-id <id>');
  callPre.option('--sdp-file <path>');
  callPre.action(
    wrap((opts: Parameters<typeof handleCallControl>[3]) =>
      handleCallControl(ctx, callPre, 'pre_accept', opts),
    ),
  );
  const callAccept = applyCommon(call.command('accept'), ctx, 'call');
  callAccept.option('--call-id <id>');
  callAccept.option('--sdp-file <path>');
  callAccept.action(
    wrap((opts: Parameters<typeof handleCallControl>[3]) =>
      handleCallControl(ctx, callAccept, 'accept', opts),
    ),
  );
  const callReject = applyCommon(call.command('reject'), ctx, 'call');
  callReject.option('--call-id <id>');
  callReject.action(
    wrap((opts: Parameters<typeof handleCallControl>[3]) =>
      handleCallControl(ctx, callReject, 'reject', opts),
    ),
  );
  const callHangup = applyCommon(call.command('hangup'), ctx, 'call');
  callHangup.option('--call-id <id>');
  callHangup.action(
    wrap((opts: Parameters<typeof handleCallControl>[3]) =>
      handleCallControl(ctx, callHangup, 'terminate', opts),
    ),
  );

  const completion = applyCommon(program.command('completion'), ctx, 'completion');
  completion.argument('[shell]');
  completion.action(wrap((shell: string | undefined) => handleCompletion(ctx, shell)));

  applyCommon(program.command('version'), ctx, 'version').action(wrap(() => handleVersion(ctx)));

  const hidden = applyCommon(program.command('__complete', { hidden: true }), ctx, 'root');
  hidden.argument('[kind]');
  hidden.action(wrap((kind: string | undefined) => handleCompleteQuery(ctx, kind)));
}

/** Register media, groups, webhooks, users, catalog, calls and shell helpers. */
export function registerOpsCommands(program: Command, ctx: CliContext): void {
  registerMediaCommands(program, ctx);
  registerGroupCommands(program, ctx);
  registerAccountOps(program, ctx);
  registerCallAndShell(program, ctx);
}
