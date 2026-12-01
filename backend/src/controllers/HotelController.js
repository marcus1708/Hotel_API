
const mongoose = require('mongoose');
const Hotel = require('../models/Hotel');
const Reserva = require('../models/Reserva');
const { validarPeriodo, calcularDisponibilidade } = require('../services/disponibilidade');

module.exports = {

    // CADASTRAR HOTEL
    async store(req, res) {
        try {
            const {
                nome,
                endereco,
                precoDiaria,
                quantidadeQuartos
            } = req.body;

            if (
                !nome ||
                !endereco ||
                precoDiaria === undefined ||
                quantidadeQuartos === undefined
            ) {
                return res.status(400).json({
                    message: 'Preencha todos os campos obrigatórios'
                });
            }

            if (
                typeof precoDiaria !== 'number' ||
                !Number.isFinite(precoDiaria) ||
                precoDiaria <= 0 ||
                !Number.isInteger(quantidadeQuartos) ||
                quantidadeQuartos <= 0
            ) {
                return res.status(400).json({
                    message: 'Preço ou quantidade de quartos inválidos'
                });
            }

            const hotel = await Hotel.create({
                nome,
                endereco,
                precoDiaria,
                quantidadeQuartos
            });

            return res.status(201).json({
                message: 'Hotel cadastrado com sucesso',
                hotel
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao cadastrar hotel'
            });
        }
    },

    // LISTAR HOTÉIS
    async index(req, res) {
        try {
            const hoteis = await Hotel.find();

            return res.status(200).json({
                message: 'Hotéis encontrados',
                hoteis
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao listar hotéis'
            });
        }
    },

    // CONSULTAR DISPONIBILIDADE E VALOR ESTIMADO
    async disponibilidade(req, res) {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) {
                return res.status(400).json({ message: 'ID do hotel inválido' });
            }

            const { dataCheckin, dataCheckout, quantidadeQuartos } = req.query;
            if (
                typeof quantidadeQuartos !== 'string' ||
                !/^\d+$/.test(quantidadeQuartos) ||
                !Number.isSafeInteger(Number(quantidadeQuartos)) ||
                Number(quantidadeQuartos) <= 0
            ) {
                return res.status(400).json({ message: 'Quantidade de quartos inválida' });
            }

            const { checkin, checkout, erro } = validarPeriodo(dataCheckin, dataCheckout);
            if (erro) {
                return res.status(400).json({ message: erro });
            }

            const hotel = await Hotel.findById(req.params.id);
            if (!hotel || !hotel.ativo) {
                return res.status(404).json({ message: 'Hotel não encontrado ou inativo' });
            }

            const disponibilidade = await calcularDisponibilidade(
                hotel, checkin, checkout, Number(quantidadeQuartos)
            );
            if (disponibilidade.erro) {
                return res.status(400).json({ message: disponibilidade.erro });
            }
            return res.status(200).json({
                message: 'Disponibilidade consultada com sucesso',
                ...disponibilidade
            });
        } catch (error) {
            return res.status(500).json({ message: 'Erro ao consultar disponibilidade' });
        }
    },

    // CONSULTAR HOTEL
    async show(req, res) {
        try {
            const hotel = await Hotel.findById(req.params.id);

            if (!hotel) {
                return res.status(404).json({
                    message: 'Hotel não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Hotel encontrado',
                hotel
            });

        } catch (error) {
            return res.status(400).json({
                message: 'ID inválido'
            });
        }
    },

    // ATUALIZAR HOTEL - PUT
    async update(req, res) {
        try {
            const {
                nome,
                endereco,
                precoDiaria,
                quantidadeQuartos,
                ativo
            } = req.body;

            if (
                !nome ||
                !endereco ||
                precoDiaria === undefined ||
                quantidadeQuartos === undefined
            ) {
                return res.status(400).json({
                    message: 'Preencha todos os campos obrigatórios'
                });
            }

            if (
                typeof precoDiaria !== 'number' ||
                !Number.isFinite(precoDiaria) ||
                precoDiaria <= 0 ||
                !Number.isInteger(quantidadeQuartos) ||
                quantidadeQuartos <= 0 ||
                (ativo !== undefined && typeof ativo !== 'boolean')
            ) {
                return res.status(400).json({
                    message: 'Dados do hotel inválidos'
                });
            }

            const hotel = await Hotel.findByIdAndUpdate(
                req.params.id,
                {
                    nome,
                    endereco,
                    precoDiaria,
                    quantidadeQuartos,
                    ...(ativo !== undefined && { ativo })
                },
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!hotel) {
                return res.status(404).json({
                    message: 'Hotel não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Hotel atualizado com sucesso',
                hotel
            });

        } catch (error) {
            return res.status(400).json({
                message: 'Erro ao atualizar hotel'
            });
        }
    },

    // ATUALIZAÇÃO PARCIAL - PATCH
    async patch(req, res) {
        try {
            const camposPermitidos = [
                'nome',
                'endereco',
                'precoDiaria',
                'quantidadeQuartos',
                'ativo'
            ];

            const dadosAtualizados = {};

            for (const campo of camposPermitidos) {
                if (req.body[campo] !== undefined) {
                    dadosAtualizados[campo] = req.body[campo];
                }
            }

            if (Object.keys(dadosAtualizados).length === 0) {
                return res.status(400).json({
                    message: 'Nenhum campo válido informado'
                });
            }

            if (
                ('precoDiaria' in dadosAtualizados &&
                    (typeof dadosAtualizados.precoDiaria !== 'number' ||
                    !Number.isFinite(dadosAtualizados.precoDiaria) ||
                    dadosAtualizados.precoDiaria <= 0)) ||

                ('quantidadeQuartos' in dadosAtualizados &&
                    (!Number.isInteger(dadosAtualizados.quantidadeQuartos) ||
                    dadosAtualizados.quantidadeQuartos <= 0)) ||

                ('ativo' in dadosAtualizados &&
                    typeof dadosAtualizados.ativo !== 'boolean')
            ) {
                return res.status(400).json({
                    message: 'Dados do hotel inválidos'
                });
            }

            const hotel = await Hotel.findByIdAndUpdate(
                req.params.id,
                { $set: dadosAtualizados },
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!hotel) {
                return res.status(404).json({
                    message: 'Hotel não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Hotel atualizado com sucesso',
                hotel
            });

        } catch (error) {
            return res.status(400).json({
                message: 'Erro ao atualizar hotel'
            });
        }
    },

    // EXCLUIR HOTEL
    async delete(req, res) {
        try {
            const hotel = await Hotel.findById(req.params.id);

            if (!hotel) {
                return res.status(404).json({
                    message: 'Hotel não encontrado'
                });
            }

            const reservaAtiva = await Reserva.findOne({
                hotel: hotel._id,
                status: { $in: ['CONFIRMADA', 'HOSPEDADA'] }
            });

            if (reservaAtiva) {
                return res.status(409).json({
                    message: 'Não é possível excluir um hotel com reservas confirmadas ou hospedadas'
                });
            }

            await Hotel.findByIdAndDelete(req.params.id);

            return res.status(200).json({
                message: 'Hotel excluído com sucesso'
            });

        } catch (error) {
            return res.status(400).json({
                message: 'Erro ao excluir hotel'
            });
        }
    }
};
