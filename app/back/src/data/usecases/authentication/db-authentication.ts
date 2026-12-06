import { randomUUID } from 'crypto'
import {
  Authentication,
  AuthenticationModel,
  LoadAccountByEmailRepository,
  HashComparer,
  Encrypter,
  AccountModel,
  UpdateAccessTokenForPasswordRepository
} from './db-authentication-protocols'

export class DbAuthentication implements Authentication {
  private readonly loadAccountByEmailRepository: LoadAccountByEmailRepository
  private readonly hashComparer: HashComparer
  private readonly encrypter: Encrypter
  private readonly updateAccessTokenRepository: UpdateAccessTokenForPasswordRepository

  constructor (
    loadAccountByEmailRepository: LoadAccountByEmailRepository,
    hashComparer: HashComparer,
    encrypter: Encrypter,
    updateAccessTokenRepository: UpdateAccessTokenForPasswordRepository
  ) {
    this.loadAccountByEmailRepository = loadAccountByEmailRepository
    this.hashComparer = hashComparer
    this.encrypter = encrypter
    this.updateAccessTokenRepository = updateAccessTokenRepository
  }

  async auth (authentication: AuthenticationModel) {
    const account: AccountModel = await this.loadAccountByEmailRepository.loadByEmail(authentication.email)
    if (!account || !(await this.hashComparer.compare(authentication.password, account.password))) {
      return null
    }

    const accessToken = await this.encrypter.encrypt({ id: account.id, jti: randomUUID() })
    const saved = await this.updateAccessTokenRepository.updateAccessTokenIfPasswordMatches(
      account.id, accessToken, account.password
    )
    return saved ? accessToken : null
  }
}
