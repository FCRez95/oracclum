export interface ChangePass {
  change (idUser: number, currentPassword: string, newPassword: string): Promise<boolean>
}
