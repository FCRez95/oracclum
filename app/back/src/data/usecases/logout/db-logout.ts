import { Logout } from '../../../domain/usecases/account/logout'
import { RevokeAccessTokenRepository } from '../../protocols/db/account/update-access-token-repository'

export class DbLogout implements Logout {
  constructor (private readonly accountRepository: RevokeAccessTokenRepository) {}

  async logout (idUser: number, accessToken: string): Promise<null> {
    await this.accountRepository.revokeAccessToken(idUser, accessToken)
    return null
  }
}
