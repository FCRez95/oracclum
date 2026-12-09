import { Pool } from "mysql2";
import { LoadTaboolaAccountInfo } from "../../../../domain/usecases/account/load-taboola-account-info";
import { DbLoadTaboolaAccountInfo } from "../../../../data/usecases/load-taboola-account-info/db-load-taboola-account-info";
import { AccountMySqlRepository } from "../../../../infra/db/mysql/account/account-mysql-repository";

export const makeDbLoadTaboolaAccountInfo = (pool: Pool): LoadTaboolaAccountInfo => {
  return new DbLoadTaboolaAccountInfo(new AccountMySqlRepository(pool))
}
