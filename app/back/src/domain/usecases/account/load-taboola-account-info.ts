import { TaboolaAccountInfoModel } from "../../models/taboola-account-info";

export interface LoadTaboolaAccountInfo {
  loadInfo(idUser: number): Promise<TaboolaAccountInfoModel>
}
