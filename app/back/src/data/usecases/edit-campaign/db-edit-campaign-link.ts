import { EditCampaignLink } from "../../../domain/usecases/campaign/edit-campaign";
import { EditCampaignLinkRepository } from "../../protocols/db/campaign/edit-campaign-repository";
import { LoadCampaignRepository } from "../../protocols/db/campaign/load-campaign";
import { CampaignModel } from "../add-campaign/db-add-campaign-protocols";

export class DbEditCampaignLink implements EditCampaignLink {
    private readonly loadCampaignByIdRepository: LoadCampaignRepository
    private readonly editCampaignLinkRepository: EditCampaignLinkRepository

    constructor(loadCampaignByIdRepository: LoadCampaignRepository, editCampaignLinkRepository: EditCampaignLinkRepository) {
        this.loadCampaignByIdRepository = loadCampaignByIdRepository
        this.editCampaignLinkRepository = editCampaignLinkRepository
    }

    async edit(idCampaign: number, link: string, idUser: number): Promise<CampaignModel | null> {
        const campaign = await this.loadCampaignByIdRepository.loadCampaign(idCampaign)
        if (!campaign || campaign.id_user !== idUser) return null

        const updated = await this.editCampaignLinkRepository.editCampaignLink(campaign.id, idUser, link)
        return updated ? campaign : null
    }

}
