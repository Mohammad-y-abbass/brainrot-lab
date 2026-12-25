import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const VERSION = 'v1';

/** Encrypts provider keys at rest and signs session cookies. */
export class SecretBox {
  private readonly encryptionKey: Buffer;
  private readonly signingKey: Buffer;

  constructor(master: Buffer) {
    const derive = (purpose: string) =>
      Buffer.from(crypto.hkdfSync('sha256', master, '', `brainrot-lab:${purpose}`, 32));
    this.encryptionKey = derive('encryption');
    this.signingKey = derive('signing');
  }

  /** Uses the given passphrase, or a random key file created on first run. */
  static open(storageDir: string, passphrase: string | null): SecretBox {
    if (passphrase) return new SecretBox(crypto.scryptSync(passphrase, 'brainrot-lab', 32));
    const file = path.join(storageDir, 'secret.key');
    fs.mkdirSync(storageDir, { recursive: true });
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
    }
    const key = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
    if (key.length !== 32) throw new Error(`${file} is damaged. Restore it from a backup.`);
    return new SecretBox(key);
  }

  encrypt(plain: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), body]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.');
  }

  /** Null when the value was encrypted with a different key. */
  decrypt(sealed: string): string | null {
    const [version, iv, tag, body] = sealed.split('.');
    if (version !== VERSION || !iv || !tag || body === undefined) return null;
    try {
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.encryptionKey,
        Buffer.from(iv, 'base64url'),
        { authTagLength: 16 },
      );
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return (
        decipher.update(Buffer.from(body, 'base64url'), undefined, 'utf8') + decipher.final('utf8')
      );
    } catch {
      return null;
    }
  }

  sign(value: string): string {
    return crypto.createHmac('sha256', this.signingKey).update(value).digest('base64url');
  }

  verify(value: string, signature: string): boolean {
    return safeEqual(this.sign(value), signature);
  }
}

/** Constant-time comparison that does not reveal the length either. */
export function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => crypto.createHash('sha256').update(value).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}
