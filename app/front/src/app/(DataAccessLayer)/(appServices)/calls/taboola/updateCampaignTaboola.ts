import { internalApiUrl } from "@/utils/apiRouter";

export async function updateCampaignTaboola(
  campaignId: string,
  cookiesHeader: string,
  data: object,
  subAccount?: string | null
) {
  const search = new URLSearchParams({ campaignId });
  if (subAccount) search.set("subAccount", subAccount);

  const response = await fetch(internalApiUrl("/taboola/updateTaboolaCampaignData?" + search.toString()), {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookiesHeader },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Taboola campaign request failed with status " + response.status);
  return response.json();
}
