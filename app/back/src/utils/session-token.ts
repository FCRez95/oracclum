import { createHash, randomBytes } from 'node:crypto'

export const issueSessionToken = (): string => `s1_${randomBytes(32).toString('hex')}`

export const hashSessionToken = (token: string): string | null => {
  if (typeof token !== 'string' || !/^s1_[a-f0-9]{64}$/.test(token)) return null
  return createHash('sha256').update(token).digest('hex')
}
