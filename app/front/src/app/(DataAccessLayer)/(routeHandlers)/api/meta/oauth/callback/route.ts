import { NextRequest, NextResponse } from "next/server";
import { appBaseUrl, metaApiVersion, metaOauthRedirectUri } from "@/config/appConfig";
import { internalIntegration } from "@/lib/integration-api";
import { META_OAUTH_STATE_COOKIE, verifyMetaOauthState } from "@/lib/metaOauth";
import { SESSION_COOKIE, verifyActiveSession } from "@/lib/session";

function finish(error?: string) {
  const url = new URL("/main/integration", appBaseUrl);
  url.searchParams.set("tab", "meta");
  if (error) {
    url.searchParams.set("meta_error", "oauth_failed");
    url.searchParams.set("meta_error_description", error);
  } else {
    url.searchParams.set("meta_success", "true");
  }

  const response = NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
  response.cookies.delete(META_OAUTH_STATE_COOKIE);
  response.cookies.delete("meta_oauth_token");
  return response;
}

async function exchange(params: URLSearchParams): Promise<string | null> {
  const url = "https://graph.facebook.com/" + metaApiVersion + "/oauth/access_token?" + params;
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  return typeof data.access_token === "string" && data.access_token ? data.access_token : null;
}

export async function GET(request: NextRequest) {
  const session = await verifyActiveSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session || session.demoMode || !session.contract.contract_signed) {
    return finish("Sessão inválida para conectar o Meta.");
  }

  try {
    const { searchParams } = request.nextUrl;
    const expected = request.cookies.get(META_OAUTH_STATE_COOKIE)?.value;
    if (!verifyMetaOauthState(searchParams.get("state"), expected, session.accessToken)) {
      return finish("Autorização expirada. Inicie a conexão novamente.");
    }

    const code = searchParams.get("code");
    if (searchParams.has("error") || !code) return finish("Autorização do Meta não concluída.");

    const client_id = process.env.FB_APP_ID;
    const client_secret = process.env.FB_APP_SECRET;
    if (!client_id || !client_secret) return finish("Integração Meta indisponível.");

    const shortLived = await exchange(new URLSearchParams({ client_id, client_secret, redirect_uri: metaOauthRedirectUri, code }));
    if (!shortLived) return finish("Não foi possível concluir a autorização do Meta.");

    const longLived = await exchange(new URLSearchParams({
      client_id, client_secret, grant_type: "fb_exchange_token", fb_exchange_token: shortLived,
    })).catch(() => null);

    const saved = await internalIntegration("meta/pending", session.accessToken, {
      method: "POST",
      body: { accessToken: longLived ?? shortLived },
    });
    return saved.status === 204 ? finish() : finish("Não foi possível guardar a autorização do Meta.");
  } catch {
    return finish("Não foi possível concluir a autorização do Meta.");
  }
}
