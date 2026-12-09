import { TaboolaCredentials } from '../../../../domain/models/taboola-account-info'

export interface AddTaboolaInfoRepository {
  addTaboolaInfo (idUser: number, credentials: TaboolaCredentials, accessToken: string): Promise<void>
}
