import { LoadTaboolaAccountInfo } from '../../../domain/usecases/account/load-taboola-account-info'
import { ok, serverError } from '../../helpers/http-helper'
import { Controller, HttpRequest, HttpResponse } from '../../protocols'

export class LoadTaboolaAccountInfoController implements Controller {
  constructor (private readonly loadTaboolaAccountInfo: LoadTaboolaAccountInfo) {}

  async handle (httpRequest: HttpRequest): Promise<HttpResponse> {
    try {
      return ok(await this.loadTaboolaAccountInfo.loadInfo(httpRequest.body.idUser))
    } catch (error) {
      return serverError(error)
    }
  }
}
