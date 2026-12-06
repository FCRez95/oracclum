export interface UpdateAccessTokenRepository {
    updateAccessToken (id: number, accessToken: string): Promise<void>
}

export interface UpdateAccessTokenForPasswordRepository {
  updateAccessTokenIfPasswordMatches (id: number, accessToken: string, passwordHash: string): Promise<boolean>
}
