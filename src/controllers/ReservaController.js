
const mongoose = require('mongoose');
const Reserva = require('../models/Reserva');
const Hotel = require('../models/Hotel');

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
                !Number.isInteger(quantidadeQuartos) ||
                quantidadeQuartos <= 0
            ) {
                return res.status(400).json({
                    message: 'Quantidade de quartos inválida'
                });
            }

            // Validar formato das datas
            const formatoData = /^\d{4}-\d{2}-\d{2}$/;

            if (
                typeof dataCheckin !== 'string' ||
                typeof dataCheckout !== 'string' ||
                !formatoData.test(dataCheckin) ||
                !formatoData.test(dataCheckout)
            ) {
                return res.status(400).json({
                    message: 'Informe as datas no formato YYYY-MM-DD'
                });
            }

            // Converter e validar datas
            const converterData = (data) => {
                const [ano, mes, dia] = data.split('-').map(Number);

                const resultado = new Date(
                    Date.UTC(ano, mes - 1, dia)
                );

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
                return res.status(400).json({
                    message: 'Data inválida'
                });
            }

            // Validar período
            if (checkout <= checkin) {
                return res.status(400).json({
                    message: 'O checkout deve ser posterior ao check-in'
                });
            }

            // Validar data atual usando UTC
            const hoje = new Date();

            const inicioHoje = Date.UTC(
                hoje.getUTCFullYear(),
                hoje.getUTCMonth(),
                hoje.getUTCDate()
            );

            if (checkin.getTime() < inicioHoje) {
                return res.status(400).json({
                    message: 'Não é possível reservar para uma data passada'
                });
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

            // Buscar reservas confirmadas que se sobrepõem ao período
            const reservasExistentes = await Reserva.find({
                hotel: hotelEncontrado._id,
                status: 'CONFIRMADA',
                dataCheckin: { $lt: checkout },
                dataCheckout: { $gt: checkin }
            });

            // Verificar disponibilidade em cada diária
            for (
                let dia = checkin.getTime();
                dia < checkout.getTime();
                dia += 24 * 60 * 60 * 1000
            ) {

                const ocupacao = reservasExistentes
                    .filter(reserva =>
                        reserva.dataCheckin.getTime() <= dia &&
                        reserva.dataCheckout.getTime() > dia
                    )
                    .reduce(
                        (total, reserva) =>
                            total + reserva.quantidadeQuartos,
                        0
                    );

                const quartosDisponiveis =
                    hotelEncontrado.quantidadeQuartos - ocupacao;

                if (quantidadeQuartos > quartosDisponiveis) {
                    return res.status(409).json({
                        message: 'Não há quartos disponíveis para todo o período solicitado'
                    });
                }
            }

            // Calcular quantidade de diárias
            const quantidadeDiarias =
                (checkout.getTime() - checkin.getTime()) /
                (24 * 60 * 60 * 1000);

            // Calcular valor total
            const precoDiaria = hotelEncontrado.precoDiaria;

            const valorTotal = Number(
                (
                    precoDiaria *
                    quantidadeDiarias *
                    quantidadeQuartos
                ).toFixed(2)
            );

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

            // Verificar se já foi cancelada
            if (reserva.status === 'CANCELADA') {
                return res.status(409).json({
                    message: 'Esta reserva já foi cancelada'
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

            // Atualizar status da reserva
            reserva.status = 'CANCELADA';

            await reserva.save();

            return res.status(200).json({
                message: 'Reserva cancelada com sucesso',
                reserva
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao cancelar reserva'
            });
        }
    }
};
