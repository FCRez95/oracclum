import { AddTaboolaInfo } from "../../../domain/usecases/integrations/add-taboola-info";
import { AddTaboolaInfoRepository } from "../../protocols/db/account/add-taboola-info-repository";
import { UpdateByIdRepository } from "../../protocols/db/account/update-by-id-repository";
import { LoadUsedTaboolaAccountByIdRepository } from "../../protocols/db/used-taboola-account/load-used-taboola-account-by-id-repository";
import { CreateTbToken } from "../../protocols/external-apis/create-taboola-token";
import { ProviderAccountInUseError } from "../../../presentation/errors";

export class DbAddTaboolaInfo implements AddTaboolaInfo {
  private readonly addTaboolaInfoRepository : AddTaboolaInfoRepository
  private readonly updateByIdRepository: UpdateByIdRepository
  private readonly loadUsedTaboolaAccountByIdRepository: LoadUsedTaboolaAccountByIdRepository
  private readonly createTbToken: CreateTbToken
  
  constructor (
    addTaboolaInfoRepository : AddTaboolaInfoRepository,
    updateByIdRepository: UpdateByIdRepository,
    loadUsedTaboolaAccountByIdRepository: LoadUsedTaboolaAccountByIdRepository,
    createTbToken: CreateTbToken
  ) {
    this.addTaboolaInfoRepository = addTaboolaInfoRepository
    this.updateByIdRepository = updateByIdRepository
    this.loadUsedTaboolaAccountByIdRepository = loadUsedTaboolaAccountByIdRepository
    this.createTbToken = createTbToken
  }
  
  async addInfo(id_user: number, accoutId: string, clientId: string, clientSecret: string): Promise<void> {
    const usedTaboolaAccount = await this.loadUsedTaboolaAccountByIdRepository.loadByTaboolaId(accoutId)
    if (usedTaboolaAccount && usedTaboolaAccount.id_user !== id_user) {
      await this.updateByIdRepository.updateById(id_user, 'allow_clicks', '0')
      throw new ProviderAccountInUseError()
    }

    const credentials = { accoutId, clientId, clientSecret }
    const accessToken = await this.createTbToken.requestAccessToken(credentials)
    await this.addTaboolaInfoRepository.addTaboolaInfo(id_user, credentials, accessToken)
  }
}
