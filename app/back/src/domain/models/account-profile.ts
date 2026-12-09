import { AccountModel } from './account'

export type AccountProfile = Pick<AccountModel,
  'id' | 'name' | 'email' | 'user_type' | 'allow_clicks' | 'cpfcnpj' | 'phone'>

export const toAccountProfile = (account: AccountProfile): AccountProfile => ({
  id: account.id,
  name: account.name,
  email: account.email,
  user_type: account.user_type,
  allow_clicks: Boolean(account.allow_clicks),
  cpfcnpj: account.cpfcnpj,
  phone: account.phone
})
