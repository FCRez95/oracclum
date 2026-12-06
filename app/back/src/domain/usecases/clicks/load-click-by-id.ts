import { ClickModel } from '../../models/click'

export interface LoadClickById {
  load(idClick: string, idUser: number): Promise<ClickModel | null>
}
