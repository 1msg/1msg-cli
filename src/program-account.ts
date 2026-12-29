import { Option, type Command } from 'commander';

import type { CliContext } from './context';

import { handleChannelInfo, handleStatus } from './channel-rest';
import { applyCommon, bindCommandAction, destFlags, wrap } from './command-binding';
import { collect } from './io';
import {
  handleChannelAdd,
  handleChannelCurrent,
  handleChannelList,
  handleChannelRemove,
  handleChannelUse,
  missingSubcommand,
} from './local';
import {
  handleAutomation,
  handleAutomationSet,
  handleChannelSettings,
  handleChannelSettingsSet,
  handleMe,
  handleMeUpdate,
  handleMmLite,
} from './rest';
import {
  handleTemplateAdd,
  handleTemplateList,
  handleTemplateRemove,
  handleTemplateSend,
} from './send-templates';

/** Register template list, send, add and remove. */
export function registerTemplateCommands(program: Command, ctx: CliContext): void {
  const template = applyCommon(program.command('template'), ctx, 'template');
  template.action(wrap(() => missingSubcommand(ctx, 'template')));

  const templateList = applyCommon(template.command('list'), ctx, 'template list');
  templateList.option('--limit <n>');
  templateList.option('--offset <n>');
  templateList.option('--sort <id|name|status>');
  bindCommandAction(templateList, ctx, handleTemplateList);

  const templateSend = applyCommon(template.command('send'), ctx, 'template send');
  destFlags(templateSend);
  templateSend.option('--name <template>');
  templateSend.option('--lang <code>');
  templateSend.option('--namespace <id>');
  templateSend.option('--params <json>');
  templateSend.option('--params-file <path>');
  templateSend.option('--mm-lite');
  templateSend.option('--activity-sharing');
  templateSend.option('--ttl <seconds>');
  bindCommandAction(templateSend, ctx, handleTemplateSend);

  const templateAdd = applyCommon(template.command('add'), ctx, 'template add');
  templateAdd.option('--from-file <path>');
  templateAdd.option('--name <name>');
  templateAdd.option('--category <MARKETING|UTILITY|AUTHENTICATION>');
  templateAdd.option('--language <code>');
  bindCommandAction(templateAdd, ctx, handleTemplateAdd);

  const templateRemove = applyCommon(template.command('remove'), ctx, 'template remove');
  templateRemove.option('--name <name>');
  bindCommandAction(templateRemove, ctx, handleTemplateRemove);
}

/** Register local channel switching and remote channel settings. */
export function registerChannelCommands(program: Command, ctx: CliContext): void {
  const channel = applyCommon(program.command('channel'), ctx, 'channel');
  channel.action(wrap(() => missingSubcommand(ctx, 'channel')));

  bindCommandAction(applyCommon(channel.command('list'), ctx, 'channel'), ctx, handleChannelList);
  applyCommon(channel.command('use'), ctx, 'channel use')
    .argument('[name-or-id]')
    .action(wrap((nameOrId: string | undefined) => handleChannelUse(ctx, nameOrId)));
  const channelAdd = applyCommon(channel.command('add'), ctx, 'channel add');
  channelAdd.option('--name <name>');
  channelAdd.option('--token-stdin');
  channelAdd.option('--default');
  channelAdd.addOption(new Option('--no-verify'));
  bindCommandAction(channelAdd, ctx, handleChannelAdd);
  applyCommon(channel.command('remove'), ctx, 'channel')
    .argument('[name]')
    .action(wrap((name: string | undefined) => handleChannelRemove(ctx, name)));
  bindCommandAction(
    applyCommon(channel.command('current'), ctx, 'channel'),
    ctx,
    handleChannelCurrent,
  );
  bindCommandAction(
    applyCommon(channel.command('info'), ctx, 'channel info'),
    ctx,
    handleChannelInfo,
  );
  bindCommandAction(
    applyCommon(channel.command('status'), ctx, 'channel status'),
    ctx,
    handleStatus,
  );

  const settings = applyCommon(channel.command('settings'), ctx, 'channel');
  bindCommandAction(settings, ctx, handleChannelSettings);
  const settingsSet = applyCommon(settings.command('set'), ctx, 'channel');
  settingsSet.option('--webhook-url <url>', 'repeatable', collect, [] as string[]);
  settingsSet.option('--guaranteed-hooks');
  settingsSet.option('--no-guaranteed-hooks');
  settingsSet.option('--ack-notifications');
  settingsSet.option('--no-ack-notifications');
  settingsSet.option('--raw-hooks');
  settingsSet.option('--no-raw-hooks');
  settingsSet.option('--template-analytics');
  settingsSet.option('--no-template-analytics');
  settingsSet.option('--cta-tracking-opt-out');
  settingsSet.option('--no-cta-tracking-opt-out');
  bindCommandAction(settingsSet, ctx, handleChannelSettingsSet);

  bindCommandAction(applyCommon(channel.command('mm-lite'), ctx, 'channel'), ctx, handleMmLite);
  const automation = applyCommon(channel.command('automation'), ctx, 'channel');
  bindCommandAction(automation, ctx, handleAutomation);
  const automationSet = applyCommon(automation.command('set'), ctx, 'channel');
  automationSet.option('--welcome');
  automationSet.option('--no-welcome');
  automationSet.option('--prompt <text>', 'repeatable', collect, [] as string[]);
  automationSet.option('--command <name:description>', 'repeatable', collect, [] as string[]);
  bindCommandAction(automationSet, ctx, handleAutomationSet);
}

/** Register profile and status commands. */
export function registerProfileCommands(program: Command, ctx: CliContext): void {
  const me = applyCommon(program.command('me'), ctx, 'me');
  bindCommandAction(me, ctx, handleMe);
  const meUpdate = applyCommon(me.command('update'), ctx, 'me');
  meUpdate.option('--about <text>');
  meUpdate.option('--address <text>');
  meUpdate.option('--description <text>');
  meUpdate.option('--email <email>');
  meUpdate.option('--vertical <text>');
  meUpdate.option('--photo <url>');
  meUpdate.option('--website <url>', 'repeatable', collect, [] as string[]);
  bindCommandAction(meUpdate, ctx, handleMeUpdate);

  const status = applyCommon(program.command('status'), ctx, 'status');
  bindCommandAction(status, ctx, handleStatus);
}
