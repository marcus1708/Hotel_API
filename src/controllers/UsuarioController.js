
const Usuario = require('../models/Usuario');
const bcrypt = require('bcryptjs');

module.exports = {

    // CADASTRAR USUÁRIO
    async store(req, res) {
        try {
            const { nome, email, senha, telefone } = req.body;

            if (!nome || !email || !senha) {
                return res.status(400).json({
                    message: 'Nome, email e senha são obrigatórios'
                });
            }

            const emailNormalizado = email.trim().toLowerCase();

            const existe = await Usuario.findOne({
                email: emailNormalizado
            });

            if (existe) {
                return res.status(409).json({
                    message: 'Email já cadastrado'
                });
            }

            const senhaHash = await bcrypt.hash(senha, 10);

            const usuario = await Usuario.create({
                nome,
                email: emailNormalizado,
                senha: senhaHash,
                telefone
            });

            return res.status(201).json({
                _id: usuario._id,
                message: 'Usuário cadastrado com sucesso'
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao cadastrar usuário'
            });
        }
    },

    // LISTAR USUÁRIOS
    async index(req, res) {
        try {
            const usuarios = await Usuario.find();

            return res.status(200).json({
                message: 'Usuários encontrados',
                usuarios
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Erro ao listar usuários'
            });
        }
    },

    // CONSULTAR USUÁRIO
    async show(req, res) {
        try {
            const usuario = await Usuario.findById(req.params.id);

            if (!usuario) {
                return res.status(404).json({
                    message: 'Usuário não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Usuário encontrado',
                usuario
            });

        } catch (error) {
            return res.status(400).json({
                message: 'ID inválido'
            });
        }
    },

    // ATUALIZAR USUÁRIO - PUT
    async update(req, res) {
        try {
            const { nome, email, telefone } = req.body;

            if (!nome || !email) {
                return res.status(400).json({
                    message: 'Nome e email são obrigatórios'
                });
            }

            const emailNormalizado = email.trim().toLowerCase();

            const existe = await Usuario.findOne({
                email: emailNormalizado,
                _id: { $ne: req.params.id }
            });

            if (existe) {
                return res.status(409).json({
                    message: 'Email já cadastrado'
                });
            }

            const usuario = await Usuario.findByIdAndUpdate(
                req.params.id,
                {
                    nome,
                    email: emailNormalizado,
                    telefone
                },
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!usuario) {
                return res.status(404).json({
                    message: 'Usuário não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Usuário atualizado com sucesso',
                usuario
            });

        } catch (error) {
            return res.status(400).json({
                message: 'Erro ao atualizar usuário'
            });
        }
    },

    // ATUALIZAÇÃO PARCIAL - PATCH
    async patch(req, res) {
        try {
            const camposPermitidos = ['nome', 'email', 'telefone'];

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

            if (dadosAtualizados.email) {
                dadosAtualizados.email =
                    dadosAtualizados.email.trim().toLowerCase();

                const existe = await Usuario.findOne({
                    email: dadosAtualizados.email,
                    _id: { $ne: req.params.id }
                });

                if (existe) {
                    return res.status(409).json({
                        message: 'Email já cadastrado'
                    });
                }
            }

            const usuario = await Usuario.findByIdAndUpdate(
                req.params.id,
                { $set: dadosAtualizados },
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!usuario) {
                return res.status(404).json({
                    message: 'Usuário não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Usuário atualizado com sucesso',
                usuario
            });

        } catch (error) {
            return res.status(400).json({
                message: 'Erro ao atualizar usuário'
            });
        }
    },

    // EXCLUIR USUÁRIO
    async delete(req, res) {
        try {
            const usuario = await Usuario.findByIdAndDelete(
                req.params.id
            );

            if (!usuario) {
                return res.status(404).json({
                    message: 'Usuário não encontrado'
                });
            }

            return res.status(200).json({
                message: 'Usuário excluído com sucesso'
            });

        } catch (error) {
            return res.status(400).json({
                message: 'ID inválido'
            });
        }
    }
};
