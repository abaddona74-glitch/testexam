// Process-wide caches kept on `global` so they survive Next.js hot reloads.
// Shapes are loose on purpose (phase 1 of the TS migration); tighten later.

declare global {
  // eslint-disable-next-line no-var
  var mongoose: {
    conn: typeof import('mongoose') | null;
    promise: Promise<typeof import('mongoose')> | null;
  };
  // eslint-disable-next-line no-var
  var _blockedCache: any;
  // eslint-disable-next-line no-var
  var _profanityList: any;
  // eslint-disable-next-line no-var
  var _mutedWordsList: any;
  // eslint-disable-next-line no-var
  var activeSessions: any;
  // eslint-disable-next-line no-var
  var _testAnswersCache: any;
  // eslint-disable-next-line no-var
  var _chatHistory: any;
  // eslint-disable-next-line no-var
  var _chatCooldown: any;
  // eslint-disable-next-line no-var
  var _adminLoginRateLimit: any;
  // eslint-disable-next-line no-var
  var _eventBus: any;
  // eslint-disable-next-line no-var
  var _dosTracker: any;
  // eslint-disable-next-line no-var
  var __examSfxCache: any;
}

export {};
