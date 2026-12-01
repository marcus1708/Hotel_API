import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const axios = require("axios");
const source = await readFile(new URL("./App.tsx", import.meta.url), "utf8");
const compiled = await build({
  stdin: { contents: `${source}\nexport { Dashboard, ReservationsPage, Login, useLoad };\nexport { default as NotificationPopup } from "./components/NotificationPopup";\nexport { AuthProvider } from "./contexts/AuthContext";\nexport { default as client, resetApiSession } from "./services/api";\nexport { dismissNotification, notify } from "./services/notifications";`, resolveDir: fileURLToPath(new URL(".", import.meta.url)), sourcefile: "App.tsx", loader: "tsx" },
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-router-dom", "lucide-react", "axios"],
  define: { "import.meta.env.VITE_API_URL": '""' },
});

let effects = [];
let state = [];
let hook = 0;
let authValue = null;
let navigations = [];
const react = {
  useState(initial) { const i = hook++; if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial; return [state[i], value => { state[i] = value; }]; },
  useEffect(effect) { effects.push(effect); },
  useMemo(fn) { return fn(); },
  useRef(value) { return { current: value }; },
  useSyncExternalStore(_subscribe, snapshot) { return snapshot(); },
  createContext() { return { Provider: "provider" }; },
  useContext() { return authValue; },
};
const storage = new Map();
const localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
const modules = { react, axios, "react/jsx-runtime": require("react/jsx-runtime"), "react-router-dom": { ...require("react-router-dom"), useNavigate: () => path => navigations.push(path) }, "lucide-react": require("lucide-react") };
const events = new Map();
const window = { addEventListener: (name, handler) => events.set(name, handler), removeEventListener: (name, handler) => { if (events.get(name) === handler) events.delete(name); } };
const context = { module: { exports: {} }, exports: {}, require: name => modules[name] ?? require(name), localStorage, window, AbortController, Date, Promise, console };
context.exports = context.module.exports;
vm.runInNewContext(compiled.outputFiles[0].text, context);
const { client, resetApiSession, dismissNotification, notify, NotificationPopup, Dashboard, ReservationsPage, AuthProvider, Login, useLoad } = context.module.exports;
const response = (config, data) => ({ data, status: 200, statusText: "OK", headers: {}, config });
const failure = (config, data) => new axios.AxiosError("internal error", "ERR_BAD_REQUEST", config, null, response(config, data));
const popup = () => { const tree = NotificationPopup(); return tree ? tree.props.children : null; };
const current = () => popup()?.props.children[0].props.children;
const flush = () => new Promise(resolve => setImmediate(resolve));

beforeEach(() => { resetApiSession(); storage.clear(); events.clear(); effects = []; state = []; hook = 0; authValue = null; navigations = []; });

describe("API notification integration", () => {
  it("should preserve response data and queue each GET and CRUD message literally", async () => {
    const messages = [" Hotéis encontrados\n", "Usuários encontrados", "Reservas encontradas", "Hotel cadastrado com sucesso", "Hotel atualizado com sucesso", "Reserva cancelada com sucesso", "Hotel excluído com sucesso"];
    let i = 0;
    client.defaults.adapter = async config => response(config, { message: messages[i++], token: "secret", data: [1] });
    const first = await client.get("/hoteis");
    await client.get("/usuarios"); await client.get("/reservas"); await client.post("/hoteis", {}); await client.put("/hoteis/1", {}); await client.patch("/reservas/1/cancelar"); await client.delete("/hoteis/1");
    assert.equal(first.data.token, "secret");
    for (const message of messages) { assert.equal(current(), message); dismissNotification(); }
    assert.equal(popup(), null);
  });
  it("should show an API error once and retain the original error", async () => {
    let original;
    client.defaults.adapter = async config => { original = failure(config, { message: "Email ou senha inválidos", token: "secret" }); throw original; };
    await assert.rejects(client.post("/login", {}), error => error === original);
    assert.equal(current(), "Email ou senha inválidos");
    dismissNotification(); assert.equal(popup(), null);
  });
  it("should not notify when success or error has no usable message", async () => {
    for (const data of [{}, { message: "" }, { message: "  " }, { message: 4 }, { message: { token: "secret" } }, "text"]) {
      client.defaults.adapter = async config => response(config, data);
      await client.get("/hoteis");
      client.defaults.adapter = async config => { throw failure(config, data); };
      await assert.rejects(client.get("/hoteis"));
    }
    assert.equal(popup(), null);
  });
  it("should preserve separate identical messages in FIFO order", async () => {
    client.defaults.adapter = async config => response(config, { message: "Repetida" });
    await client.get("/hoteis"); await client.get("/hoteis");
    assert.equal(current(), "Repetida"); dismissNotification(); assert.equal(current(), "Repetida"); dismissNotification(); assert.equal(popup(), null);
  });
  it("should ignore late responses after the session changes", async () => {
    let resolve;
    client.defaults.adapter = config => new Promise(done => { resolve = () => done(response(config, { message: "antiga" })); });
    const pending = client.get("/reservas"); resetApiSession(); resolve();
    await assert.rejects(pending, axios.isCancel);
    assert.equal(popup(), null);
  });
  it("should ignore late errors after the session changes", async () => {
    let reject;
    client.defaults.adapter = config => new Promise((_done, fail) => { reject = () => fail(failure(config, { message: "antiga" })); });
    const pending = client.get("/reservas"); resetApiSession(); reject();
    await assert.rejects(pending, axios.isCancel);
    assert.equal(popup(), null);
  });
  it("should invalidate requests immediately when another tab changes the token", async () => {
    storage.set("token", "Bearer old");
    let resolve;
    client.defaults.adapter = config => new Promise(done => { resolve = () => done(response(config, { message: "old data" })); });
    const pending = client.get("/reservas");
    storage.set("token", "Bearer new");
    resolve(); await assert.rejects(pending, axios.isCancel);
    assert.equal(popup(), null);
  });
  it("should synchronize a cross-tab session and clear old notifications without writing tokens", () => {
    storage.set("token", "Bearer old"); storage.set("usuario", JSON.stringify({ nome: "old" }));
    AuthProvider({ children: null }); const cleanup = effects[0]();
    notify("old message");
    storage.set("token", "Bearer new"); storage.set("usuario", JSON.stringify({ nome: "new" }));
    events.get("storage")({ storageArea: localStorage, key: "token" });
    assert.equal(state[0], "Bearer new");
    assert.equal(state[1].nome, "new");
    assert.equal(storage.get("token"), "Bearer new");
    assert.equal(popup(), null);
    cleanup(); assert.equal(events.has("storage"), false);
  });
  it("should ignore cancelled responses without emitting a fallback", async () => {
    let resolve;
    client.defaults.adapter = config => new Promise(done => { resolve = () => done(response(config, { message: "cancelada" })); });
    const controller = new AbortController(); const pending = client.get("/hoteis", { signal: controller.signal });
    controller.abort(); resolve(); await assert.rejects(pending, axios.isCancel);
    assert.equal(popup(), null);
  });
  it("should persist a login success across navigation and retain identity", async () => {
    client.defaults.adapter = async config => response(config, { message: "Login realizado com sucesso", token: "123" });
    const auth = AuthProvider({ children: null }).props.value;
    await auth.login("guest@example.com", "password");
    assert.equal(storage.get("token"), "Bearer 123");
    assert.deepEqual(JSON.parse(storage.get("usuario")), { email: "guest@example.com" });
    assert.equal(current(), "Login realizado com sucesso");
    auth.logout(); assert.equal(storage.get("token"), undefined); assert.equal(popup(), null);
  });
  it("should preserve the literal login notification through navigation and StrictMode while ignoring old requests", async () => {
    let resolveOld;
    client.defaults.adapter = config => config.url === "/old" ? new Promise(done => { resolveOld = () => done(response(config, { message: "sessão anterior" })); }) : Promise.resolve(response(config, { message: "Login realizado com sucesso", token: "123" }));
    const old = client.get("/old"); notify("fila anterior");
    authValue = AuthProvider({ children: null }).props.value;
    hook = 0; state = ["guest@example.com", "password", false];
    const tree = Login();
    const form = tree.props.children[1].props.children[3];
    await form.props.onSubmit({ preventDefault() {} });
    assert.deepEqual(navigations, ["/"]);
    assert.equal(storage.get("token"), "Bearer 123");
    assert.equal(current(), "Login realizado com sucesso");
    resolveOld(); await assert.rejects(old, axios.isCancel);
    client.defaults.adapter = async config => response(config, { message: config.url });
    effects = []; hook = 0; state = [];
    Dashboard(); const effect = effects[0]; const cleanup = effect(); cleanup(); effect(); await flush();
    const messages = []; while (popup()) { messages.push(current()); dismissNotification(); }
    assert.deepEqual(messages, ["Login realizado com sucesso"]);
  });
  it("should not show a successful login without a usable token", async () => {
    client.defaults.adapter = async config => response(config, { message: "Login realizado com sucesso" });
    authValue = AuthProvider({ children: null }).props.value;
    hook = 0; state = ["guest@example.com", "password", false];
    const form = Login().props.children[1].props.children[3];
    await form.props.onSubmit({ preventDefault() {} });
    assert.equal(storage.get("token"), undefined);
    assert.deepEqual(navigations, []);
    assert.equal(current(), "A resposta do login não retornou um token.");
    dismissNotification(); assert.equal(popup(), null);
  });
  it("should expose a centered modal dialog containing only the message", () => {
    notify("Erro literal\nsegunda linha");
    const dialog = popup();
    assert.deepEqual([dialog.props.role, dialog.props["aria-modal"], dialog.props["aria-describedby"], dialog.props.children[0].props.children], ["dialog", "true", "notification-message", "Erro literal\nsegunda linha"]);
    assert.equal(dialog.props.children[1].props.children, "OK");
    dialog.props.children[1].props.onClick(); assert.equal(popup(), null);
  });
});

describe("dashboard and modal loading", () => {
  it("should show dashboard GET errors without success popups", async () => {
    client.defaults.adapter = async config => {
      if (config.url === "/usuarios") throw failure(config, { message: "Erro ao listar usuários" });
      return response(config, { message: config.url === "/hoteis" ? "Hotéis encontrados" : "Reservas encontradas", hoteis: [{ _id: "h" }], reservas: [] });
    };
    Dashboard(); effects[0](); await flush();
    const messages = []; while (popup()) { messages.push(current()); dismissNotification(); }
    assert.deepEqual(messages, ["Erro ao listar usuários"]);
    assert.equal(state[0].length, 1);
  });
  it("should display a generic fallback for a network failure in the dashboard", async () => {
    client.defaults.adapter = async config => { if (config.url === "/reservas") throw new axios.AxiosError("secret network detail", "ERR_NETWORK", config); return response(config, {}); };
    Dashboard(); effects[0](); await flush();
    assert.equal(current(), "Não foi possível carregar /reservas. Verifique o endpoint da API.");
    dismissNotification(); assert.equal(popup(), null);
  });
  it("should load reservations and hotels without success popups", async () => {
    client.defaults.adapter = async config => response(config, { message: config.url === "/hoteis" ? "Hotéis encontrados" : "Reservas encontradas" });
    ReservationsPage(); effects[0](); effects[1](); await flush();
    assert.equal(popup(), null);
  });
  it("should preserve API errors for list loads and refreshes", async () => {
    client.defaults.adapter = async config => { throw failure(config, { message: "Falha ao consultar hotéis" }); };
    const page = useLoad("/hoteis", ["hoteis"]); effects[0](); await flush();
    assert.equal(current(), "Falha ao consultar hotéis"); dismissNotification();
    await page.load(); assert.equal(current(), "Falha ao consultar hotéis"); dismissNotification();
    assert.equal(popup(), null);
  });
  it("should not show a list success after navigation or update unmounted state", async () => {
    let resolve;
    client.defaults.adapter = config => new Promise(done => { resolve = () => done(response(config, { message: "Hotéis encontrados", hoteis: [{ _id: "h" }] })); });
    useLoad("/hoteis", ["hoteis"]); const cleanup = effects[0](); cleanup(); resolve(); await flush();
    assert.equal(popup(), null);
    assert.equal(state[0].length, 0);
  });
  it("should not let an older initial GET overwrite the post-mutation refresh", async () => {
    const pending = [];
    client.defaults.adapter = config => new Promise(done => pending.push(data => done(response(config, data))));
    const page = useLoad("/hoteis", ["hoteis"]); effects[0]();
    const refreshed = page.load();
    assert.equal(pending.length, 2);
    pending[1]({ message: "Atualizados", hoteis: [{ _id: "new" }] }); await refreshed;
    pending[0]({ message: "Anteriores", hoteis: [{ _id: "old" }] }); await flush();
    assert.equal(state[0][0]._id, "new");
    assert.equal(popup(), null);
  });
  it("should avoid duplicate notifications from StrictMode effect cleanup", async () => {
    const pending = [];
    client.defaults.adapter = config => new Promise(done => pending.push(() => done(response(config, { message: config.url }))));
    Dashboard(); const effect = effects[0]; const cleanup = effect(); cleanup(); effect();
    pending.forEach(resolve => resolve()); await flush();
    assert.equal(pending.length, 3);
    const messages = []; while (popup()) { messages.push(current()); dismissNotification(); }
    assert.deepEqual(messages, []);
  });
});
