import { useEffect, useRef, useState, type FormEvent } from "react";
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { BedDouble, CalendarDays, LayoutDashboard, LogOut, Menu, Plus, Search, Users, Hotel as HotelIcon, X, Pencil, Trash2, Ban, LoaderCircle, MapPin, CircleDollarSign } from "lucide-react";
import { useAuth } from "./contexts/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import api, { getApiSessionKey, getInitialLoad, isIgnoredApiError, subscribeApiSession } from "./services/api";
import { apiMessage, errorMessage, notify } from "./services/notifications";
import { calendarDate, consumptionPayload, localDateTime, localToday, nextCalendarDate, reservationPayload } from "./reservation";

type AnyRecord = Record<string, any>;
type Hotel = AnyRecord & { _id: string; nome?: string; name?: string; cidade?: string; endereco?: string; descricao?: string; precoDiaria?: number; quantidadeQuartos?: number; ativo?: boolean };
type Usuario = AnyRecord & { _id: string; nome?: string; email?: string; telefone?: string };
type Reserva = AnyRecord & { _id: string; status?: string; hotel?: any; dataCheckin?: string; dataCheckout?: string; dataEntrada?: string; dataSaida?: string };
const paths = { login: "/auth/login", usuarios: "/usuarios", hoteis: "/hoteis", reservas: "/reservas" };

function Login() {
  const { login, token } = useAuth(); const navigate = useNavigate();
  const [email,setEmail]=useState(""); const [senha,setSenha]=useState(""); const [busy,setBusy]=useState(false);
  if (token) return <Navigate to="/" replace />;
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); try { await login(email,senha); navigate("/"); } catch (e) { if (!isIgnoredApiError(e) && !errorMessage(e)) notify(e instanceof Error && e.message === "A resposta do login não retornou um token." ? e.message : "Não foi possível entrar. Confira o email e a senha."); } finally { setBusy(false); } }
  return <div className="login-page"><div className="login-brand"><div className="brand-mark"><BedDouble size={27}/></div><span>HOSPEDA<span className="brand-light">+</span></span></div><section className="login-card"><div className="eyebrow">ÁREA ADMINISTRATIVA</div><h1>Bem-vindo de volta</h1><p className="muted">Entre para gerenciar sua operação hoteleira.</p><form onSubmit={submit} className="form-stack"><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="seu@email.com" required /></label><label>Senha<input type="password" value={senha} onChange={e=>setSenha(e.target.value)} placeholder="Sua senha" required /></label><button className="btn primary full" disabled={busy}>{busy?<LoaderCircle className="spin" size={17}/>:null} Entrar</button></form><small className="muted">Hotel API · Painel de gerenciamento</small></section></div>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const { usuario, logout } = useAuth(); const location=useLocation(); const [open,setOpen]=useState(false);
  const items=[{to:"/",label:"Visão geral",icon:LayoutDashboard},{to:"/hoteis",label:"Hotéis",icon:HotelIcon},{to:"/usuarios",label:"Usuários",icon:Users},{to:"/reservas",label:"Reservas",icon:CalendarDays}];
  const title=items.find(x=>x.to===location.pathname)?.label || "Painel";
  return <div className="app-shell"><aside className={`sidebar ${open?"show":""}`}><div className="brand"><div className="brand-mark"><BedDouble size={23}/></div><span>HOSPEDA<span className="brand-light">+</span></span><button className="mobile-close" onClick={()=>setOpen(false)}><X/></button></div><div className="side-caption">MENU PRINCIPAL</div><nav>{items.map(item=><NavLink key={item.to} to={item.to} end={item.to==="/"} onClick={()=>setOpen(false)} className={({isActive})=>isActive?"nav-item active":"nav-item"}><item.icon size={19}/>{item.label}</NavLink>)}</nav><div className="sidebar-bottom"><div className="profile"><div className="avatar">{(usuario?.nome||usuario?.email||"A").slice(0,1).toUpperCase()}</div><div className="profile-info"><b>{usuario?.nome||"Administrador"}</b><small>{usuario?.email||"Sessão ativa"}</small></div></div><button className="nav-item logout" onClick={logout}><LogOut size={18}/> Sair</button></div></aside><main className="main-area"><header className="topbar"><button className="mobile-menu" onClick={()=>setOpen(true)}><Menu/></button><div><span className="breadcrumb">HOSPEDA+ / </span><b>{title}</b></div><div className="top-user"><span className="status-dot"/> Sistema conectado</div></header><div className="page-content">{children}</div><footer>HOSPEDA+ <span>·</span> Gestão de hospedagem</footer></main>{open&&<div className="overlay" onClick={()=>setOpen(false)}/>}</div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow:string; title:string; description:string; action?:React.ReactNode }) {
 return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>;
}
function Dashboard() {
 const [hotels,setHotels]=useState<Hotel[]>([]); const [users,setUsers]=useState<Usuario[]>([]); const [reservas,setReservas]=useState<Reserva[]>([]); const [loading,setLoading]=useState(true);
 useEffect(()=>{ let active=true; Promise.allSettled([getInitialLoad(paths.hoteis),getInitialLoad(paths.usuarios),getInitialLoad(paths.reservas)]).then(([h,u,r])=>{if(!active)return;if(h.status==="fulfilled")setHotels(extract(h.value.data,["hoteis","hotels"]));if(u.status==="fulfilled")setUsers(extract(u.value.data,["usuarios","users"]));if(r.status==="fulfilled")setReservas(extract(r.value.data,["reservas","reservations"]));setLoading(false);});return()=>{active=false;}; },[]);
 const stats=[{label:"Hotéis cadastrados",value:hotels.length,icon:HotelIcon,color:"blue"},{label:"Usuários",value:users.length,icon:Users,color:"purple"},{label:"Reservas",value:reservas.length,icon:CalendarDays,color:"green"}];
 return <><PageHeading eyebrow="RESUMO DA OPERAÇÃO" title="Visão geral" description="Acompanhe os principais dados da sua plataforma."/><div className="welcome-banner"><div><span>PAINEL DE CONTROLE</span><h2>Uma boa hospedagem começa com uma boa gestão.</h2><p>Gerencie hotéis, usuários e reservas em um só lugar.</p></div><div className="banner-art"><BedDouble size={84}/></div></div><div className="section-title"><h2>Indicadores</h2><span className="muted">Dados da sua API</span></div><div className="stats-grid">{stats.map(s=><div className="stat-card" key={s.label}><div className={`stat-icon ${s.color}`}><s.icon size={21}/></div><div><small>{s.label}</small><strong>{loading?"—":s.value}</strong><span className="stat-note">Registros encontrados</span></div></div>)}</div><div className="section-title"><h2>Acesso rápido</h2></div><div className="quick-grid"><Quick to="/hoteis" icon={<HotelIcon/>} title="Gerenciar hotéis" text="Cadastre e atualize os hotéis."/><Quick to="/usuarios" icon={<Users/>} title="Gerenciar usuários" text="Consulte os usuários cadastrados."/><Quick to="/reservas" icon={<CalendarDays/>} title="Gerenciar reservas" text="Acompanhe e cancele reservas."/></div></>;
}
function Quick({to,icon,title,text}:{to:string;icon:React.ReactNode;title:string;text:string}) { const nav=useNavigate();return <button className="quick-card" onClick={()=>nav(to)}><div className="quick-icon">{icon}</div><div><b>{title}</b><p>{text}</p></div><span>→</span></button>; }
function extract(data:any,keys:string[]):any[] { if(Array.isArray(data))return data;for(const key of keys)if(Array.isArray(data?.[key]))return data[key];if(Array.isArray(data?.data))return data.data;return []; }
function useLoad<T>(url:string, keys:string[]) {
 const [items,setItems]=useState<T[]>([]); const [loading,setLoading]=useState(true); const [error,setError]=useState(false); const version=useRef(0); const mounted=useRef(true);
 const load=async(active:()=>boolean=()=>mounted.current,initial=false)=>{const current=++version.current;const valid=()=>active()&&current===version.current;setLoading(true);setError(false);try{const r=await (initial?getInitialLoad(url):api.get(url,{suppressSuccessMessage:true}));if(valid())setItems(extract(r.data,keys));}catch(e){if(!isIgnoredApiError(e)){if(valid())setError(true);if(!initial&&!errorMessage(e))notify(`Não foi possível carregar ${url}. Verifique o endpoint da API.`);}}finally{if(valid())setLoading(false);}};
 useEffect(()=>{let active=true;mounted.current=true;void load(()=>active,true);return()=>{active=false;mounted.current=false;};},[url]); return {items,setItems,loading,error,load:()=>load()};
}
function HotelsPage() {
 const {items,loading,error,load}=useLoad<Hotel>(paths.hoteis,["hoteis","hotels"]); const [query,setQuery]=useState(""); const [editing,setEditing]=useState<Hotel|null>(null); const [modal,setModal]=useState(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
 const [form,setForm]=useState({nome:"",endereco:"",precoDiaria:"",quantidadeQuartos:""});
 const filtered=items.filter(h=>`${h.nome||h.name||""} ${h.endereco||""}`.toLowerCase().includes(query.toLowerCase()));
 function openForm(h?:Hotel){setEditing(h||null);setForm({nome:h?.nome||h?.name||"",endereco:h?.endereco||"",precoDiaria:h?.precoDiaria!=null?String(h.precoDiaria).replace(".",","):"",quantidadeQuartos:h?.quantidadeQuartos!=null?String(h.quantidadeQuartos):""});setModal(true);setMessage("");}
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMessage("");
   const preco=Number(form.precoDiaria.trim().replace(/\./g,"").replace(",",".")); const quantidade=Number(form.quantidadeQuartos);
   if(!form.nome.trim()||!form.endereco.trim()||!form.precoDiaria.trim()||!form.quantidadeQuartos.trim()||!Number.isFinite(preco)||preco<=0||!Number.isInteger(quantidade)||quantidade<1){setMessage("Preencha os campos obrigatórios com valores válidos.");setBusy(false);return;}
   const payload={nome:form.nome.trim(),endereco:form.endereco.trim(),precoDiaria:preco,quantidadeQuartos:quantidade};
   try{if(editing)await api.put(`${paths.hoteis}/${editing._id}`,payload);else await api.post(paths.hoteis,payload);setModal(false);await load();}
   catch(e){if(!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível salvar. Confira os dados informados.");}finally{setBusy(false);}
 }
 async function remove(h:Hotel){if(!confirm(`Excluir o hotel ${h.nome||h.name||""}?`))return;try{await api.delete(`${paths.hoteis}/${h._id}`);await load();}catch(e){if(!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível excluir este hotel.");}}
 return <><PageHeading eyebrow="CADASTRO" title="Hotéis" description="Cadastre, consulte, edite e remova hotéis." action={<button className="btn primary" onClick={()=>openForm()}><Plus size={17}/> Novo hotel</button>}/><div className="panel"><div className="toolbar"><div className="search-box"><Search size={17}/><input placeholder="Buscar por hotel ou endereço..." value={query} onChange={e=>setQuery(e.target.value)}/></div><span className="muted">{filtered.length} registro(s)</span></div>{loading?<Loading/>:error?<ErrorState retry={load}/>:filtered.length===0?<Empty text="Nenhum hotel encontrado."/>:<div className="table-wrap"><table><thead><tr><th>HOTEL</th><th>ENDEREÇO</th><th>DIÁRIA</th><th>QUARTOS</th><th className="right">AÇÕES</th></tr></thead><tbody>{filtered.map(h=><tr key={h._id}><td><div className="entity"><div className="entity-icon"><HotelIcon size={18}/></div><div><b>{h.nome||h.name||"Hotel sem nome"}</b><small>{h.ativo===false?"Inativo":"Ativo"}</small></div></div></td><td>{h.endereco||"—"}</td><td>{h.precoDiaria!=null?money(h.precoDiaria):"—"}</td><td>{h.quantidadeQuartos??"—"}</td><td className="right"><button className="icon-btn" title="Editar" onClick={()=>openForm(h)}><Pencil size={16}/></button><button className="icon-btn danger" title="Excluir" onClick={()=>remove(h)}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div>}</div>{modal&&<Modal title={editing?"Editar hotel":"Novo hotel"} close={()=>setModal(false)}><form className="form-stack" onSubmit={save}><label>Nome do hotel<input required value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})}/></label><label>Endereço<input required value={form.endereco} onChange={e=>setForm({...form,endereco:e.target.value})}/></label><label>Preço da diária (R$)<input type="text" inputMode="decimal" placeholder="Ex.: 200,00" required value={form.precoDiaria} onChange={e=>setForm({...form,precoDiaria:e.target.value})}/></label><label>Quantidade de quartos<input type="number" min="1" step="1" required value={form.quantidadeQuartos} onChange={e=>setForm({...form,quantidadeQuartos:e.target.value})}/></label>{message&&<div className="alert error">{message}</div>}<div className="modal-actions"><button type="button" className="btn ghost" onClick={()=>setModal(false)}>Cancelar</button><button className="btn primary" disabled={busy}>{busy?"Salvando...":"Salvar hotel"}</button></div></form></Modal>}</>;
}
function UsersPage() {
 const {items,loading,error,load}=useLoad<Usuario>(paths.usuarios,["usuarios","users"]);const [query,setQuery]=useState("");const [modal,setModal]=useState(false);const [busy,setBusy]=useState(false);const [form,setForm]=useState({nome:"",email:"",telefone:"",senha:""});const [msg,setMsg]=useState("");
 const filtered=items.filter(u=>`${u.nome||""} ${u.email||""}`.toLowerCase().includes(query.toLowerCase()));
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMsg("");try{await api.post(paths.usuarios,form);setModal(false);setForm({nome:"",email:"",telefone:"",senha:""});await load();}catch(e){if(!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível cadastrar usuário. Confira os campos obrigatórios.");}finally{setBusy(false);}}
 async function remove(u:Usuario){if(!confirm(`Excluir ${u.nome||u.email}?`))return;try{await api.delete(`${paths.usuarios}/${u._id}`);await load();}catch(e){if(!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível excluir o usuário.");}}
 return <><PageHeading eyebrow="CADASTROS" title="Usuários" description="Consulte e cadastre os usuários da plataforma." action={<button className="btn primary" onClick={()=>{setMsg("");setModal(true)}}><Plus size={17}/> Novo usuário</button>}/><div className="panel"><div className="toolbar"><div className="search-box"><Search size={17}/><input placeholder="Buscar por nome ou email..." value={query} onChange={e=>setQuery(e.target.value)}/></div><span className="muted">{filtered.length} registro(s)</span></div>{loading?<Loading/>:error?<ErrorState retry={load}/>:filtered.length===0?<Empty text="Nenhum usuário encontrado."/>:<div className="table-wrap"><table><thead><tr><th>USUÁRIO</th><th>TELEFONE</th><th className="right">AÇÕES</th></tr></thead><tbody>{filtered.map(u=><tr key={u._id}><td><div className="entity"><div className="avatar table-avatar">{(u.nome||u.email||"U").slice(0,1).toUpperCase()}</div><div><b>{u.nome||"Sem nome"}</b><small>{u.email}</small></div></div></td><td>{u.telefone||"—"}</td><td className="right"><button className="icon-btn danger" title="Excluir" onClick={()=>remove(u)}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div>}</div>{modal&&<Modal title="Cadastrar usuário" close={()=>setModal(false)}><form className="form-stack" onSubmit={save}><label>Nome<input required value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})}/></label><label>Email<input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Telefone<input value={form.telefone} onChange={e=>setForm({...form,telefone:e.target.value})}/></label><label>Senha<input type="password" required minLength={6} value={form.senha} onChange={e=>setForm({...form,senha:e.target.value})}/></label>{msg&&<div className="alert error">{msg}</div>}<div className="modal-actions"><button type="button" className="btn ghost" onClick={()=>setModal(false)}>Cancelar</button><button className="btn primary" disabled={busy}>{busy?"Salvando...":"Cadastrar"}</button></div></form></Modal>}</>;
}
type Availability = { disponivel: boolean; quartosDisponiveis: number; quantidadeQuartos: number; quantidadeDiarias: number; precoDiaria: number; valorTotal: number };
function parseAvailability(value:unknown, requestedRooms:number):Availability|null {
 if(!value||typeof value!=="object")return null;
 const data=value as Record<string,unknown>;
 if(typeof data.disponivel!=="boolean"||![data.quartosDisponiveis,data.quantidadeQuartos,data.quantidadeDiarias].every(n=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0)||data.quantidadeQuartos!==requestedRooms||![data.precoDiaria,data.valorTotal].every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0))return null;
 return data as Availability;
}
const emptyReservation = { hotel:"", dataCheckin:"", dataCheckout:"", quantidadeQuartos:"" };
const statusLabels: Record<string, string> = { CONFIRMADA:"Confirmada", HOSPEDADA:"Hospedada", FINALIZADA:"Finalizada", CANCELADA:"Cancelada" };
function canCancelReservation(r:Reserva){
 const now=new Date(); const today=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 return r.status==="CONFIRMADA"&&typeof r.dataCheckin==="string"&&new Date(r.dataCheckin).getTime()>today;
}

function ReservationsPage() {
 const {items,setItems,loading,error,load}=useLoad<Reserva>(paths.reservas,["reservas","reservations"]);
 const hotels=useLoad<Hotel>(paths.hoteis,["hoteis","hotels"]);
 const [modal,setModal]=useState(false); const [form,setForm]=useState(emptyReservation); const [busy,setBusy]=useState(false); const [msg,setMsg]=useState("");
 const [availability,setAvailability]=useState<{form:string; session:object; data:Availability}|null>(null); const [checking,setChecking]=useState(false); const [pendingActions,setPendingActions]=useState<Record<string,boolean>>({});
 const request=useRef<AbortController|null>(null); const currentAvailability=useRef<typeof availability>(null); const currentForm=useRef(form); const createPending=useRef(false); const actionPending=useRef(new Set<string>());
 useEffect(()=>()=>{request.current?.abort();},[]);
 const [detail,setDetail]=useState<{kind:"reschedule"|"closing"; reservation:Reserva}|null>(null);
 function invalidate(){request.current?.abort();request.current=null;currentAvailability.current=null;setAvailability(null);setChecking(false);}
 function changeForm(next:typeof form){invalidate();currentForm.current=next;setForm(next);setMsg("");}
 function close(){if(createPending.current)return;invalidate();currentForm.current=emptyReservation;setForm(emptyReservation);setMsg("");setModal(false);}
 async function checkAvailability(){
   if(request.current)return;
   invalidate(); setMsg(""); const result=reservationPayload(currentForm.current);
   if(result.error){setMsg(result.error);return;}
   const snapshot=JSON.stringify(currentForm.current); const session=getApiSessionKey(); const controller=new AbortController(); request.current=controller; setChecking(true);
   const {hotel,...params}=result.payload;
   try{
     const response=await api.get(`${paths.hoteis}/${encodeURIComponent(hotel)}/disponibilidade`,{params,signal:controller.signal,suppressSuccessMessage:true});
     if(request.current===controller&&!controller.signal.aborted&&session===getApiSessionKey()&&snapshot===JSON.stringify(currentForm.current)){
       const data=parseAvailability(response.data,params.quantidadeQuartos);
       if(!data){notify("Não foi possível consultar a disponibilidade.");return;}
       const result={form:snapshot,session,data};currentAvailability.current=result;setAvailability(result);
     }
   }catch(e){if(request.current===controller&&!controller.signal.aborted&&session===getApiSessionKey()&&!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível consultar a disponibilidade.");}
   finally{if(request.current===controller){request.current=null;setChecking(false);}}
 }
 async function create(e:FormEvent){
   e.preventDefault(); if(createPending.current)return; setMsg(""); const result=reservationPayload(currentForm.current);
   if(result.error){setMsg(result.error);return;}
   const latest=currentAvailability.current;
   if(!latest||latest.data.disponivel!==true||latest.session!==getApiSessionKey()||latest.form!==JSON.stringify(currentForm.current)){setMsg("Consulte a disponibilidade para os dados atuais antes de reservar.");return;}
   createPending.current=true;setBusy(true);
   try{await api.post(paths.reservas,result.payload);invalidate();setModal(false);currentForm.current=emptyReservation;setForm(emptyReservation);await load();}
   catch(e){invalidate();if(!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível criar a reserva. Verifique os campos exigidos e seu login.");}
   finally{createPending.current=false;setBusy(false);}
 }
 async function transition(r:Reserva,action:"checkin"|"cancelar"){
   const allowed=action==="checkin"?r.status==="CONFIRMADA":canCancelReservation(r);
   if(!allowed||actionPending.current.has(r._id))return;
   const label=action==="checkin"?"registrar o check-in":"cancelar esta reserva";
    if(action==="cancelar"&&!confirm(`Deseja ${label}?`))return;
   actionPending.current.add(r._id);setPendingActions({...Object.fromEntries([...actionPending.current].map(id=>[id,true]))});
   try{const response=await api.patch(`${paths.reservas}/${encodeURIComponent(r._id)}/${action}`);const updated=response.data.reserva;if(updated&&updated._id===r._id)setItems(previous=>previous.map(item=>item._id===r._id?{...item,...updated,hotel:typeof updated.hotel==="string"&&typeof item.hotel==="object"&&item.hotel?item.hotel:updated.hotel??item.hotel}:item));await load();}
   catch(e){if(!isIgnoredApiError(e)&&!errorMessage(e))notify(`Não foi possível ${label}.`);}
   finally{actionPending.current.delete(r._id);setPendingActions({...Object.fromEntries([...actionPending.current].map(id=>[id,true]))});}
 }
 const validAvailability=availability?.form===JSON.stringify(form)&&availability.session===getApiSessionKey()&&availability.data.disponivel===true;
 return <><PageHeading eyebrow="HOSPEDAGEM" title="Reservas" description="Acompanhe reservas e hospedagens." action={<button className="btn primary" onClick={()=>{invalidate();setMsg("");setModal(true)}}><Plus size={17}/> Nova reserva</button>}/>
 <div className="panel"><div className="toolbar"><div><b>Reservas cadastradas</b><p className="muted">As ações de reserva exigem autenticação. Hospedada indica check-in registrado; Finalizada indica check-out registrado.</p></div><span className="muted">{items.length} registro(s)</span></div>{loading?<Loading/>:error?<ErrorState retry={load}/>:items.length===0?<Empty text="Nenhuma reserva encontrada."/>:<div className="table-wrap"><table><thead><tr><th>HOTEL</th><th>CHECK-IN PREVISTO</th><th>CHECK-OUT PREVISTO</th><th>CHECK-IN EFETIVO</th><th>CHECK-OUT EFETIVO</th><th>STATUS</th><th className="right">AÇÕES</th></tr></thead><tbody>{items.map(r=><tr key={r._id}><td><div className="entity"><div className="entity-icon"><CalendarDays size={17}/></div><div><b>{typeof r.hotel==="object"&&r.hotel?(r.hotel.nome||r.hotel.name||"Reserva"):"Reserva"}</b></div></div></td><td>{calendarDate(r.dataCheckin||r.dataEntrada||r.checkIn)}</td><td>{calendarDate(r.dataCheckout||r.dataSaida||r.checkOut)}</td><td>{localDateTime(r.dataCheckinEfetivo)}</td><td>{localDateTime(r.dataCheckoutEfetivo)}</td><td><span className={`pill ${r.status==="CANCELADA"?"off":"on"}`}>{statusLabels[r.status||""]||r.status||"Desconhecido"}</span></td><td className="right">{r.status==="CONFIRMADA"&&<button className="btn ghost" aria-label="Registrar check-in da reserva" disabled={pendingActions[r._id]} onClick={()=>transition(r,"checkin")}>Check-in</button>}{r.status==="CONFIRMADA"&&<button className="btn ghost" aria-label="Remarcar reserva" disabled={pendingActions[r._id]} onClick={()=>setDetail({kind:"reschedule",reservation:r})}>Remarcar</button>}{r.status==="HOSPEDADA"&&<><button className="btn ghost" aria-label="Consumos da reserva" disabled={pendingActions[r._id]} onClick={()=>setDetail({kind:"closing",reservation:r})}>Consumos e fechamento</button><button className="btn ghost" aria-label="Registrar check-out da reserva" disabled={pendingActions[r._id]} onClick={()=>setDetail({kind:"closing",reservation:r})}>Check-out</button></>}{r.status==="FINALIZADA"&&<button className="btn ghost" aria-label="Ver fechamento da reserva" onClick={()=>setDetail({kind:"closing",reservation:r})}>Ver fechamento</button>}{canCancelReservation(r)&&<button className="icon-btn danger" title="Cancelar reserva" aria-label="Cancelar reserva" disabled={pendingActions[r._id]} onClick={()=>transition(r,"cancelar")}><Ban size={16}/></button>}</td></tr>)}</tbody></table></div>}</div>
 {modal&&<Modal title="Nova reserva" close={close}><form className="form-stack" onSubmit={create}><label>Hotel<select required disabled={busy} value={form.hotel?String(hotels.items.findIndex(h=>h._id===form.hotel)+1):""} onChange={e=>changeForm({...form,hotel:hotels.items[Number(e.target.value)-1]?._id||""})}><option value="">Selecione um hotel</option>{hotels.items.map((h,index)=><option key={h._id} value={String(index+1)}>{h.nome||h.name||"Hotel"}</option>)}</select></label><label>Data de check-in<input type="date" min={localToday()} required disabled={busy} value={form.dataCheckin} onChange={e=>changeForm({...form,dataCheckin:e.target.value})}/></label><label>Data de check-out<input type="date" min={nextCalendarDate(form.dataCheckin >= localToday() ? form.dataCheckin : localToday())} required disabled={busy} value={form.dataCheckout} onChange={e=>changeForm({...form,dataCheckout:e.target.value})}/></label><label>Quantidade de quartos<input type="number" min="1" step="1" required disabled={busy} value={form.quantidadeQuartos} onChange={e=>changeForm({...form,quantidadeQuartos:e.target.value})}/></label><div className="hint">Estimativa de disponibilidade para o período reservado; não confirma ocupação física. A disponibilidade e o valor são estimativas e serão revalidados na reserva. O usuário é identificado pelo token de autenticação.</div><button type="button" className="btn ghost" disabled={busy||checking||!form.hotel||!form.dataCheckin||!form.dataCheckout||!form.quantidadeQuartos.trim()} onClick={checkAvailability}>{checking?"Consultando...":"Consultar disponibilidade"}</button>{availability&&availability.session===getApiSessionKey()&&<div className="hint" role="status"><b>{availability.data.disponivel?"Disponível":"Indisponível"}</b><div>Quartos disponíveis: {availability.data.quartosDisponiveis}</div><div>Diárias: {availability.data.quantidadeDiarias}</div><div>Diária: {money(availability.data.precoDiaria)}</div><div>Valor estimado: {money(availability.data.valorTotal)}</div></div>}{msg&&<div className="alert error">{msg}</div>}<div className="modal-actions"><button type="button" className="btn ghost" disabled={busy} onClick={close}>Cancelar</button><button className="btn primary" disabled={busy||checking||!validAvailability}>{busy?"Enviando...":"Criar reserva"}</button></div></form></Modal>}{detail?.kind==="reschedule"&&<RescheduleModal reservation={detail.reservation} close={()=>setDetail(null)} refresh={load}/>} {detail?.kind==="closing"&&<ClosingModal reservation={detail.reservation} close={()=>setDetail(null)} refresh={load}/>}</>;
}
function RescheduleModal({reservation,close,refresh}:{reservation:Reserva;close:()=>void;refresh:()=>Promise<void>}) {
 const initial={hotel:"fixed",dataCheckin:String(reservation.dataCheckin||reservation.dataEntrada||"").slice(0,10),dataCheckout:String(reservation.dataCheckout||reservation.dataSaida||"").slice(0,10),quantidadeQuartos:String(reservation.quantidadeQuartos??"")};
 const [form,setForm]=useState(initial); const current=useRef(initial); const modalSession=useRef(getApiSessionKey()); const [estimate,setEstimate]=useState<{snapshot:string;session:object;data:Availability}|null>(null); const estimateRef=useRef<typeof estimate>(null); const request=useRef<AbortController|null>(null); const mutation=useRef<AbortController|null>(null); const [checking,setChecking]=useState(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
 useEffect(()=>{const abort=()=>{request.current?.abort();mutation.current?.abort();};const unsubscribe=subscribeApiSession(abort);return()=>{unsubscribe();abort();};},[]);
 function invalidate(){request.current?.abort();request.current=null;estimateRef.current=null;setEstimate(null);setChecking(false);}
 function change(next:typeof initial){if(mutation.current)return;invalidate();current.current=next;setForm(next);setMessage("");}
 function dismiss(){if(mutation.current)return;invalidate();close();}
 async function check(){
  if(request.current||mutation.current||modalSession.current!==getApiSessionKey())return;invalidate();setMessage("");const result=reservationPayload(current.current);if(result.error){setMessage(result.error);return;}
  const {hotel,...params}=result.payload;const snapshot=JSON.stringify(current.current);const session=getApiSessionKey();const controller=new AbortController();request.current=controller;setChecking(true);
  try{const response=await api.get(`${paths.reservas}/${encodeURIComponent(reservation._id)}/remarcacao`,{params,signal:controller.signal,suppressSuccessMessage:true});if(request.current!==controller||controller.signal.aborted||session!==getApiSessionKey()||snapshot!==JSON.stringify(current.current))return;const data=parseAvailability(response.data,params.quantidadeQuartos);if(!data){notify("Não foi possível consultar a remarcação.");return;}const value={snapshot,session,data};estimateRef.current=value;setEstimate(value);}
  catch(e){if(request.current===controller&&!controller.signal.aborted&&session===getApiSessionKey()&&!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível consultar a remarcação.");}
  finally{if(request.current===controller){request.current=null;setChecking(false);}}
 }
 async function save(e:FormEvent){e.preventDefault();if(mutation.current||request.current||modalSession.current!==getApiSessionKey())return;const result=reservationPayload(current.current);if(result.error){setMessage(result.error);return;}const value=estimateRef.current;if(!value||!value.data.disponivel||value.session!==getApiSessionKey()||value.snapshot!==JSON.stringify(current.current)){setMessage("Consulte a disponibilidade para os dados atuais.");return;}
  const {hotel,...payload}=result.payload;const session=getApiSessionKey();const controller=new AbortController();mutation.current=controller;setBusy(true);
  try{const response=await api.patch(`${paths.reservas}/${encodeURIComponent(reservation._id)}`,payload,{signal:controller.signal,suppressSuccessMessage:true});if(controller.signal.aborted||session!==getApiSessionKey())return;const text=apiMessage(response.data);if(text)notify(text);invalidate();close();await refresh();}
  catch(e){if(!controller.signal.aborted&&session===getApiSessionKey()&&!isIgnoredApiError(e)){invalidate();if(!errorMessage(e))notify("Não foi possível remarcar a reserva.");}}
  finally{if(mutation.current===controller){mutation.current=null;setBusy(false);}}
 }
 if(modalSession.current!==getApiSessionKey())return null;
 const valid=estimate&&estimate.session===getApiSessionKey()&&estimate.snapshot===JSON.stringify(form)&&estimate.data.disponivel;
 return <Modal title="Remarcar reserva" close={dismiss}><form className="form-stack" onSubmit={save}>
  <label>Data de check-in<input type="date" min={localToday()} required disabled={busy} value={form.dataCheckin} onChange={e=>change({...current.current,dataCheckin:e.target.value})}/></label>
  <label>Data de check-out<input type="date" min={nextCalendarDate(form.dataCheckin>=localToday()?form.dataCheckin:localToday())} required disabled={busy} value={form.dataCheckout} onChange={e=>change({...current.current,dataCheckout:e.target.value})}/></label>
  <label>Quantidade de quartos<input type="number" min="1" step="1" required disabled={busy} value={form.quantidadeQuartos} onChange={e=>change({...current.current,quantidadeQuartos:e.target.value})}/></label>
  <button type="button" className="btn ghost" disabled={busy||checking} onClick={check}>{checking?"Consultando...":"Consultar disponibilidade"}</button>
  {estimate&&estimate.session===getApiSessionKey()&&<div className="hint" role="status"><b>{estimate.data.disponivel?"Disponível":"Indisponível"}</b><div>Quartos disponíveis: {estimate.data.quartosDisponiveis}</div><div>Diárias: {estimate.data.quantidadeDiarias}</div><div>Diária: {money(estimate.data.precoDiaria)}</div><div>Valor estimado: {money(estimate.data.valorTotal)}</div></div>}
  {message&&<div className="alert error">{message}</div>}<div className="modal-actions"><button type="button" className="btn ghost" disabled={busy} onClick={dismiss}>Cancelar</button><button className="btn primary" disabled={busy||checking||!valid}>Salvar remarcação</button></div>
 </form></Modal>;
}

type Closing = {diarias:number;consumos:{descricao:string;quantidade:number;valorUnitario:number;valorTotal:number}[];totalConsumos:number;total:number;versao:number;status:string;itensAusentes:boolean};
function safeCents(value:unknown):number|null {
 if(typeof value!=="number"||!Number.isFinite(value)||value<0)return null;
 const cents=Math.round(value*100);return Number.isSafeInteger(cents)&&value===cents/100&&value.toFixed(2)===`${Math.floor(cents/100)}.${String(cents%100).padStart(2,"0")}`?cents:null;
}
function parseClosing(value:unknown):Closing|null {
 if(!value||typeof value!=="object")return null;const data=value as Record<string,unknown>;
 const diarias=safeCents(data.diarias),consumos=safeCents(data.totalConsumos),total=safeCents(data.total);
 if(diarias===null||consumos===null||total===null||!Number.isSafeInteger(diarias+consumos)||diarias+consumos!==total||typeof data.versao!=="number"||!Number.isSafeInteger(data.versao)||data.versao<0||(data.status!=="HOSPEDADA"&&data.status!=="FINALIZADA"))return null;
 const legacy=data.consumos==null;const items=legacy?[]:data.consumos;if(!Array.isArray(items))return null;let sum=0;
 for(const item of items){if(!item||typeof item.descricao!=="string"||!Number.isSafeInteger(item.quantidade)||item.quantidade<1)return null;const unit=safeCents(item.valorUnitario),amount=safeCents(item.valorTotal);if(unit===null||amount===null||!Number.isSafeInteger(unit*item.quantidade)||unit*item.quantidade!==amount||!Number.isSafeInteger(sum+amount))return null;sum+=amount;}
 if(!legacy&&sum!==consumos)return null;
 return {...data,consumos:items,itensAusentes:legacy} as Closing;
}

type ConsumptionAttempt = {descricao:string;quantidade:number;valorUnitario:number;idempotencia:string};
const consumptionAttempts = new WeakMap<object, Map<string, ConsumptionAttempt>>();
const uncertainCheckouts = new WeakMap<object, Set<string>>();
function ClosingModal({reservation,close,refresh}:{reservation:Reserva;close:()=>void;refresh:()=>Promise<void>}) {
 const session=useRef(getApiSessionKey());const attempts=useRef(consumptionAttempts.get(session.current) || new Map<string, ConsumptionAttempt>());consumptionAttempts.set(session.current,attempts.current);const existing=attempts.current.get(reservation._id);
 const [summary,setSummary]=useState<Closing|null>(null);const summaryRef=useRef<Closing|null>(null);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [message,setMessage]=useState(existing?"Resultado incerto. Repita a mesma tentativa antes de fechar ou alterar os dados. Após recarregar a página, confira o histórico antes de repetir.":"");const [form,setForm]=useState(existing?{descricao:existing.descricao,quantidade:String(existing.quantidade),valorUnitario:existing.valorUnitario.toFixed(2)}:{descricao:"",quantidade:"1",valorUnitario:""});const current=useRef(form);
 const query=useRef<AbortController|null>(null);const mutation=useRef<AbortController|null>(null);const reconciliation=useRef<AbortController|null>(null);const mounted=useRef(false);const uncertain=useRef<ConsumptionAttempt|null>(existing||null);const [pendingRetry,setPendingRetry]=useState(!!existing);
 const checkoutAttempts=useRef(uncertainCheckouts.get(session.current)||new Set<string>());uncertainCheckouts.set(session.current,checkoutAttempts.current);const [needsReconciliation,setNeedsReconciliation]=useState(checkoutAttempts.current.has(reservation._id));
 const valid=()=>mounted.current&&session.current===getApiSessionKey();
 async function loadSummary(){
  query.current?.abort();const controller=new AbortController();query.current=controller;summaryRef.current=null;setSummary(null);setLoading(true);
  try{const response=await api.get(`${paths.reservas}/${encodeURIComponent(reservation._id)}/fechamento`,{signal:controller.signal,suppressSuccessMessage:true});if(!valid()||query.current!==controller||controller.signal.aborted)return null;const data=parseClosing(response.data?.fechamento);if(!data){notify("Não foi possível carregar o resumo da estadia.");return null;}summaryRef.current=data;setSummary(data);return data;}
  catch(e){if(valid()&&query.current===controller&&!controller.signal.aborted&&!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível carregar o resumo da estadia.");return null;}
  finally{if(valid()&&query.current===controller){query.current=null;setLoading(false);}}
 }
 async function reconcileCheckout(){
  if(!valid()||reconciliation.current)return;const controller=new AbortController();reconciliation.current=controller;setNeedsReconciliation(true);setMessage("Resultado do check-out incerto. Confira a reserva e o resumo antes de finalizar novamente.");
  try{const [closing,response]=await Promise.all([loadSummary(),api.get(`${paths.reservas}/${encodeURIComponent(reservation._id)}`,{signal:controller.signal,suppressSuccessMessage:true})]);if(!valid()||controller.signal.aborted)return;const data=response.data?.reserva??response.data;const status=data?.status;
   if(!closing||!data||(data._id!=null&&data._id!==reservation._id)||!["HOSPEDADA","FINALIZADA"].includes(status)||closing.status!==status){setMessage("Não foi possível confirmar o estado da reserva. Consulte novamente antes de continuar.");return;}
   checkoutAttempts.current.delete(reservation._id);setNeedsReconciliation(false);setMessage(status==="FINALIZADA"?"Estadia finalizada. Confira o resumo congelado.":"Confira novamente o resumo antes de finalizar a estadia.");await refresh();
  }catch(e){if(valid()&&!controller.signal.aborted&&!isIgnoredApiError(e)&&!errorMessage(e))notify("Não foi possível conferir o estado da reserva.");}
  finally{if(reconciliation.current===controller)reconciliation.current=null;}
 }
 useEffect(()=>{mounted.current=true;const abort=()=>{query.current?.abort();mutation.current?.abort();reconciliation.current?.abort();};const unsubscribe=subscribeApiSession(abort);if(checkoutAttempts.current.has(reservation._id))void reconcileCheckout();else void loadSummary();return()=>{mounted.current=false;unsubscribe();abort();};},[]);
 function dismiss(){if(mutation.current||uncertain.current)return;mounted.current=false;query.current?.abort();reconciliation.current?.abort();close();}
 function change(next:typeof form){if(mutation.current||uncertain.current||!valid())return;current.current=next;setForm(next);setMessage("");}
 async function add(e:FormEvent){
  e.preventDefault();if(!valid()||mutation.current||checkoutAttempts.current.has(reservation._id)||reservation.status!=="HOSPEDADA"||summaryRef.current?.status!=="HOSPEDADA")return;let payload=uncertain.current;
  if(!payload){const result=consumptionPayload(current.current);if(result.error){setMessage(result.error);return;}if(!globalThis.isSecureContext||!globalThis.crypto?.randomUUID){setMessage("Não é possível gerar uma chave segura neste ambiente. Use HTTPS ou localhost.");return;}payload={...result.payload,idempotencia:globalThis.crypto.randomUUID()};uncertain.current=payload;attempts.current.set(reservation._id,payload);}
  const controller=new AbortController();mutation.current=controller;setBusy(true);setMessage("");query.current?.abort();
  try{const response=await api.post(`${paths.reservas}/${encodeURIComponent(reservation._id)}/consumos`,payload,{signal:controller.signal,suppressSuccessMessage:true});if(!valid()||controller.signal.aborted)return;uncertain.current=null;attempts.current.delete(reservation._id);setPendingRetry(false);current.current={descricao:"",quantidade:"1",valorUnitario:""};setForm(current.current);const text=apiMessage(response.data);if(text)notify(text);await loadSummary();}
  catch(e){if(!valid()||controller.signal.aborted||isIgnoredApiError(e))return;const status=(e as {response?:{status?:number}})?.response?.status;if(status&&status>=400&&status<500&&status!==408&&status!==409){uncertain.current=null;attempts.current.delete(reservation._id);setPendingRetry(false);}else{setPendingRetry(true);setMessage(status===409?"Conflito de idempotência. Não registre outro item sem reconciliar a tentativa com o servidor; o mesmo UUID será mantido.":"Resultado incerto. Repita a mesma tentativa antes de fechar ou alterar os dados. Após recarregar a página, confira o histórico antes de repetir.");}if(!errorMessage(e))notify("Não foi possível registrar o consumo.");}
  finally{if(mutation.current===controller){mutation.current=null;if(valid())setBusy(false);}}
 }
 async function checkout(){
  if(!valid()||mutation.current||uncertain.current||checkoutAttempts.current.has(reservation._id)||reservation.status!=="HOSPEDADA"||summaryRef.current?.status!=="HOSPEDADA")return;const versao=summaryRef.current.versao;const controller=new AbortController();mutation.current=controller;checkoutAttempts.current.add(reservation._id);setBusy(true);setMessage("");
  try{const response=await api.patch(`${paths.reservas}/${encodeURIComponent(reservation._id)}/checkout`,{versao},{signal:controller.signal,suppressSuccessMessage:true});if(!valid()||controller.signal.aborted)return;checkoutAttempts.current.delete(reservation._id);const text=apiMessage(response.data);if(text)notify(text);close();await refresh();}
  catch(e){if(!valid()||controller.signal.aborted||isIgnoredApiError(e))return;const status=(e as {response?:{status?:number}})?.response?.status;if(status&&status>=400&&status<500&&status!==408){checkoutAttempts.current.delete(reservation._id);if(status===409){setMessage("O resumo mudou. Confira os dados atualizados antes de finalizar novamente.");await loadSummary();}else if(!errorMessage(e))notify("Não foi possível registrar o check-out.");}else{await reconcileCheckout();}}
  finally{if(mutation.current===controller){mutation.current=null;if(valid())setBusy(false);}}
 }
 if(session.current!==getApiSessionKey())return null;
 const editable=reservation.status==="HOSPEDADA"&&summary?.status==="HOSPEDADA"&&!needsReconciliation;const locked=busy||pendingRetry;
 return <Modal title="Consumos e fechamento" close={dismiss}><div className="form-stack"><div className="hint">Resumo informativo; nenhum pagamento é realizado</div>
 {loading?<Loading/>:summary?<><div className="hint"><div>Diárias: {money(summary.diarias)}</div><div>Consumos:</div>{summary.consumos.length===0?<div>{summary.itensAusentes?"Itens indisponíveis para este registro.":"Nenhum consumo registrado."}</div>:summary.consumos.map((item,index)=><div key={index}>{item.descricao} · {item.quantidade} × {money(item.valorUnitario)} = {money(item.valorTotal)}</div>)}<div>Total de consumos: {money(summary.totalConsumos)}</div><b>Total: {money(summary.total)}</b></div></>:<button className="btn ghost" onClick={loadSummary}>Tentar novamente</button>}
 {editable&&<form className="form-stack" onSubmit={add}><label>Descrição<input required disabled={locked} value={form.descricao} onChange={e=>change({...current.current,descricao:e.target.value})}/></label><label>Quantidade<input type="number" min="1" step="1" required disabled={locked} value={form.quantidade} onChange={e=>change({...current.current,quantidade:e.target.value})}/></label><label>Valor unitário<input type="text" inputMode="decimal" required disabled={locked} value={form.valorUnitario} onChange={e=>change({...current.current,valorUnitario:e.target.value})}/></label><button className="btn ghost" disabled={busy}>{pendingRetry?"Repetir tentativa":"Adicionar consumo"}</button></form>}
 {needsReconciliation&&!busy&&<button type="button" className="btn ghost" onClick={reconcileCheckout}>Conferir reserva e resumo</button>}
 {message&&<div className="alert error">{message}</div>}<div className="modal-actions"><button type="button" className="btn ghost" disabled={locked} onClick={dismiss}>Fechar</button>{editable&&<button type="button" className="btn primary" disabled={locked||loading} onClick={checkout}>Finalizar estadia</button>}</div></div></Modal>;
}

function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section className="modal"><div className="modal-header"><h2>{title}</h2><button className="icon-btn" aria-label="Fechar modal" onClick={close}><X size={18}/></button></div>{children}</section></div>}
function Loading(){return <div className="state"><LoaderCircle className="spin" size={24}/> Carregando...</div>}
function Empty({text}:{text:string}){return <div className="state"><div className="empty-icon"><Search/></div>{text}</div>}
function ErrorState({retry}:{retry:()=>void}){return <div className="state"><button className="btn ghost" onClick={retry}>Tentar novamente</button></div>}
function money(value:number){return value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}
export default function App(){
 const {token}=useAuth();
 return <Routes><Route path="/login" element={<Login/>}/><Route path="*" element={<ProtectedRoute><Shell><Routes><Route path="/" element={<Dashboard/>}/><Route path="/hoteis" element={<HotelsPage/>}/><Route path="/usuarios" element={<UsersPage/>}/><Route path="/reservas" element={<ReservationsPage key={token}/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></Shell></ProtectedRoute>}/></Routes>;
}
