import { ok, serverError, unauthorized } from '../../helpers/http-helper'
import { Controller, HttpRequest, HttpResponse, Logout } from './logout-controller-protocols'

export class LogoutController implements Controller {
  private readonly logout: Logout

  constructor (logout: Logout) {
    this.logout = logout
  }

  async handle (httpRequest: HttpRequest): Promise<HttpResponse> {
    try {
      const accessToken = httpRequest.headers?.['x-access-token']
      if (typeof accessToken !== 'string') return unauthorized()
      await this.logout.logout(httpRequest.body.idUser, accessToken)
      
      return ok('Logout complete!')
    } catch (error) {
      return serverError(error)
    }
  }
}
