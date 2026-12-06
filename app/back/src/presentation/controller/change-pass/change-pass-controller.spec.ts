/* eslint-disable no-undef */
import { ChangePassController } from './change-pass-controller'
import { InvalidParamError, ServerError } from '../../errors'
import { ChangePass } from '../../../domain/usecases/account/change-password'
import { badRequest, ok, serverError, unauthorized } from '../../helpers/http-helper'
import { HttpRequest } from '../../protocols'

const makeChangePass = (): ChangePass => {
  class ChangePassStub implements ChangePass {
    async change (): Promise<boolean> {
      return true
    }
  }
  return new ChangePassStub()
}

const makeFakeRequest = (): HttpRequest => ({
  body: {
    currentPassword: 'current_password',
    newPassword: 'replacement_password',
    idUser: 1
  }
})

interface SutTypes {
  sut: ChangePassController
  changePassStub: ChangePass
}

const makeSut = (): SutTypes => {
  const changePassStub = makeChangePass()
  const sut = new ChangePassController(changePassStub)
  return {
    sut,
    changePassStub
  }
}

describe('ChangePassword Controller', () => {
  test('Should call ChangePass with correct values', async () => {
    const { sut, changePassStub } = makeSut()
    const changeSpy = jest.spyOn(changePassStub, 'change')
    await sut.handle(makeFakeRequest())
    expect(changeSpy).toHaveBeenCalledWith(1, 'current_password', 'replacement_password')
  })

  test('Should return 400 when the current password is missing', async () => {
    const { sut, changePassStub } = makeSut()
    const changeSpy = jest.spyOn(changePassStub, 'change')
    const request = makeFakeRequest()
    delete request.body.currentPassword

    await expect(sut.handle(request)).resolves.toEqual(badRequest(new InvalidParamError('currentPassword')))
    expect(changeSpy).not.toHaveBeenCalled()
  })

  test('Should return 401 when password verification fails', async () => {
    const { sut, changePassStub } = makeSut()
    jest.spyOn(changePassStub, 'change').mockResolvedValueOnce(false)

    await expect(sut.handle(makeFakeRequest())).resolves.toEqual(unauthorized())
  })

  test('Should return 500 if ChangePass throws', async () => {
    const { sut, changePassStub } = makeSut()
    jest.spyOn(changePassStub, 'change').mockImplementationOnce(async () => {
      return new Promise((resolve, reject) => reject(new ServerError('')))
    })
    const httpResponse = await sut.handle(makeFakeRequest())
    expect(httpResponse).toEqual(serverError(new ServerError('')))
  })

  test('Should return 200 on success', async () => {
    const { sut } = makeSut()
    const httpResponse = await sut.handle(makeFakeRequest())
    expect(httpResponse).toEqual(ok('Password changed!'))
  })
})
