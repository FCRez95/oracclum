import { ChangePass } from '../../../domain/usecases/account/change-password'
import { InvalidParamError } from '../../errors'
import { badRequest, ok, serverError, unauthorized } from '../../helpers/http-helper'
import { Controller, HttpRequest, HttpResponse } from '../../protocols'

export class ChangePassController implements Controller {
  private readonly changePass: ChangePass

  constructor (changePass: ChangePass) {
    this.changePass = changePass
  }

  async handle (httpRequest: HttpRequest): Promise<HttpResponse> {
    try {
      const { idUser, currentPassword, newPassword } = httpRequest.body ?? {}
      if (typeof currentPassword !== 'string' || !currentPassword) {
        return badRequest(new InvalidParamError('currentPassword'))
      }
      if (typeof newPassword !== 'string' || !newPassword) {
        return badRequest(new InvalidParamError('newPassword'))
      }

      const changed = await this.changePass.change(idUser, currentPassword, newPassword)
      return changed ? ok('Password changed!') : unauthorized()
    } catch (error) {
      return serverError(error)
    }
  }
}
