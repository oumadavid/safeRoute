/**
 * PLACEHOLDER WORDING for the WhatsApp screens (Sprint 2).
 *
 * Vanessa owns the words a person sees and Ken owns the screens (docs/sprint-implementation.md).
 * Every string here is a stand-in so the flow works end to end; replace them with the agreed text.
 * The replies people get on WhatsApp itself are in backend/services/whatsappWording.js.
 */
export const whatsappCopy = {
  sectionTitle: 'WhatsApp',
  title: 'WhatsApp alerts',
  notConnected: 'PLACEHOLDER: Connect WhatsApp to get SafeRoute safety messages there.',
  connect: 'PLACEHOLDER: Connect WhatsApp',
  connecting: 'PLACEHOLDER: Creating a code…',
  codeIntro: 'PLACEHOLDER: Send this message to SafeRoute on WhatsApp:',
  openWhatsApp: 'PLACEHOLDER: Open WhatsApp',
  codeExpires: (time: string) => `PLACEHOLDER: The code works once and expires at ${time}.`,
  waiting: 'PLACEHOLDER: Waiting for your message…',
  sandboxNote: 'PLACEHOLDER: Testing on the Twilio Sandbox? Join it first by sending its join code to the same number.',
  connected: (name: string | null) => (name ? `PLACEHOLDER: Connected as ${name}` : 'PLACEHOLDER: Connected'),
  enabledLabel: 'PLACEHOLDER: Safety messages on WhatsApp',
  enabledHelp: 'PLACEHOLDER: Off means SafeRoute sends you nothing on WhatsApp. You can also send STOP or START there.',
  disconnect: 'PLACEHOLDER: Disconnect WhatsApp',
  disconnected: 'PLACEHOLDER: WhatsApp disconnected.',
  saved: 'PLACEHOLDER: WhatsApp setting saved.',
  error: 'PLACEHOLDER: Something went wrong. Try again.',
  tooManyCodes: 'PLACEHOLDER: Too many codes requested. Try again later.',

  contactStatus: {
    not_invited: 'PLACEHOLDER: Not on WhatsApp',
    invited: 'PLACEHOLDER: Invite sent',
    linked: 'PLACEHOLDER: On WhatsApp',
    opted_out: 'PLACEHOLDER: Stopped WhatsApp',
  },
  contactLinkedAs: (name: string) => `PLACEHOLDER: as ${name}`,
  inviteContact: 'PLACEHOLDER: Invite on WhatsApp',
  reinviteContact: 'PLACEHOLDER: New invite',
  inviteReady: 'PLACEHOLDER: Invite ready. Send this to them:',
  shareInvite: 'PLACEHOLDER: Share invite',
  copyInvite: 'PLACEHOLDER: Copy',
  copied: 'PLACEHOLDER: Copied.',
  unlinkContact: 'PLACEHOLDER: Unlink WhatsApp',
  unlinked: (name: string) => `PLACEHOLDER: ${name} is no longer linked on WhatsApp.`,
};
