
const express = require('express');
const cors = require('cors');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');

const routes = require('./routes');

const app = express();

const swaggerPath = path.resolve(__dirname, '../swagger.yaml');
const swaggerDocument = YAML.load(swaggerPath);
const fs = require('fs');

app.use(cors());
app.use(express.json());

// DOCUMENTAÇÃO SWAGGER
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// ROTAS DA API
app.use(routes);

module.exports = app;
