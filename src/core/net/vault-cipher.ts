/**
 * The vault's real crypto (concept 10 §2.4.1): secp256k1 key pairs and ECDH, HKDF, and the
 * synchronous AEAD of crypto.ts. The simulator uses `FakeCipher` (sim.ts) instead.
 */
import { cryptoU32 } from '../logic/random';
import { derive, ecdhX, fromB64, fromHex, openSync, sealSync, secp, sha256, toB64, toHex, utf8, wrapKey } from './crypto';
import type { VaultCipher } from './vault';

export function realCipher(): VaultCipher {
  return {
    newKey() {
      const sk = secp.utils.randomSecretKey();
      return { sk: toHex(sk), pk: toHex(secp.schnorr.getPublicKey(sk)) };
    },
    pkOf(sk) {
      try {
        return toHex(secp.schnorr.getPublicKey(fromHex(sk)));
      } catch {
        return null;
      }
    },
    shared(sk, pk) {
      try {
        return ecdhX(fromHex(sk), pk);
      } catch {
        return null;
      }
    },
    wrapKey(sk, peer, roomId, a, b) {
      try {
        return wrapKey(fromHex(sk), peer, roomId, a, b, 'vault');
      } catch {
        return null;
      }
    },
    derive: (ikm, label) => derive(ikm, label),
    seal: (key, plain, aad) => toB64(sealSync(key, plain, utf8(aad))),
    open(key, sealed, aad) {
      const b = fromB64(sealed);
      return b ? openSync(key, b, utf8(aad)) : null;
    },
    sign: (sk, msg) => toHex(secp.schnorr.sign(sha256(utf8(msg)), fromHex(sk))),
    verify(pk, msg, sig) {
      try {
        return secp.schnorr.verify(fromHex(sig), sha256(utf8(msg)), fromHex(pk));
      } catch {
        return false;
      }
    },
    random: cryptoU32,
  };
}
