import { createHash, timingSafeEqual } from 'node:crypto'
import { NextFunction, Request, Response, Router } from 'express'
import { Pool } from 'mysql2'
import { MetaAuthorizationExpiredError, ProviderAccountInUseError } from '../../presentation/errors'
import { readProviderToken } from '../../infra/cryptography/provider-credentials'
import { JwtAdapter } from '../../infra/cryptography/jwt-adapter/jwt-adapter'
import { AccountMySqlRepository } from '../../infra/db/mysql/account/account-mysql-repository'
import { AllowedMetaAccountMySqlRepository } from '../../infra/db/mysql/allowed-meta-account/allowed-meta-account-mysql-repository'
import { PendingMetaAuthorization } from '../../infra/db/mysql/account/pending-meta-authorization'
import { TaboolaRepository } from '../../infra/external-apis/taboola/taboola-repository'
import { adptMiddleware } from '../adapters/express-middleware-adapter'
import env from '../config/env'
import { makeAuthMiddleware } from '../factories/middlewares/auth-middleware-factory'
import { makeUserConsentsMiddleware } from '../factories/middlewares/user-consents-middleware-factory'
import { makeDbAddMetaInfo } from '../factories/usecases/add-meta-info/db-add-meta-info-factory'

function requireIntegrationService (req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store')
  const expected = process.env.INTERNAL_INTEGRATIONS_SECRET
  const supplied = req.get('x-internal-integrations-secret')
  const digest = (value: string) => createHash('sha256').update(value).digest()
  if (!expected || !supplied || !timingSafeEqual(digest(expected), digest(supplied))) {
    res.sendStatus(403)
    return
  }
  next()
}

export default (router: Router, pool: Pool) => {
  const auth = adptMiddleware(makeAuthMiddleware(pool))
  const consent = adptMiddleware(makeUserConsentsMiddleware(pool))
  const accounts = new AccountMySqlRepository(pool)
  const allowedMetaAccounts = new AllowedMetaAccountMySqlRepository(pool)
  const taboola = new TaboolaRepository(new JwtAdapter(env.jwtSecret), accounts)
  const pending = new PendingMetaAuthorization(pool)
  const addMetaInfo = makeDbAddMetaInfo(pool)

  const internal = Router()
  internal.use(requireIntegrationService, auth)
  internal.use((req, res, next) => {
    if (req.body.isBackendDemo) {
      res.sendStatus(403)
      return
    }
    next()
  })

  internal.post('/taboola/token', consent, async (req, res) => {
    try {
      const credentials = await taboola.loadCredentials(req.body.idUser, req.body.refresh === true)
      if (!credentials) {
        res.sendStatus(404)
        return
      }
      res.json(credentials)
    } catch {
      res.sendStatus(502)
    }
  })

  internal.get('/meta/token', async (req, res) => {
    const account = await accounts.loadById(req.body.idUser)
    if (!account?.meta_access_token) {
      res.sendStatus(404)
      return
    }
    res.json({
      accessToken: readProviderToken(account.meta_access_token, 'meta_access_token', account.id),
      accountIds: (await allowedMetaAccounts.loadByUser(account.id)).map(({ account_id }) => account_id)
    })
  })

  internal.post('/meta/pending', consent, async (req, res) => {
    const { idUser, accessToken } = req.body
    if (typeof accessToken !== 'string' || !accessToken || accessToken.length > 8192) {
      res.sendStatus(400)
      return
    }
    const saved = await pending.store(idUser, req.get('x-access-token'), accessToken)
    res.sendStatus(saved ? 204 : 403)
  })

  internal.get('/meta/pending', consent, async (req, res) => {
    const data = await pending.load(req.body.idUser, req.get('x-access-token'))
    if (!data) {
      res.sendStatus(404)
      return
    }
    res.json({ id: data.id, accessToken: data.accessToken })
  })

  internal.post('/meta/connect', consent, async (req, res) => {
    const { idUser, pendingId, account } = req.body
    if (typeof pendingId !== 'string' || !account || !/^\d+$/.test(account.account_id) ||
        typeof account.name !== 'string' || !account.name) {
      res.sendStatus(400)
      return
    }

    const sessionToken = req.get('x-access-token')
    const authorization = await pending.load(idUser, sessionToken)
    if (!authorization || authorization.id !== pendingId) {
      res.sendStatus(409)
      return
    }

    try {
      await addMetaInfo.addInfo(idUser, authorization.accessToken, [{ account_id: account.account_id, name: account.name }], {
        sessionToken,
        encryptedAuthorization: authorization.encrypted,
        expiresAt: authorization.expiresAt
      })
      res.sendStatus(204)
    } catch (error) {
      if (error instanceof ProviderAccountInUseError || error instanceof MetaAuthorizationExpiredError) {
        res.sendStatus(409)
        return
      }
      throw error
    }
  })

  router.use('/internal/integrations', internal)
}
