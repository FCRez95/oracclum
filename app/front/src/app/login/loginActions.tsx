"use server";

import { headers } from "next/headers";
import { validator } from "@/utils/validator/validator";
import { LoginApi } from "../(DataAccessLayer)/(appServices)/callLoginApi";
import { createSession } from "../(DataAccessLayer)/(appServices)/calls/createSession/callCreateSession";
import { createDemoSession } from "@/demo/demoSession";
import { BACKEND_DEMO_EMAIL, BACKEND_DEMO_PASSWORD } from "@/demo/demoMode";

export async function loginAction(_prevState: unknown, formData: FormData) {
  const result = await validator("login", formData);
  if (!result.success) return { success: false, errors: result.errors };

  const login = await LoginApi({ email: formData.get("email"), password: formData.get("password") }, await headers());
  if (!login.accessToken) {
    const message = login.status === 429
      ? "Muitas tentativas. Tente novamente mais tarde."
      : "Falha no login. Verifique suas credenciais.";
    return { success: false, errors: { form: [message] } };
  }

  await createSession(login.accessToken);
  return { success: true };
}

export async function demoLoginAction() {
  try {
    await createDemoSession();
    return { success: true };
  } catch {
    return { success: false, errors: { form: ["Nao foi possivel iniciar o modo demo."] } };
  }
}

export async function backendDemoLoginAction() {
  try {
    const login = await LoginApi({ email: BACKEND_DEMO_EMAIL, password: BACKEND_DEMO_PASSWORD }, await headers());
    if (!login.accessToken) return { success: false, errors: { form: ["Nao foi possivel iniciar o demo com backend."] } };

    await createSession(login.accessToken);
    return { success: true };
  } catch {
    return { success: false, errors: { form: ["Nao foi possivel iniciar o demo com backend."] } };
  }
}
