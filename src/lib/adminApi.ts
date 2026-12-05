export interface AdminReply<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
}

/** Llama a una función de administración con la clave como Bearer. Nunca lanza: devuelve el error como respuesta. */
export async function callAdmin<T = Record<string, unknown>>(
  path: string,
  secret: string,
  method: "GET" | "POST" = "POST",
  body?: unknown,
): Promise<AdminReply<T>> {
  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${secret}`,
    };
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: "sin conexión con el servidor" } as T,
    };
  }
}
