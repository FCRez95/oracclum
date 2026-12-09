import { TaboolaCredentials } from '../../../domain/models/taboola-account-info'

export interface CreateTbToken {
  requestAccessToken (credentials: TaboolaCredentials): Promise<string>
}
