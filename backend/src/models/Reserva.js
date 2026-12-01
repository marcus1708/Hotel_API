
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
        enum: ['CONFIRMADA', 'HOSPEDADA', 'FINALIZADA', 'CANCELADA'],
        default: 'CONFIRMADA'
    },

    dataCheckinEfetivo: {
        type: Date
    },

    dataCheckoutEfetivo: {
        type: Date
    },

    historicoRemarcacoes: [{
        _id: false,
        anterior: {
            dataCheckin: Date, dataCheckout: Date, quantidadeQuartos: Number,
            precoDiaria: Number, quantidadeDiarias: Number, valorTotal: Number
        },
        novo: {
            dataCheckin: Date, dataCheckout: Date, quantidadeQuartos: Number,
            precoDiaria: Number, quantidadeDiarias: Number, valorTotal: Number
        },
        data: Date
    }],

    consumos: [{
        _id: false,
        descricao: String,
        quantidade: Number,
        valorUnitarioCentavos: Number,
        valorTotalCentavos: Number,
        idempotencia: String,
        data: Date
    }],

    fechamento: {
        type: new mongoose.Schema({
            diariasCentavos: Number,
            consumos: [{
                _id: false, descricao: String, quantidade: Number,
                valorUnitarioCentavos: Number, valorTotalCentavos: Number,
                idempotencia: String, data: Date
            }],
            totalConsumosCentavos: Number,
            totalCentavos: Number,
            versao: Number
        }, { _id: false }),
        default: undefined
    }

}, { timestamps: true });

module.exports = mongoose.model('Reserva', ReservaSchema);
