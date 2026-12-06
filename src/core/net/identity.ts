/**
 * Identity in online play (docs/concepts/07-online.md §3): a device secret that never leaves the
 * device, a per-room secp256k1 key derived from it (the same pid on every rejoin, unlinkable
 * across rooms), BIP-340 signatures for Nostr events and the admin chain.
 */
import { bytes, fromHex, hmac, randomBytes, secp, sha256, toHex, utf8 } from './crypto';
import type { Pid, Signer, Verifier } from './types';

export interface Identity {
  pid: Pid;
  secret: Uint8Array<ArrayBuffer>;
  signer: Signer;
}

export function newDeviceSecret(): Uint8Array<ArrayBuffer> {
  return randomBytes(32);
}

export function roomIdentity(deviceSecret: Uint8Array, roomId: string): Identity {
  let sk = bytes(hmac(sha256, deviceSecret, utf8(`shpyhun/room/${roomId}`)));
  // A digest outside 1…n−1 is astronomically rare; hash again rather than bias.
  while (!secp.utils.isValidSecretKey(sk)) sk = bytes(sha256(sk));
  const secret = sk;
  return {
    pid: toHex(secp.schnorr.getPublicKey(secret)),
    secret,
    signer: { sign: (m) => toHex(secp.schnorr.sign(sha256(utf8(m)), secret)) },
  };
}

/** Checks BIP-340 signatures of text messages (the admin chain). */
export const verifier: Verifier = {
  verify(pid, message, sig) {
    try {
      return secp.schnorr.verify(fromHex(sig), sha256(utf8(message)), fromHex(pid));
    } catch {
      return false;
    }
  },
};
