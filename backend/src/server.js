require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/database');

const PORT = process.env.PORT || 3333;

async function startServer() {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`🏨 Hotel API rodando na porta ${PORT}`);
    });
}

startServer();