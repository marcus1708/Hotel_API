
const mongoose = require('mongoose');

const ReservaSchema = new mongoose.Schema({
    usuario: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Usuario',
        required: true
    },

    hotel: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hotel',
        required: true
    },

    dataCheckin: {
        type: Date,
        required: true
    },

    dataCheckout: {
        type: Date,
        required: true
    },

    quantidadeQuartos: {
        type: Number,
        required: true,
        min: 1,
        validate: {
            validator: Number.isInteger,
            message: 'A quantidade de quartos deve ser um número inteiro'
        }
    },

    precoDiaria: {
        type: Number,
        required: true,
        min: 0.01
    },

    quantidadeDiarias: {
        type: Number,
        required: true,
        min: 1
    },

    valorTotal: {
        type: Number,
        required: true,
        min: 0.01
    },

    status: {
        type: String,
        enum: ['CONFIRMADA', 'CANCELADA'],
        default: 'CONFIRMADA'
    }

}, { timestamps: true });

module.exports = mongoose.model('Reserva', ReservaSchema);
