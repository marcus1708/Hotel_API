export type ReservationForm = { hotel: string; dataCheckin: string; dataCheckout: string; quantidadeQuartos: string };

export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function nextCalendarDate(value: string): string {
  if (!isCalendarDate(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function reservationPayload(form: ReservationForm, today = localToday()) {
  if (!form.hotel || !form.dataCheckin || !form.dataCheckout || !form.quantidadeQuartos.trim()) {
    return { error: "Preencha todos os campos obrigatórios." } as const;
  }
  if (!isCalendarDate(form.dataCheckin) || !isCalendarDate(form.dataCheckout)) {
    return { error: "Informe datas válidas." } as const;
  }
  if (form.dataCheckin < today) return { error: "Não é possível reservar para uma data passada." } as const;
  if (form.dataCheckout <= form.dataCheckin) return { error: "O checkout deve ser posterior ao check-in." } as const;
  const quantidadeQuartos = Number(form.quantidadeQuartos);
  if (!Number.isSafeInteger(quantidadeQuartos) || quantidadeQuartos < 1) {
    return { error: "Informe uma quantidade de quartos inteira e maior que zero." } as const;
  }
  return { payload: { hotel: form.hotel, dataCheckin: form.dataCheckin, dataCheckout: form.dataCheckout, quantidadeQuartos } } as const;
}

export function consumptionPayload(form: { descricao: string; quantidade: string; valorUnitario: string }) {
  const descricao = form.descricao.trim();
  const quantidade = Number(form.quantidade);
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(form.valorUnitario.trim());
  if (!descricao || !/^\d+$/.test(form.quantidade.trim()) || !Number.isSafeInteger(quantidade) || quantidade < 1 || !match) {
    return { error: "Informe descrição, quantidade inteira positiva e valor com até duas casas decimais." } as const;
  }
  const cents = BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0"));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER) || cents * BigInt(quantidade) > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { error: "O valor informado excede o limite seguro." } as const;
  }
  const valorUnitario = Number(cents) / 100;
  if (!Number.isFinite(valorUnitario) || Math.round(valorUnitario * 100) !== Number(cents) || valorUnitario.toFixed(2) !== `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`) {
    return { error: "O valor informado excede a precisão segura." } as const;
  }
  return { payload: { descricao, quantidade, valorUnitario } } as const;
}

export function localDateTime(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("pt-BR");
}

export function calendarDate(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}
