
const mongoose = require('mongoose');
const Reserva = require('../models/Reserva');
const Hotel = require('../models/Hotel');
const { validarPeriodo, calcularDisponibilidade, calcularCentavos, MAX_CENTAVOS } = require('../services/disponibilidade');

const MAX_ITENS = 500;
const opcoesUpdate = { new: true, runValidators: true };
const filtroDono = req => ({ _id: req.params.id, usuario: req.usuario._id });
const versao = reserva => reserva.__v === undefined ? 0 : reserva.__v;
const filtroVersao = reserva => reserva.__v === undefined ? { $exists: false } : reserva.__v;
const camposExatos = (obj, campos) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === campos.length && campos.every(campo => Object.hasOwn(obj, campo));

function itemPublico(item) {
    return {
        descricao: item.descricao, quantidade: item.quantidade,
        valorUnitario: item.valorUnitarioCentavos / 100,
        valorTotal: item.valorTotalCentavos / 100,
        idempotencia: item.idempotencia, data: item.data
    };
}

function validarItensSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.consumos) || snapshot.consumos.length > MAX_ITENS ||
        !Number.isSafeInteger(snapshot.diariasCentavos) || snapshot.diariasCentavos < 0 || snapshot.diariasCentavos > MAX_CENTAVOS ||
        !Number.isSafeInteger(snapshot.versao) || snapshot.versao < 0 ||
        !Number.isSafeInteger(snapshot.totalConsumosCentavos) || snapshot.totalConsumosCentavos < 0 ||
        !Number.isSafeInteger(snapshot.totalCentavos) || snapshot.totalCentavos < 0) return false;
    let total = 0;
    for (const item of snapshot.consumos) {
        if (typeof item.descricao !== 'string' || !item.descricao.trim() || item.descricao.length > 200 ||
            !Number.isSafeInteger(item.quantidade) || item.quantidade <= 0 ||
            !Number.isSafeInteger(item.valorUnitarioCentavos) || item.valorUnitarioCentavos < 0 ||
            !Number.isSafeInteger(item.valorTotalCentavos) || item.valorTotalCentavos < 0 ||
            item.valorUnitarioCentavos * item.quantidade !== item.valorTotalCentavos) return false;
        total += item.valorTotalCentavos;
        if (!Number.isSafeInteger(total) || total > MAX_CENTAVOS) return false;
    }
    return total === snapshot.totalConsumosCentavos &&
        snapshot.diariasCentavos + total === snapshot.totalCentavos && snapshot.totalCentavos <= MAX_CENTAVOS;
}

function calcularFechamento(reserva) {
    if (reserva.status === 'FINALIZADA' && reserva.fechamento) {
        return validarItensSnapshot(reserva.fechamento) && reserva.fechamento.versao === versao(reserva)
            ? reserva.fechamento : null;
    }
    const diarias = typeof reserva.valorTotal === 'number' && Number.isFinite(reserva.valorTotal) && reserva.valorTotal > 0
        ? calcularCentavos(Number(reserva.valorTotal.toFixed(2))) : null;
    if (diarias === null || diarias <= 0) return null;
    let totalConsumos = 0;
    const consumos = reserva.status === 'FINALIZADA' ? [] : (reserva.consumos || []);
    if (consumos.length > MAX_ITENS) return null;
    for (const item of consumos) {
        if (typeof item.descricao !== 'string' || !item.descricao.trim() || item.descricao.length > 200 ||
            !Number.isSafeInteger(item.valorTotalCentavos) || item.valorTotalCentavos < 0 ||
            !Number.isSafeInteger(item.valorUnitarioCentavos) || item.valorUnitarioCentavos < 0 ||
            !Number.isSafeInteger(item.quantidade) || item.quantidade <= 0 ||
            item.valorUnitarioCentavos * item.quantidade !== item.valorTotalCentavos) return null;
        totalConsumos += item.valorTotalCentavos;
        if (!Number.isSafeInteger(totalConsumos) || totalConsumos > MAX_CENTAVOS) return null;
    }
    const total = diarias + totalConsumos;
    if (!Number.isSafeInteger(total) || total > MAX_CENTAVOS) return null;
    return { diariasCentavos: diarias, consumos, totalConsumosCentavos: totalConsumos, totalCentavos: total, versao: versao(reserva) };
}

function fechamentoPublico(snapshot, status) {
    return {
        diarias: snapshot.diariasCentavos / 100,
        consumos: snapshot.consumos.map(itemPublico),
        totalConsumos: snapshot.totalConsumosCentavos / 100,
        total: snapshot.totalCentavos / 100,
        versao: snapshot.versao,
        status
    };
}

function validarVersao(reserva) {
    return Number.isSafeInteger(versao(reserva)) && versao(reserva) >= 0 && versao(reserva) < Number.MAX_SAFE_INTEGER;
}

async function prepararRemarcacao(req, res, estimativa) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(400).json({ message: 'ID da reserva inválido' }); return null;
    }
    const entrada = estimativa ? req.query : req.body;
    if (!camposExatos(entrada, ['dataCheckin', 'dataCheckout', 'quantidadeQuartos'])) {
        res.status(400).json({ message: 'Informe apenas datas e quantidade de quartos' }); return null;
    }
    const quantidade = entrada.quantidadeQuartos;
    if (estimativa ? typeof quantidade !== 'string' || !/^\d+$/.test(quantidade) || !Number.isSafeInteger(Number(quantidade)) || Number(quantidade) <= 0
        : !Number.isSafeInteger(quantidade) || quantidade <= 0) {
        res.status(400).json({ message: 'Quantidade de quartos inválida' }); return null;
    }
    const { checkin, checkout, erro } = validarPeriodo(entrada.dataCheckin, entrada.dataCheckout);
    if (erro) { res.status(400).json({ message: erro }); return null; }
    const reserva = await Reserva.findOne(filtroDono(req));
    if (!reserva) { res.status(404).json({ message: 'Reserva não encontrada' }); return null; }
    if (reserva.status !== 'CONFIRMADA') { res.status(409).json({ message: 'Apenas reservas confirmadas podem ser remarcadas' }); return null; }
    if (!validarVersao(reserva)) { res.status(409).json({ message: 'Versão da reserva inválida' }); return null; }
    const hotel = await Hotel.findById(reserva.hotel);
    if (!hotel || !hotel.ativo) { res.status(404).json({ message: 'Hotel não encontrado ou inativo' }); return null; }
    const disponibilidade = await calcularDisponibilidade(hotel, checkin, checkout, Number(quantidade), reserva._id);
    if (disponibilidade.erro || calcularCentavos(disponibilidade.valorTotal) === null) {
        res.status(400).json({ message: disponibilidade.erro || 'Não é possível calcular o valor para os dados informados' }); return null;
    }
    return { reserva, checkin, checkout, disponibilidade };
}

async function transicionar(req, res, statusAnterior, statusNovo, campoData, acao) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'ID da reserva inválido' });
        }

        const filtro = { _id: req.params.id, usuario: req.usuario._id };
        const reserva = await Reserva.findOneAndUpdate(
            { ...filtro, status: statusAnterior },
            { $set: { status: statusNovo, [campoData]: new Date() } },
            { new: true, runValidators: true }
        );

        if (!reserva) {
            const existente = await Reserva.findOne(filtro);
            if (!existente) {
                return res.status(404).json({ message: 'Reserva não encontrada' });
            }
            return res.status(409).json({ message: `Não é possível realizar ${acao} no estado atual da reserva` });
        }

        return res.status(200).json({ message: `${acao} realizado com sucesso`, reserva });
    } catch (error) {
        return res.status(500).json({ message: `Erro ao realizar ${acao}` });
    }
}

module.exports = {

    // CRIAR RESERVA
    async store(req, res) {
        try {
            const {
                hotel,
                dataCheckin,
                dataCheckout,
                quantidadeQuartos
            } = req.body;

            // Validar campos obrigatórios
            if (
                !hotel ||
                !dataCheckin ||
                !dataCheckout ||
                quantidadeQuartos === undefined
            ) {
                return res.status(400).json({
                    message: 'Preencha todos os campos obrigatórios'
                });
            }

            // Validar ID do hotel
            if (!mongoose.isValidObjectId(hotel)) {
                return res.status(400).json({
                    message: 'ID do hotel inválido'
                });
            }

            // Validar quantidade de quartos
            if (
                !Number.isSafeInteger(quantidadeQuartos) ||
                quantidadeQuartos <= 0
            ) {
                return res.status(400).json({
                    message: 'Quantidade de quartos inválida'
                });
            }

            const { checkin, checkout, erro } = validarPeriodo(dataCheckin, dataCheckout);

            if (erro) {
                return res.status(400).json({ message: erro });
            }

            // Buscar hotel
            const hotelEncontrado = await Hotel.findById(hotel);

            if (!hotelEncontrado || !hotelEncontrado.ativo) {
                return res.status(404).json({
                    message: 'Hotel não encontrado ou inativo'
                });
            }

            // Validar quantidade máxima de quartos
            if (
                quantidadeQuartos >
                hotelEncontrado.quantidadeQuartos
            ) {
                return res.status(409).json({
                    message: 'A quantidade solicitada excede o total de quartos do hotel'
                });
            }

            const disponibilidade = await calcularDisponibilidade(
                hotelEncontrado, checkin, checkout, quantidadeQuartos
            );

            if (disponibilidade.erro) {
                return res.status(400).json({ message: disponibilidade.erro });
            }

            if (!disponibilidade.disponivel) {
                return res.status(409).json({
                    message: 'Não há quartos disponíveis para todo o período solicitado'
                });
            }

            const { precoDiaria, quantidadeDiarias, valorTotal } = disponibilidade;

            // Criar reserva
            const reserva = await Reserva.create({
                usuario: req.usuario._id,
                hotel: hotelEncontrado._id,
                dataCheckin: checkin,
                dataCheckout: checkout,
                quantidadeQuartos,
                precoDiaria,
                quantidadeDiarias,
                valorTotal
            });

            return res.status(201).json({
                message: 'Reserva realizada com sucesso',
                reserva
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao realizar reserva'
            });
        }
    },

    // LISTAR RESERVAS DO USUÁRIO AUTENTICADO
    async index(req, res) {
        try {
            const reservas = await Reserva.find({
                usuario: req.usuario._id
            }).populate(
                'hotel',
                'nome endereco precoDiaria'
            );

            return res.status(200).json({
                message: 'Reservas encontradas',
                reservas
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao listar reservas'
            });
        }
    },

    // CONSULTAR UMA RESERVA
    async show(req, res) {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) {
                return res.status(400).json({
                    message: 'ID da reserva inválido'
                });
            }

            const reserva = await Reserva.findOne({
                _id: req.params.id,
                usuario: req.usuario._id
            }).populate(
                'hotel',
                'nome endereco precoDiaria'
            );

            if (!reserva) {
                return res.status(404).json({
                    message: 'Reserva não encontrada'
                });
            }

            return res.status(200).json({
                message: 'Reserva encontrada',
                reserva
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao consultar reserva'
            });
        }
    },

    async estimarRemarcacao(req, res) {
        try {
            const dados = await prepararRemarcacao(req, res, true);
            if (!dados) return;
            return res.status(200).json({ message: 'Estimativa de remarcação', ...dados.disponibilidade });
        } catch (error) {
            return res.status(500).json({ message: 'Erro ao estimar remarcação' });
        }
    },

    async remarcar(req, res) {
        try {
            const dados = await prepararRemarcacao(req, res, false);
            if (!dados) return;
            const { reserva, checkin, checkout, disponibilidade } = dados;
            if (!disponibilidade.disponivel) return res.status(409).json({ message: 'Não há quartos disponíveis para todo o período solicitado' });
            if ((reserva.historicoRemarcacoes || []).length >= MAX_ITENS) return res.status(400).json({ message: 'Limite de remarcações atingido' });
            const anterior = {
                dataCheckin: reserva.dataCheckin, dataCheckout: reserva.dataCheckout,
                quantidadeQuartos: reserva.quantidadeQuartos, precoDiaria: reserva.precoDiaria,
                quantidadeDiarias: reserva.quantidadeDiarias, valorTotal: reserva.valorTotal
            };
            const novo = {
                dataCheckin: checkin, dataCheckout: checkout,
                quantidadeQuartos: disponibilidade.quantidadeQuartos, precoDiaria: disponibilidade.precoDiaria,
                quantidadeDiarias: disponibilidade.quantidadeDiarias, valorTotal: disponibilidade.valorTotal
            };
            const atualizada = await Reserva.findOneAndUpdate(
                { ...filtroDono(req), status: 'CONFIRMADA', __v: filtroVersao(reserva) },
                { $set: novo, $push: { historicoRemarcacoes: { anterior, novo, data: new Date() } }, $inc: { __v: 1 } }, opcoesUpdate
            );
            if (!atualizada) return res.status(409).json({ message: 'Reserva alterada; consulte novamente' });
            return res.status(200).json({ message: 'Reserva remarcada com sucesso', reserva: atualizada });
        } catch (error) {
            return res.status(500).json({ message: 'Erro ao remarcar reserva' });
        }
    },

    async adicionarConsumo(req, res) {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID da reserva inválido' });
            const body = req.body;
            if (!camposExatos(body, ['descricao', 'quantidade', 'valorUnitario', 'idempotencia']) ||
                typeof body.descricao !== 'string' || !body.descricao.trim() || body.descricao.trim().length > 200 ||
                !Number.isSafeInteger(body.quantidade) || body.quantidade <= 0 ||
                typeof body.idempotencia !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotencia)) {
                return res.status(400).json({ message: 'Dados do consumo inválidos' });
            }
            const unitario = calcularCentavos(body.valorUnitario);
            const total = unitario === null ? null : unitario * body.quantidade;
            if (unitario === null || !Number.isSafeInteger(total) || total > MAX_CENTAVOS) {
                return res.status(400).json({ message: 'Valor do consumo inválido' });
            }
            const item = { descricao: body.descricao.trim(), quantidade: body.quantidade,
                valorUnitarioCentavos: unitario, valorTotalCentavos: total,
                idempotencia: body.idempotencia.toLowerCase(), data: new Date() };
            const verificarExistente = reserva => (reserva.consumos || []).find(c => c.idempotencia && c.idempotencia.toLowerCase() === item.idempotencia);
            const responderExistente = existente => {
                if (existente.descricao !== item.descricao || existente.quantidade !== item.quantidade || existente.valorUnitarioCentavos !== item.valorUnitarioCentavos) {
                    return res.status(409).json({ message: 'Chave de idempotência já usada com outro consumo' });
                }
                return res.status(200).json({ message: 'Consumo já registrado', consumo: itemPublico(existente) });
            };
            const reserva = await Reserva.findOne(filtroDono(req));
            if (!reserva) return res.status(404).json({ message: 'Reserva não encontrada' });
            const existente = verificarExistente(reserva);
            if (existente) return responderExistente(existente);
            if (reserva.status !== 'HOSPEDADA') return res.status(409).json({ message: 'Apenas reservas hospedadas aceitam consumo' });
            if (!validarVersao(reserva)) return res.status(409).json({ message: 'Versão da reserva inválida' });
            if ((reserva.consumos || []).length >= MAX_ITENS) return res.status(400).json({ message: 'Limite de consumos atingido' });
            const snapshot = calcularFechamento(reserva);
            if (!snapshot || snapshot.totalCentavos + total > MAX_CENTAVOS) return res.status(400).json({ message: 'Valor total excede o limite permitido' });
            const atualizada = await Reserva.findOneAndUpdate(
                { ...filtroDono(req), status: 'HOSPEDADA', __v: filtroVersao(reserva), 'consumos.idempotencia': { $ne: item.idempotencia } },
                { $push: { consumos: item }, $inc: { __v: 1 } }, opcoesUpdate
            );
            if (!atualizada) {
                const atual = await Reserva.findOne(filtroDono(req));
                if (!atual) return res.status(404).json({ message: 'Reserva não encontrada' });
                const repetido = verificarExistente(atual);
                if (repetido) return responderExistente(repetido);
                return res.status(409).json({ message: 'Reserva alterada; consulte novamente' });
            }
            return res.status(201).json({ message: 'Consumo registrado', consumo: itemPublico(item) });
        } catch (error) {
            return res.status(500).json({ message: 'Erro ao registrar consumo' });
        }
    },

    async fechamento(req, res) {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID da reserva inválido' });
            const reserva = await Reserva.findOne(filtroDono(req));
            if (!reserva) return res.status(404).json({ message: 'Reserva não encontrada' });
            if (!['HOSPEDADA', 'FINALIZADA'].includes(reserva.status)) return res.status(409).json({ message: 'Fechamento indisponível neste estado' });
            const snapshot = calcularFechamento(reserva);
            if (!snapshot) return res.status(400).json({ message: 'Não é possível calcular o fechamento' });
            return res.status(200).json({ message: 'Fechamento consultado', fechamento: fechamentoPublico(snapshot, reserva.status) });
        } catch (error) {
            return res.status(500).json({ message: 'Erro ao consultar fechamento' });
        }
    },

    async checkin(req, res) {
        return transicionar(req, res, 'CONFIRMADA', 'HOSPEDADA', 'dataCheckinEfetivo', 'Check-in');
    },

    async checkout(req, res) {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID da reserva inválido' });
            if (!camposExatos(req.body, ['versao']) || !Number.isSafeInteger(req.body.versao) || req.body.versao < 0 || req.body.versao >= Number.MAX_SAFE_INTEGER) {
                return res.status(400).json({ message: 'Informe apenas uma versão válida' });
            }
            const reserva = await Reserva.findOne(filtroDono(req));
            if (!reserva) return res.status(404).json({ message: 'Reserva não encontrada' });
            if (reserva.status !== 'HOSPEDADA' || !validarVersao(reserva) || versao(reserva) !== req.body.versao) {
                return res.status(409).json({ message: 'Reserva alterada; consulte o fechamento novamente' });
            }
            const snapshot = calcularFechamento(reserva);
            if (!snapshot) return res.status(400).json({ message: 'Não é possível calcular o fechamento' });
            snapshot.versao = versao(reserva) + 1;
            const atualizada = await Reserva.findOneAndUpdate(
                { ...filtroDono(req), status: 'HOSPEDADA', __v: filtroVersao(reserva) },
                { $set: { status: 'FINALIZADA', dataCheckoutEfetivo: new Date(), fechamento: snapshot }, $inc: { __v: 1 } }, opcoesUpdate
            );
            if (!atualizada) return res.status(409).json({ message: 'Reserva alterada; consulte o fechamento novamente' });
            return res.status(200).json({ message: 'Check-out realizado com sucesso', reserva: atualizada });
        } catch (error) {
            return res.status(500).json({ message: 'Erro ao realizar Check-out' });
        }
    },

    // CANCELAR RESERVA
    async cancel(req, res) {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) {
                return res.status(400).json({
                    message: 'ID da reserva inválido'
                });
            }

            const reserva = await Reserva.findOne({
                _id: req.params.id,
                usuario: req.usuario._id
            });

            if (!reserva) {
                return res.status(404).json({
                    message: 'Reserva não encontrada'
                });
            }

            if (reserva.status === 'CANCELADA') {
                return res.status(409).json({
                    message: 'Esta reserva já foi cancelada'
                });
            }

            if (reserva.status !== 'CONFIRMADA') {
                return res.status(409).json({
                    message: 'Apenas reservas confirmadas podem ser canceladas'
                });
            }

            // Verificar se a hospedagem já começou
            const hoje = new Date();

            const inicioHoje = Date.UTC(
                hoje.getUTCFullYear(),
                hoje.getUTCMonth(),
                hoje.getUTCDate()
            );

            if (reserva.dataCheckin.getTime() <= inicioHoje) {
                return res.status(409).json({
                    message: 'Não é possível cancelar uma reserva após o início da hospedagem'
                });
            }

            const cancelada = await Reserva.findOneAndUpdate(
                {
                    _id: req.params.id,
                    usuario: req.usuario._id,
                    status: 'CONFIRMADA',
                    __v: filtroVersao(reserva),
                    dataCheckin: { $gt: new Date(inicioHoje) }
                },
                { $set: { status: 'CANCELADA' } },
                { new: true, runValidators: true }
            );

            if (!cancelada) {
                return res.status(409).json({
                    message: 'A reserva foi alterada e não pode mais ser cancelada'
                });
            }

            return res.status(200).json({
                message: 'Reserva cancelada com sucesso',
                reserva: cancelada
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao cancelar reserva'
            });
        }
    }
};
