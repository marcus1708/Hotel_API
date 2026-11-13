const { Router } = require('express');

const routes = Router();

const UsuarioController = require('../controllers/UsuarioController');
const HotelController = require('../controllers/HotelController');
const AuthController = require('../controllers/AuthController');
const ReservaController = require('../controllers/ReservaController');

const auth = require('../middlewares/auth');

// AUTENTICAÇÃO

routes.post('/login', AuthController.login);

// USUÁRIOS

routes.post('/usuarios', UsuarioController.store);
routes.get('/usuarios', UsuarioController.index);
routes.get('/usuarios/:id', UsuarioController.show);
routes.put('/usuarios/:id', UsuarioController.update);
routes.patch('/usuarios/:id', UsuarioController.patch);
routes.delete('/usuarios/:id', UsuarioController.delete);

// HOTÉIS

routes.post('/hoteis', HotelController.store);
routes.get('/hoteis', HotelController.index);
routes.get('/hoteis/:id', HotelController.show);
routes.put('/hoteis/:id', HotelController.update);
routes.patch('/hoteis/:id', HotelController.patch);   
routes.delete('/hoteis/:id', HotelController.delete);


// RESERVAS - AUTENTICAÇÃO OBRIGATÓRIA
routes.post('/reservas',auth,  ReservaController.store);
routes.get('/reservas', auth, ReservaController.index);
routes.get('/reservas/:id', auth, ReservaController.show);
routes.patch('/reservas/:id/cancelar', auth, ReservaController.cancel);
//routes.put('/reservas/:id', auth, ReservaController.update);
//routes.delete('/reservas/:id', auth, ReservaController.delete); 

module.exports = routes;