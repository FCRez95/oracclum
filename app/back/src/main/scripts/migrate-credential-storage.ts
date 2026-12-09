import mysql, { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { hasCredentialEnvelope, readTaboolaCredentials, sealProviderCredential, unsealProviderCredential } from '../../infra/cryptography/provider-credentials'
import { JwtAdapter } from '../../infra/cryptography/jwt-adapter/jwt-adapter'
import env from '../config/env'

const userCredentialFields = ['taboola_info', 'taboola_access_token', 'meta_access_token'] as const
const batchSize = 100

async function prepareSessionColumns (pool: Pool): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>('SHOW COLUMNS FROM Users')
  const columns = new Set(rows.map(row => row.Field))
  if (!columns.has('access_token_expires_at')) {
    await pool.query('ALTER TABLE Users ADD COLUMN access_token_expires_at DATETIME NULL')
  }
  if (!columns.has('meta_pending_oauth')) {
    await pool.query('ALTER TABLE Users ADD COLUMN meta_pending_oauth TEXT NULL')
  }
}

export async function migrateCredentialStorage (pool: Pool, legacyDecoder: JwtAdapter) {
  sealProviderCredential('key check', 'meta_access_token', 0)
  await prepareSessionColumns(pool)

  let lastUser = 0
  let migratedCredentials = 0
  for (;;) {
    const [users] = await pool.execute<RowDataPacket[]>(
      'SELECT id, taboola_info, taboola_access_token, meta_access_token FROM Users WHERE id > ? ORDER BY id LIMIT ' + batchSize,
      [lastUser]
    )
    if (!users.length) break
    for (const user of users) {
      for (const field of userCredentialFields) {
        const original: string | null = user[field]
        if (!original) continue
        if (hasCredentialEnvelope(original)) {
          unsealProviderCredential(original, field, user.id)
          continue
        }
        const value = field === 'taboola_info'
          ? JSON.stringify(await readTaboolaCredentials(original, user.id, legacyDecoder))
          : original
        const ciphertext = sealProviderCredential(value, field, user.id)
        const [result] = await pool.execute<ResultSetHeader>(
          'UPDATE Users SET ' + field + ' = ? WHERE id = ? AND CAST(' + field + ' AS BINARY) = CAST(? AS BINARY)',
          [ciphertext, user.id, original]
        )
        if (result.affectedRows !== 1) throw new Error('Account credential changed during migration')
        migratedCredentials++
      }
      lastUser = user.id
    }
  }

  let lastCampaign = 0
  for (;;) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id_campaign, access_token FROM campaign_meta_access WHERE id_campaign > ? ORDER BY id_campaign LIMIT ' + batchSize,
      [lastCampaign]
    )
    if (!rows.length) break
    for (const row of rows) {
      lastCampaign = row.id_campaign
      if (hasCredentialEnvelope(row.access_token)) {
        unsealProviderCredential(row.access_token, 'pixel_access_token', lastCampaign)
        continue
      }
      const ciphertext = sealProviderCredential(row.access_token, 'pixel_access_token', lastCampaign)
      const [result] = await pool.execute<ResultSetHeader>(
        'UPDATE campaign_meta_access SET access_token = ? WHERE id_campaign = ? AND CAST(access_token AS BINARY) = CAST(? AS BINARY)',
        [ciphertext, lastCampaign, row.access_token]
      )
      if (result.affectedRows !== 1) throw new Error('Pixel credential changed during migration')
      migratedCredentials++
    }
  }

  const [revoked] = await pool.execute<ResultSetHeader>(
    'UPDATE Users SET access_token = NULL WHERE access_token IS NOT NULL AND access_token_expires_at IS NULL'
  )
  return { migratedCredentials, revokedLegacySessions: revoked.affectedRows }
}

async function main (): Promise<void> {
  const pool = mysql.createPool(env.db)
  try {
    const result = await migrateCredentialStorage(pool, new JwtAdapter(env.jwtSecret))
    console.log('Credential migration complete', result)
  } catch {
    console.error('Credential migration stopped. Check the encryption key, schema permissions, and legacy JWT key before retrying.')
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}

if (require.main === module) void main()
