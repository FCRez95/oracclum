import { AddAccountRepository } from '../../../../data/protocols/db/account/add-account-repository'
import { AddAccountModel } from '../../../../domain/usecases/account/add-account'
import { AccountModel } from '../../../../domain/models/account'
import { EnrichedAccountModel } from '../../../../domain/models/enriched-account'
import { insertOne, getOne, updateById, runQuery } from '../mysql-helper'
import { mapCreatedAccount } from './account-mysql-repository-helper'
import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2'
import { PoolConnection } from 'mysql2/promise'
import { LoadAccountByEmailRepository } from '../../../../data/protocols/db/account/load-account-by-email-repository'
import { RevokeAccessTokenRepository, UpdateAccessTokenForPasswordRepository } from '../../../../data/protocols/db/account/update-access-token-repository'
import { LoadAccountByTokenRepository } from '../../../../data/protocols/db/account/load-account-by-token-repository'
import { ChangePassRepository } from '../../../../data/protocols/db/account/change-pass-repository'
import { AddTaboolaInfoRepository } from '../../../../data/protocols/db/account/add-taboola-info-repository'
import { UpdateByIdRepository } from '../../../../data/protocols/db/account/update-by-id-repository'
import { LoadAllAccountsRepository } from '../../../../data/protocols/db/account/load-all-accounts-repository'
import { LoadEnrichedAccountByIdRepository } from '../../../../data/protocols/db/account/load-enriched-account-by-id-repository'
import { LoadAccountByIdRepository } from '../../../../data/protocols/db/account/load-account-by-id-repository'
import { DeleteAccountRepository } from '../../../../data/protocols/db/account/delete-account-repository'
import { hashSessionToken } from '../../../../utils/session-token'
import { sealProviderCredential } from '../../../cryptography/provider-credentials'
import { TaboolaCredentials } from '../../../../domain/models/taboola-account-info'
import { AllowedMetaAccount, PendingMetaConnection } from '../../../../domain/usecases/integrations/add-meta-info'
import { SaveMetaConnectionRepository } from '../../../../data/protocols/db/account/save-meta-connection-repository'
import { ProviderAccountInUseError } from '../../../../presentation/errors'

export class AccountMySqlRepository implements AddAccountRepository, LoadAccountByEmailRepository,
  RevokeAccessTokenRepository, UpdateAccessTokenForPasswordRepository, LoadAccountByTokenRepository, ChangePassRepository, AddTaboolaInfoRepository,
  UpdateByIdRepository, LoadAllAccountsRepository, LoadEnrichedAccountByIdRepository, LoadAccountByIdRepository,
  DeleteAccountRepository, SaveMetaConnectionRepository {
  public readonly connectionPool: Pool

  constructor (pool: Pool) {
    this.connectionPool = pool
  }

  async add (accountData: AddAccountModel): Promise<AccountModel> {
    const result = await insertOne(this.connectionPool, 'Users', accountData)
    return mapCreatedAccount(accountData, result.insertId)
  }

  async changePassword (idUser: number, currentHash: string, newHash: string): Promise<boolean> {
    const [result] = await this.connectionPool.promise().execute<ResultSetHeader>(
      'UPDATE Users SET password = ?, access_token = NULL, access_token_expires_at = NULL, meta_pending_oauth = NULL WHERE id = ? AND CAST(password AS BINARY) = CAST(? AS BINARY)',
      [newHash, idUser, currentHash]
    )
    return result.affectedRows === 1
  }

  async loadByEmail (email: string): Promise<AccountModel> {
    const result = await getOne(this.connectionPool, 'Users', 'email', email)
    return result[0]
  }

  async loadById (id: number): Promise<AccountModel> {
    const result = await getOne(this.connectionPool, 'Users', 'id', id)
    return result[0]
  }

  async updateById(id: number, columnToUpdate: string, value: string): Promise<void> {
    if (columnToUpdate === 'meta_access_token') {
      await this.connectionPool.promise().execute(
        'UPDATE Users SET meta_access_token = ?, meta_pending_oauth = NULL WHERE id = ?',
        [value ? sealProviderCredential(value, 'meta_access_token', id) : null, id]
      )
      return
    }
    await updateById(this.connectionPool, 'Users', columnToUpdate, id, value)
  }

  async revokeAccessToken (id: number, accessToken: string): Promise<void> {
    const tokenHash = hashSessionToken(accessToken)
    if (!tokenHash) return

    await this.connectionPool.promise().execute(
      'UPDATE Users SET access_token = NULL, access_token_expires_at = NULL, meta_pending_oauth = NULL WHERE id = ? AND access_token = ?',
      [id, tokenHash]
    )
  }

  async updateAccessTokenIfPasswordMatches (id: number, accessToken: string, passwordHash: string): Promise<boolean> {
    const tokenHash = hashSessionToken(accessToken)
    if (!tokenHash) return false

    const [result] = await this.connectionPool.promise().execute<ResultSetHeader>(
      'UPDATE Users SET access_token = ?, access_token_expires_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 7 DAY), meta_pending_oauth = NULL WHERE id = ? AND CAST(password AS BINARY) = CAST(? AS BINARY)',
      [tokenHash, id, passwordHash]
    )
    return result.affectedRows === 1
  }

  async loadByToken (token: string, role?: string): Promise<AccountModel> {
    const tokenHash = hashSessionToken(token)
    if (!tokenHash) return null

    const [[account]] = await this.connectionPool.promise().execute<RowDataPacket[]>(
      'SELECT * FROM Users WHERE access_token = ? AND access_token_expires_at > CURRENT_TIMESTAMP LIMIT 1',
      [tokenHash])
    if (!account || (role && role !== account.user_type)) return null
    return account as AccountModel
  }

  async addTaboolaInfo (idUser: number, credentials: TaboolaCredentials, accessToken: string): Promise<void> {
    const encryptedInfo = sealProviderCredential(JSON.stringify(credentials), 'taboola_info', idUser)
    const encryptedToken = sealProviderCredential(accessToken, 'taboola_access_token', idUser)
    await this.saveProviderConnection(idUser, async connection => {
      await connection.execute(
        'INSERT INTO used_taboola_accounts (id_user, taboola_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE taboola_id = taboola_id',
        [idUser, credentials.accoutId]
      )
      const [[binding]] = await connection.execute<RowDataPacket[]>(
        'SELECT id_user FROM used_taboola_accounts WHERE taboola_id = ? FOR UPDATE', [credentials.accoutId]
      )
      if (binding.id_user !== idUser) throw new ProviderAccountInUseError()

      await connection.execute(
        'UPDATE Users SET taboola_info = ?, taboola_access_token = ? WHERE id = ?',
        [encryptedInfo, encryptedToken, idUser]
      )
    })
  }

  async saveMetaConnection (idUser: number, accessToken: string, accounts: AllowedMetaAccount[], pending?: PendingMetaConnection): Promise<boolean> {
    const encrypted = sealProviderCredential(accessToken, 'meta_access_token', idUser)
    const entries = new Map(accounts.map(account => [account.account_id, account.name]))
    return this.saveProviderConnection(idUser, async connection => {
      if (pending) {
        if (pending.expiresAt <= Date.now()) return false
        const [result] = await connection.execute<ResultSetHeader>(
          'UPDATE Users SET meta_access_token = ?, meta_pending_oauth = NULL WHERE id = ? AND access_token = ? AND access_token_expires_at > CURRENT_TIMESTAMP AND CAST(meta_pending_oauth AS BINARY) = CAST(? AS BINARY)',
          [encrypted, idUser, hashSessionToken(pending.sessionToken), pending.encryptedAuthorization]
        )
        if (result.affectedRows !== 1) return false
      } else {
        await connection.execute('UPDATE Users SET meta_access_token = ? WHERE id = ?', [encrypted, idUser])
      }

      await connection.execute('DELETE FROM allowed_meta_account WHERE id_user = ?', [idUser])
      for (const accountId of [...entries.keys()].sort()) {
        await connection.execute(
          'INSERT INTO used_meta_accounts (id_user, meta_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE meta_id = meta_id',
          [idUser, accountId]
        )
        const [[binding]] = await connection.execute<RowDataPacket[]>(
          'SELECT id_user FROM used_meta_accounts WHERE meta_id = ? FOR UPDATE', [accountId]
        )
        if (binding.id_user !== idUser) throw new ProviderAccountInUseError()

        await connection.execute('INSERT INTO allowed_meta_account (id_user, account_id, name) VALUES (?, ?, ?)',
          [idUser, accountId, entries.get(accountId)])
      }
      return true
    })
  }

  private async saveProviderConnection<T> (idUser: number, save: (connection: PoolConnection) => Promise<T>): Promise<T> {
    const connection = await this.connectionPool.promise().getConnection()
    try {
      await connection.beginTransaction()
      const [[account]] = await connection.execute<RowDataPacket[]>('SELECT id FROM Users WHERE id = ? FOR UPDATE', [idUser])
      if (!account) throw new Error('Account unavailable')
      const result = await save(connection)
      await connection.commit()
      return result
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  }

  async saveTaboolaAccessToken (idUser: number, accessToken: string, storedConfig: string): Promise<boolean> {
    const encryptedToken = sealProviderCredential(accessToken, 'taboola_access_token', idUser)
    const [result] = await this.connectionPool.promise().execute<ResultSetHeader>(
      'UPDATE Users SET taboola_access_token = ? WHERE id = ? AND CAST(taboola_info AS BINARY) = CAST(? AS BINARY)',
      [encryptedToken, idUser, storedConfig]
    )
    return result.affectedRows === 1
  }

  async loadAccounts(): Promise<EnrichedAccountModel[]> {
    const query = `
      WITH user_periods AS (
        SELECT
          u.id, u.name, u.email, u.phone, u.cpfcnpj, u.user_type, u.allow_clicks,
          COALESCE(uc.contract_signed, 0) AS contract_signed,
          uc.signed_at,
          uc.ip_address,
          CASE
            WHEN uc.signed_at IS NULL THEN NULL
            WHEN CURDATE() >= DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0')))
            THEN DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0')))
            ELSE DATE(CONCAT(YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)), '-',
              LPAD(MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)))), 2, '0')))
          END AS period_start,
          CASE
            WHEN uc.signed_at IS NULL THEN NULL
            WHEN CURDATE() >= DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0')))
            THEN DATE_SUB(DATE(CONCAT(YEAR(DATE_ADD(CURDATE(), INTERVAL 1 MONTH)), '-',
              LPAD(MONTH(DATE_ADD(CURDATE(), INTERVAL 1 MONTH)), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(DATE_ADD(CURDATE(), INTERVAL 1 MONTH)))), 2, '0'))), INTERVAL 1 DAY)
            ELSE DATE_SUB(DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0'))), INTERVAL 1 DAY)
          END AS period_end
        FROM Users u
        LEFT JOIN user_consents uc ON u.id = uc.id_user
      )
      SELECT
        up.id, up.name, up.email, up.phone, up.cpfcnpj, up.user_type, up.allow_clicks,
        up.contract_signed, up.signed_at, up.ip_address,
        (
          SELECT COALESCE(SUM(sub.clicks), 0) FROM (
            SELECT COUNT(*) as clicks FROM campaigns c
            JOIN clicks_taboola ct ON c.id = ct.id_campaign
            WHERE c.id_user = up.id AND ct.created_at >= up.period_start AND ct.created_at <= up.period_end
            UNION ALL
            SELECT COUNT(*) FROM campaigns c
            JOIN clicks_meta cm ON c.id = cm.id_campaign
            WHERE c.id_user = up.id AND cm.created_at >= up.period_start AND cm.created_at <= up.period_end
          ) sub
        ) AS total_clicks,
        (
          SELECT COALESCE(SUM(sub.revenue), 0) FROM (
            SELECT COALESCE(SUM(ct.revenue), 0) as revenue FROM campaigns c
            JOIN clicks_taboola ct ON c.id = ct.id_campaign
            WHERE c.id_user = up.id AND ct.created_at >= up.period_start AND ct.created_at <= up.period_end
            UNION ALL
            SELECT COALESCE(SUM(cm.revenue), 0) FROM campaigns c
            JOIN clicks_meta cm ON c.id = cm.id_campaign
            WHERE c.id_user = up.id AND cm.created_at >= up.period_start AND cm.created_at <= up.period_end
          ) sub
        ) AS total_revenue,
        (
          SELECT COALESCE(SUM(sub.sales), 0) FROM (
            SELECT COUNT(*) as sales FROM campaigns c
            JOIN clicks_taboola ct ON c.id = ct.id_campaign
            WHERE c.id_user = up.id AND ct.created_at >= up.period_start AND ct.created_at <= up.period_end AND ct.revenue > 0
            UNION ALL
            SELECT COUNT(*) FROM campaigns c
            JOIN clicks_meta cm ON c.id = cm.id_campaign
            WHERE c.id_user = up.id AND cm.created_at >= up.period_start AND cm.created_at <= up.period_end AND cm.revenue > 0
          ) sub
        ) AS total_sales
      FROM user_periods up
    `
    const results = await runQuery(this.connectionPool, query)
    return results.map(row => ({
      ...row,
      contract_signed: Boolean(row.contract_signed)
    }))
  }

  async loadEnrichedAccountById(id: number): Promise<EnrichedAccountModel> {
    const query = `
      WITH user_periods AS (
        SELECT
          u.id, u.name, u.email, u.phone, u.cpfcnpj, u.user_type, u.allow_clicks,
          COALESCE(uc.contract_signed, 0) AS contract_signed,
          uc.signed_at,
          uc.ip_address,
          CASE
            WHEN uc.signed_at IS NULL THEN NULL
            WHEN CURDATE() >= DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0')))
            THEN DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0')))
            ELSE DATE(CONCAT(YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)), '-',
              LPAD(MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)))), 2, '0')))
          END AS period_start,
          CASE
            WHEN uc.signed_at IS NULL THEN NULL
            WHEN CURDATE() >= DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0')))
            THEN DATE_SUB(DATE(CONCAT(YEAR(DATE_ADD(CURDATE(), INTERVAL 1 MONTH)), '-',
              LPAD(MONTH(DATE_ADD(CURDATE(), INTERVAL 1 MONTH)), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(DATE_ADD(CURDATE(), INTERVAL 1 MONTH)))), 2, '0'))), INTERVAL 1 DAY)
            ELSE DATE_SUB(DATE(CONCAT(YEAR(CURDATE()), '-',
              LPAD(MONTH(CURDATE()), 2, '0'), '-',
              LPAD(LEAST(DAY(uc.signed_at), DAY(LAST_DAY(CURDATE()))), 2, '0'))), INTERVAL 1 DAY)
          END AS period_end
        FROM Users u
        LEFT JOIN user_consents uc ON u.id = uc.id_user
        WHERE u.id = ?
      )
      SELECT
        up.id, up.name, up.email, up.phone, up.cpfcnpj, up.user_type, up.allow_clicks,
        up.contract_signed, up.signed_at, up.ip_address,
        (
          SELECT COALESCE(SUM(sub.clicks), 0) FROM (
            SELECT COUNT(*) as clicks FROM campaigns c
            JOIN clicks_taboola ct ON c.id = ct.id_campaign
            WHERE c.id_user = up.id AND ct.created_at >= up.period_start AND ct.created_at <= up.period_end
            UNION ALL
            SELECT COUNT(*) FROM campaigns c
            JOIN clicks_meta cm ON c.id = cm.id_campaign
            WHERE c.id_user = up.id AND cm.created_at >= up.period_start AND cm.created_at <= up.period_end
          ) sub
        ) AS total_clicks,
        (
          SELECT COALESCE(SUM(sub.revenue), 0) FROM (
            SELECT COALESCE(SUM(ct.revenue), 0) as revenue FROM campaigns c
            JOIN clicks_taboola ct ON c.id = ct.id_campaign
            WHERE c.id_user = up.id AND ct.created_at >= up.period_start AND ct.created_at <= up.period_end
            UNION ALL
            SELECT COALESCE(SUM(cm.revenue), 0) FROM campaigns c
            JOIN clicks_meta cm ON c.id = cm.id_campaign
            WHERE c.id_user = up.id AND cm.created_at >= up.period_start AND cm.created_at <= up.period_end
          ) sub
        ) AS total_revenue,
        (
          SELECT COALESCE(SUM(sub.sales), 0) FROM (
            SELECT COUNT(*) as sales FROM campaigns c
            JOIN clicks_taboola ct ON c.id = ct.id_campaign
            WHERE c.id_user = up.id AND ct.created_at >= up.period_start AND ct.created_at <= up.period_end AND ct.revenue > 0
            UNION ALL
            SELECT COUNT(*) FROM campaigns c
            JOIN clicks_meta cm ON c.id = cm.id_campaign
            WHERE c.id_user = up.id AND cm.created_at >= up.period_start AND cm.created_at <= up.period_end AND cm.revenue > 0
          ) sub
        ) AS total_sales
      FROM user_periods up
    `
    const results = await runQuery(this.connectionPool, query, [id])
    if (!results.length) return null
    return {
      ...results[0],
      contract_signed: Boolean(results[0].contract_signed)
    }
  }

  async deleteAccount (idUser: number): Promise<void> {
    await runQuery(this.connectionPool, 'DELETE FROM Users WHERE id = ?', [idUser])
  }
}
