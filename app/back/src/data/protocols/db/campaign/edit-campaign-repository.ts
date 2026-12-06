import { EditCampaignData } from "../../../../domain/usecases/campaign/edit-campaign"

export interface EditCampaignRepository {
    editCampaign(idCampaign: number, ownerId: number, data: EditCampaignData): Promise<boolean>
}
export interface EditCampaignLinkRepository {
    editCampaignLink(idCampaign: number, ownerId: number, link: string): Promise<boolean>
}
