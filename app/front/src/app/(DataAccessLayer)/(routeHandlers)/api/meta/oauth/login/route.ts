import { NextRequest, NextResponse } from "next/server";
import { metaApiVersion, metaOauthRedirectUri } from "@/config/appConfig";
import { createMetaOauthState, META_OAUTH_STATE_COOKIE, META_OAUTH_STATE_SECONDS } from "@/lib/metaOauth";
import { SESSION_COOKIE, verifyActiveSession } from "@/lib/session";
import { getShortLivedSecureCookieOptions } from "@/lib/sessionCookie";

const SCOPES = ["ads_read", "ads_management", "public_profile"];

export async function GET(request: NextRequest) {
  const session = await verifyActiveSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session || session.demoMode || !session.contract.contract_signed) {
    return NextResponse.json({ error: "Sessão inválida para conectar o Meta." }, { status: 403 });
  }

  const clientId = process.env.FB_APP_ID;
  if (!clientId) return NextResponse.json({ error: "Integração Meta indisponível." }, { status: 503 });

  try {
    const state = createMetaOauthState(session.accessToken);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: metaOauthRedirectUri,
      scope: SCOPES.join(","),
      response_type: "code",
      state,
    });
    const authUrl = "https://www.facebook.com/" + metaApiVersion + "/dialog/oauth?" + params;
    const response = NextResponse.json({ authUrl }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(META_OAUTH_STATE_COOKIE, state, getShortLivedSecureCookieOptions(META_OAUTH_STATE_SECONDS));
    return response;
  } catch {
    return NextResponse.json({ error: "Não foi possível iniciar a conexão com o Meta." }, { status: 503 });
  }
}
