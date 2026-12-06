import { ChangePass } from '../../../domain/usecases/account/change-password'
import { ChangePassRepository } from '../../protocols/db/account/change-pass-repository'
import { LoadAccountByIdRepository } from '../../protocols/db/account/load-account-by-id-repository'
import { HashComparer } from '../../protocols/criptography/hash-comparer'
import { Hasher } from '../../protocols/criptography/hasher'

export class DbChangePass implements ChangePass {
  constructor (
    private readonly passwordHasher: Hasher & HashComparer,
    private readonly accountRepository: LoadAccountByIdRepository & ChangePassRepository
  ) {}

  async change (idUser: number, currentPassword: string, newPassword: string): Promise<boolean> {
    const account = await this.accountRepository.loadById(idUser)
    if (!account || !(await this.passwordHasher.compare(currentPassword, account.password))) {
      return false
    }

    const newHash = await this.passwordHasher.hash(newPassword)
    return this.accountRepository.changePassword(idUser, account.password, newHash)
  }
}
