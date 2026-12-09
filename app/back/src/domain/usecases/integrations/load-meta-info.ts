import { AllowedMetaAccount } from './add-meta-info'

export interface LoadMetaInfoResult {
  connected: boolean
  allowed_accounts: AllowedMetaAccount[]
}

export interface LoadMetaInfo {
  load (idUser: number): Promise<LoadMetaInfoResult>
}
