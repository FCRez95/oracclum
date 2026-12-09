import { randomUUID } from 'node:crypto'
import express from 'express'
import { issueSessionToken } from '../../utils/session-token'
import { AccountMySqlRepository } from '../../infra/db/mysql/account/account-mysql-repository'
import mysql from 'mysql2'
import request from 'supertest'
import { deleteById, insertOne } from '../../infra/db/mysql/mysql-helper'
import { MetaRepository } from '../../infra/external-apis/meta/meta-repository'
import { TaboolaRepository } from '../../infra/external-apis/taboola/taboola-repository'
import env from '../config/env'
import adsRoutes from './ads-routes'
import campaignRoutes from './campaign-routes'

const taboolaAd = {
  id_taboola: 4321,
  title: 'Fixture ad',
  thumbnail: '',
  clicks: 1,
  expenses: 1,
  cpc: 1,
  vcpm: 1,
  vctr: 1
}
const metaAd = {
  id_meta: '5432',
  name: 'Fixture ad',
  clicks: 1,
  expenses: 1,
  cpc: 1,
  vcpm: 1,
  vctr: 1
}
const metaAdSet = { ...metaAd, id_meta: '6543', name: 'Fixture ad set' }

type Provider = 'taboola' | 'meta'

type Report = {
  name: string
  endpoint: string
  provider: Provider
  adId?: string
  deniedStatus: number
}

const reports: Report[] = [
  { name: 'Taboola ad detail', endpoint: 'load-ad-summary', provider: 'taboola', adId: String(taboolaAd.id_taboola), deniedStatus: 401 },
  { name: 'Taboola ad list', endpoint: 'load-ads-summary', provider: 'taboola', deniedStatus: 200 },
  { name: 'Meta ad detail', endpoint: 'load-one-meta-ad', provider: 'meta', adId: metaAd.id_meta, deniedStatus: 401 },
  { name: 'Meta ad list', endpoint: 'load-all-meta-ads', provider: 'meta', deniedStatus: 401 },
  { name: 'Meta ad-set list', endpoint: 'load-all-meta-adsets', provider: 'meta', deniedStatus: 401 }
]

function reportPath(report: Report, campaignId: number, period: string): string {
  const segments = ['', 'api', report.endpoint, String(campaignId)]
  if (report.adId) segments.push(report.adId)
  return [...segments, encodeURIComponent(period)].join('/')
}

describe('Reporting tenant isolation', () => {
  const pool = mysql.createPool(env.dbTest)
  const app = express()
  const router = express.Router()
  campaignRoutes(router, pool)
  adsRoutes(router, pool)
  app.use('/api', router)

  const accountIds: number[] = []

  async function createCampaign(ownerId: number, provider: Provider) {
    const { insertId } = await insertOne(pool, 'campaigns', {
      id_user: ownerId,
      name: 'Reporting fixture',
      link: 'https://example.test/fixture',
      click_auth: randomUUID(),
      ad_provider: provider,
      external_id: String(ownerId)
    })
    return Number(insertId)
  }

  async function createAccount(revenue: number) {
    const { insertId: id } = await insertOne(pool, 'Users', {
      name: 'Reporting fixture',
      email: randomUUID() + '@example.test',
      password: 'fixture_password',
      cpfcnpj: '',
      phone: '',
      user_type: 'trial'
    })
    accountIds.push(id)
    const accessToken = issueSessionToken()
    await new AccountMySqlRepository(pool).updateAccessTokenIfPasswordMatches(id, accessToken, 'fixture_password')
    await insertOne(pool, 'user_consents', { id_user: id, contract_signed: 1 })

    const taboolaId = await createCampaign(id, 'taboola')
    const taboolaClick = randomUUID()
    await insertOne(pool, 'clicks_taboola', {
      id_click: taboolaClick,
      id_campaign: taboolaId,
      id_ads_taboola: String(taboolaAd.id_taboola),
      checkout: 1,
      revenue
    })
    await insertOne(pool, 'clicks_taboola', {
      id_click: randomUUID(),
      id_campaign: taboolaId,
      id_ads_taboola: '9999',
      checkout: 1,
      revenue: 50
    })

    const metaId = await createCampaign(id, 'meta')
    const metaClick = randomUUID()
    await insertOne(pool, 'clicks_meta', {
      id_click: metaClick,
      id_campaign: metaId,
      id_ad_meta: metaAd.id_meta,
      id_ad_set: metaAdSet.id_meta,
      checkout: 1,
      revenue
    })
    await insertOne(pool, 'clicks_meta', {
      id_click: randomUUID(),
      id_campaign: metaId,
      id_ad_meta: '7777',
      id_ad_set: '8888',
      checkout: 1,
      revenue: 50
    })

    return {
      accessToken,
      campaigns: {
        taboola: { id: taboolaId, clickId: taboolaClick },
        meta: { id: metaId, clickId: metaClick }
      },
      revenue
    }
  }

  type Account = Awaited<ReturnType<typeof createAccount>>
  let first: Account
  let second: Account

  beforeAll(async () => {
    jest.spyOn(TaboolaRepository.prototype, 'getExternalAdInfo').mockResolvedValue(taboolaAd)
    jest.spyOn(TaboolaRepository.prototype, 'getExternalAdInfoByDateRange').mockResolvedValue(taboolaAd)
    jest.spyOn(TaboolaRepository.prototype, 'getExternalAdsInfo').mockResolvedValue([taboolaAd])
    jest.spyOn(TaboolaRepository.prototype, 'getExternalAdsInfoByDateRange').mockResolvedValue([taboolaAd])
    jest.spyOn(MetaRepository.prototype, 'getMetaAdInfo').mockResolvedValue(metaAd)
    jest.spyOn(MetaRepository.prototype, 'getMetaAdInfoByDateRange').mockResolvedValue(metaAd)
    jest.spyOn(MetaRepository.prototype, 'getMetaAdsInfo').mockResolvedValue([metaAd])
    jest.spyOn(MetaRepository.prototype, 'getMetaAdsInfoByDateRange').mockResolvedValue([metaAd])
    jest.spyOn(MetaRepository.prototype, 'getMetaAdSetsInfo').mockResolvedValue([metaAdSet])
    jest.spyOn(MetaRepository.prototype, 'getMetaAdSetsInfoByDateRange').mockResolvedValue([metaAdSet])

    first = await createAccount(19)
    second = await createAccount(37)
  })

  afterAll(async () => {
    try {
      for (const id of accountIds) {
        await deleteById(pool, 'Users', 'id', id)
      }
    } finally {
      jest.restoreAllMocks()
      await pool.promise().end()
    }
  })

  test.each([
    { provider: 'taboola', endpoint: 'click' },
    { provider: 'meta', endpoint: 'click-meta' }
  ] as const)('$provider clicks are visible only to the owning account', async ({ provider, endpoint }) => {
    for (const account of [first, second]) {
      const campaign = account.campaigns[provider]
      const response = await request(app).get('/api/' + endpoint + '/' + campaign.clickId)
        .set('x-access-token', account.accessToken)
        .expect(200)
      expect(response.body).toMatchObject({ id_click: campaign.clickId, id_campaign: campaign.id })
      expect(Number(response.body.revenue)).toBe(account.revenue)
    }

    await request(app).get('/api/' + endpoint + '/' + first.campaigns[provider].clickId)
      .set('x-access-token', second.accessToken)
      .expect(404, { error: 'Click not found' })
    await request(app).get('/api/' + endpoint + '/' + randomUUID())
      .set('x-access-token', second.accessToken)
      .expect(404, { error: 'Click not found' })
  })

  const dayBefore = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
  const dayAfter = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

  describe.each([
    { window: 'day filter', period: '0' },
    { window: 'custom date range', period: dayBefore + '|' + dayAfter }
  ])('$window', ({ period }) => {
    test.each(reports)('$name uses only the authorized campaign', async (report) => {
      for (const account of [first, second]) {
        const response = await request(app).get(reportPath(report, account.campaigns[report.provider].id, period))
          .set('x-access-token', account.accessToken)
          .expect(200)
        const summary = Array.isArray(response.body) ? response.body[0].summary : response.body
        expect(Number(summary.revenue)).toBe(account.revenue)
        expect(Number(summary.checkout)).toBe(1)
        expect(Number(summary.sales)).toBe(1)
      }

      const denied = await request(app).get(reportPath(report, first.campaigns[report.provider].id, period))
        .set('x-access-token', second.accessToken)
        .expect(report.deniedStatus)
      if (report.deniedStatus === 200) expect(denied.body).toEqual([])
    })
  })
})
