import { Pool } from 'mysql2'
import { DbAddMetaInfo } from '../../../../data/usecases/add-meta-info/db-add-meta-info'
import { AccountMySqlRepository } from '../../../../infra/db/mysql/account/account-mysql-repository'
import { UsedMetaAccountMySqlRepository } from '../../../../infra/db/mysql/used-meta-account/used-meta-account-mysql-repository'

export const makeDbAddMetaInfo = (pool: Pool): DbAddMetaInfo =>
  new DbAddMetaInfo(new AccountMySqlRepository(pool), new UsedMetaAccountMySqlRepository(pool))
