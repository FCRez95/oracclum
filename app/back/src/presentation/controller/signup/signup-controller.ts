import { HttpRequest, HttpResponse, Controller, AddAccount, Validation } from './signup-controller-protocols'
import { badRequest, serverError, ok, forbidden } from '../../helpers/http-helper'
import { EmailInUseError } from '../../errors'
import { toAccountProfile } from '../../../domain/models/account-profile'

export class SignUpController implements Controller {
  private readonly addAccount: AddAccount
  private readonly validation: Validation

  constructor (addAccount: AddAccount, validation: Validation) {
    this.addAccount = addAccount
    this.validation = validation
  }

  async handle (httpRequest: HttpRequest): Promise<HttpResponse> {
    try {
      const error = this.validation.validate(httpRequest.body)
      if (error) {
        return badRequest(error)
      }
      const { name, email, password, cpfcnpj, phone } = httpRequest.body
      const account = await this.addAccount.add({
        name: name || '',
        email,
        password,
        cpfcnpj: cpfcnpj || '',
        phone: phone,
        user_type: 'trial'
      })
      if (!account) {
        return forbidden(new EmailInUseError())
      }
      return ok(toAccountProfile(account))
    } catch (error) {
      return serverError(error)
    }
  }
}
