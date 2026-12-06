import { EditCampaignLink } from "../../../domain/usecases/campaign/edit-campaign";
import { NotFoundError } from "../../errors";
import { notFound, serverError, ok } from "../../helpers/http-helper";
import { Controller, HttpRequest, HttpResponse } from "./edit-campaign-controller-protocols";


export class EditCampaignLinkController implements Controller {
    private readonly editCampaignLink: EditCampaignLink


    constructor(editCampaignLink: EditCampaignLink) {
        this.editCampaignLink = editCampaignLink

    }

    async handle(httpRequest: HttpRequest): Promise<HttpResponse> {
        try {
            const { idCampaign, link, idUser } = httpRequest.body
            const editedCampaign = await this.editCampaignLink.edit(idCampaign, link, idUser)
            if (!editedCampaign) return notFound(new NotFoundError('Campaign'))

            return ok({ ...editedCampaign })
        } catch (error) {
            return serverError(error)
        }
    }
}
