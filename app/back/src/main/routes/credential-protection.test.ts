import bcrypt from 'bcrypt'
import express from 'express'
import mysql from 'mysql2'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { JwtAdapter } from '../../infra/cryptography/jwt-adapter/jwt-adapter'
import { unsealProviderCredential } from '../../infra/cryptography/provider-credentials'
import { deleteById, getOne, insertOne, updateById } from '../../infra/db/mysql/mysql-helper'
import { hashSessionToken } from '../../utils/session-token'
import env from '../config/env'
import { migrateCredentialStorage } from '../scripts/migrate-credential-storage'
import accountRoutes from './account-routes'
import internalRoutes from './internal-integrations'

describe('Profile, sessions and provider credentials', () => {
  const pool = mysql.createPool(env.dbTest)
  const legacyDecoder = new JwtAdapter(env.jwtSecret)
  const api = express.Router()
  const app = express()
  const password = 'FixturePassword1!'
  const secret = 'local-fixture-internal-integrations-only'
  const created: number[] = []
  let legacyAccount: { id: number; email: string }
  let legacySession: string

  app.use(express.json())
  accountRoutes(api, pool)
  internalRoutes(api, pool)
  app.use('/api', api)

  async function createAccount () {
    const email = randomUUID() + '@example.test'
    const { insertId: id } = await insertOne(pool, 'Users', {
      email, name: 'Credential fixture', password: await bcrypt.hash(password, 4), cpfcnpj: '', phone: '', user_type: 'trial'
    })
    created.push(id)
    await insertOne(pool, 'user_consents', { id_user: id, contract_signed: 1 })
    return { id, email }
  }

  async function login (email: string): Promise<string> {
    const res = await request(app).post('/api/login').send({ email, password }).expect(200)
    expect(res.body.accessToken).toMatch(/^s1_[a-f0-9]{64}$/)
    return res.body.accessToken
  }

  async function storedAccount (id: number) {
    const [row] = await getOne(pool, 'Users', 'id', id)
    return row
  }

  beforeAll(async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      PROVIDER_CREDENTIALS_KEY: Buffer.alloc(32, 17).toString('base64'),
      INTERNAL_INTEGRATIONS_SECRET: secret
    })
    legacyAccount = await createAccount()
    const id = legacyAccount.id
    legacySession = await legacyDecoder.encrypt({ id })
    const legacyTaboola = await legacyDecoder.encrypt({ accoutId: 'legacy-fixture', clientId: 'legacy-client', clientSecret: 'legacy-secret' })
    await updateById(pool, 'Users', 'taboola_info', id, legacyTaboola)
    await updateById(pool, 'Users', 'taboola_access_token', id, 'legacy-taboola-token')
    await updateById(pool, 'Users', 'meta_access_token', id, 'legacy-meta-token')
    await updateById(pool, 'Users', 'access_token', id, legacySession)
    const { insertId: campaignId } = await insertOne(pool, 'campaigns', {
      id_user: id, name: 'Credential fixture', link: 'https://example.test', click_auth: randomUUID()
    })
    await insertOne(pool, 'campaign_meta_access', { id_campaign: campaignId, access_token: 'legacy-pixel-token', pixel_id: '1234' })

    await expect(migrateCredentialStorage(pool.promise(), legacyDecoder)).resolves.toEqual({
      migratedCredentials: 4, revokedLegacySessions: 1
    })
    await expect(migrateCredentialStorage(pool.promise(), legacyDecoder)).resolves.toEqual({
      migratedCredentials: 0, revokedLegacySessions: 0
    })
    const [pixel] = await getOne(pool, 'campaign_meta_access', 'id_campaign', campaignId)
    expect(pixel.access_token).toMatch(/^enc:v1\./)
    expect(unsealProviderCredential(pixel.access_token, 'pixel_access_token', campaignId)).toBe('legacy-pixel-token')
  })

  afterAll(async () => {
    try {
      for (const id of created) await deleteById(pool, 'Users', 'id', id)
    } finally {
      jest.restoreAllMocks()
      await pool.promise().end()
    }
  })

  test('rejects legacy tokens and exposes only the active session profile and consent', async () => {
    await request(app).get('/api/session/status').set('x-access-token', legacySession).expect(403)
    const token = await login(legacyAccount.email)
    const profile = { id: legacyAccount.id, name: 'Credential fixture', email: legacyAccount.email,
      user_type: 'trial', allow_clicks: true, phone: '', cpfcnpj: '' }

    await request(app).get('/api/loadUserData').set('x-access-token', token).expect(200, profile)
    await request(app).get('/api/session').set('x-access-token', token)
      .expect('Cache-Control', 'no-store')
      .expect(200, { userData: profile, contract: { id_user: legacyAccount.id, contract_signed: true, signed_at: null } })

    const stored = await storedAccount(legacyAccount.id)
    expect(stored.access_token).toBe(hashSessionToken(token))
    expect(stored.access_token_expires_at.getTime()).toBeGreaterThan(Date.now())
    expect(unsealProviderCredential(stored.taboola_info, 'taboola_info', legacyAccount.id)).toContain('legacy-secret')
    expect(stored.taboola_access_token).toMatch(/^enc:v1\./)
    expect(stored.meta_access_token).toMatch(/^enc:v1\./)

    await updateById(pool, 'Users', 'access_token_expires_at', legacyAccount.id, new Date(2000, 0, 1))
    await request(app).get('/api/session/status').set('x-access-token', token).expect(403)

    const next = await login(legacyAccount.email)
    await request(app).post('/api/logout').set('x-access-token', next).expect(200)
    await request(app).get('/api/session/status').set('x-access-token', next).expect(403)
  })

  test('saves and refreshes Taboola credentials without returning them from public endpoints', async () => {
    const account = await createAccount()
    const token = await login(account.email)
    const provider = jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ access_token: 'fixture-taboola-token' }))
      .mockResolvedValueOnce(Response.json({ access_token: 'refreshed-taboola-token' }))
    try {
      await request(app).post('/api/add-taboola-info').set('x-access-token', token)
        .send({ accountId: 'fixture-account', clientId: 'fixture-client', clientSecret: 'fixture-client-secret' })
        .expect(200, { connected: true })
      await request(app).get('/api/load-taboola-info').set('x-access-token', token).expect(200, { connected: true })

      const internal = () => request(app).post('/api/internal/integrations/taboola/token').set('x-access-token', token)
      await internal().send({ refresh: true }).expect(403)
      expect(provider).toHaveBeenCalledTimes(1)
      await internal().set('x-internal-integrations-secret', secret).send({ refresh: true }).expect(200, {
        accountId: 'fixture-account', accessToken: 'refreshed-taboola-token'
      })
      const stored = await storedAccount(account.id)
      expect(stored.taboola_info).toMatch(/^enc:v1\./)
      expect(stored.taboola_access_token).toMatch(/^enc:v1\./)
      expect(unsealProviderCredential(stored.taboola_access_token, 'taboola_access_token', account.id)).toBe('refreshed-taboola-token')
      expect(() => unsealProviderCredential(stored.taboola_access_token, 'taboola_access_token', legacyAccount.id)).toThrow()
    } finally {
      provider.mockRestore()
    }
  })

  test('binds Meta account selection to the current session and consumes it on successful connection', async () => {
    const account = await createAccount()
    const second = await createAccount()
    const secondToken = await login(second.email)
    const session = await login(account.email)
    const pendingToken = 'fixture-meta-authorization'
    const internal = (method: 'get' | 'post', path: string, sessionToken: string) =>
      request(app)[method]('/api/internal/integrations/meta/' + path)
        .set('x-access-token', sessionToken)
        .set('x-internal-integrations-secret', secret)
    await internal('post', 'pending', session).send({ accessToken: pendingToken }).expect(204)
    expect((await storedAccount(account.id)).meta_pending_oauth).toMatch(/^enc:v1\./)
    await internal('get', 'pending', secondToken).expect(404)
    await request(app).get('/api/internal/integrations/meta/pending').set('x-access-token', session).expect(403)
    const { body: pending } = await internal('get', 'pending', session).expect(200)
    const selected = { account_id: '900000' + account.id, name: 'Fixture Ads' }
    const body = { pendingId: pending.id, account: selected }
    await internal('post', 'connect', secondToken).send(body).expect(409)
    await internal('post', 'connect', session).send(body).expect(204)
    await internal('post', 'connect', session).send(body).expect(409)
    await request(app).get('/api/load-meta-info').set('x-access-token', session).expect(200, {
      connected: true, allowed_accounts: [selected]
    })
    await internal('get', 'token', session).expect(200, { accessToken: pendingToken, accountIds: [selected.account_id] })
    expect((await storedAccount(account.id)).meta_access_token).toMatch(/^enc:v1\./)
    expect((await storedAccount(account.id)).meta_pending_oauth).toBeNull()

    await internal('post', 'pending', session).send({ accessToken: 'second-fixture-meta-authorization' }).expect(204)
    const next = await login(account.email)
    await internal('get', 'pending', session).expect(403)
    await internal('get', 'pending', next).expect(404)
  })
})
