import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Decrypter } from '../../data/protocols/criptography/decrypter'
import { TaboolaCredentials } from '../../domain/models/taboola-account-info'

type CredentialField = 'meta_access_token' | 'taboola_access_token' | 'taboola_info' | 'meta_pending_oauth' | 'pixel_access_token'
const version = 'enc:v1'

function encryptionKey (): Buffer {
  const encodedKey = process.env.PROVIDER_CREDENTIALS_KEY ?? ''
  const key = Buffer.from(encodedKey, 'base64')
  if (key.length !== 32 || key.toString('base64') !== encodedKey) {
    throw new Error('PROVIDER_CREDENTIALS_KEY must be a base64-encoded 32-byte key')
  }
  return key
}

function scope (field: CredentialField, id: number): Buffer {
  return Buffer.from(`${version}:${field}:${id}`)
}

export const hasCredentialEnvelope = (value: string): boolean => value?.startsWith('enc:')

export function sealProviderCredential (value: string, field: CredentialField, id: number): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  cipher.setAAD(scope(field, id))
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return [version, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.')
}

export function unsealProviderCredential (value: string, field: CredentialField, id: number): string {
  const [header, encodedIV, encodedTag, encodedData, extra] = value.split('.')
  if (header !== version || !encodedIV || !encodedTag || encodedData === undefined || extra !== undefined) {
    throw new Error('Invalid provider credential envelope')
  }

  const iv = Buffer.from(encodedIV, 'base64url')
  const tag = Buffer.from(encodedTag, 'base64url')
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Invalid provider credential envelope')

  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv)
  decipher.setAAD(scope(field, id))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(Buffer.from(encodedData, 'base64url')), decipher.final()]).toString('utf8')
}

export function readProviderToken (value: string, field: 'meta_access_token' | 'taboola_access_token' | 'pixel_access_token', id: number): string {
  return hasCredentialEnvelope(value) ? unsealProviderCredential(value, field, id) : value
}

export async function readTaboolaCredentials (value: string, id: number, legacyDecoder: Decrypter): Promise<TaboolaCredentials> {
  const credentials = hasCredentialEnvelope(value)
    ? JSON.parse(unsealProviderCredential(value, 'taboola_info', id))
    : await legacyDecoder.decrypt(value)

  if (typeof credentials?.accoutId !== 'string' || typeof credentials.clientId !== 'string' ||
      typeof credentials.clientSecret !== 'string' || !credentials.accoutId || !credentials.clientId || !credentials.clientSecret) {
    throw new Error('Invalid Taboola credentials')
  }

  return { accoutId: credentials.accoutId, clientId: credentials.clientId, clientSecret: credentials.clientSecret }
}
