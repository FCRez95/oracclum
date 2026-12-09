import { AllowedMetaAccount, PendingMetaConnection } from '../../../../domain/usecases/integrations/add-meta-info'

export interface SaveMetaConnectionRepository {
  saveMetaConnection (idUser: number, accessToken: string, accounts: AllowedMetaAccount[], pending?: PendingMetaConnection): Promise<boolean>
}
