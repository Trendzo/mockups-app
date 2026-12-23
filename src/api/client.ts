import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { useSettings } from '../store/settings';
import { useAuth } from '../store/auth';
import { renewSession } from './session';
import { promptReasonForCode, useAllowancePrompt } from '../store/allowancePrompt';

/**
 * Single axios instance. The base URL is injected per-request from the settings
 * store so the Dev Settings screen (editable base URL) takes effect immediately
 * without recreating the client. The retailer JWT is attached when present
 * (closetx retailer routes require it).
 */
export const http: AxiosInstance = axios.create({
  timeout: 120000, // generation can be slow
});

http.interceptors.request.use(config => {
  config.baseURL = useSettings.getState().baseUrl;
  const token = useAuth.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A 401 means the access token expired. Every app login holds a device credential, so the
// token is renewed silently from it and the failed request is replayed once (renewal is
// single-flight, see api/session.ts). Only a server-side revoke ends the session: that sends
// the user back to Login with a notice, or the "your products moved" one when the device's
// guest workspace was claimed. A session that cannot be renewed (no credential, or a replay
// that still 401s) ends as 'expired'. Reading the token live inside the handler keeps this
// single-flight: the first logout clears it, so concurrent 401s that follow no-op.
http.interceptors.response.use(
  res => res,
  async error => {
    const status = error?.response?.status;
    const cfg = error?.config;
    const where = `${cfg?.method?.toUpperCase?.() ?? ''} ${cfg?.baseURL ?? ''}${cfg?.url ?? ''}`.trim();
    // Log the full server response so an internal server error's actual body
    // (message/stack/details) is visible in the Metro/device console.
    console.error(
      `[API error] ${where} â†’ ${status ?? 'no response'}`,
      error?.response?.data ?? error?.message ?? error,
    );
    const auth = useAuth.getState();
    if (status === 401 && auth.token) {
      if (cfg && auth.session && !cfg._renewed) {
        cfg._renewed = true;
        const renewed = await renewSession();
        if (renewed === 'ok') return http.request(cfg);
        if (renewed === 'unreachable') return Promise.reject(error);
        // Revoked server-side. A claimed guest sees the "products moved" notice; a guest whose
        // workspace is simply gone just lands on Login.
        const wasGuest = auth.retailer?.status === 'guest';
        useAuth.getState().logout(renewed === 'claimed' ? 'guest_claimed' : wasGuest ? 'user' : 'expired');
        return Promise.reject(error);
      }
      useAuth.getState().logout('expired');
      return Promise.reject(error);
    }

    if ((status === 403 || status === 429) && cfg?.method?.toLowerCase() !== 'get') {
      // The server refused something this tier cannot do (cap, AI budget, needs an account or
      // verified store): say why. Reads are skipped on purpose: a passive/polled GET must
      // never pop the sheet.
      const reason = promptReasonForCode(error?.response?.data?.error?.code);
      if (reason) useAllowancePrompt.getState().open(reason);
    }
    return Promise.reject(error);
  },
);

/** Unwrap the closetx envelope { success, data } → data. */
export function unwrapEnvelope<T>(payload: unknown): T {
  if (payload && typeof payload === 'object' && 'data' in (payload as any)) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

/** Are we in MOCK mode? Read live from the store. */
export const isMock = () => useSettings.getState().mock;

/** Current base URL (for building absolute /files fallbacks, health checks). */
export const currentBaseUrl = () => useSettings.getState().baseUrl;

export async function getJson<T>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await http.get<T>(url, config);
  return res.data;
}

export async function postJson<T>(
  url: string,
  body: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await http.post<T>(url, body, {
    headers: { 'Content-Type': 'application/json' },
    ...config,
  });
  return res.data;
}

export async function putJson<T>(
  url: string,
  body: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await http.put<T>(url, body, {
    headers: { 'Content-Type': 'application/json' },
    ...config,
  });
  return res.data;
}

export async function deleteJson<T>(
  url: string,
  body: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await http.delete<T>(url, {
    data: body,
    headers: { 'Content-Type': 'application/json' },
    ...config,
  });
  return res.data;
}

export async function postMultipart<T>(
  url: string,
  form: FormData,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await http.post<T>(url, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    ...config,
  });
  return res.data;
}
