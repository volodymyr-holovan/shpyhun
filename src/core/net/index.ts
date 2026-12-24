/**
 * Online play (docs/concepts/07-online.md). Import this module only with a dynamic `import()` when
 * the player chooses «Грати онлайн» or «Приєднатися», so offline users never download it.
 */
export { OnlineSession, type SessionOptions, type SessionStatus } from './session';
export { newCode, readCode, formatCode, CODE_LENGTH } from '../logic/room-code';
export { newDeviceSecret } from './identity';
export { RELAYS, allRelays } from './relays';
export { actingAdmin, chainHead, isAdmin } from './admin';
export { NET_TIMING } from './timing';
export type { GameRules, Intent, Notice, Pid, RoomState, View } from './types';
