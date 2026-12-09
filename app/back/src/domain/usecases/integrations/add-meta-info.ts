export interface AllowedMetaAccount {
  account_id: string
  name: string
}

export interface PendingMetaConnection {
  sessionToken: string
  encryptedAuthorization: string
  expiresAt: number
}

export interface AddMetaInfo {
  addInfo (idUser: number, metaAccessToken: string, allowedAccounts: AllowedMetaAccount[], pending?: PendingMetaConnection): Promise<void>
}
