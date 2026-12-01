const mongoose = require('mongoose');

const HotelSchema = new mongoose.Schema({

    nome: {
        type: String,
        required: true,
        trim: true
    },

    endereco: {
        type: String,
        required: true
    },

    precoDiaria: {
        type: Number,
        required: true,
        min: 0.01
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

    ativo: {
        type: Boolean,
        default: true
    }

}, {
    timestamps: true
});

module.exports = mongoose.model('Hotel', HotelSchema);