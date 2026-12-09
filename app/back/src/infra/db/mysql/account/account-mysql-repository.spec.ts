import { randomUUID } from 'node:crypto'
import mysql from 'mysql2'
import env from '../../../../main/config/env'
import { issueSessionToken, hashSessionToken } from '../../../../utils/session-token'
import { unsealProviderCredential } from '../../../cryptography/provider-credentials'
import { AccountMySqlRepository } from './account-mysql-repository'
import { deleteById, getOne } from '../mysql-helper'

describe('Account MySQL Repository', () => {
  const pool = mysql.createPool(env.dbTest)
  const sut = new AccountMySqlRepository(pool)
  const createdIds: number[] = []

  async function createAccount () {
    const account = await sut.add({
      name: 'Repository fixture',
      email: randomUUID() + '@example.test',
      password: 'fixture_hash',
      cpfcnpj: '',
      phone: '',
      user_type: 'trial'
    })
    createdIds.push(account.id)
    return account
  }

  afterEach(async () => {
    for (const id of createdIds.splice(0)) await deleteById(pool, 'Users', 'id', id)
    jest.restoreAllMocks()
  })
  afterAll(async () => { await pool.promise().end() })

  test('adds an account and loads it by email', async () => {
    const account = await createAccount()
    expect(account.id).toBeTruthy()
    expect(await sut.loadByEmail(account.email)).toMatchObject({ ...account, allow_clicks: 1 })
    expect(await sut.loadByEmail('missing@example.test')).toBeFalsy()
  })

  test('stores the digest of its active token and checks the requested role', async () => {
    const account = await createAccount()
    const token = issueSessionToken()
    expect(await sut.updateAccessTokenIfPasswordMatches(account.id, token, account.password)).toBe(true)
    const [stored] = await getOne(pool, 'Users', 'id', account.id)
    expect(stored.access_token).toBe(hashSessionToken(token))
    expect(await sut.loadByToken(token)).toMatchObject({ ...account, allow_clicks: 1 })
    expect(await sut.loadByToken(token, 'trial')).toMatchObject({ ...account, allow_clicks: 1 })
    expect(await sut.loadByToken(token, 'admin')).toBeNull()
  })

  test('clears the active session on password change and rejects a concurrent login using the old hash', async () => {
    const account = await createAccount()
    const token = issueSessionToken()
    await expect(sut.updateAccessTokenIfPasswordMatches(account.id, token, account.password)).resolves.toBe(true)

    await expect(sut.changePassword(account.id, account.password, 'replacement_hash')).resolves.toBe(true)
    await expect(sut.changePassword(account.id, account.password, 'stale_replacement')).resolves.toBe(false)
    await expect(sut.updateAccessTokenIfPasswordMatches(account.id, issueSessionToken(), account.password)).resolves.toBe(false)
    expect(await sut.loadByToken(token)).toBeNull()

    const [stored] = await getOne(pool, 'Users', 'id', account.id)
    expect(stored.password).toBe('replacement_hash')
    expect(stored.access_token).toBeNull()
    expect(stored.access_token_expires_at).toBeNull()
  })

  test('leaves a newer session active when the previous token logs out', async () => {
    const account = await createAccount()
    const old = issueSessionToken()
    const current = issueSessionToken()
    await sut.updateAccessTokenIfPasswordMatches(account.id, old, account.password)
    await sut.updateAccessTokenIfPasswordMatches(account.id, current, account.password)

    await sut.revokeAccessToken(account.id, old)
    expect(await sut.loadByToken(current)).toMatchObject({ ...account, allow_clicks: 1 })
    await sut.revokeAccessToken(account.id, current)
    expect(await sut.loadByToken(current)).toBeNull()
  })

  test('stores the Taboola connection securely', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, PROVIDER_CREDENTIALS_KEY: Buffer.alloc(32, 17).toString('base64') })
    const account = await createAccount()
    const credentials = { accoutId: randomUUID(), clientId: 'fixture-id', clientSecret: 'fixture-secret' }
    await sut.addTaboolaInfo(account.id, credentials, 'fixture-provider-token')

    const [stored] = await getOne(pool, 'Users', 'id', account.id)
    expect(stored.taboola_info).toMatch(/^enc:v1\./)
    expect(JSON.parse(unsealProviderCredential(stored.taboola_info, 'taboola_info', account.id))).toEqual(credentials)
    expect(unsealProviderCredential(stored.taboola_access_token, 'taboola_access_token', account.id)).toBe('fixture-provider-token')
  })

  test('lists accounts using the existing summary view', async () => {
    const account = await createAccount()
    expect(await sut.loadAccounts()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: account.id, email: account.email, name: account.name })
    ]))
  })
})
