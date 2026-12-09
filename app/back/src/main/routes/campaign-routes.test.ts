/* eslint-disable no-undef */
import express from 'express'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { connection } from '../config/app'
import setUpRoutes from '../config/routes'
import setUpMiddlewares from '../config/middlewares'
import env from '../config/env'
import mysql from 'mysql2'
import { deleteById, getOne, insertOne } from '../../infra/db/mysql/mysql-helper'
import { issueSessionToken } from '../../utils/session-token'
import { AccountMySqlRepository } from '../../infra/db/mysql/account/account-mysql-repository'

describe('Campaign Routes', () => {
  afterAll(() => {
    testConnection.end()
    connection.end()
  })

  const testConnection = mysql.createPool(env.dbTest)
  const app1 = express()
  setUpMiddlewares(app1)
  setUpRoutes(app1, testConnection)

  describe('POST - /add-campaign', () => {
    test('Should return 200 on signup success', async () => {
      const result = await insertOne(testConnection, 'Users', {
        name: 'valid_name',
        email: 'mail5@mail.com',
        password: 'valid5_password',
        user_type: 'cli',
      })
      const id = result.insertId
      const accessToken = issueSessionToken()
      await new AccountMySqlRepository(testConnection).updateAccessTokenIfPasswordMatches(id, accessToken, 'valid5_password')

      await request(app1)
        .post('/api/add-campaign')
        .set('x-access-token', accessToken)
        .send({
          name: 'any_name',
          link: 'any_link',
          ad_provider: 'any_provider',
          sub_account: 'sub_conta'
        })
        .expect(200)
    })
  })

  describe('GET - /delete-campaign', () => {
    test('Should return 200 on load ads summary success', async () => {
      const user = await insertOne(testConnection, 'Users', {
        name: 'any_name',
        email: 'any_mail@email.com',
        password: 'any_password',
        user_type: 'any_role'
      })
      const id = user.insertId
      const accessToken = issueSessionToken()
      await new AccountMySqlRepository(testConnection).updateAccessTokenIfPasswordMatches(id, accessToken, 'any_password')

      const campaign = await insertOne(testConnection, 'campaigns', {
        name: 'any_name',
        link: 'any_link',
        id_user: user.insertId,
        click_auth: 'click_auth',
      })

      await insertOne(testConnection, 'clicks_taboola', {
        id_click: 'any_click',
        id_campaign: campaign.insertId,
        id_ads_taboola: 222,
        id_site: 'any_id',
        site: 'any_site',
        step_1: 1,
        step_2: 1,
        step_3: 1,
        checkout: 1,
        revenue: 10.0
      })

      await request(app1)
        .post(`/api/delete-campaign`)
        .set('x-access-token', accessToken)
        .send({
          idCampaign: campaign.insertId
        })
        .expect(200)
    })
  })
  describe('Campaign edit ownership', () => {
    const editorIds: number[] = []

    const createEditor = async () => {
      const { insertId: id } = await insertOne(testConnection, 'Users', {
        name: 'Campaign editor',
        email: `${randomUUID()}@example.test`,
        password: 'fixture_password',
        cpfcnpj: '',
        phone: '',
        user_type: 'trial'
      })
      editorIds.push(id)
      const accessToken = issueSessionToken()
      await new AccountMySqlRepository(testConnection).updateAccessTokenIfPasswordMatches(id, accessToken, 'fixture_password')
      await insertOne(testConnection, 'user_consents', { id_user: id, contract_signed: 1 })
      return { id, accessToken }
    }

    afterEach(async () => {
      for (const id of editorIds.splice(0)) {
        await deleteById(testConnection, 'Users', 'id', id)
      }
    })

    test.each([
      {
        route: '/api/edit-campaign',
        changes: {
          name: 'Updated campaign',
          link: 'https://example.test/updated',
          ad_provider: 'taboola',
          external_id: '123'
        }
      },
      {
        route: '/api/edit-campaign-link',
        changes: { link: 'https://example.test/updated-link' }
      }
    ])('should allow only the owner to use $route', async ({ route, changes }) => {
      const owner = await createEditor()
      const otherEditor = await createEditor()
      const { insertId: idCampaign } = await insertOne(testConnection, 'campaigns', {
        name: 'Original campaign',
        link: 'https://example.test/original',
        id_user: owner.id,
        click_auth: randomUUID()
      })
      const original = await getOne(testConnection, 'campaigns', 'id', idCampaign)
      const edit = { idCampaign, ...changes }

      await request(app1).post(route)
        .set('x-access-token', otherEditor.accessToken)
        .send(edit)
        .expect(404, { error: 'Campaign not found' })
      expect(await getOne(testConnection, 'campaigns', 'id', idCampaign)).toEqual(original)

      await request(app1).post(route)
        .set('x-access-token', owner.accessToken)
        .send({ ...edit, idCampaign: 0 })
        .expect(404, { error: 'Campaign not found' })

      await request(app1).post(route)
        .set('x-access-token', owner.accessToken)
        .send(edit)
        .expect(200)
      const [updated] = await getOne(testConnection, 'campaigns', 'id', idCampaign)
      expect(updated).toMatchObject({ ...changes, id_user: owner.id })

      await request(app1).post(route)
        .set('x-access-token', owner.accessToken)
        .send(edit)
        .expect(200)
    })
  })
})
