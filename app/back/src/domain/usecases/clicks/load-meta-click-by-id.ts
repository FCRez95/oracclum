import { MetaClickModel } from "../../models/meta-click"

export interface LoadMetaClickById {
  load(idClick: string, idUser: number): Promise<MetaClickModel | null>
}
