export interface ChangePassRepository {
  changePassword (idUser: number, currentHash: string, newHash: string): Promise<boolean>
}
