import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Format versions pin verification costs independently of future password policies.
const version = "scrypt-v1";
const format = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{128})$/;
const dummySalt = Buffer.alloc(16);
const dummyKey = Buffer.alloc(64);

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return [version, salt.toString("hex"), key.toString("hex")].join(":");
}

export async function verifyPassword(password: string, stored?: string) {
  const fields = stored && format.exec(stored);
  const salt = fields ? Buffer.from(fields[1], "hex") : dummySalt;
  const expected = fields ? Buffer.from(fields[2], "hex") : dummyKey;
  const matches = timingSafeEqual(await derive(password, salt), expected);
  return Boolean(fields) && matches;
}
