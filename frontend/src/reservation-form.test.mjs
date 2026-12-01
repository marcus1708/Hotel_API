import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const source = await readFile(new URL("./App.tsx", import.meta.url), "utf8");
const compiled = await build({
  stdin: { contents: `${source}\nexport { ReservationsPage };`, resolveDir: fileURLToPath(new URL(".", import.meta.url)), sourcefile: "App.tsx", loader: "tsx" },
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-router-dom", "lucide-react", "./contexts/AuthContext", "./components/ProtectedRoute", "./services/api", "./services/notifications"],
});

function renderForm(form, post) {
  const availability = { form: JSON.stringify(form), session: "session", data: { disponivel: true, quartosDisponiveis: 3, quantidadeQuartos: 2, quantidadeDiarias: 1, precoDiaria: 100, valorTotal: 200 } };
  const state = [[], false, "", [{ _id: "hotel-id", nome: "Hotel" }], false, "", true, form, false, "", availability, false, {}];
  let hook = 0;
  let refHook = 0;
  const api = { post, get: async () => ({ data: { reservas: [] } }) };
  const notifications = [];
  const modules = {
    react: { useRef: initial => ({ current: refHook++ === 5 ? availability : initial }), useState: initial => { const index = hook++; return [state[index] ?? initial, value => { state[index] = value; }]; }, useEffect: () => {} },
    "react/jsx-runtime": require("react/jsx-runtime"),
    "react-router-dom": require("react-router-dom"), "lucide-react": require("lucide-react"), "./contexts/AuthContext": {}, "./components/ProtectedRoute": {},
    "./services/api": { default: api, getApiSessionKey: () => "session", getInitialLoad: api.get, isIgnoredApiError: () => false, __esModule: true },
    "./services/notifications": { notify: message => notifications.push(message), errorMessage: error => { const message = error?.response?.data?.message; return typeof message === "string" && message.trim() ? message : undefined; } },
  };
  const context = { module: { exports: {} }, exports: {}, require: name => modules[name] ?? require(name), Date, Promise, console };
  context.exports = context.module.exports;
  vm.runInNewContext(compiled.outputFiles[0].text, context);
  const tree = context.module.exports.ReservationsPage();
  const modal = tree.props.children.find(child => child?.props?.title === "Nova reserva");
  return { form: modal.props.children, state, notifications };
}

const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
const afterTomorrow = new Date(tomorrow);
afterTomorrow.setDate(afterTomorrow.getDate() + 1);
const formatLocal = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const validForm = { hotel: "hotel-id", dataCheckin: formatLocal(tomorrow), dataCheckout: formatLocal(afterTomorrow), quantidadeQuartos: "2" };

const integrationCompiled = await build({
  stdin: { contents: `${source}\nexport { ReservationsPage, Modal, RescheduleModal, ClosingModal };\nexport { default as client, resetApiSession } from "./services/api";\nexport { default as NotificationPopup } from "./components/NotificationPopup";\nexport { dismissNotification } from "./services/notifications";`, resolveDir: fileURLToPath(new URL(".", import.meta.url)), sourcefile: "App.tsx", loader: "tsx" },
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-router-dom", "lucide-react", "axios"],
  define: { "import.meta.env.VITE_API_URL": '""' },
});

function harness(reservas = []) {
  const axios = require("axios");
  const slots = []; let index = 0; const effects = [];
  const react = {
    useState(initial) { const i = index++; if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial; return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = index++; return slots[i] ?? (slots[i] = { current: initial }); },
    useEffect(effect) { index++; effects.push(effect); },
    useSyncExternalStore(_subscribe, snapshot) { return snapshot(); },
    createContext() { return { Provider: "provider" }; },
  };
  const storage = new Map();
  const localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  const modules = { react, axios, "react/jsx-runtime": require("react/jsx-runtime"), "react-router-dom": require("react-router-dom"), "lucide-react": require("lucide-react") };
  let confirmed = true; let confirmCalls = 0;
  const context = { module: { exports: {} }, exports: {}, require: name => modules[name] ?? require(name), localStorage, AbortController, crypto: webcrypto, isSecureContext: true, Date, Promise, console, confirm: () => { confirmCalls++; return confirmed; } };
  context.exports = context.module.exports; vm.runInNewContext(integrationCompiled.outputFiles[0].text, context);
  const { ReservationsPage, Modal, RescheduleModal, ClosingModal, client, resetApiSession, NotificationPopup, dismissNotification } = context.module.exports;
  const response = (config, data) => ({ data, status: 200, statusText: "OK", headers: {}, config });
  const fail = (config, message) => new axios.AxiosError("internal", "ERR_BAD_REQUEST", config, null, response(config, { message }));
  client.defaults.adapter = async config => response(config, config.url === "/reservas" ? { reservas } : { hoteis: [{ _id: "hotel-id", nome: "Hotel" }] });
  function render() { index = 0; effects.length = 0; return ReservationsPage(); }
  function find(node, predicate, found = []) {
    if (!node || typeof node !== "object") return found;
    if (Array.isArray(node)) { for (const child of node) find(child, predicate, found); return found; }
    if (predicate(node)) found.push(node);
    const children = node.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) find(child, predicate, found);
    if (node.props?.action) find(node.props.action, predicate, found);
    return found;
  }
  const byText = (tree, text) => find(tree, n => n.type === "button" && n.props.children === text)[0];
  const form = tree => find(tree, n => n.type === "form")[0];
  const field = (tree, text) => find(tree, n => n.type === "label" && n.props.children?.[0] === text)[0].props.children[1];
  const popup = () => { index = 0; return NotificationPopup()?.props.children.props.children[0].props.children ?? null; };
  async function mount() { render(); const cleanups = effects.map(effect => effect()); await new Promise(resolve => setImmediate(resolve)); render(); return () => cleanups.forEach(cleanup => cleanup?.()); }
  async function openForm() {
    byText(render(), " Nova reserva")?.props.onClick();
    if (!form(render())) find(render(), n => n.props?.title === "Reservas")[0].props.action.props.onClick();
    for (const [label, value] of [["Hotel", "1"], ["Data de check-in", validForm.dataCheckin], ["Data de check-out", validForm.dataCheckout], ["Quantidade de quartos", validForm.quantidadeQuartos]]) field(render(), label).props.onChange({ target: { value } });
  }
  return { render, find, field, form, byText, popup, dismissNotification, client, response, fail, resetApiSession, storage, mount, openForm, Modal, RescheduleModal, ClosingModal, renderComponent: (Component, props) => { index = 0; effects.length = 0; return Component(props); }, runEffects: () => effects.map(effect => effect()), resetSlots: () => { slots.length = 0; }, setSecureContext: value => { context.isSecureContext = value; }, setConfirm: value => { confirmed = value; }, getConfirmCalls: () => confirmCalls };
}

const availabilityData = { message: "Consulta realizada", disponivel: true, quartosDisponiveis: 3, quantidadeQuartos: 2, quantidadeDiarias: 1, precoDiaria: 100, valorTotal: 200 };
const event = { preventDefault() {} };

describe("reservation availability integration", () => {
  it("should query the contract, display the estimate and only then post the reservation", async () => {
    const h = harness(); await h.mount(); await h.openForm(); const calls = [];
    h.client.defaults.adapter = async config => { calls.push(config); return h.response(config, config.method === "get" && config.url.endsWith("/disponibilidade") ? availabilityData : { message: "Reserva criada", reservas: [] }); };
    let tree = h.render(); assert.equal(h.byText(tree, "Criar reserva").props.disabled, true);
    await h.byText(tree, "Consultar disponibilidade").props.onClick(); tree = h.render();
    assert.equal(calls[0].url, "/hoteis/hotel-id/disponibilidade");
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].params)), { dataCheckin: validForm.dataCheckin, dataCheckout: validForm.dataCheckout, quantidadeQuartos: 2 });
    assert.equal(h.popup(), null);
    assert.equal(h.byText(tree, "Criar reserva").props.disabled, false);
    const status = h.find(tree, n => n.props?.role === "status")[0];
    const text = JSON.stringify(status.props.children);
    for (const part of ["Disponível", "Quartos disponíveis", "Diárias", "100,00", "200,00"]) assert.ok(text.includes(part));
    await h.form(tree).props.onSubmit(event);
    assert.equal(calls[1].method, "post"); assert.deepEqual(JSON.parse(calls[1].data), { hotel: "hotel-id", dataCheckin: validForm.dataCheckin, dataCheckout: validForm.dataCheckout, quantidadeQuartos: 2 });
    assert.equal(h.popup(), "Reserva criada");
  });
  it("should not enable creation after unavailable or error responses and allow retry", async () => {
    const h = harness(); await h.mount(); await h.openForm(); let attempt = 0;
    h.client.defaults.adapter = async config => { attempt++; if (attempt === 1) return h.response(config, { ...availabilityData, disponivel: false }); if (attempt === 2) throw h.fail(config, "Erro literal na consulta"); return h.response(config, availabilityData); };
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true);
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true); assert.equal(h.popup(), "Erro literal na consulta"); h.dismissNotification();
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, false);
  });
  it("should reject malformed responses safely and support another consultation", async () => {
    for (const payload of [null, {}, { ...availabilityData, disponivel: "true" }, { ...availabilityData, quartosDisponiveis: -1 }, { ...availabilityData, quantidadeDiarias: 1.5 }, { ...availabilityData, quantidadeQuartos: 3 }, { ...availabilityData, precoDiaria: NaN }, { ...availabilityData, valorTotal: "200" }, { ...availabilityData, valorTotal: -1 }]) {
      const h = harness(); await h.mount(); await h.openForm(); h.client.defaults.adapter = async config => h.response(config, payload);
      await h.byText(h.render(), "Consultar disponibilidade").props.onClick();
      assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true);
      assert.equal(h.find(h.render(), n => n.props?.role === "status").length, 0);
      assert.equal(h.popup(), "Não foi possível consultar a disponibilidade.");
      h.dismissNotification(); h.client.defaults.adapter = async config => h.response(config, availabilityData);
      await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, false);
    }
  });
  it("should suppress late success and errors after edit, close, unmount or session change", async () => {
    for (const action of ["edit", "close", "unmount", "session", "token"]) for (const error of [false, true]) {
      const h = harness(); const cleanup = await h.mount(); await h.openForm(); let finish;
      h.client.defaults.adapter = config => new Promise((resolve, reject) => { finish = () => error ? reject(h.fail(config, "Mensagem antiga")) : resolve(h.response(config, availabilityData)); });
      const pending = h.byText(h.render(), "Consultar disponibilidade").props.onClick();
      if (action === "edit") h.field(h.render(), "Quantidade de quartos").props.onChange({ target: { value: "3" } });
      if (action === "close") h.find(h.render(), n => n.props?.title === "Nova reserva")[0].props.close();
      if (action === "unmount") cleanup();
      if (action === "session") h.resetApiSession();
      if (action === "token") h.storage.set("token", "new token");
      finish(); await pending;
      assert.equal(h.popup(), null, `${action} ${error}`);
      const tree = h.render(); assert.equal(h.find(tree, n => n.props?.role === "status").length, 0);
      if (h.form(tree)) assert.equal(h.byText(tree, "Criar reserva").props.disabled, true);
    }
  });
  it("should suppress late errors when closed with the X or backdrop and reset the form", async () => {
    for (const method of ["x", "backdrop"]) {
      const h = harness(); await h.mount(); await h.openForm(); let reject;
      h.client.defaults.adapter = config => new Promise((_resolve, fail) => { reject = () => fail(h.fail(config, "Resposta antiga")); });
      const request = h.byText(h.render(), "Consultar disponibilidade").props.onClick();
      const modal = h.find(h.render(), n => n.props?.title === "Nova reserva")[0];
      const modalTree = h.Modal(modal.props);
      if (method === "x") h.find(modalTree, n => n.type === "button")[0].props.onClick();
      else { const target = {}; modalTree.props.onMouseDown({ target, currentTarget: target }); }
      reject(); await request; assert.equal(h.popup(), null); assert.equal(h.form(h.render()), undefined);
      h.find(h.render(), n => n.props?.title === "Reservas")[0].props.action.props.onClick();
      assert.equal(h.field(h.render(), "Hotel").props.value, ""); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true);
    }
  });
  it("should not let a previous query overwrite a newer result or its notification", async () => {
    const h = harness(); await h.mount(); await h.openForm(); const pending = [];
    h.client.defaults.adapter = config => new Promise((resolve, reject) => pending.push({ config, resolve, reject }));
    const first = h.byText(h.render(), "Consultar disponibilidade").props.onClick();
    h.field(h.render(), "Quantidade de quartos").props.onChange({ target: { value: "1" } });
    const second = h.byText(h.render(), "Consultar disponibilidade").props.onClick();
    pending[1].resolve(h.response(pending[1].config, { ...availabilityData, quantidadeQuartos: 1, quartosDisponiveis: 1, valorTotal: 100 })); await second;
    pending[0].reject(h.fail(pending[0].config, "Erro obsoleto")); await first;
    const tree = h.render(); assert.equal(h.popup(), null); assert.equal(h.byText(tree, "Criar reserva").props.disabled, false);
    assert.ok(JSON.stringify(h.find(tree, n => n.props?.role === "status")[0].props.children).includes("100,00"));
  });
  it("should block duplicate query and create submissions without a rerender and allow retry after failure", async () => {
    const h = harness(); await h.mount(); await h.openForm(); const calls = []; let finish;
    h.client.defaults.adapter = config => { calls.push(config); if (config.method === "get") return new Promise(resolve => { finish = () => resolve(h.response(config, availabilityData)); }); return new Promise((_resolve, reject) => { finish = () => reject(h.fail(config, "Erro ao criar")); }); };
    const check = h.byText(h.render(), "Consultar disponibilidade").props.onClick; const a = check(); const b = check(); assert.equal(calls.length, 1); finish(); await Promise.all([a,b]);
    const submit = h.form(h.render()).props.onSubmit; const c = submit(event); const d = submit(event); assert.equal(calls.length, 2); finish(); await Promise.all([c,d]);
    assert.equal(h.popup(), "Erro ao criar"); h.dismissNotification(); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true);
    const retry = h.byText(h.render(), "Consultar disponibilidade").props.onClick(); finish(); await retry; assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, false);
  });
  it("should invalidate an already completed estimate when the session changes", async () => {
    const h = harness(); await h.mount(); await h.openForm(); let posts = 0;
    h.client.defaults.adapter = async config => { if (config.method === "post") posts++; return h.response(config, availabilityData); };
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); const submit = h.form(h.render()).props.onSubmit;
    h.resetApiSession(); await submit(event); assert.equal(posts, 0); assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true); assert.equal(h.find(h.render(), n => n.props?.role === "status").length, 0);
  });
  it("should invalidate the estimate after every field change including changing back", async () => {
    for (const [label, value, original] of [["Hotel", "", "1"], ["Data de check-in", validForm.dataCheckout, validForm.dataCheckin], ["Data de check-out", validForm.dataCheckin, validForm.dataCheckout], ["Quantidade de quartos", "3", "2"]]) {
      const h = harness(); await h.mount(); await h.openForm(); h.client.defaults.adapter = async config => h.response(config, availabilityData);
      await h.byText(h.render(), "Consultar disponibilidade").props.onClick();
      h.field(h.render(), label).props.onChange({ target: { value } }); h.field(h.render(), label).props.onChange({ target: { value: original } });
      assert.equal(h.byText(h.render(), "Criar reserva").props.disabled, true);
      await h.form(h.render()).props.onSubmit(event); assert.equal(h.find(h.render(), n => n.props?.role === "status").length, 0);
    }
  });
});
describe("reservation lifecycle actions", () => {
  it("should show readable states, local actual timestamps and only valid actions", async () => {
    const checkin = "2026-12-10T23:45:00.000Z", checkout = "2026-12-11T10:15:00.000Z";
    const reservations = [
      { _id:"confirmed", status:"CONFIRMADA", hotel:null, dataCheckin:"2099-01-01T00:00:00.000Z" },
      { _id:"staying", status:"HOSPEDADA", dataCheckinEfetivo:checkin },
      { _id:"finished", status:"FINALIZADA", dataCheckinEfetivo:checkin, dataCheckoutEfetivo:checkout },
      { _id:"cancelled", status:"CANCELADA" },
      { _id:"unknown", status:"OTHER" },
      { _id:"today", status:"CONFIRMADA", dataCheckin:new Date().toISOString().slice(0,10)+"T00:00:00.000Z" },
      { _id:"past", status:"CONFIRMADA", dataCheckin:"2000-01-01T00:00:00.000Z" }
    ];
    const h = harness(reservations); await h.mount(); const rows = h.find(h.render(), n => n.type === "tbody")[0].props.children;
    const columns = row => row.props.children;
    assert.equal(columns(rows[0])[1].props.children, "01/01/2099"); assert.equal(columns(rows[0])[3].props.children, "—");
    assert.equal(columns(rows[0])[0].props.children.props.children[1].props.children.props.children, "Reserva");
    const exposed = h.find(h.render(), n => typeof n.type === "string" && Object.entries(n.props || {}).some(([key, value]) => key !== "children" && typeof value === "string" && value.includes("confirmed")));
    assert.equal(exposed.length, 0);
    assert.equal(columns(rows[1])[3].props.children, new Date(checkin).toLocaleString("pt-BR"));
    assert.equal(columns(rows[2])[4].props.children, new Date(checkout).toLocaleString("pt-BR"));
    assert.deepEqual(Array.from(rows.slice(0,4), row => columns(row)[5].props.children.props.children), ["Confirmada", "Hospedada", "Finalizada", "Cancelada"]);
    const labels = h.find(h.render(), n => n.type === "button" && n.props["aria-label"]).map(n => n.props["aria-label"]);
    assert.deepEqual(Array.from(labels), ["Registrar check-in da reserva", "Remarcar reserva", "Cancelar reserva", "Consumos da reserva", "Registrar check-out da reserva", "Ver fechamento da reserva", "Registrar check-in da reserva", "Remarcar reserva", "Registrar check-in da reserva", "Remarcar reserva"]);
  });
  it("should follow the backend UTC midnight cancellation rule", async () => {
    const today = new Date().toISOString().slice(0,10);
    const h = harness([{ _id:"midnight", status:"CONFIRMADA", dataCheckin:today+"T00:00:00.000Z" }, { _id:"after", status:"CONFIRMADA", dataCheckin:today+"T00:00:01.000Z" }]);
    await h.mount(); const labels = h.find(h.render(), n => n.props?.title === "Cancelar reserva").map(n => n.props["aria-label"]);
    assert.deepEqual(Array.from(labels), ["Cancelar reserva"]);
  });
  it("should send check-in without confirmation and open the checkout modal", async () => {
    const h = harness([{ _id:"r", status:"CONFIRMADA", hotel:{ nome:"Hotel" }, dataCheckin:"2099-01-01T00:00:00.000Z" }]); await h.mount();
    let finish; const calls = []; let refreshed = [{ _id:"r", status:"CONFIRMADA", hotel:{ nome:"Hotel" }, dataCheckin:"2099-01-01T00:00:00.000Z" }];
    h.client.defaults.adapter = config => { calls.push(config); if(config.method === "get") return Promise.resolve(h.response(config, { reservas: refreshed })); return new Promise(resolve => { finish = data => resolve(h.response(config, data)); }); };
    const button = h.byText(h.render(), "Check-in"); h.setConfirm(false);
    const a = button.props.onClick(), b = button.props.onClick(); assert.equal(h.getConfirmCalls(), 0); assert.equal(calls.length, 1); assert.equal(calls[0].url, "/reservas/r/checkin"); assert.equal(h.byText(h.render(), "Check-in").props.disabled, true);
    refreshed = [{ _id:"r", status:"HOSPEDADA", hotel:{ nome:"Hotel" }, dataCheckinEfetivo:"2026-12-10T23:45:00.000Z" }];
    finish({ message:"Check-in realizado", reserva:{ _id:"r", status:"HOSPEDADA", hotel:"hotel-id", dataCheckinEfetivo:"2026-12-10T23:45:00.000Z" } });
    await Promise.all([a,b]); assert.equal(h.popup(), "Check-in realizado"); h.dismissNotification();
    assert.ok(h.byText(h.render(), "Check-out")); assert.equal(h.byText(h.render(), "Check-in"), undefined);
    assert.equal(h.find(h.render(), n => n.props?.title === "Cancelar reserva").length, 0);
    const before = calls.length; h.byText(h.render(), "Check-out").props.onClick(); assert.equal(h.getConfirmCalls(), 0); assert.equal(calls.length, before);
    const modal = h.find(h.render(), n => n.type?.name === "ClosingModal")[0];
    assert.equal(modal.props.reservation.status, "HOSPEDADA");
  });
  it("should retain confirmation for reservation cancellation", async () => {
    const h = harness([{ _id:"r", status:"CONFIRMADA", dataCheckin:"2099-01-01T00:00:00.000Z" }]); await h.mount();
    const calls = []; h.client.defaults.adapter = async config => { calls.push(config); return h.response(config, { message:"Reserva cancelada", reservas:[] }); };
    const button = h.find(h.render(), n => n.props?.title === "Cancelar reserva")[0];
    h.setConfirm(false); await button.props.onClick(); assert.equal(h.getConfirmCalls(), 1); assert.equal(calls.length, 0);
    h.setConfirm(true); await button.props.onClick(); assert.equal(h.getConfirmCalls(), 2); assert.equal(calls[0].url, "/reservas/r/cancelar");
  });
  it("should send cancellation with literal errors and permit retry", async () => {
    for (const [status, action, label] of [["CONFIRMADA", "cancelar", null]]) {
      const h = harness([{ _id:"r", status, dataCheckin:"2099-01-01T00:00:00.000Z" }]); await h.mount(); let count = 0;
      h.client.defaults.adapter = async config => { count++; assert.equal(config.url, `/reservas/r/${action}`); throw h.fail(config, "Erro literal da transição"); };
      const button = label ? h.byText(h.render(), label) : h.find(h.render(), n => n.props?.title === "Cancelar reserva")[0];
      await button.props.onClick(); assert.equal(h.popup(), "Erro literal da transição"); h.dismissNotification();
      const retry = label ? h.byText(h.render(), label) : h.find(h.render(), n => n.props?.title === "Cancelar reserva")[0];
      assert.equal(retry.props.disabled, undefined); await retry.props.onClick(); assert.equal(count, 2);
    }
  });
});

const closingData = { diarias: 200, consumos: [{ descricao: "Água", quantidade: 2, valorUnitario: 5.5, valorTotal: 11 }], totalConsumos: 11, total: 211, versao: 3, status: "HOSPEDADA" };
const tick = () => new Promise(resolve => setImmediate(resolve));
function modalHarness(kind, reservation) {
  const h = harness(); let closed = 0, refreshed = 0;
  const props = { reservation, close: () => { closed++; }, refresh: async () => { refreshed++; } };
  const Component = kind === "closing" ? h.ClosingModal : h.RescheduleModal;
  const render = () => h.renderComponent(Component, props);
  render(); const cleanups = h.runEffects();
  return { ...h, render, cleanup: () => cleanups.forEach(fn => fn?.()), get closed() { return closed; }, get refreshed() { return refreshed; } };
}

describe("rescheduling modal", () => {
  const reservation = { _id: "r/1", status: "CONFIRMADA", dataCheckin: validForm.dataCheckin + "T23:59:00Z", dataCheckout: validForm.dataCheckout + "T00:00:00Z", quantidadeQuartos: 2 };
  it("should prefill UTC dates, query and save only the checked fields", async () => {
    const h = modalHarness("reschedule", reservation), calls = [];
    h.client.defaults.adapter = async config => { calls.push(config); return h.response(config, config.method === "get" ? availabilityData : { message: "Remarcada literalmente" }); };
    assert.equal(h.field(h.render(), "Data de check-in").props.value, validForm.dataCheckin);
    assert.equal(h.byText(h.render(), "Salvar remarcação").props.disabled, true);
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick();
    assert.equal(calls[0].url, "/reservas/r%2F1/remarcacao"); assert.equal(calls[0].suppressSuccessMessage, true); assert.equal(h.popup(), null);
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].params)), { dataCheckin: validForm.dataCheckin, dataCheckout: validForm.dataCheckout, quantidadeQuartos: 2 });
    assert.equal(h.byText(h.render(), "Salvar remarcação").props.disabled, false);
    await h.form(h.render()).props.onSubmit(event);
    assert.equal(calls[1].url, "/reservas/r%2F1"); assert.deepEqual(JSON.parse(calls[1].data), JSON.parse(JSON.stringify(calls[0].params)));
    assert.equal(h.popup(), "Remarcada literalmente"); assert.equal(h.refreshed, 1); assert.equal(h.closed, 1); h.cleanup();
  });
  it("should reject invalid dates and unavailable results", async () => {
    const h = modalHarness("reschedule", reservation); let calls = 0;
    h.client.defaults.adapter = async config => { calls++; return h.response(config, { ...availabilityData, disponivel: false }); };
    h.field(h.render(), "Data de check-out").props.onChange({ target: { value: validForm.dataCheckin } });
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); assert.equal(calls, 0);
    h.field(h.render(), "Data de check-out").props.onChange({ target: { value: validForm.dataCheckout } });
    await h.byText(h.render(), "Consultar disponibilidade").props.onClick(); assert.equal(h.byText(h.render(), "Salvar remarcação").props.disabled, true); h.cleanup();
  });
  it("should cancel stale queries on edit, close and session reset without popups", async () => {
    for (const action of ["edit", "close", "session"]) {
      const h = modalHarness("reschedule", reservation); let finish, signal;
      h.client.defaults.adapter = config => { signal = config.signal; return new Promise((_resolve, reject) => { finish = () => reject(h.fail(config, "Erro antigo")); }); };
      const pending = h.byText(h.render(), "Consultar disponibilidade").props.onClick();
      await h.form(h.render()).props.onSubmit(event);
      if (action === "edit") h.field(h.render(), "Quantidade de quartos").props.onChange({ target: { value: "3" } });
      if (action === "close") h.render().props.close();
      if (action === "session") h.resetApiSession();
      assert.equal(signal.aborted, true); finish(); await pending; assert.equal(h.popup(), null); h.cleanup();
    }
  });
});

describe("closing modal", () => {
  const reservation = { _id: "stay", status: "HOSPEDADA" };
  it("should show totals and frozen legacy records without mutation", async () => {
    const h = harness(); h.client.defaults.adapter = async config => h.response(config, { message: "silenciado", fechamento: { ...closingData, status: "FINALIZADA", consumos: undefined } });
    const props = { reservation: { ...reservation, status: "FINALIZADA" }, close() {}, refresh: async () => {} };
    const render = () => h.renderComponent(h.ClosingModal, props); render(); const effects = h.runEffects(); await tick();
    const text = JSON.stringify(render()); for (const part of ["Resumo informativo", "Itens indisponíveis", "200,00", "11,00", "211,00"]) assert.ok(text.includes(part), part);
    assert.equal(h.find(render(), n => n.type === "form").length, 0); assert.equal(h.byText(render(), "Finalizar estadia"), undefined); assert.equal(h.popup(), null); effects.forEach(fn => fn?.());
  });
  it("should validate input, prevent duplicate submissions and reuse an uncertain attempt", async () => {
    const h = harness(); let calls = [], post = 0, rejectFirst;
    h.client.defaults.adapter = config => { calls.push(config); if (config.method === "get") return Promise.resolve(h.response(config, { message: "Resumo", fechamento: closingData })); post++; if (post === 1) return new Promise((_resolve, reject) => { rejectFirst = () => reject(new (require("axios").AxiosError)("offline", "ERR_NETWORK", config)); }); return Promise.resolve(h.response(config, { message: "Consumo registrado" })); };
    const props = { reservation, close() { throw new Error("must not close"); }, refresh: async () => {} };
    const render = () => h.renderComponent(h.ClosingModal, props); render(); const effects = h.runEffects(); await tick();
    h.field(render(), "Descrição").props.onChange({ target: { value: " Água " } });
    h.field(render(), "Quantidade").props.onChange({ target: { value: "2" } });
    h.field(render(), "Valor unitário").props.onChange({ target: { value: "1,234" } });
    await h.form(render()).props.onSubmit(event); assert.equal(post, 0);
    h.field(render(), "Valor unitário").props.onChange({ target: { value: "5,50" } });
    const submit = h.form(render()).props.onSubmit; const first = submit(event), duplicate = submit(event); assert.equal(post, 1); rejectFirst(); await Promise.all([first, duplicate]);
    const body = JSON.parse(calls[1].data); assert.match(body.idempotencia, /^[0-9a-f-]{36}$/); assert.deepEqual({ ...body, idempotencia: undefined }, { descricao: "Água", quantidade: 2, valorUnitario: 5.5, idempotencia: undefined });
    assert.equal(h.field(render(), "Descrição").props.disabled, true); assert.equal(h.byText(render(), "Fechar").props.disabled, true); render().props.close();
    h.dismissNotification(); await h.form(render()).props.onSubmit(event);
    assert.deepEqual(JSON.parse(calls[2].data), body); assert.equal(calls[3].url, "/reservas/stay/fechamento"); assert.equal(h.popup(), "Consumo registrado"); effects.forEach(fn => fn?.());
  });
  it("should refresh after conflict and submit the latest version only on another click", async () => {
    const h = harness(); let calls = [], reads = 0;
    h.client.defaults.adapter = async config => { calls.push(config); if(config.method === "get") return h.response(config, { fechamento: { ...closingData, versao: ++reads === 1 ? 3 : 4 } }); if(calls.filter(c=>c.method === "patch").length === 1) throw new (require("axios").AxiosError)("conflict", "ERR_BAD_REQUEST", config, null, { ...h.response(config, { message: "Conflito literal" }), status: 409 }); return h.response(config, { message: "Check-out realizado" }); };
    let closed = 0, refreshed = 0; const props = { reservation, close: () => closed++, refresh: async () => { refreshed++; } };
    const render = () => h.renderComponent(h.ClosingModal, props); render(); const effects = h.runEffects(); await tick();
    await h.byText(render(), "Finalizar estadia").props.onClick(); assert.equal(h.popup(), "Conflito literal"); assert.ok(JSON.stringify(render()).includes("Confira os dados atualizados"));
    assert.deepEqual(JSON.parse(calls[1].data), { versao: 3 }); assert.equal(calls.length, 3); h.dismissNotification();
    await h.byText(render(), "Finalizar estadia").props.onClick(); assert.deepEqual(JSON.parse(calls[3].data), { versao: 4 }); assert.equal(h.popup(), "Check-out realizado"); assert.equal(closed, 1); assert.equal(refreshed, 1); effects.forEach(fn => fn?.());
  });
  it("should reconcile an uncertain checkout and show the frozen finished summary", async () => {
    const h = harness(); let calls = [], reads = 0;
    h.client.defaults.adapter = async config => {
      calls.push(config);
      if (config.method === "patch") throw new (require("axios").AxiosError)("offline", "ERR_NETWORK", config);
      if (config.url === "/reservas/stay") return h.response(config, { reserva: { _id: "stay", status: "FINALIZADA" }, message: "silenciado" });
      return h.response(config, { fechamento: { ...closingData, status: ++reads === 1 ? "HOSPEDADA" : "FINALIZADA" }, message: "silenciado" });
    };
    let refreshed = 0; const props = { reservation, close() {}, refresh: async () => { refreshed++; } };
    const render = () => h.renderComponent(h.ClosingModal, props); render(); const effects = h.runEffects(); await tick();
    const checkout = h.byText(render(), "Finalizar estadia").props.onClick; await Promise.all([checkout(), checkout()]);
    assert.equal(calls.filter(c => c.method === "patch").length, 1); assert.ok(calls.some(c => c.url === "/reservas/stay"));
    assert.ok(JSON.stringify(render()).includes("Estadia finalizada")); assert.equal(h.byText(render(), "Finalizar estadia"), undefined); assert.equal(h.popup(), null); assert.equal(refreshed, 1); effects.forEach(fn => fn?.());
  });
  it("should keep reconciliation blocked when a read fails, then allow reconfirmation", async () => {
    const h = harness(); let failRead = true, patches = 0;
    h.client.defaults.adapter = async config => {
      if(config.method === "patch") { patches++; throw new (require("axios").AxiosError)("offline", "ERR_NETWORK", config); }
      if(config.url === "/reservas/stay") { if(failRead) throw new (require("axios").AxiosError)("offline", "ERR_NETWORK", config); return h.response(config, { reserva: { _id: "stay", status: "HOSPEDADA" } }); }
      return h.response(config, { fechamento: closingData });
    };
    const props = { reservation, close() {}, refresh: async () => {} }, render = () => h.renderComponent(h.ClosingModal, props);
    render(); const effects = h.runEffects(); await tick(); await h.byText(render(), "Finalizar estadia").props.onClick();
    assert.equal(h.byText(render(), "Finalizar estadia"), undefined); assert.equal(patches, 1); assert.ok(h.byText(render(), "Conferir reserva e resumo")); h.dismissNotification();
    failRead = false; await h.byText(render(), "Conferir reserva e resumo").props.onClick(); assert.ok(h.byText(render(), "Finalizar estadia")); assert.ok(JSON.stringify(render()).includes("Confira novamente")); effects.forEach(fn => fn?.());
  });
  it("should preserve a pending payload after unmount and a 409 conflict", async () => {
    const h = harness(); let calls = [], post = 0;
    h.client.defaults.adapter = async config => {
      calls.push(config); if(config.method === "get") return h.response(config, { fechamento: closingData });
      post++; if(post === 1) throw new (require("axios").AxiosError)("offline", "ERR_NETWORK", config);
      throw new (require("axios").AxiosError)("conflict", "ERR_BAD_REQUEST", config, null, { ...h.response(config, { message: "Conflito idempotente" }), status: 409 });
    };
    const props = { reservation, close() {}, refresh: async () => {} }, render = () => h.renderComponent(h.ClosingModal, props);
    render(); let effects = h.runEffects(); await tick();
    h.field(render(), "Descrição").props.onChange({ target: { value: "Café" } }); h.field(render(), "Valor unitário").props.onChange({ target: { value: "2,00" } });
    await h.form(render()).props.onSubmit(event); const original = JSON.parse(calls[1].data); h.dismissNotification(); effects.forEach(fn => fn?.()); h.resetSlots();
    render(); effects = h.runEffects(); await tick(); assert.equal(h.field(render(), "Descrição").props.disabled, true);
    await h.form(render()).props.onSubmit(event); assert.deepEqual(JSON.parse(calls[3].data), original); assert.equal(h.byText(render(), "Fechar").props.disabled, true); assert.ok(JSON.stringify(render()).includes("Conflito de idempotência")); effects.forEach(fn => fn?.());
  });
  it("should refuse malformed, unsafe or inconsistent closing data", async () => {
    const invalid = [
      { ...closingData, total: 210 }, { ...closingData, diarias: 0.001 }, { ...closingData, total: Number.MAX_SAFE_INTEGER },
      { ...closingData, status: "CANCELADA" }, { ...closingData, versao: 1.1 },
      { ...closingData, consumos: [{ ...closingData.consumos[0], valorTotal: 12 }] },
      { ...closingData, consumos: [], totalConsumos: 11 }, { ...closingData, consumos: "invalid" }
    ];
    for (const data of invalid) {
      const h = harness(); h.client.defaults.adapter = async config => h.response(config, { fechamento: data });
      const props = { reservation, close() {}, refresh: async () => {} }, render = () => h.renderComponent(h.ClosingModal, props);
      render(); const effects = h.runEffects(); await tick();
      assert.equal(h.byText(render(), "Finalizar estadia"), undefined); assert.equal(h.popup(), "Não foi possível carregar o resumo da estadia."); effects.forEach(fn => fn?.());
    }
  });
  it("should not submit consumption without secure random UUID", async () => {
    const h = harness(); let posts = 0; h.setSecureContext(false);
    h.client.defaults.adapter = async config => { if(config.method === "post") posts++; return h.response(config, { fechamento: closingData }); };
    const props = { reservation, close() {}, refresh: async () => {} }, render = () => h.renderComponent(h.ClosingModal, props);
    render(); const effects = h.runEffects(); await tick(); h.field(render(), "Descrição").props.onChange({ target: { value: "Item" } }); h.field(render(), "Valor unitário").props.onChange({ target: { value: "1" } });
    await h.form(render()).props.onSubmit(event); assert.equal(posts, 0); assert.ok(JSON.stringify(render()).includes("chave segura")); effects.forEach(fn => fn?.());
  });
  it("should ignore a late summary after session swap", async () => {
    const h = harness(); let finish, signal;
    h.client.defaults.adapter = config => { signal = config.signal; return new Promise(resolve => { finish = () => resolve(h.response(config, { message: "Antiga", fechamento: closingData })); }); };
    const props = { reservation, close() {}, refresh: async () => {} }; const render = () => h.renderComponent(h.ClosingModal, props); render(); const effects = h.runEffects(); h.resetApiSession(); assert.equal(signal.aborted, true); finish(); await tick(); assert.equal(h.popup(), null); assert.equal(render(), null); effects.forEach(fn => fn?.());
  });
});

describe("reservation form submission", () => {
  it("should post the backend contract without a user identity", async () => {
    const calls = [];
    const { form } = renderForm(validForm, async (...args) => { calls.push(args); });
    await form.props.onSubmit({ preventDefault() {} });
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["/reservas", { hotel: "hotel-id", dataCheckin: validForm.dataCheckin, dataCheckout: validForm.dataCheckout, quantidadeQuartos: 2 }]]);
  });
  it("should allow submitting a check-in on the local day", async () => {
    const calls = [];
    const { form } = renderForm({ ...validForm, dataCheckin: formatLocal(new Date()), dataCheckout: formatLocal(tomorrow) }, async (...args) => { calls.push(args); });
    await form.props.onSubmit({ preventDefault() {} });
    assert.equal(calls.length, 1);
  });
  it("should prevent requests for an invalid checkout", async () => {
    const calls = [];
    const { form, state } = renderForm({ ...validForm, dataCheckout: validForm.dataCheckin }, async (...args) => { calls.push(args); });
    await form.props.onSubmit({ preventDefault() {} });
    assert.deepEqual([calls.length, state[9]], [0, "O checkout deve ser posterior ao check-in."]);
  });
  it("should not duplicate an API error inline", async () => {
    const { form, state } = renderForm(validForm, async () => { throw { response: { data: { message: "Não há quartos disponíveis para todo o período solicitado" } } }; });
    await form.props.onSubmit({ preventDefault() {} });
    assert.equal(state[9], "");
  });
  it("should show the fallback popup when the API message is empty", async () => {
    const { form, state, notifications } = renderForm(validForm, async () => { throw { response: { data: { message: "  " } } }; });
    await form.props.onSubmit({ preventDefault() {} });
    assert.equal(state[9], "");
    assert.deepEqual(notifications, ["Não foi possível criar a reserva. Verifique os campos exigidos e seu login."]);
  });
  it("should prevent requests for a past check-in", async () => {
    const calls = [];
    const { form, state } = renderForm({ ...validForm, dataCheckin: "2000-01-01" }, async (...args) => { calls.push(args); });
    await form.props.onSubmit({ preventDefault() {} });
    assert.deepEqual([calls.length, state[9]], [0, "Não é possível reservar para uma data passada."]);
  });
  it("should report a network error without sending user details", async () => {
    const { form, state, notifications } = renderForm(validForm, async () => { throw new Error("offline"); });
    await form.props.onSubmit({ preventDefault() {} });
    assert.equal(state[9], "");
    assert.deepEqual(notifications, ["Não foi possível criar a reserva. Verifique os campos exigidos e seu login."]);
  });
  it("should render calendar date limits", () => {
    const { form } = renderForm(validForm, async () => {});
    const fields = form.props.children.filter(child => child?.props?.children?.[1]?.props?.type === "date");
    assert.deepEqual(Array.from(fields, field => field.props.children[1].props.min), [formatLocal(new Date()), validForm.dataCheckout]);
  });
  it("should limit checkout even before check-in is selected", () => {
    const { form } = renderForm({ ...validForm, dataCheckin: "" }, async () => {});
    const fields = form.props.children.filter(child => child?.props?.children?.[1]?.props?.type === "date");
    assert.deepEqual(Array.from(fields, field => field.props.children[1].props.min), [formatLocal(new Date()), formatLocal(tomorrow)]);
  });
  it("should render a required positive integer room input", () => {
    const { form } = renderForm(validForm, async () => {});
    const roomInput = form.props.children.find(child => child?.props?.children?.[0] === "Quantidade de quartos").props.children[1];
    assert.deepEqual({ type: roomInput.props.type, min: roomInput.props.min, step: roomInput.props.step, required: roomInput.props.required }, { type: "number", min: "1", step: "1", required: true });
  });
});
