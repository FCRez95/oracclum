import { ClickModel } from '../../../../domain/models/click'

export interface LoadClickByIdRepository {
  loadByIdClick(idClick: string, idUser: number): Promise<ClickModel | null>
}
