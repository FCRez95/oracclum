import { DbAddTaboolaInfo } from './db-add-taboola-info'
import { ProviderAccountInUseError } from '../../../presentation/errors'

function makeSut () {
  const repository = { addTaboolaInfo: jest.fn(), updateById: jest.fn() }
  const used = { loadByTaboolaId: jest.fn().mockResolvedValue(null) }
  const provider = { requestAccessToken: jest.fn().mockResolvedValue('fixture-token') }
  return { sut: new DbAddTaboolaInfo(repository, repository, used, provider), repository, used, provider }
}

const credentials = { accoutId: 'fixture-account', clientId: 'fixture-id', clientSecret: 'fixture-secret' }

describe('DbAddTaboolaInfo', () => {
  test('verifies the provider credentials before storing the connection', async () => {
    const { sut, repository, provider } = makeSut()
    await expect(sut.addInfo(1, credentials.accoutId, credentials.clientId, credentials.clientSecret)).resolves.toBeUndefined()
    expect(provider.requestAccessToken).toHaveBeenCalledWith(credentials)
    expect(repository.addTaboolaInfo).toHaveBeenCalledWith(1, credentials, 'fixture-token')
  })

  test('preserves the previous connection when the provider rejects the credentials', async () => {
    const { sut, repository, provider } = makeSut()
    provider.requestAccessToken.mockRejectedValueOnce(new Error('Invalid credentials'))
    await expect(sut.addInfo(1, credentials.accoutId, credentials.clientId, credentials.clientSecret)).rejects.toThrow('Invalid credentials')
    expect(repository.addTaboolaInfo).not.toHaveBeenCalled()
  })

  test('rejects a provider account bound to another user', async () => {
    const { sut, repository, used, provider } = makeSut()
    used.loadByTaboolaId.mockResolvedValueOnce({ id_user: 2 })
    await expect(sut.addInfo(1, credentials.accoutId, credentials.clientId, credentials.clientSecret)).rejects.toBeInstanceOf(ProviderAccountInUseError)
    expect(repository.updateById).toHaveBeenCalledWith(1, 'allow_clicks', '0')
    expect(provider.requestAccessToken).not.toHaveBeenCalled()
  })
})
