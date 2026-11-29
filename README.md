# API de Cadastro de Clientes e Produtos Favoritos

API REST desenvolvida com **TypeScript** e **Hono**, hospedada no **Cloudflare Workers**, com persistência em **Cloudflare D1** e integração com a **Fake Store API** para consulta de produtos e categorias.

## URL Publicada

- **Produção:** https://api-clientes-favoritos.eudav1d.workers.dev

## Tecnologias Utilizadas

- **Runtime / Hospedagem:** Cloudflare Workers
- **Framework:** Hono
- **Linguagem:** TypeScript
- **Banco de Dados:** Cloudflare D1 (SQLite)
- **CLI / Deploy:** Wrangler
- **Segurança:** Hash de senhas com Web Crypto API (`PBKDF2` + salt aleatório)
- **API Externa:** [Fake Store API](https://fakestoreapi.com/docs)

## Estrutura do Banco de Dados (D1)

- **`clients`**: `id` (PK), `name`, `email` (`UNIQUE`), `password_hash`, `created_at`
- **`favorites`**: `id` (PK), `client_id` (FK → `clients.id` com `ON DELETE CASCADE`), `product_id`, `created_at`
- **Restrição:** `UNIQUE (client_id, product_id)` para impedir produtos duplicados nos favoritos do mesmo cliente.

## Documentação dos Endpoints

### Saúde da API

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/` | Verifica o estado da API e lista as rotas disponíveis |

### Clientes

| Método | Endpoint | Descrição | Status de Sucesso |
|---|---|---|---|
| `POST` | `/clients` | Cadastra um novo cliente | `201 Created` |
| `GET` | `/clients` | Lista todos os clientes (sem expor a senha) | `200 OK` |
| `GET` | `/clients/:id` | Consulta um cliente específico por ID | `200 OK` |
| `PUT` | `/clients/:id` | Atualiza os dados de um cliente | `200 OK` |
| `DELETE` | `/clients/:id` | Exclui um cliente e os seus favoritos | `200 OK` |

**Exemplo de corpo (`POST /clients`):**

```json
{
  "name": "Maria Silva",
  "email": "maria@email.com",
  "password": "senhaSegura123"
}
```

### Produtos Externos (Fake Store API)

| Método | Endpoint | Descrição | Status de Sucesso |
|---|---|---|---|
| `GET` | `/products` | Lista todos os produtos da Fake Store API | `200 OK` |
| `GET` | `/products/:id` | Consulta um produto específico por ID | `200 OK` |
| `GET` | `/categories` | Lista todas as categorias de produtos | `200 OK` |

### Favoritos

| Método | Endpoint | Descrição | Status de Sucesso |
|---|---|---|---|
| `POST` | `/clients/:id/favorites` | Adiciona um produto aos favoritos do cliente | `201 Created` |
| `GET` | `/clients/:id/favorites` | Lista os favoritos do cliente com detalhes da Fake Store API | `200 OK` |
| `DELETE` | `/clients/:id/favorites/:productId` | Remove um produto dos favoritos do cliente | `200 OK` |

**Exemplo de corpo (`POST /clients/:id/favorites`):**

```json
{
  "product_id": 1
}
```

### Códigos de Erro Tratados

- `400 Bad Request`: JSON inválido, campos obrigatórios ausentes, e-mail inválido, senha menor que 6 caracteres ou IDs inválidos.
- `404 Not Found`: Cliente, produto externo, favorito ou rota não encontrados.
- `409 Conflict`: E-mail já cadastrado ou produto já existente nos favoritos do cliente.
- `502 Bad Gateway`: Falha na comunicação com a Fake Store API.
- `500 Internal Server Error`: Erro inesperado no servidor.

## Como Configurar e Executar Localmente

1. **Clonar o repositório e instalar dependências:**

   ```bash
   git clone [https://github.com/eudav1d/API-REST-WELLINGTON.git](https://github.com/eudav1d/API-REST-WELLINGTON.git)
   cd API-REST-WELLINGTON
   npm install
   ```

2. **Autenticar na Cloudflare:**

   ```bash
   npx wrangler login
   ```

3. **Criar o banco de dados D1 (caso esteja configurando em uma nova conta):**

   ```bash
   npx wrangler d1 create api-clientes-db
   ```

   Atualize o `database_id` no arquivo `wrangler.jsonc` com o ID gerado e mantenha o binding `api_clientes_db`.

4. **Aplicar o schema nos bancos local e remoto:**

   ```bash
   npx wrangler d1 execute api-clientes-db --local --file=./schema.sql
   npx wrangler d1 execute api-clientes-db --remote --file=./schema.sql
   ```

5. **Executar em desenvolvimento local:**

   ```bash
   npm run dev
   ```

   A API ficará disponível em `http://127.0.0.1:8787`.

6. **Publicar no Cloudflare Workers:**

   ```bash
   npm run deploy
   ```

## Autor

Desenvolvido por **David Nunes Feitosa** (`@eudav1d`).