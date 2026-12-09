import { randomUUID } from 'node:crypto'
import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2'
import { sealProviderCredential, unsealProviderCredential } from '../../../cryptography/provider-credentials'
import { hashSessionToken } from '../../../../utils/session-token'

export class PendingMetaAuthorization {
  constructor (private readonly pool: Pool) {}

  async store (idUser: number, sessionToken: string, accessToken: string): Promise<boolean> {
    const sessionHash = hashSessionToken(sessionToken)
    const data = { id: randomUUID(), accessToken, expiresAt: Date.now() + 5 * 60_000 }
    const encrypted = sealProviderCredential(JSON.stringify(data), 'meta_pending_oauth', idUser)

    const [result] = await this.pool.promise().execute<ResultSetHeader>(
      'UPDATE Users SET meta_pending_oauth = ? WHERE id = ? AND access_token = ? AND access_token_expires_at > CURRENT_TIMESTAMP',
      [encrypted, idUser, sessionHash]
    )
    return result.affectedRows === 1
  }

  async load (idUser: number, sessionToken: string) {
    const [[row]] = await this.pool.promise().execute<RowDataPacket[]>(
      'SELECT meta_pending_oauth FROM Users WHERE id = ? AND access_token = ? AND access_token_expires_at > CURRENT_TIMESTAMP',
      [idUser, hashSessionToken(sessionToken)]
    )
    if (!row?.meta_pending_oauth) return null

    const data = JSON.parse(unsealProviderCredential(row.meta_pending_oauth, 'meta_pending_oauth', idUser))
    if (typeof data.expiresAt !== 'number' || data.expiresAt <= Date.now()) return null
    return { id: data.id as string, accessToken: data.accessToken as string, expiresAt: data.expiresAt, encrypted: row.meta_pending_oauth as string }
  }
}
