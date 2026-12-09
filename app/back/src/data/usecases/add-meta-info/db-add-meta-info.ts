import { AddMetaInfo, AllowedMetaAccount, PendingMetaConnection } from '../../../domain/usecases/integrations/add-meta-info'
import { ProviderAccountInUseError, MetaAuthorizationExpiredError } from '../../../presentation/errors'
import { SaveMetaConnectionRepository } from '../../protocols/db/account/save-meta-connection-repository'
import { UpdateByIdRepository } from '../../protocols/db/account/update-by-id-repository'
import { LoadUsedMetaAccountsByIdsRepository } from '../../protocols/db/used-meta-account/load-used-meta-accounts-by-ids-repository'

export class DbAddMetaInfo implements AddMetaInfo {
  constructor (
    private readonly accountRepository: UpdateByIdRepository & SaveMetaConnectionRepository,
    private readonly usedMetaAccountsRepository: LoadUsedMetaAccountsByIdsRepository
  ) {}

  async addInfo (idUser: number, accessToken: string, allowedAccounts: AllowedMetaAccount[], pending?: PendingMetaConnection): Promise<void> {
    const metaIds = allowedAccounts.map(account => account.account_id)
    const usedMetaAccounts = await this.usedMetaAccountsRepository.loadByMetaIds(metaIds)
    if (usedMetaAccounts.some(account => account.id_user !== idUser)) {
      await this.accountRepository.updateById(idUser, 'allow_clicks', '0')
      throw new ProviderAccountInUseError()
    }

    const saved = await this.accountRepository.saveMetaConnection(idUser, accessToken, allowedAccounts, pending)
    if (!saved) throw new MetaAuthorizationExpiredError()
  }
}
