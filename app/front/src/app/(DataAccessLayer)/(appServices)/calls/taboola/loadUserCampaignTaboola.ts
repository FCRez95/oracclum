import { internalApiUrl } from "@/utils/apiRouter";

export async function loadUserCampaignTaboola(
  campaignId: string,
  cookiesHeader: string,
  subAccount?: string | null
) {
  const search = new URLSearchParams({ campaignId });
  if (subAccount) search.set("subAccount", subAccount);

  const response = await fetch(internalApiUrl("/taboola/getTaboolaCampaignData?" + search.toString()), {
    method: "GET",
    headers: { "Content-Type": "application/json", Cookie: cookiesHeader },
  });
  if (!response.ok) throw new Error("Taboola campaign request failed with status " + response.status);
  return response.json();
}
