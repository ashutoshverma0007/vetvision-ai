import crypto from 'crypto';

type Argon2Module = typeof import('argon2');

let cachedArgon2: Argon2Module | null | undefined;

function getArgon2(): Argon2Module | null {
  if (cachedArgon2 !== undefined) {
    return cachedArgon2;
  }
  try {
    // Lazy-load native addon so serverless cold starts never crash if native binary is absent
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cachedArgon2 = require('argon2') as Argon2Module;
  } catch {
    cachedArgon2 = null;
  }
  return cachedArgon2;
}

function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const argon2 = getArgon2();
  if (argon2) {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4
    });
  }

  // Pure Node.js fallback when native argon2 binding is unavailable
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(password, salt, 32);
  return `$scrypt$N=16384,r=8,p=1$${salt.toString('base64')}$${derived.toString('base64')}`;
}

export async function verifyPassword(storedHash: string, candidate: string): Promise<boolean> {
  if (storedHash.startsWith('$scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 5) return false;
    const salt = Buffer.from(parts[3], 'base64');
    const expected = Buffer.from(parts[4], 'base64');
    const derived = await scryptAsync(candidate, salt, expected.length);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  const argon2 = getArgon2();
  if (!argon2) {
    return false;
  }
  return argon2.verify(storedHash, candidate);
}
