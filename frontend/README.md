# Hospeda+ — Frontend da Hotel API

Aplicação React e TypeScript para gerenciar hotéis, usuários e reservas, integrada à Hotel API. A interface acompanha a estadia desde a consulta de disponibilidade até o fechamento de diárias e consumos.

## Funcionalidades

- **Acesso e painel:** login, logout e rotas protegidas no frontend; painel com indicadores carregados da API.
- **Hotéis:** listagem, busca, cadastro, edição e exclusão com confirmação.
- **Usuários:** listagem, busca, cadastro e exclusão com confirmação.
- **Reservas:** consulta de disponibilidade por hotel, período e quantidade de quartos; criação e listagem das reservas do usuário autenticado. O formulário não aceita check-in anterior ao dia atual, checkout no mesmo dia ou anterior ao check-in, nem quantidade de quartos inválida. A disponibilidade deve ser consultada novamente se os dados mudarem.
- **Remarcação:** disponível para reservas `CONFIRMADA`. Consulta a disponibilidade sem contar a própria reserva, atualiza datas e quantidade de quartos e registra o histórico das alterações.
- **Estadia:** check-in de uma reserva `CONFIRMADA` e check-out de uma reserva `HOSPEDADA`, sem confirmação adicional. O cancelamento continua exigindo confirmação e é permitido para reservas confirmadas cujo check-in seja posterior ao início do dia atual em UTC.
- **Consumos e fechamento:** registro de itens durante a hospedagem e consulta do resumo de diárias e consumos em reservas `HOSPEDADA` ou `FINALIZADA`. O checkout valida a versão do resumo e o congela. O fechamento **não registra pagamento** nem modifica a regra existente de cálculo das diárias.
- **Mensagens e sessão:** mensagens da API são exibidas em notificações centrais. Ao trocar de sessão, o frontend descarta respostas antigas e cancela requisições compatíveis.

## Requisitos e execução

- Node.js e npm.
- Dependências do projeto instaladas a partir do `package-lock.json`.
- Hotel API em execução e configurada para acessar um MongoDB; o servidor usa `MONGO_URI` e, opcionalmente, `PORT` no ambiente do backend.

No diretório `frontend`:

```powershell
npm ci
npm run dev
```

Abra o endereço informado pelo Vite, normalmente `http://localhost:5173`. O comando de desenvolvimento configura o servidor para escutar em `0.0.0.0`; use uma rede confiável.

O script `build` executa `tsc -b` e depois `vite build`, mas a configuração TypeScript atual pode falhar em `import.meta.env` por não carregar os tipos do Vite. Para verificar tipos explicitamente e gerar um build em memória sem escrever em disco, use:

```powershell
.\node_modules\.bin\tsc.cmd --noEmit --types vite/client
node --input-type=module -e "import { build } from 'vite'; await build({build:{write:false}})"
```

Para visualizar um build de produção já gerado, use `npm run preview`.

O backend pode ser iniciado em seu próprio diretório com `npm start`, depois de configurar o ambiente e instalar suas dependências. A documentação interativa da API fica em `http://localhost:3333/api-docs` quando o backend está ativo.

## Configuração da API

Por padrão, o frontend usa `http://localhost:3333`. Para apontar para outro endereço, configure `VITE_API_URL` no ambiente do Vite, por exemplo em um arquivo `.env.local` no diretório `frontend`:

```env
VITE_API_URL=http://localhost:3333
```

Reinicie o servidor de desenvolvimento após alterar a configuração. Não inclua credenciais em variáveis `VITE_`: elas são disponibilizadas ao código executado no navegador.

## Fluxo de reservas

1. Faça login e acesse **Reservas**.
2. Selecione o hotel, as datas e a quantidade de quartos; consulte a disponibilidade antes de criar a reserva.
3. Para uma reserva confirmada, faça check-in, remarque ou cancele conforme as regras disponíveis.
4. Durante a hospedagem, registre consumos e confira o fechamento. Informe quantidade inteira positiva e valor unitário com até duas casas decimais.
5. No fechamento, faça o checkout usando o resumo carregado. Se a versão mudou, consulte o resumo novamente antes de finalizar.

Cada consumo recebe um UUID de idempotência: repetir a mesma chave com os mesmos dados não cria outro item; reutilizá-la com dados diferentes gera conflito. Os valores são convertidos para centavos inteiros no backend; as respostas do resumo apresentam valores em reais.

Se houver falha de rede ou outro resultado incerto ao registrar consumo ou fazer checkout, consulte o fechamento e o estado da reserva antes de repetir. A interface tenta reconciliar essas operações durante a sessão, mas as tentativas pendentes ficam em memória e não sobrevivem a recarga ou troca de sessão. Cancelar uma requisição no navegador não garante que o servidor deixou de processá-la.

## Integração com a API

O login usa `POST /login` com `{ "email", "senha" }`. O token e dados básicos do usuário são armazenados no `localStorage`; o token é enviado no cabeçalho `Authorization` como Bearer.

| Operação | Endpoint |
| --- | --- |
| Usuários e hotéis | `/usuarios` e `/hoteis` |
| Disponibilidade | `GET /hoteis/{id}/disponibilidade` |
| Criar ou listar reservas | `POST /reservas` e `GET /reservas` |
| Consultar reserva | `GET /reservas/{id}` |
| Estimar remarcação | `GET /reservas/{id}/remarcacao` |
| Remarcar | `PATCH /reservas/{id}` |
| Registrar consumo | `POST /reservas/{id}/consumos` |
| Consultar fechamento | `GET /reservas/{id}/fechamento` |
| Check-in, checkout e cancelamento | `PATCH /reservas/{id}/checkin`, `/checkout` e `/cancelar` |

Exemplo de criação de reserva; substitua o ID e use datas futuras válidas:

```json
{
  "hotel": "ID_DO_HOTEL",
  "dataCheckin": "2030-05-10",
  "dataCheckout": "2030-05-12",
  "quantidadeQuartos": 1
}
```

A remarcação recebe `dataCheckin`, `dataCheckout` e `quantidadeQuartos`. Na consulta de disponibilidade ou de estimativa, esses campos são enviados como parâmetros de consulta. O usuário da reserva é identificado pela API, não informado no corpo.

Exemplo de consumo:

```json
{
  "descricao": "Água",
  "quantidade": 2,
  "valorUnitario": 3.25,
  "idempotencia": "f53e561b-709d-42ef-968d-7a82fdc0d3fd"
}
```

Para checkout, envie `{ "versao": 1 }`, substituindo `1` pela versão retornada no fechamento. A API pode retornar `400` para dados inválidos, `401` para autenticação inválida, `404` para reserva não encontrada ou inacessível, e `409` para conflito de estado, disponibilidade ou versão. Consulte o Swagger para o contrato completo de cada operação.

## Testes locais

Com as dependências já instaladas, execute no diretório `frontend`:

```powershell
node --test src/api-notifications.test.mjs src/reservation-form.test.mjs src/reservation.test.mjs
.\node_modules\.bin\tsc.cmd --noEmit --types vite/client
```

O segundo comando usa o executável Windows. Os testes usam mocks e não comprovam concorrência real no MongoDB. Os testes do backend podem ser executados em seu diretório com `node --test`.

## Limitações conhecidas

- A autenticação atual da API usa o ID do usuário como token Bearer, sem assinatura ou expiração; a listagem pública de usuários expõe IDs e há rotas de escrita de usuários e hotéis sem autenticação. **Não use esta configuração em produção.**
- A consulta de disponibilidade e a criação ou remarcação não constituem uma operação atômica entre reservas. Requisições concorrentes podem causar overbooking; a verificação de versão protege alterações da mesma reserva, não o inventário do hotel inteiro.
- O cálculo das diárias conserva o comportamento existente com números de ponto flutuante e arredondamento; preços com mais de duas casas decimais podem ter resultados inesperados.
