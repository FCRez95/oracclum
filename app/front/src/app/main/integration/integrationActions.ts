"use server";

import { getSessionData } from "@/app/(DataAccessLayer)/(appServices)/calls/getSession/callGetSessionData";
import { backendIntegration, internalIntegration } from "@/lib/integration-api";
import { getMetaCredential, metaGraphRequest } from "@/lib/meta-credentials";
import { isAnyDemoSession, isFrontendMockDemoSession } from "@/demo/demoMode";
import { getDemoMetaAdAccounts, getDemoMetaCampaigns } from "@/demo/demoData";
import type { ChangeTaboolaState } from "./components/taboolaIntegration";

type MetaAccount = { id: string; account_id: string; name: string };

async function loadPendingMetaAuthorization(sessionToken: string): Promise<{ id: string; accessToken: string } | null> {
  const response = await internalIntegration("meta/pending", sessionToken);
  if (!response.ok) return null;
  return response.json();
}

async function listMetaAdAccounts(accessToken: string): Promise<MetaAccount[]> {
  const response = await metaGraphRequest("me/adaccounts?fields=account_id,name", accessToken);
  if (!response.ok) throw new Error("Unable to load Meta ad accounts");
  const { data } = await response.json();
  if (!Array.isArray(data)) return [];
  return data.flatMap(({ id, account_id, name }) =>
    typeof account_id === "string" && /^\d+$/.test(account_id) && typeof name === "string"
      ? [{ id: String(id), account_id, name }]
      : []
  );
}

export async function getTaboolaStatus() {
  const session = await getSessionData();
  if (!session) return { success: false, connected: false };
  if (isAnyDemoSession(session)) return { success: true, connected: true };

  try {
    const response = await backendIntegration("load-taboola-info", session.accessToken);
    if (!response.ok) return { success: false, connected: false };
    const data = await response.json();
    return { success: true, connected: data.connected === true };
  } catch {
    return { success: false, connected: false };
  }
}

export async function changeTaboolaData(_previous: ChangeTaboolaState, formData: FormData): Promise<ChangeTaboolaState> {
  const session = await getSessionData();
  if (!session) return { success: false, message: "Usuário não autenticado." };
  if (isFrontendMockDemoSession(session)) return { success: true, message: "Dados da Taboola atualizados no modo demo." };

  try {
    const response = await backendIntegration("add-taboola-info", session.accessToken, {
      method: "POST",
      body: {
        accountId: formData.get("accountId"),
        clientId: formData.get("clientId"),
        clientSecret: formData.get("clientSecret"),
      },
    });
    if (response.ok) return { success: true, message: "Dados da Taboola atualizados com sucesso!" };
    if (response.status === 403) return { success: false, message: "Conta Taboola indisponível para este usuário." };
  } catch {
    return { success: false, message: "Erro ao atualizar dados da Taboola." };
  }

  return { success: false, message: "Erro ao atualizar dados da Taboola." };
}

export async function getMetaData() {
  const session = await getSessionData();
  if (!session) return { success: false, message: "Usuário não autenticado." };
  if (isAnyDemoSession(session)) {
    const allowedAccounts = getDemoMetaAdAccounts().map(({ account_id, name }) => ({ account_id, name }));
    return { success: true, metaData: { connected: true, allowedAccounts } };
  }

  try {
    const response = await backendIntegration("load-meta-info", session.accessToken);
    if (!response.ok) return { success: false, message: "Erro ao buscar dados do Meta." };
    const data = await response.json();
    const allowedAccounts: { account_id: string; name: string }[] = Array.isArray(data.allowed_accounts)
      ? data.allowed_accounts.map(({ account_id, name }: MetaAccount) => ({ account_id, name }))
      : [];
    return { success: true, metaData: { connected: data.connected === true, allowedAccounts } };
  } catch {
    return { success: false, message: "Erro ao buscar dados do Meta." };
  }
}

export async function fetchMetaAdAccounts() {
  const session = await getSessionData();
  if (!session) return { success: false, message: "Usuário não autenticado.", adAccounts: [] };
  if (isAnyDemoSession(session)) return { success: true, adAccounts: getDemoMetaAdAccounts() };

  try {
    const pending = await loadPendingMetaAuthorization(session.accessToken);
    if (!pending) return { success: false, message: "Autorização do Meta expirada. Conecte novamente.", adAccounts: [] };
    return { success: true, adAccounts: await listMetaAdAccounts(pending.accessToken) };
  } catch {
    return { success: false, message: "Erro ao buscar contas de anúncio.", adAccounts: [] };
  }
}

export async function saveMetaToken(accountId: string) {
  const session = await getSessionData();
  if (!session) return { success: false, message: "Usuário não autenticado." };
  if (isAnyDemoSession(session)) return { success: true, message: "Dados do Meta salvos no modo demo." };

  try {
    const pending = await loadPendingMetaAuthorization(session.accessToken);
    if (!pending) return { success: false, message: "Autorização do Meta expirada. Conecte novamente." };
    const accounts = await listMetaAdAccounts(pending.accessToken);
    const account = accounts.find(({ account_id }) => account_id === accountId);
    if (!account) return { success: false, message: "Conta de anúncio indisponível." };

    const response = await internalIntegration("meta/connect", session.accessToken, {
      method: "POST",
      body: { pendingId: pending.id, account: { account_id: account.account_id, name: account.name } },
    });
    if (response.ok) return { success: true, message: "Dados do Meta salvos com sucesso!" };
    if (response.status === 409) return { success: false, message: "Conta de anúncio indisponível ou autorização expirada." };
  } catch {
    return { success: false, message: "Erro ao salvar dados do Meta." };
  }

  return { success: false, message: "Erro ao salvar dados do Meta." };
}

export async function fetchMetaCampaigns(adAccountId: string) {
  const session = await getSessionData();
  if (!session) return { success: false, message: "Usuário não autenticado.", campaigns: [] };
  if (isAnyDemoSession(session)) return { success: true, campaigns: getDemoMetaCampaigns() };

  try {
    const credential = await getMetaCredential(session.accessToken);
    if (credential && /^\d+$/.test(adAccountId) && credential.accountIds.includes(adAccountId)) {
      const response = await metaGraphRequest("act_" + adAccountId + "/campaigns?fields=id,name", credential.accessToken);
      if (response.ok) {
        const { data } = await response.json();
        const campaigns: { id: string; name: string }[] = Array.isArray(data)
          ? data.map(({ id, name }) => ({ id: String(id), name }))
          : [];
        return { success: true, campaigns };
      }
    }
  } catch {
    return { success: false, message: "Erro ao buscar campanhas.", campaigns: [] };
  }

  return { success: false, message: "Erro ao buscar campanhas.", campaigns: [] };
}

export async function checkMetaTokenExpiration(): Promise<{
  connected: boolean;
  needsRenewal: boolean;
  daysUntilExpiry?: number;
  isExpired?: boolean;
}> {
  const session = await getSessionData();
  if (!session) return { connected: false, needsRenewal: false };
  if (isAnyDemoSession(session)) return { connected: true, needsRenewal: false, daysUntilExpiry: 365, isExpired: false };

  const credential = await getMetaCredential(session.accessToken).catch(() => null);
  if (!credential) return { connected: false, needsRenewal: false };

  try {
    const response = await metaGraphRequest("debug_token?input_token=" + encodeURIComponent(credential.accessToken), credential.accessToken);
    if (!response.ok) return { connected: true, needsRenewal: false };
    const { data } = await response.json();
    if (!data?.is_valid) return { connected: true, needsRenewal: true, isExpired: true, daysUntilExpiry: 0 };
    if (!data.expires_at) return { connected: true, needsRenewal: false };
    const daysUntilExpiry = Math.floor((data.expires_at - Date.now() / 1000) / 86400);
    return { connected: true, needsRenewal: daysUntilExpiry <= 7, daysUntilExpiry, isExpired: daysUntilExpiry <= 0 };
  } catch {
    return { connected: true, needsRenewal: false };
  }
}

export async function removeMetaToken() {
  const session = await getSessionData();
  if (!session) return { success: false, message: "Usuário não autenticado." };
  if (isFrontendMockDemoSession(session)) return { success: true, message: "Desconectado do Facebook no modo demo." };

  try {
    const credential = isAnyDemoSession(session) ? null : await getMetaCredential(session.accessToken);
    const response = await backendIntegration("delete-meta-info", session.accessToken, { method: "POST" });
    if (!response.ok) return { success: false, message: "Erro ao desconectar do Meta." };
    if (credential) {
      await metaGraphRequest("me/permissions", credential.accessToken, { method: "DELETE" }).catch(() => undefined);
    }
    return { success: true, message: "Desconectado do Facebook." };
  } catch {
    return { success: false, message: "Erro ao desconectar do Meta." };
  }
}
