import { issueSessionToken } from '../../../utils/session-token'
import {
  Authentication,
  AuthenticationModel,
  LoadAccountByEmailRepository,
  HashComparer,
  AccountModel,
  UpdateAccessTokenForPasswordRepository
} from './db-authentication-protocols'

export class DbAuthentication implements Authentication {
  private readonly loadAccountByEmailRepository: LoadAccountByEmailRepository
  private readonly hashComparer: HashComparer
  private readonly updateAccessTokenRepository: UpdateAccessTokenForPasswordRepository

  constructor (
    loadAccountByEmailRepository: LoadAccountByEmailRepository,
    hashComparer: HashComparer,
    updateAccessTokenRepository: UpdateAccessTokenForPasswordRepository
  ) {
    this.loadAccountByEmailRepository = loadAccountByEmailRepository
    this.hashComparer = hashComparer
    this.updateAccessTokenRepository = updateAccessTokenRepository
  }

  async auth (authentication: AuthenticationModel) {
    const account: AccountModel = await this.loadAccountByEmailRepository.loadByEmail(authentication.email)
    if (!account || !(await this.hashComparer.compare(authentication.password, account.password))) {
      return null
    }

    const accessToken = issueSessionToken()
    const saved = await this.updateAccessTokenRepository.updateAccessTokenIfPasswordMatches(
      account.id, accessToken, account.password
    )
    return saved ? accessToken : null
  }
}
