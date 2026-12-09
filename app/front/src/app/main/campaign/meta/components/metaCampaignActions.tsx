"use server";

import { getMetaCredential, metaGraphRequest } from "@/lib/meta-credentials";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { cookies } from "next/headers";
import { callMetaAdsetsSummary } from "@/app/(DataAccessLayer)/(appServices)/calls/meta/callMetaAdsetsSummary";
import { callMetaAdsSummary } from "@/app/(DataAccessLayer)/(appServices)/calls/meta/callMetaAdsSummary";
import { callOneMetaAdSummary } from "@/app/(DataAccessLayer)/(appServices)/calls/meta/callOneMetaAdSummary";
import { getSessionData } from "@/app/(DataAccessLayer)/(appServices)/calls/getSession/callGetSessionData";
import { isAnyDemoSession, isFrontendMockDemoSession } from "@/demo/demoMode";
import {
  getDemoMetaAdsConfig,
  getDemoMetaAdsSummary,
  getDemoMetaAdsetsConfig,
  getDemoMetaAdsetsSummary,
  getDemoMetaAdSummary,
  getDemoMetaCampaignData,
} from "@/demo/demoData";

async function isFrontendDemoSession() {
  return isFrontendMockDemoSession(await getSessionData());
}

async function isDemoSession() {
  return isAnyDemoSession(await getSessionData());
}

async function getToken(resourceId: string): Promise<string> {
  if (typeof resourceId !== "string" || !/^\d+$/.test(resourceId)) throw new Error("Invalid Meta object ID");
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  const credential = session ? await getMetaCredential(session.accessToken) : null;
  if (!credential) throw new Error("Meta connection unavailable");

  const response = await metaGraphRequest(resourceId + "?fields=account_id", credential.accessToken);
  if (!response.ok) throw new Error("Meta object unavailable");
  const { account_id } = await response.json();
  if (!credential.accountIds.includes(String(account_id))) throw new Error("Meta ad account is not authorized");
  return credential.accessToken;
}

export async function loadMetaCampaignDataAction(externalId: string) {
  try {
    if (await isDemoSession()) {
      return { success: true, data: getDemoMetaCampaignData() };
    }

    const token = await getToken(externalId);
    const res = await metaGraphRequest(`${externalId}?fields=name,status,objective,daily_budget,lifetime_budget,buying_type,bid_strategy`, token);
    if (!res.ok) throw new Error(`Meta API error: ${res.status}`);
    const data = await res.json();
    return { success: true, data };
  } catch (error) {
    console.error("loadMetaCampaignDataAction error:", error);
    return { success: false, errors: { general: ["Erro ao buscar dados da campanha Meta"] } };
  }
}

export async function updateMetaCampaignAction(
  externalId: string,
  updateData: Record<string, unknown>
) {
  try {
    if (await isDemoSession()) {
      return { success: true, data: { success: true, id: externalId, ...updateData } };
    }

    const token = await getToken(externalId);
    const res = await metaGraphRequest(`${externalId}`, token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updateData),
    });
    if (!res.ok) throw new Error(`Meta API error: ${res.status}`);
    const data = await res.json();
    return { success: true, data };
  } catch (error) {
    console.error("updateMetaCampaignAction error:", error);
    return { success: false, errors: { general: ["Erro ao atualizar campanha Meta"] } };
  }
}

export async function loadMetaAdsetsSummaryAction(
  campaignId: number | string,
  days: number
) {
  try {
    if (await isFrontendDemoSession()) {
      return { success: true, data: getDemoMetaAdsetsSummary() };
    }

    const cookieStore = await cookies();
    const sessionCookies = cookieStore.toString();
    const data = await callMetaAdsetsSummary(campaignId, days, sessionCookies);
    return { success: true, data };
  } catch (error) {
    console.error("loadMetaAdsetsSummaryAction error:", error);
    return { success: false, errors: { general: ["Erro ao buscar adsets"] } };
  }
}

export async function loadMetaAdsetsConfigAction(campaignExternalId: string) {
  try {
    if (await isDemoSession()) {
      return { success: true, data: getDemoMetaAdsetsConfig() };
    }

    const token = await getToken(campaignExternalId);
    const res = await metaGraphRequest(`${campaignExternalId}/adsets?fields=name,status,effective_status,daily_budget,lifetime_budget,bid_amount,bid_strategy,optimization_goal,issues_info`, token);
    if (!res.ok) throw new Error(`Meta API error: ${res.status}`);
    const json = await res.json();
    return { success: true, data: json.data };
  } catch (error) {
    console.error("loadMetaAdsetsConfigAction error:", error);
    return { success: false, errors: { general: ["Erro ao buscar config dos adsets"] } };
  }
}

export async function updateMetaAdsetAction(
  adsetId: string,
  updateData: Record<string, unknown>
) {
  try {
    if (await isDemoSession()) {
      return { success: true, data: { success: true, id: adsetId, ...updateData } };
    }

    const token = await getToken(adsetId);
    const res = await metaGraphRequest(`${adsetId}`, token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updateData),
    });
    if (!res.ok) throw new Error(`Meta API error: ${res.status}`);
    const data = await res.json();
    return { success: true, data };
  } catch (error) {
    console.error("updateMetaAdsetAction error:", error);
    return { success: false, errors: { general: ["Erro ao atualizar adset"] } };
  }
}

export async function loadMetaAdsSummaryAction(
  campaignId: number | string,
  days: number
) {
  try {
    if (await isFrontendDemoSession()) {
      return { success: true, data: getDemoMetaAdsSummary() };
    }

    const cookieStore = await cookies();
    const sessionCookies = cookieStore.toString();
    const data = await callMetaAdsSummary(campaignId, days, sessionCookies);
    return { success: true, data };
  } catch (error) {
    console.error("loadMetaAdsSummaryAction error:", error);
    return { success: false, errors: { general: ["Erro ao buscar ads"] } };
  }
}

export async function loadMetaAdsConfigAction(campaignExternalId: string) {
  try {
    if (await isDemoSession()) {
      return { success: true, data: getDemoMetaAdsConfig() };
    }

    const token = await getToken(campaignExternalId);
    const res = await metaGraphRequest(`${campaignExternalId}/ads?fields=id,name,status,effective_status,adset_id,creative{thumbnail_url,title,body}`, token);
    if (!res.ok) throw new Error(`Meta API error: ${res.status}`);
    const json = await res.json();
    return { success: true, data: json.data };
  } catch (error) {
    console.error("loadMetaAdsConfigAction error:", error);
    return { success: false, errors: { general: ["Erro ao buscar config dos ads"] } };
  }
}

export async function loadOneMetaAdAction(
  campaignId: number | string,
  adId: number | string,
  days: number | string
) {
  try {
    if (await isFrontendDemoSession()) {
      return { success: true, data: getDemoMetaAdSummary(adId) };
    }

    const cookieStore = await cookies();
    const sessionCookies = cookieStore.toString();
    const data = await callOneMetaAdSummary(campaignId, adId, days, sessionCookies);
    return { success: true, data };
  } catch (error) {
    console.error("loadOneMetaAdAction error:", error);
    return { success: false, errors: { general: ["Erro ao buscar info do ad"] } };
  }
}

export async function updateMetaAdAction(
  adId: string,
  updateData: Record<string, unknown>
) {
  try {
    if (await isDemoSession()) {
      return { success: true, data: { success: true, id: adId, ...updateData } };
    }

    const token = await getToken(adId);
    const res = await metaGraphRequest(`${adId}`, token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updateData),
    });
    if (!res.ok) throw new Error(`Meta API error: ${res.status}`);
    const data = await res.json();
    return { success: true, data };
  } catch (error) {
    console.error("updateMetaAdAction error:", error);
    return { success: false, errors: { general: ["Erro ao atualizar ad"] } };
  }
}
