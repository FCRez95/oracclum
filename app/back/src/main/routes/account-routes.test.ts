/* eslint-disable no-undef */
import express from 'express'
import request from 'supertest'
import { connection } from '../config/app'
import setUpRoutes from '../config/routes'
import setUpMiddlewares from '../config/middlewares'
import env from '../config/env'
import mysql from 'mysql2'
import bcrypt from 'bcrypt'
import { insertOne } from '../../infra/db/mysql/mysql-helper'
import { issueSessionToken } from '../../utils/session-token'
import { AccountMySqlRepository } from '../../infra/db/mysql/account/account-mysql-repository'

describe('Account Routes', () => {
  afterAll(() => {
    testConnection.end()
    connection.end()
  })

  const testConnection = mysql.createPool(env.dbTest)
  const app1 = express()
  setUpMiddlewares(app1)
  setUpRoutes(app1, testConnection)

  describe('POST - /signup', () => {
    test('Should return 200 on signup success', async () => {
      await request(app1)
        .post('/api/signup')
        .send({
          name: 'fabio',
          email: 'fabio5@email.com',
          password: 'fabio123',
          passwordConfirmation: 'fabio123'
        })
        .expect(200)
    })
  })

  describe('POST - /login', () => {
    test('Should return 200 on login success', async () => {
      await request(app1)
        .post('/api/signup')
        .send({
          name: 'any_name',
          email: 'valid_mail@email.com',
          password: 'valid_password',
          passwordConfirmation: 'valid_password'
        })
      await request(app1)
        .post('/api/login')
        .send({
          email: 'valid_mail@email.com',
          password: 'valid_password'
        })
        .expect(200)
    })

    test('Should return 401 if login fails', async () => {
      await request(app1)
        .post('/api/login')
        .send({
          email: 'invalid@email.com',
          password: 'invalid_password'
        })
        .expect(401)
    })
  })

  describe('POST - /logout', () => {
    test('Should return 200 on logout success', async () => {
      const result = await insertOne(testConnection, 'Users', {
        name: 'valid_name',
        email: 'mail10@mail.com',
        password: 'valid5_password',
        user_type: 'cli',
      })
      const id = result.insertId
      const accessToken = issueSessionToken()
      await new AccountMySqlRepository(testConnection).updateAccessTokenIfPasswordMatches(id, accessToken, 'valid5_password')
      await request(app1)
        .post('/api/logout')
        .set('x-access-token', accessToken)
        .send({
          accessToken: accessToken
        })
        .expect(200)
    })
  })

  describe('POST - /change-pass', () => {
    test('requires the current password and revokes the token before a fresh login', async () => {
      const email = 'password-change-fixture@example.com'
      const currentPassword = 'FixturePassword1!'
      const newPassword = 'FixturePassword2!'
      const account = await insertOne(testConnection, 'Users', {
        name: 'Password change fixture',
        email,
        password: await bcrypt.hash(currentPassword, 4),
        cpfcnpj: '',
        phone: '',
        user_type: 'admin'
      })
      await insertOne(testConnection, 'user_consents', {
        id_user: account.insertId,
        contract_signed: 1
      })

      const { body: initialLogin } = await request(app1)
        .post('/api/login').send({ email, password: currentPassword }).expect(200)
      const oldToken: string = initialLogin.accessToken
      const changePassword = () => request(app1).post('/api/change-pass').set('x-access-token', oldToken)
      const sessionStatus = (token: string) => request(app1).get('/api/session/status').set('x-access-token', token)

      await changePassword().send({ newPassword }).expect(400)
      await changePassword().send({ currentPassword: 'IncorrectPassword1!', newPassword }).expect(401)
      await sessionStatus(oldToken).expect(204).expect('Cache-Control', 'no-store')

      await changePassword().send({ currentPassword, newPassword }).expect(200)
      await sessionStatus(oldToken).expect(403)
      await request(app1).get('/api/load-all-users').set('x-access-token', oldToken).expect(403)
      await request(app1).post('/api/login').send({ email, password: currentPassword }).expect(401)

      const { body: freshLogin } = await request(app1)
        .post('/api/login').send({ email, password: newPassword }).expect(200)
      expect(freshLogin.accessToken).not.toBe(oldToken)
      await sessionStatus(freshLogin.accessToken).expect(204)
      await sessionStatus(oldToken).expect(403)
    })
  })

  describe('POST - /add-taboola-info', () => {
    test('Should return 200 on add taboola info success', async () => {
      const result = await insertOne(testConnection, 'Users', {
        name: 'valid_name',
        email: 'mail3333@mail.com',
        password: 'valid5_password',
        user_type: 'cli',
      })
      const id = result.insertId
      const accessToken = issueSessionToken()
      await new AccountMySqlRepository(testConnection).updateAccessTokenIfPasswordMatches(id, accessToken, 'valid5_password')

      await request(app1)
        .post('/api/add-taboola-info')
        .set('x-access-token', accessToken)
        .send({
          accountId: 'any_account',
          clientId: 'any_client',
          clientSecret: 'any_secret'
        })
        .expect(200)
    })
  })
})
