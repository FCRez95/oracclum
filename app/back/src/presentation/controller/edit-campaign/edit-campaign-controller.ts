import { EditCampaign } from "../../../domain/usecases/campaign/edit-campaign";
import { NotFoundError } from "../../errors";
import { badRequest, notFound, serverError, ok } from "../../helpers/http-helper";
import { Controller, HttpRequest, HttpResponse, Validation } from "./edit-campaign-controller-protocols";


export class EditCampaignController implements Controller {
    private readonly editCampaign: EditCampaign
    private readonly validation: Validation


    constructor(editCampaign: EditCampaign, validation: Validation) {
        this.editCampaign = editCampaign
        this.validation = validation
    }

    async handle(httpRequest: HttpRequest): Promise<HttpResponse> {
        try {
            const error = this.validation.validate(httpRequest.body)
            if (error) {
                return badRequest(error)
            }

            const {
                idCampaign, idUser, name, link, ad_provider, conversion_name, checkout_provider, external_id, sub_account
            } = httpRequest.body
            const editedCampaign = await this.editCampaign.edit(
                idCampaign,
                { name, link, ad_provider, conversion_name, checkout_provider, external_id, sub_account },
                idUser
            )
            if (!editedCampaign) return notFound(new NotFoundError('Campaign'))

            return ok({ ...editedCampaign })

        } catch (error) {
            return serverError(error)
        }
    }
}
