import { createHash, randomBytes } from 'node:crypto';

/** 256 random bits: the QR reveals nothing about the plate or the stay. */
export const generarTokenQr = () => randomBytes(32).toString('base64url');

export const resumenToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export function tokenDeCabecera(authorization?: string): string | null {
  return /^Bearer (\S+)$/.exec(authorization ?? '')?.[1] ?? null;
}
