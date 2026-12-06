import { EditCampaign, EditCampaignData } from "../../../domain/usecases/campaign/edit-campaign";
import { EditCampaignRepository } from "../../protocols/db/campaign/edit-campaign-repository";
import { LoadCampaignRepository } from "../../protocols/db/campaign/load-campaign";
import { CampaignModel } from "../add-campaign/db-add-campaign-protocols";

export class DbEditCampaign implements EditCampaign {
    private readonly loadCampaignByIdRepository: LoadCampaignRepository
    private readonly editCampaignRepository: EditCampaignRepository

    constructor(loadCampaignByIdRepository: LoadCampaignRepository, editCampaignRepository: EditCampaignRepository) {
        this.loadCampaignByIdRepository = loadCampaignByIdRepository
        this.editCampaignRepository = editCampaignRepository
    }

    async edit(idCampaign: number, data: EditCampaignData, idUser: number): Promise<CampaignModel | null> {
        const campaign = await this.loadCampaignByIdRepository.loadCampaign(idCampaign)
        if (!campaign || campaign.id_user !== idUser) return null

        const updated = await this.editCampaignRepository.editCampaign(campaign.id, idUser, data)
        return updated ? { ...campaign, ...data } : null
    }

}
