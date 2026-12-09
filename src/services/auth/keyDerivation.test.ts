// R3 #1 §2.2 — keyDerivation unit tests.
import {
  deriveAuthBundle,
  assertKdfParams,
  bytesToBase64,
} from './keyDerivation';

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

describe('deriveAuthBundle', () => {
  // 期望值是舊版 @noble/hashes 算出的結果，對不上代表現有帳號會登不進去
  it('matches keys derived by the previous @noble/hashes implementation', async () => {
    const result = await deriveAuthBundle('測試密碼 abc123', {
      auth_kdf_salt: bytesToBase64(new Uint8Array(16).fill(0xaa)),
      master_key_kdf_salt: bytesToBase64(new Uint8Array(16).fill(0xbb)),
    });

    expect(toHex(result.auth_password_hash)).toBe(
      '7c94a206e6e97c8b175750c5b1b92859047635f5ecb0c4471e98df453176467b',
    );
    expect(toHex(result.master_key)).toBe(
      '8aa9b32fb4892558812eb88d5af1132e29e9da16f900648ed09d74c9ea2ba205',
    );
  });
});

describe('assertKdfParams', () => {
  it('accepts the locked Argon2id baseline params', () => {
    expect(() =>
      assertKdfParams({ m: 65536, t: 3, p: 1, algorithm: 'argon2id' }),
    ).not.toThrow();
  });

  it('rejects downgraded params', () => {
    expect(() =>
      assertKdfParams({ m: 4096, t: 1, p: 1, algorithm: 'argon2id' }),
    ).toThrow(/kdf_params mismatch/);
  });

  it('rejects mismatched parallelism (now p=1; server still declaring p=2)', () => {
    expect(() =>
      assertKdfParams({ m: 65536, t: 3, p: 2, algorithm: 'argon2id' }),
    ).toThrow(/kdf_params mismatch/);
  });

  it('rejects wrong algorithm', () => {
    expect(() =>
      assertKdfParams({ m: 65536, t: 3, p: 1, algorithm: 'pbkdf2' as 'argon2id' }),
    ).toThrow(/kdf_params mismatch/);
  });
});

describe('bytesToBase64', () => {
  it('round-trips through atob', () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 255]);
    const b64 = bytesToBase64(bytes);
    expect(b64).toBe('AQIDBP8=');
  });
});
