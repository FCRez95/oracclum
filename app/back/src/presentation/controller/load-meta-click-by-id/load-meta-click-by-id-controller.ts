import { LoadMetaClickById } from "../../../domain/usecases/clicks/load-meta-click-by-id"
import { NotFoundError } from "../../errors"
import { badRequest, notFound, ok, serverError } from "../../helpers/http-helper"
import { Controller, HttpRequest, HttpResponse } from "../../protocols"

export class LoadMetaClickByIdController implements Controller {
  private readonly loadMetaClickById: LoadMetaClickById

  constructor (loadMetaClickById: LoadMetaClickById) {
    this.loadMetaClickById = loadMetaClickById
  }

  async handle (httpRequest: HttpRequest): Promise<HttpResponse> {
    try {
      const { id_click } = httpRequest.params
      if (!id_click) {
        return badRequest(new Error('Missing param: id_click'))
      }

      const { idUser } = httpRequest.body
      const click = await this.loadMetaClickById.load(id_click, idUser)
      if (!click) {
        return notFound(new NotFoundError('Click'))
      }

      return ok(click)
    } catch (error) {
      return serverError(error)
    }
  }
}
