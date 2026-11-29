# API de Cadastro de Clientes e Produtos Favoritos

API REST desenvolvida com **TypeScript** e **Hono**, hospedada no **Cloudflare Workers**, com persistência em **Cloudflare D1** e integração com a **Fake Store API** para consulta de produtos e categorias.

## URL Publicada

- **Produção:** https://api-clientes-favoritos.eudav1d.workers.dev

## Tecnologias Utilizadas

- **Runtime / Hospedagem:** Cloudflare Workers
- **Framework:** Hono
- **Linguagem:** TypeScript
- **Base de Dados:** Cloudflare D1 (SQLite)
- **CLI / Deploy:** Wrangler
- **Segurança:** Hash de senhas com Web Crypto API (`PBKDF2` + salt aleatório)
- **API Externa:** [Fake Store API](https://fakestoreapi.com/docs)

## Estrutura da Base de Dados (D1)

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