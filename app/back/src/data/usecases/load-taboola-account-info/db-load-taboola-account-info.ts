import { LoadAccountByIdRepository } from '../../protocols/db/account/load-account-by-id-repository'
import { LoadTaboolaAccountInfo } from '../../../domain/usecases/account/load-taboola-account-info'
import { TaboolaAccountInfoModel } from '../../../domain/models/taboola-account-info'

export class DbLoadTaboolaAccountInfo implements LoadTaboolaAccountInfo {
  constructor (private readonly accountRepository: LoadAccountByIdRepository) {}

  async loadInfo (idUser: number): Promise<TaboolaAccountInfoModel> {
    const account = await this.accountRepository.loadById(idUser)
    return { connected: Boolean(account?.taboola_info) }
  }
}
