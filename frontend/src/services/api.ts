import axios, { type AxiosResponse } from "axios";
import { apiMessage, clearNotifications, notify } from "./notifications";

const initialLoads = new Map<string, Promise<AxiosResponse>>();

let sessionGeneration = 0;
let sessionIdentity = {};
const sessionListeners = new Set<() => void>();
export function subscribeApiSession(listener: () => void) {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}
let identityToken: string | null | undefined;
export function getApiSessionKey() {
  const token = localStorage.getItem("token");
  if (identityToken !== token) { identityToken = token; sessionIdentity = {}; }
  return sessionIdentity;
}
export function resetApiSession() {
  sessionGeneration++;
  sessionListeners.forEach(listener => listener());
  identityToken = localStorage.getItem("token");
  sessionIdentity = {};
  initialLoads.clear();
  clearNotifications();
}

declare module "axios" {
  interface AxiosRequestConfig { suppressSuccessMessage?: boolean }
  interface InternalAxiosRequestConfig { sessionGeneration?: number; requestToken?: string | null }
}

// Altere VITE_API_URL caso sua API esteja em outro endereço.
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:3333" });

api.interceptors.request.use((config) => {
  config.sessionGeneration = sessionGeneration;
  const token = localStorage.getItem("token");
  config.requestToken = token;
  if (token) config.headers.Authorization = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  return config;
}, undefined, { synchronous: true });

export function isIgnoredApiError(error: unknown) {
  return axios.isCancel(error);
}

api.interceptors.response.use(
  response => {
    if (response.config.sessionGeneration !== sessionGeneration || response.config.requestToken !== localStorage.getItem("token") || response.config.signal?.aborted) {
      return Promise.reject(new axios.CanceledError("Resposta de sessão anterior ou requisição cancelada"));
    }
    const message = apiMessage(response.data);
    if (message && !response.config.suppressSuccessMessage) notify(message);
    return response;
  },
  error => {
    if (axios.isCancel(error) || (error.config && (error.config.sessionGeneration !== sessionGeneration || error.config.requestToken !== localStorage.getItem("token") || error.config.signal?.aborted))) {
      return Promise.reject(new axios.CanceledError("Resposta de sessão anterior ou requisição cancelada"));
    }
    const message = apiMessage(error.response?.data);
    if (message) notify(message);
    return Promise.reject(error);
  }
);

export function getInitialLoad(url: string) {
  const key = `${sessionGeneration}:${localStorage.getItem("token") ?? ""}:${url}`;
  const existing = initialLoads.get(key);
  if (existing) return existing;
  const request = api.get(url, { suppressSuccessMessage: true }).catch(error => {
    if (!isIgnoredApiError(error) && !apiMessage(error.response?.data)) {
      notify(`Não foi possível carregar ${url}. Verifique o endpoint da API.`);
    }
    throw error;
  }).finally(() => {
    if (initialLoads.get(key) === request) initialLoads.delete(key);
  });
  initialLoads.set(key, request);
  return request;
}

export default api;
