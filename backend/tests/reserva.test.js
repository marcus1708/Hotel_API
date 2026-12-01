const { afterEach, describe, it, mock } = require('node:test');
const assert = require('node:assert/strict');
const ReservaController = require('../src/controllers/ReservaController');
const HotelController = require('../src/controllers/HotelController');
const Hotel = require('../src/models/Hotel');
const Reserva = require('../src/models/Reserva');
const routes = require('../src/routes');
const auth = require('../src/middlewares/auth');
const YAML = require('yamljs');
const path = require('node:path');

const hotelId = '665f1a2b3c4d5e6f78901234';
const usuarioId = '665f1a2b3c4d5e6f78901235';
const hoje = new Date();
const inicioHoje = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
const data = (dias) => new Date(inicioHoje + dias * 86400000).toISOString().slice(0, 10);
const dados = (overrides = {}) => ({
    hotel: hotelId,
    dataCheckin: data(0),
    dataCheckout: data(2),
    quantidadeQuartos: 2,
    ...overrides
});

function resposta() {
    return {
        statusCode: null,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

async function criar(body, usuario = { _id: usuarioId }) {
    const res = resposta();
    await ReservaController.store({ body, usuario }, res);
    return res;
}

afterEach(() => {
    mock.timers.reset();
    mock.restoreAll();
});

describe('reservation creation', () => {
    it('should accept today, persist the authenticated user and calculate the total', async () => {
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos: 3, precoDiaria: 100 }));
        mock.method(Reserva, 'find', async () => []);
        const create = mock.method(Reserva, 'create', async (payload) => ({ _id: 'reserva', ...payload }));
        const res = await criar(dados({ usuario: 'outro-usuario' }));
        assert.equal(res.statusCode, 201);
        assert.equal(create.mock.calls.length, 1);
        assert.equal(create.mock.calls[0].arguments[0].usuario, usuarioId);
        assert.equal(res.body.reserva.valorTotal, 400);
        assert.equal(res.body.reserva.quantidadeDiarias, 2);
    });

    it('should accept the local current day near UTC midnight', async () => {
        mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-03T01:30:00Z') });
        const agora = new Date();
        const inicioLocal = Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate());
        const diaAtual = new Date(inicioLocal).toISOString().slice(0, 10);
        const diaSeguinte = new Date(inicioLocal + 86400000).toISOString().slice(0, 10);
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos: 3, precoDiaria: 100 }));
        mock.method(Reserva, 'find', async () => []);
        mock.method(Reserva, 'create', async (payload) => payload);
        const res = await criar(dados({ dataCheckin: diaAtual, dataCheckout: diaSeguinte, quantidadeQuartos: 1 }));
        assert.equal(res.statusCode, 201);
    });

    it('should reject the preceding local day near UTC midnight', async () => {
        mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-03T01:30:00Z') });
        const agora = new Date();
        const inicioLocal = Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate());
        const ontem = new Date(inicioLocal - 86400000).toISOString().slice(0, 10);
        const amanha = new Date(inicioLocal + 86400000).toISOString().slice(0, 10);
        const res = await criar(dados({ dataCheckin: ontem, dataCheckout: amanha }));
        assert.equal(res.statusCode, 400);
        assert.equal(res.body.message, 'Não é possível reservar para uma data passada');
    });

    it('should reject a past check-in before accessing the database', async () => {
        const findHotel = mock.method(Hotel, 'findById', async () => { throw new Error('unexpected'); });
        const res = await criar(dados({ dataCheckin: data(-1), dataCheckout: data(1) }));
        assert.equal(res.statusCode, 400);
        assert.equal(res.body.message, 'Não é possível reservar para uma data passada');
        assert.equal(findHotel.mock.calls.length, 0);
    });

    it('should reject same-day and earlier checkout', async () => {
        for (const dataCheckout of [data(0), data(-1)]) {
            const res = await criar(dados({ dataCheckout }));
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.message, 'O checkout deve ser posterior ao check-in');
        }
    });

    it('should reject invalid and missing reservation fields', async () => {
        for (const payload of [dados({ quantidadeQuartos: undefined }), dados({ dataCheckin: undefined }), dados({ dataCheckout: undefined })]) {
            const res = await criar(payload);
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.message, 'Preencha todos os campos obrigatórios');
        }
        for (const quantidadeQuartos of [0, -1, 1.5, '1', null, Number.MAX_SAFE_INTEGER + 1]) {
            const res = await criar(dados({ quantidadeQuartos }));
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.message, 'Quantidade de quartos inválida');
        }
        for (const dataCheckin of ['2026-02-30', '2026-13-01', '01/12/2026']) {
            const res = await criar(dados({ dataCheckin }));
            assert.equal(res.statusCode, 400);
        }
    });

    it('should reject unavailable rooms without creating a reservation', async () => {
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos: 2, precoDiaria: 100 }));
        mock.method(Reserva, 'find', async () => [{ dataCheckin: new Date(inicioHoje), dataCheckout: new Date(inicioHoje + 86400000), quantidadeQuartos: 1 }]);
        const create = mock.method(Reserva, 'create', async () => { throw new Error('unexpected'); });
        const res = await criar(dados());
        assert.equal(res.statusCode, 409);
        assert.equal(create.mock.calls.length, 0);
    });

    it('should return an error without leaking database details', async () => {
        mock.method(Hotel, 'findById', async () => { throw new Error('private detail'); });
        const res = await criar(dados());
        assert.equal(res.statusCode, 500);
        assert.equal(res.body.message, 'Erro ao realizar reserva');
    });
});

const reservaId = '665f1a2b3c4d5e6f78901236';
const terceiroId = '665f1a2b3c4d5e6f78901237';
const diaUTC = (dias) => new Date(`${data(dias)}T00:00:00Z`);
const diaria = (inicio, fim, quantidadeQuartos, status = 'CONFIRMADA', hotel = hotelId) => ({
    hotel, status, dataCheckin: diaUTC(inicio), dataCheckout: diaUTC(fim), quantidadeQuartos
});

function simularOcupacao(reservas, quantidadeQuartos = 5, precoDiaria = 83.335) {
    mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos, precoDiaria }));
    return mock.method(Reserva, 'find', async ({ hotel, status, dataCheckin, dataCheckout }) => reservas.filter(r =>
        r.hotel === hotel && status.$in.includes(r.status) &&
        r.dataCheckin < dataCheckin.$lt && r.dataCheckout > dataCheckout.$gt
    ));
}

async function consultar(query = {}, id = hotelId) {
    const res = resposta();
    await HotelController.disponibilidade({ params: { id }, query: {
        dataCheckin: data(0), dataCheckout: data(3), quantidadeQuartos: '2', ...query
    } }, res);
    return res;
}

describe('planned hotel availability', () => {
    it('should return the minimum free rooms at the peak overlap and the same rounded price as creation', async () => {
        const find = simularOcupacao([
            diaria(-1, 2, 1), diaria(1, 4, 2, 'HOSPEDADA'),
            diaria(0, 3, 5, 'CANCELADA'), diaria(0, 3, 5, 'FINALIZADA'),
            diaria(0, 3, 5, 'CONFIRMADA', reservaId)
        ]);
        mock.method(Reserva, 'create', async (payload) => payload);
        const consulta = await consultar();
        const criada = await criar(dados({ dataCheckout: data(3) }));
        const filtro = { hotel: hotelId, status: { $in: ['CONFIRMADA', 'HOSPEDADA'] },
            dataCheckin: { $lt: diaUTC(3) }, dataCheckout: { $gt: diaUTC(0) } };

        assert.deepEqual(find.mock.calls.map(call => call.arguments[0]), [filtro, filtro]);
        assert.equal(consulta.statusCode, 200);
        assert.deepEqual(consulta.body, {
            message: 'Disponibilidade consultada com sucesso', disponivel: true,
            quartosDisponiveis: 2, quantidadeQuartos: 2, quantidadeDiarias: 3,
            precoDiaria: 83.335, valorTotal: 500.01
        });
        assert.equal(criada.statusCode, 201);
        assert.equal(criada.body.reserva.valorTotal, consulta.body.valorTotal);
    });

    it('should not count adjacent stays twice or count stays touching only the requested boundaries', async () => {
        simularOcupacao([diaria(-2, 0, 5), diaria(0, 1, 3), diaria(1, 3, 3, 'HOSPEDADA'), diaria(3, 4, 5)]);
        const res = await consultar();
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.quartosDisponiveis, 2);
        assert.equal(res.body.disponivel, true);
    });

    it('should return a 200 estimate when inventory is insufficient, including orders above capacity', async () => {
        simularOcupacao([diaria(0, 1, 4, 'HOSPEDADA')], 5, 100);
        for (const quantidadeQuartos of [2, 6]) {
            const res = await consultar({ quantidadeQuartos: String(quantidadeQuartos) });
            assert.equal(res.statusCode, 200);
            assert.equal(res.body.disponivel, false);
            assert.equal(res.body.quartosDisponiveis, 1);
            assert.equal(res.body.valorTotal, 300 * quantidadeQuartos);
        }
    });

    it('should clamp preexisting overbooking to zero free rooms', async () => {
        simularOcupacao([diaria(0, 2, 4), diaria(0, 2, 4, 'HOSPEDADA')]);
        const res = await consultar();
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.quartosDisponiveis, 0);
    });

    it('should reject creation when a hosted stay takes the last room', async () => {
        simularOcupacao([diaria(0, 1, 2, 'HOSPEDADA')], 3);
        const create = mock.method(Reserva, 'create', async () => { throw new Error('unexpected'); });
        const res = await criar(dados());
        assert.equal(res.statusCode, 409);
        assert.equal(create.mock.calls.length, 0);
    });

    it('should reject invalid or ambiguous public query values before looking up a hotel', async () => {
        const findHotel = mock.method(Hotel, 'findById', async () => { throw new Error('unexpected'); });
        const invalidos = [undefined, null, [], ['1'], ['1', '2'], {}, 1, NaN, '', 'NaN', 'Infinity',
            '0', '-1', '+1', '1.0', '1e2', '0x10', ' 1', '1 ', '1\n', '9007199254740992'];
        for (const quantidadeQuartos of invalidos) {
            const res = await consultar({ quantidadeQuartos });
            assert.equal(res.statusCode, 400, JSON.stringify(quantidadeQuartos));
        }
        assert.equal((await consultar({}, 'not-an-id')).statusCode, 400);
        assert.equal(findHotel.mock.calls.length, 0);
    });

    it('should reject missing, malformed, impossible, past and out-of-order dates', async () => {
        const findHotel = mock.method(Hotel, 'findById', async () => { throw new Error('unexpected'); });
        for (const query of [
            { dataCheckin: undefined }, { dataCheckout: null }, { dataCheckout: [data(3)] },
            { dataCheckin: data(-1) }, { dataCheckout: data(0) }, { dataCheckout: data(-1) },
            { dataCheckout: '2100-02-29' }, { dataCheckout: '2400-02-30' },
            { dataCheckout: '2400-13-01' }, { dataCheckout: '2400-00-01' },
            { dataCheckout: '2400-01-00' }, { dataCheckout: '2400-2-01' },
            { dataCheckout: `${data(3)}\n` }, { dataCheckout: '10000-01-01' }
        ]) {
            assert.equal((await consultar(query)).statusCode, 400, JSON.stringify(query));
        }
        assert.equal(findHotel.mock.calls.length, 0);
    });

    it('should accept leap days and extreme valid dates without iterating each night', async () => {
        simularOcupacao([diaria(1, 2, 1, 'HOSPEDADA')], 5, 125);
        const checkout = '9999-12-31';
        const res = await consultar({ dataCheckout: checkout });
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.quartosDisponiveis, 4);
        assert.equal(res.body.quantidadeDiarias, (Date.parse(checkout) - inicioHoje) / 86400000);
        const bissexto = await consultar({ dataCheckin: '2400-02-29', dataCheckout: '2400-03-01' });
        assert.equal(bissexto.statusCode, 200);
        assert.equal(bissexto.body.quantidadeDiarias, 1);
    });

    it('should reject a non-finite estimated total in consultation and creation', async () => {
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos: 3, precoDiaria: Number.MAX_VALUE }));
        mock.method(Reserva, 'find', async () => []);
        const create = mock.method(Reserva, 'create', async () => { throw new Error('unexpected'); });
        const consulta = await consultar();
        const reserva = await criar(dados());
        assert.equal(consulta.statusCode, 400);
        assert.equal(reserva.statusCode, 400);
        assert.equal(consulta.body.message, 'Não é possível calcular o valor para os dados informados');
        assert.equal(reserva.body.message, consulta.body.message);
        assert.equal(create.mock.calls.length, 0);
    });

    it('should reject inactive and missing hotels before querying reservations', async () => {
        let hotel = { _id: hotelId, ativo: false };
        mock.method(Hotel, 'findById', async () => hotel);
        const find = mock.method(Reserva, 'find', async () => { throw new Error('unexpected'); });
        assert.equal((await consultar()).statusCode, 404);
        hotel = null;
        assert.equal((await consultar()).statusCode, 404);
        assert.equal(find.mock.calls.length, 0);
    });

    it('should return a generic error if the availability query fails', async () => {
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true }));
        mock.method(Reserva, 'find', async () => { throw new Error('private detail'); });
        const res = await consultar();
        assert.equal(res.statusCode, 500);
        assert.deepEqual(res.body, { message: 'Erro ao consultar disponibilidade' });
    });
});

describe('hotel deletion with active reservations', () => {
    it('should refuse deletion if a hotel has a confirmed or hosted stay', async () => {
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId }));
        let status = 'CONFIRMADA';
        const find = mock.method(Reserva, 'findOne', async filtro => filtro.status.$in.includes(status) ? { status } : null);
        const excluir = mock.method(Hotel, 'findByIdAndDelete', async () => { throw new Error('unexpected'); });
        for (status of ['CONFIRMADA', 'HOSPEDADA']) {
            const res = resposta();
            await HotelController.delete({ params: { id: hotelId } }, res);
            assert.equal(res.statusCode, 409);
        }
        assert.deepEqual(find.mock.calls[0].arguments[0], { hotel: hotelId, status: { $in: ['CONFIRMADA', 'HOSPEDADA'] } });
        assert.equal(excluir.mock.calls.length, 0);
    });

    it('should allow deletion without active reservations', async () => {
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId }));
        mock.method(Reserva, 'findOne', async () => null);
        const excluir = mock.method(Hotel, 'findByIdAndDelete', async () => ({}));
        const res = resposta();
        await HotelController.delete({ params: { id: hotelId } }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(excluir.mock.calls.length, 1);
    });
});

function simularReserva(status = 'CONFIRMADA', dataCheckin = diaUTC(2)) {
    let registro = { _id: reservaId, usuario: usuarioId, status, dataCheckin, dataCheckout: diaUTC(4), valorTotal: 100 };
    const pertence = filtro => filtro._id === registro._id && filtro.usuario === registro.usuario;
    const find = mock.method(Reserva, 'findOne', async filtro => pertence(filtro) ? { ...registro } : null);
    const update = mock.method(Reserva, 'findOneAndUpdate', async (filtro, { $set, $inc }) => {
        if (!pertence(filtro) || registro.status !== filtro.status ||
            (filtro.__v !== undefined && (typeof filtro.__v === 'object' ? registro.__v !== undefined : filtro.__v !== registro.__v)) ||
            (filtro.dataCheckin && registro.dataCheckin <= filtro.dataCheckin.$gt)) {
            return null;
        }
        registro = { ...registro, ...$set, ...($inc ? { __v: (registro.__v || 0) + $inc.__v } : {}) };
        return { ...registro };
    });
    return { find, update, get registro() { return registro; } };
}

async function acionar(acao, { id = reservaId, usuario = usuarioId, body } = {}) {
    if (acao === 'checkout' && body === undefined) {
        const estimativa = await chamar('fechamento', { id, usuario });
        body = { versao: estimativa.statusCode === 200 ? estimativa.body.fechamento.versao : 0 };
    }
    const res = resposta();
    await ReservaController[acao]({ params: { id }, usuario: { _id: usuario }, body }, res);
    return res;
}

describe('effective stay transitions', () => {
    it('should record server timestamps without accepting client fields or requiring the scheduled dates', async () => {
        const sim = simularReserva();
        const agora = Date.now();
        mock.timers.enable({ apis: ['Date'], now: agora });
        const body = { usuario: terceiroId, status: 'CANCELADA', dataCheckinEfetivo: '2000-01-01',
            dataCheckoutEfetivo: '2000-01-02', dataCheckin: '2000-01-01', precoDiaria: 1 };
        const checkin = await acionar('checkin', { body });
        mock.timers.tick(5000);
        const preview = await acionar('fechamento');
        const checkout = await acionar('checkout', { body: { versao: preview.body.fechamento.versao } });

        assert.equal(checkin.statusCode, 200);
        assert.equal(checkout.statusCode, 200);
        assert.equal(checkin.body.reserva.status, 'HOSPEDADA');
        assert.equal(checkout.body.reserva.status, 'FINALIZADA');
        assert.ok(checkout.body.reserva.dataCheckout > checkout.body.reserva.dataCheckoutEfetivo);
        assert.equal(sim.registro.dataCheckinEfetivo.getTime(), agora);
        assert.equal(sim.registro.dataCheckoutEfetivo.getTime(), agora + 5000);
        assert.equal(sim.registro.fechamento.totalCentavos, 10000);
        assert.equal(sim.registro.__v, 1);
    });

    it('should allow check-in and check-out after the planned period without extending it', async () => {
        const sim = simularReserva('CONFIRMADA', diaUTC(-6));
        mock.timers.enable({ apis: ['Date'], now: diaUTC(5).getTime() });
        assert.equal((await acionar('checkin')).statusCode, 200);
        assert.equal((await acionar('checkout')).statusCode, 200);
        assert.deepEqual(sim.registro.dataCheckout, diaUTC(4));
    });

    for (const [acao, estados] of [
        ['checkin', ['HOSPEDADA', 'FINALIZADA', 'CANCELADA']],
        ['checkout', ['CONFIRMADA', 'FINALIZADA', 'CANCELADA']],
        ['cancel', ['HOSPEDADA', 'FINALIZADA', 'CANCELADA']]
    ]) {
        for (const status of estados) {
            it(`should reject ${acao} from ${status}`, async () => {
                const sim = simularReserva(status);
                assert.equal((await acionar(acao)).statusCode, 409);
                assert.equal(sim.registro.status, status);
                assert.equal(sim.registro.dataCheckinEfetivo, undefined);
                assert.equal(sim.registro.dataCheckoutEfetivo, undefined);
            });
        }
    }

    for (const [acao, status] of [['checkin', 'CONFIRMADA'], ['checkout', 'HOSPEDADA'], ['cancel', 'CONFIRMADA']]) {
        it(`should not disclose or mutate another user's reservation through ${acao}`, async () => {
            const sim = simularReserva(status);
            const outra = await acionar(acao, { usuario: terceiroId, body: acao === 'checkout' ? { versao: 0 } : { usuario: usuarioId } });
            const ausente = await acionar(acao, { id: terceiroId });
            assert.equal(outra.statusCode, 404);
            assert.equal(ausente.statusCode, 404);
            assert.deepEqual(outra.body, ausente.body);
            assert.equal(sim.registro.status, status);
            for (const chamada of sim.update.mock.calls) {
                assert.notDeepEqual([chamada.arguments[0]._id, chamada.arguments[0].usuario], [reservaId, usuarioId]);
            }
        });

        it(`should reject malformed IDs before touching models through ${acao}`, async () => {
            const sim = simularReserva(status);
            assert.equal((await acionar(acao, { id: 'bad-id' })).statusCode, 400);
            assert.equal(sim.find.mock.calls.length + sim.update.mock.calls.length, 0);
        });

        it(`should handle simultaneous ${acao} attempts without applying the transition twice`, async () => {
            const sim = simularReserva(status);
            const resultados = await Promise.all([acionar(acao), acionar(acao)]);
            assert.deepEqual(resultados.map(r => r.statusCode).sort(), [200, 409]);
            assert.equal(sim.update.mock.calls.length, 2);
        });
    }

    it('should protect check-in from a concurrent cancellation that already read CONFIRMADA', async () => {
        const sim = simularReserva();
        const [cancelamento, checkin] = await Promise.all([acionar('cancel'), acionar('checkin')]);
        assert.equal(checkin.statusCode, 200);
        assert.equal(cancelamento.statusCode, 409);
        assert.deepEqual(sim.update.mock.calls.map(c => c.arguments[0].status), ['CONFIRMADA', 'CONFIRMADA']);
        assert.equal(sim.registro.status, 'HOSPEDADA');
    });

    it('should reject check-in if cancellation wins the conditional update', async () => {
        const sim = simularReserva();
        let liberarCheckin;
        const esperaCheckin = new Promise(resolve => { liberarCheckin = resolve; });
        const checkin = esperaCheckin.then(() => acionar('checkin'));
        const cancelamento = await acionar('cancel');
        liberarCheckin();
        const tentativa = await checkin;
        assert.equal(cancelamento.statusCode, 200);
        assert.equal(tentativa.statusCode, 409);
        assert.equal(sim.registro.status, 'CANCELADA');
    });

    it('should retain the UTC calendar threshold for cancellation', async () => {
        const limite = new Date('2026-12-03T00:00:00Z');
        mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-03T01:30:00Z') });
        const noLimite = simularReserva('CONFIRMADA', limite);
        assert.equal((await acionar('cancel')).statusCode, 409);
        assert.equal(noLimite.update.mock.calls.length, 0);
        mock.restoreAll();
        const depois = simularReserva('CONFIRMADA', new Date('2026-12-04T00:00:00Z'));
        assert.equal((await acionar('cancel')).statusCode, 200);
        assert.deepEqual(depois.update.mock.calls[0].arguments[0], {
            _id: reservaId, usuario: usuarioId, status: 'CONFIRMADA', __v: { $exists: false }, dataCheckin: { $gt: limite }
        });
    });

});

const uuid = 'f53e561b-709d-42ef-968d-7a82fdc0d3fd';
const consumo = (alteracoes = {}) => ({ descricao: 'Água', quantidade: 2, valorUnitario: 3.25, idempotencia: uuid, ...alteracoes });
const remarcacao = (alteracoes = {}) => ({ dataCheckin: data(2), dataCheckout: data(4), quantidadeQuartos: 2, ...alteracoes });

function bancoReserva(inicial = {}) {
    let registro = { _id: reservaId, usuario: usuarioId, hotel: hotelId, status: 'CONFIRMADA',
        dataCheckin: diaUTC(2), dataCheckout: diaUTC(4), quantidadeQuartos: 2,
        precoDiaria: 100, quantidadeDiarias: 2, valorTotal: 400, ...inicial };
    const copia = valor => structuredClone(valor);
    const dono = f => f._id === registro._id && f.usuario === registro.usuario;
    mock.method(Reserva, 'findOne', async f => dono(f) ? copia(registro) : null);
    const update = mock.method(Reserva, 'findOneAndUpdate', async (filtro, operacao) => {
        if (!dono(filtro) || filtro.status !== registro.status ||
            (filtro.__v !== undefined && (typeof filtro.__v === 'object' ? registro.__v !== undefined : filtro.__v !== registro.__v)) ||
            (filtro['consumos.idempotencia'] && (registro.consumos || []).some(c => c.idempotencia === filtro['consumos.idempotencia'].$ne))) return null;
        if (operacao.$set) Object.assign(registro, copia(operacao.$set));
        if (operacao.$push) for (const [campo, item] of Object.entries(operacao.$push)) {
            registro[campo] = [...(registro[campo] || []), copia(item)];
        }
        if (operacao.$inc) registro.__v = (registro.__v || 0) + operacao.$inc.__v;
        return copia(registro);
    });
    return { update, get registro() { return copia(registro); }, alterar(valores) { Object.assign(registro, copia(valores)); } };
}

async function chamar(acao, { body, query, id = reservaId, usuario = usuarioId } = {}) {
    const res = resposta();
    await ReservaController[acao]({ params: { id }, usuario: { _id: usuario }, body, query }, res);
    return res;
}

function simularDisponibilidade(ocupacoes = [], capacidade = 2, precoDiaria = 83.335) {
    mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos: capacidade, precoDiaria }));
    return mock.method(Reserva, 'find', async filtro => ocupacoes.filter(r =>
        r.hotel === filtro.hotel && filtro.status.$in.includes(r.status) &&
        r.dataCheckin < filtro.dataCheckin.$lt && r.dataCheckout > filtro.dataCheckout.$gt &&
        (!filtro._id || r._id !== filtro._id.$ne)
    ));
}

describe('rescheduling', () => {
    it('should exclude the current full-capacity reservation in both estimate and update and record history', async () => {
        const banco = bancoReserva();
        const find = simularDisponibilidade([{ ...banco.registro }]);
        const query = { ...remarcacao(), quantidadeQuartos: '2' };
        const preview = await chamar('estimarRemarcacao', { query });
        const alterada = await chamar('remarcar', { body: remarcacao() });
        assert.equal(preview.statusCode, 200);
        assert.equal(preview.body.quartosDisponiveis, 2);
        assert.equal(preview.body.valorTotal, Number((83.335 * 2 * 2).toFixed(2)));
        assert.equal(alterada.statusCode, 200);
        assert.equal(banco.registro.valorTotal, preview.body.valorTotal);
        assert.equal(banco.registro.__v, 1);
        assert.equal(banco.registro.historicoRemarcacoes[0].anterior.valorTotal, 400);
        assert.equal(banco.registro.historicoRemarcacoes[0].novo.valorTotal, preview.body.valorTotal);
        assert.ok(banco.registro.historicoRemarcacoes[0].data instanceof Date);
        assert.ok(find.mock.calls.every(c => c.arguments[0]._id.$ne === reservaId));
        assert.deepEqual(banco.update.mock.calls[0].arguments[0].__v, { $exists: false });
    });

    it('should exclude only itself among overlapping reservations', async () => {
        const banco = bancoReserva();
        simularDisponibilidade([{ ...banco.registro }, { ...banco.registro, _id: terceiroId, quantidadeQuartos: 1 }], 3);
        assert.equal((await chamar('estimarRemarcacao', { query: { ...remarcacao(), quantidadeQuartos: '3' } })).body.quartosDisponiveis, 2);
        assert.equal((await chamar('remarcar', { body: remarcacao({ quantidadeQuartos: 3 }) })).statusCode, 409);
        assert.equal(banco.update.mock.calls.length, 0);
    });

    it('should reject invalid fields, dates, status and owners without changes', async () => {
        const banco = bancoReserva();
        simularDisponibilidade();
        for (const body of [remarcacao({ status: 'HOSPEDADA' }), remarcacao({ dataCheckout: data(2) }),
            remarcacao({ dataCheckin: '2027-02-30' }), remarcacao({ quantidadeQuartos: '2' }), {}]) {
            assert.equal((await chamar('remarcar', { body })).statusCode, 400);
        }
        assert.equal((await chamar('remarcar', { body: remarcacao(), id: 'bad' })).statusCode, 400);
        assert.equal((await chamar('remarcar', { body: remarcacao(), usuario: terceiroId })).statusCode, 404);
        banco.alterar({ status: 'HOSPEDADA' });
        assert.equal((await chamar('remarcar', { body: remarcacao() })).statusCode, 409);
        assert.equal(banco.update.mock.calls.length, 0);
    });

    it('should reject a stale concurrent update without partial history', async () => {
        const banco = bancoReserva({ __v: 0 });
        mock.method(Hotel, 'findById', async () => ({ _id: hotelId, ativo: true, quantidadeQuartos: 2, precoDiaria: 100 }));
        mock.method(Reserva, 'find', async () => { banco.alterar({ __v: 1 }); return []; });
        assert.equal((await chamar('remarcar', { body: remarcacao() })).statusCode, 409);
        assert.equal(banco.registro.historicoRemarcacoes, undefined);
        assert.equal(banco.registro.valorTotal, 400);
    });

    it('should reject inactive hotels and return generic database errors', async () => {
        bancoReserva();
        mock.method(Hotel, 'findById', async () => ({ ativo: false }));
        assert.equal((await chamar('remarcar', { body: remarcacao() })).statusCode, 404);
        mock.restoreAll();
        mock.method(Reserva, 'findOne', async () => { throw new Error('private database details'); });
        const res = await chamar('remarcar', { body: remarcacao() });
        assert.deepEqual(res.body, { message: 'Erro ao remarcar reserva' });
        assert.equal(res.statusCode, 500);
    });
});

describe('stay consumption and closing', () => {
    it('should support legacy empty summaries, checked cents, snapshot and replay after checkout', async () => {
        const banco = bancoReserva({ status: 'HOSPEDADA', valorTotal: 12.35 });
        const inicial = await chamar('fechamento');
        assert.deepEqual(inicial.body.fechamento, { diarias: 12.35, consumos: [], totalConsumos: 0, total: 12.35, versao: 0, status: 'HOSPEDADA' });
        const adicionado = await chamar('adicionarConsumo', { body: consumo({ valorUnitario: 0.1, quantidade: 3 }) });
        assert.equal(adicionado.statusCode, 201);
        assert.equal(banco.registro.consumos[0].valorTotalCentavos, 30);
        const preview = await chamar('fechamento');
        assert.equal(preview.body.fechamento.total, 12.65);
        assert.equal(preview.body.fechamento.consumos[0].idempotencia, uuid);
        assert.equal((await chamar('checkout', { body: { versao: 0 } })).statusCode, 409);
        assert.equal((await chamar('checkout', { body: { versao: preview.body.fechamento.versao } })).statusCode, 200);
        const encerrado = await chamar('fechamento');
        assert.equal(encerrado.body.fechamento.status, 'FINALIZADA');
        assert.equal(encerrado.body.fechamento.versao, 2);
        assert.deepEqual(encerrado.body.fechamento.consumos, preview.body.fechamento.consumos);
        const repetido = await chamar('adicionarConsumo', { body: consumo({ valorUnitario: 0.1, quantidade: 3 }) });
        assert.equal(repetido.statusCode, 200);
        assert.deepEqual(repetido.body.consumo, adicionado.body.consumo);
        assert.equal((await chamar('adicionarConsumo', { body: consumo({ valorUnitario: 0.2, quantidade: 3 }) })).statusCode, 409);
        assert.equal(banco.registro.consumos.length, 1);
        assert.equal((await chamar('checkout', { body: { versao: 2 } })).statusCode, 409);
        assert.equal((await chamar('fechamento', { usuario: terceiroId })).statusCode, 404);
        assert.equal((await chamar('adicionarConsumo', { usuario: terceiroId, body: consumo({ valorUnitario: 0.1, quantidade: 3 }) })).statusCode, 404);
    });

    it('should deduplicate concurrent identical requests and reject divergent ones', async () => {
        const banco = bancoReserva({ status: 'HOSPEDADA', __v: 0 });
        const resultados = await Promise.all([chamar('adicionarConsumo', { body: consumo() }), chamar('adicionarConsumo', { body: consumo() })]);
        assert.deepEqual(resultados.map(r => r.statusCode).sort(), [200, 201]);
        assert.deepEqual(resultados[0].body.consumo, resultados[1].body.consumo);
        assert.equal(banco.registro.consumos.length, 1);
        assert.equal((await chamar('adicionarConsumo', { body: consumo({ descricao: 'Outro' }) })).statusCode, 409);
    });

    it('should reject stale CAS without saving a partial item', async () => {
        const banco = bancoReserva({ status: 'HOSPEDADA', __v: 2 });
        mock.restoreAll();
        let chamadas = 0;
        mock.method(Reserva, 'findOne', async () => ({ ...banco.registro, __v: chamadas++ ? 3 : 2 }));
        const update = mock.method(Reserva, 'findOneAndUpdate', async () => null);
        const res = await chamar('adicionarConsumo', { body: consumo() });
        assert.equal(res.statusCode, 409);
        assert.equal(update.mock.calls[0].arguments[0].__v, 2);
        assert.equal(banco.registro.consumos, undefined);
    });

    it('should reject malformed inputs, forged bodies, precision and overflow', async () => {
        const banco = bancoReserva({ status: 'HOSPEDADA' });
        for (const body of [consumo({ valorUnitario: 1.005 }), consumo({ valorUnitario: 1.001 }), consumo({ valorUnitario: -1 }),
            consumo({ valorUnitario: '1' }), consumo({ valorUnitario: Infinity }), consumo({ valorUnitario: 90000000001 }),
            consumo({ descricao: '  ' }), consumo({ descricao: 'x'.repeat(201) }), consumo({ quantidade: 0 }),
            consumo({ quantidade: Number.MAX_SAFE_INTEGER }), consumo({ idempotencia: 'bad' }), consumo({ status: 'FINALIZADA' })]) {
            assert.equal((await chamar('adicionarConsumo', { body })).statusCode, 400, JSON.stringify(body));
        }
        for (const body of [undefined, {}, { versao: { $gt: 0 } }, { versao: '0' }, { versao: -1 }, { versao: 0, status: 'FINALIZADA' }]) {
            assert.equal((await chamar('checkout', { body })).statusCode, 400);
        }
        assert.equal(banco.update.mock.calls.length, 0);
        assert.equal((await chamar('adicionarConsumo', { body: consumo({ valorUnitario: 0 }) })).statusCode, 201);
    });

    it('should reject item limits and totals beyond the exact safe boundary', async () => {
        bancoReserva({ status: 'HOSPEDADA', consumos: Array.from({ length: 500 }, () => ({})) });
        assert.equal((await chamar('adicionarConsumo', { body: consumo() })).statusCode, 400);
        mock.restoreAll();
        bancoReserva({ status: 'HOSPEDADA', valorTotal: 90000000000 });
        assert.equal((await chamar('adicionarConsumo', { body: consumo({ valorUnitario: 0.01, quantidade: 1 }) })).statusCode, 400);
    });

    it('should reject invalid ids and states without leaking database errors', async () => {
        const banco = bancoReserva({ status: 'CONFIRMADA' });
        assert.equal((await chamar('fechamento', { id: 'bad' })).statusCode, 400);
        assert.equal((await chamar('adicionarConsumo', { body: consumo() })).statusCode, 409);
        assert.equal((await chamar('fechamento')).statusCode, 409);
        assert.equal(banco.update.mock.calls.length, 0);
        mock.restoreAll();
        mock.method(Reserva, 'findOne', async () => { throw new Error('private'); });
        for (const [acao, opts, message] of [
            ['fechamento', {}, 'Erro ao consultar fechamento'],
            ['adicionarConsumo', { body: consumo() }, 'Erro ao registrar consumo'],
            ['checkout', { body: { versao: 0 } }, 'Erro ao realizar Check-out']
        ]) {
            const res = await chamar(acao, opts);
            assert.equal(res.statusCode, 500);
            assert.deepEqual(res.body, { message });
        }
    });

    it('should treat absent mongoose version as legacy zero', async () => {
        const hidratada = Reserva.hydrate({ _id: reservaId, usuario: usuarioId, status: 'HOSPEDADA', valorTotal: 100 });
        assert.equal(hidratada.__v, undefined);
        const banco = bancoReserva({ status: 'HOSPEDADA' });
        assert.equal((await chamar('adicionarConsumo', { body: consumo() })).statusCode, 201);
        assert.deepEqual(banco.update.mock.calls[0].arguments[0].__v, { $exists: false });
    });
});
