import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calendarDate, consumptionPayload, localDateTime, localToday, nextCalendarDate, reservationPayload } from "./reservation.ts";

const today = "2026-12-10";
const form = { hotel: "hotel-id", dataCheckin: today, dataCheckout: "2026-12-11", quantidadeQuartos: "2" };

describe("consumption amount validation", () => {
  it("should convert a decimal to the exact API value", () => {
    assert.deepEqual(consumptionPayload({ descricao: " Água ", quantidade: "3", valorUnitario: "12,30" }), { payload: { descricao: "Água", quantidade: 3, valorUnitario: 12.3 } });
  });
  it("should reject invalid input and unsafe monetary precision", () => {
    for (const valorUnitario of ["", "-1", "1,234", "1e3", "NaN", "90071992547409,91"]) assert.ok(consumptionPayload({ descricao: "Item", quantidade: "2", valorUnitario }).error, valorUnitario);
    for (const quantidade of ["0", "1.5", "1e3", "9007199254740992"]) assert.ok(consumptionPayload({ descricao: "Item", quantidade, valorUnitario: "1" }).error, quantidade);
    assert.ok(consumptionPayload({ descricao: " ", quantidade: "1", valorUnitario: "1" }).error);
  });
});

describe("reservation form", () => {
  it("should create the backend payload for a check-in today", () => {
    assert.deepEqual(reservationPayload(form, today), { payload: { hotel: "hotel-id", dataCheckin: today, dataCheckout: "2026-12-11", quantidadeQuartos: 2 } });
  });
  it("should create a payload for a future check-in", () => {
    assert.ok(reservationPayload({ ...form, dataCheckin: "2026-12-11", dataCheckout: "2026-12-12" }, today).payload);
  });
  it("should reject a check-in before the local day", () => {
    assert.match(reservationPayload({ ...form, dataCheckin: "2026-12-09" }, today).error, /passada/);
  });
  it("should reject checkout on or before check-in", () => {
    for (const dataCheckout of ["2026-12-10", "2026-12-09"]) assert.match(reservationPayload({ ...form, dataCheckout }, today).error, /posterior/);
  });
  it("should reject invalid calendar dates", () => {
    assert.match(reservationPayload({ ...form, dataCheckin: "2026-02-30" }, today).error, /datas válidas/);
  });
  it("should reject a missing field", () => {
    assert.match(reservationPayload({ ...form, hotel: "" }, today).error, /obrigatórios/);
  });
  it("should reject missing, nonpositive and fractional room counts", () => {
    for (const quantidadeQuartos of ["", "0", "-1", "1.5", "abc", "9007199254740992"]) assert.ok(reservationPayload({ ...form, quantidadeQuartos }, today).error);
  });
  it("should compute today from local calendar fields", () => {
    assert.equal(localToday(new Date(2026, 11, 10, 23, 59)), today);
  });
  it("should compute the next day across month, leap year and year boundaries", () => {
    assert.deepEqual([nextCalendarDate("2026-12-31"), nextCalendarDate("2028-02-28"), nextCalendarDate("2028-02-29"), nextCalendarDate("2026-02-30")], ["2027-01-01", "2028-02-29", "2028-03-01", ""]);
  });
  it("should display backend UTC dates without a timezone shift", () => {
    assert.equal(calendarDate("2026-12-10T00:00:00.000Z"), "10/12/2026");
  });
  it("should display actual timestamps in the local timezone and handle missing values", () => {
    const timestamp = "2026-12-10T23:45:00.000Z";
    assert.deepEqual([localDateTime(timestamp), localDateTime(null), localDateTime("invalid")], [new Date(timestamp).toLocaleString("pt-BR"), "—", "invalid"]);
  });
  it("should preserve empty and invalid history values", () => {
    assert.deepEqual([calendarDate(null), calendarDate("invalid")], ["—", "invalid"]);
  });
});
