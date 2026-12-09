import { DbAddMetaInfo } from './db-add-meta-info'
import { MetaAuthorizationExpiredError, ProviderAccountInUseError } from '../../../presentation/errors'

const accounts = [{ account_id: '123', name: 'Fixture' }]

function makeSut () {
  const repository = { saveMetaConnection: jest.fn().mockResolvedValue(true), updateById: jest.fn() }
  const used = { loadByMetaIds: jest.fn().mockResolvedValue([]) }
  return { sut: new DbAddMetaInfo(repository, used), repository, used }
}

describe('DbAddMetaInfo', () => {
  test('saves the token and account list as one connection', async () => {
    const { sut, repository, used } = makeSut()
    await sut.addInfo(1, 'fixture-token', accounts)
    expect(used.loadByMetaIds).toHaveBeenCalledWith(['123'])
    expect(repository.saveMetaConnection).toHaveBeenCalledWith(1, 'fixture-token', accounts, undefined)
  })

  test('rejects an account bound to another user', async () => {
    const { sut, repository, used } = makeSut()
    used.loadByMetaIds.mockResolvedValueOnce([{ id_user: 2, meta_id: '123' }])
    await expect(sut.addInfo(1, 'fixture-token', accounts)).rejects.toBeInstanceOf(ProviderAccountInUseError)
    expect(repository.updateById).toHaveBeenCalledWith(1, 'allow_clicks', '0')
    expect(repository.saveMetaConnection).not.toHaveBeenCalled()
  })

  test('rejects an authorization that is no longer current', async () => {
    const { sut, repository } = makeSut()
    repository.saveMetaConnection.mockResolvedValueOnce(false)
    const pending = { sessionToken: 'fixture-session', expiresAt: Date.now() + 60_000, encryptedAuthorization: 'fixture-envelope' }
    await expect(sut.addInfo(1, 'fixture-token', accounts, pending)).rejects.toBeInstanceOf(MetaAuthorizationExpiredError)
  })
})
