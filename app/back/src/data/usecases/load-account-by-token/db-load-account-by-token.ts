import { LoadAccountByToken } from '../../../domain/usecases/account/load-account-by-token'
import { LoadAccountByTokenRepository } from '../../protocols/db/account/load-account-by-token-repository'
import { AccountModel } from '../add-account/db-add-account-protocols'

export class DbLoadAccountByToken implements LoadAccountByToken {
  private readonly loadAccountByTokenRepository: LoadAccountByTokenRepository

  constructor (loadAccountByTokenRepository: LoadAccountByTokenRepository) {
    this.loadAccountByTokenRepository = loadAccountByTokenRepository
  }

  async load (accessToken: string, role?: string): Promise<AccountModel> {
    return this.loadAccountByTokenRepository.loadByToken(accessToken, role)
  }
}
