import { DbAuthentication } from '../../../../data/usecases/authentication/db-authentication'
import { AccountMySqlRepository } from '../../../../infra/db/mysql/account/account-mysql-repository'
import { BcryptAdapter } from '../../../../infra/cryptography/bcrypt-adapter/bcrypt-adapter'
import { Pool } from 'mysql2'
import { Authentication } from '../../../../domain/usecases/authentication'

export const makeDbAutehntication = (pool: Pool): Authentication => {
  const salt = 12
  const bcryptAdapter = new BcryptAdapter(salt)
  const accountMySqlRepository = new AccountMySqlRepository(pool)
  return new DbAuthentication(accountMySqlRepository, bcryptAdapter, accountMySqlRepository)
}
