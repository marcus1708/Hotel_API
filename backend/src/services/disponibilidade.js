const Reserva = require('../models/Reserva');

const MILISSEGUNDOS_DIA = 24 * 60 * 60 * 1000;
const MAX_CENTAVOS = 9000000000000;

// A representação decimal do Number é convertida para uma fração inteira antes da multiplicação.
function calcularCentavos(valor, multiplicador = 1, arredondar = false) {
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 ||
        !Number.isSafeInteger(multiplicador) || multiplicador < 0) return null;
    const [mantissa, expoente = '0'] = String(valor).toLowerCase().split('e');
    const [inteiro, fracao = ''] = mantissa.split('.');
    let numerador = BigInt(inteiro + fracao) * BigInt(multiplicador) * 100n;
    const escala = fracao.length - Number(expoente);
    let denominador = 1n;
    if (escala > 0) denominador = 10n ** BigInt(escala);
    else numerador *= 10n ** BigInt(-escala);
    if (!arredondar && numerador % denominador !== 0n) return null;
    const centavos = arredondar ? (numerador * 2n + denominador) / (denominador * 2n) : numerador / denominador;
    return centavos <= BigInt(MAX_CENTAVOS) ? Number(centavos) : null;
}

function validarPeriodo(dataCheckin, dataCheckout) {
    const formatoData = /^\d{4}-\d{2}-\d{2}$/;

    if (
        typeof dataCheckin !== 'string' ||
        typeof dataCheckout !== 'string' ||
        !formatoData.test(dataCheckin) ||
        !formatoData.test(dataCheckout)
    ) {
        return { erro: 'Informe as datas no formato YYYY-MM-DD' };
    }

    const converterData = (data) => {
        const [ano, mes, dia] = data.split('-').map(Number);
        const resultado = new Date(0);
        resultado.setUTCFullYear(ano, mes - 1, dia);
        resultado.setUTCHours(0, 0, 0, 0);

        if (
            resultado.getUTCFullYear() !== ano ||
            resultado.getUTCMonth() !== mes - 1 ||
            resultado.getUTCDate() !== dia
        ) {
            return null;
        }

        return resultado;
    };

    const checkin = converterData(dataCheckin);
    const checkout = converterData(dataCheckout);

    if (!checkin || !checkout) {
        return { erro: 'Data inválida' };
    }

    if (checkout <= checkin) {
        return { erro: 'O checkout deve ser posterior ao check-in' };
    }

    const hoje = new Date();
    const inicioHoje = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

    if (checkin.getTime() < inicioHoje) {
        return { erro: 'Não é possível reservar para uma data passada' };
    }

    return { checkin, checkout };
}

async function calcularDisponibilidade(hotel, checkin, checkout, quantidadeQuartos, excluirReserva) {
    const reservas = await Reserva.find({
        hotel: hotel._id,
        status: { $in: ['CONFIRMADA', 'HOSPEDADA'] },
        dataCheckin: { $lt: checkout },
        dataCheckout: { $gt: checkin },
        ...(excluirReserva && { _id: { $ne: excluirReserva } })
    });

    const eventos = new Map();
    for (const reserva of reservas) {
        const inicio = Math.max(checkin.getTime(), reserva.dataCheckin.getTime());
        const fim = Math.min(checkout.getTime(), reserva.dataCheckout.getTime());
        eventos.set(inicio, (eventos.get(inicio) || 0) + reserva.quantidadeQuartos);
        eventos.set(fim, (eventos.get(fim) || 0) - reserva.quantidadeQuartos);
    }

    let ocupacao = 0;
    let ocupacaoMaxima = 0;
    for (const instante of [...eventos.keys()].sort((a, b) => a - b)) {
        ocupacao += eventos.get(instante);
        ocupacaoMaxima = Math.max(ocupacaoMaxima, ocupacao);
    }

    const quartosDisponiveis = Math.max(0, hotel.quantidadeQuartos - ocupacaoMaxima);
    const quantidadeDiarias = (checkout.getTime() - checkin.getTime()) / MILISSEGUNDOS_DIA;
    const precoDiaria = hotel.precoDiaria;
    const valorTotal = Number((precoDiaria * quantidadeDiarias * quantidadeQuartos).toFixed(2));
    if (!Number.isFinite(valorTotal) || valorTotal <= 0) {
        return { erro: 'Não é possível calcular o valor para os dados informados' };
    }

    return {
        disponivel: quantidadeQuartos <= quartosDisponiveis,
        quartosDisponiveis,
        quantidadeQuartos,
        quantidadeDiarias,
        precoDiaria,
        valorTotal
    };
}

module.exports = { validarPeriodo, calcularDisponibilidade, calcularCentavos, MAX_CENTAVOS };
