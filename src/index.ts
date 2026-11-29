import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { hashPassword } from './crypto'

type Bindings = {
  api_clientes_db: D1Database
}

type FakeStoreProduct = {
  id: number
  title: string
  price: number
  description: string
  category: string
  image: string
}

const app = new Hono<{ Bindings: Bindings }>()
const FAKESTORE_URL = 'https://fakestoreapi.com'
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

app.use('*', cors())

const parseId = (raw: string) => {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

async function fetchFakeStore<T>(path: string) {
  const res = await fetch(`${FAKESTORE_URL}${path}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'api-clientes-favoritos/1.0' }
  })
  if (!res.ok) return { ok: false as const, status: res.status, data: null }
  const text = await res.text()
  if (!text) return { ok: true as const, status: res.status, data: null }
  return { ok: true as const, status: res.status, data: JSON.parse(text) as T }
}

app.get('/', (c) => {
  return c.json({
    api: 'API de Cadastro de Clientes e Produtos Favoritos',
    status: 'online',
    endpoints: {
      clients: ['/clients', '/clients/:id'],
      products: ['/products', '/products/:id', '/categories'],
      favorites: ['/clients/:id/favorites', '/clients/:id/favorites/:productId']
    }
  })
})

// --- CLIENTES ---

app.post('/clients', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'JSON inválido' }, 400)

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!name || !email || !password) {
    return c.json({ error: 'Campos name, email e password são obrigatórios' }, 400)
  }
  if (!EMAIL_REGEX.test(email)) {
    return c.json({ error: 'Formato de e-mail inválido' }, 400)
  }
  if (password.length < 6) {
    return c.json({ error: 'A senha deve ter pelo menos 6 caracteres' }, 400)
  }

  const passwordHash = await hashPassword(password)

  try {
    const client = await c.env.api_clientes_db
      .prepare(
        'INSERT INTO clients (name, email, password_hash) VALUES (?, ?, ?) RETURNING id, name, email, created_at'
      )
      .bind(name, email, passwordHash)
      .first()

    return c.json(client, 201)
  } catch (err: any) {
    if (err?.message?.includes('UNIQUE')) {
      return c.json({ error: 'E-mail já cadastrado' }, 409)
    }
    throw err
  }
})

app.get('/clients', async (c) => {
  const { results } = await c.env.api_clientes_db
    .prepare('SELECT id, name, email, created_at FROM clients ORDER BY id ASC')
    .all()

  return c.json(results)
})

app.get('/clients/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'ID de cliente inválido' }, 400)

  const client = await c.env.api_clientes_db
    .prepare('SELECT id, name, email, created_at FROM clients WHERE id = ?')
    .bind(id)
    .first()

  if (!client) return c.json({ error: 'Cliente não encontrado' }, 404)
  return c.json(client)
})

app.put('/clients/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'ID de cliente inválido' }, 400)

  const existing = await c.env.api_clientes_db
    .prepare('SELECT id, name, email, password_hash FROM clients WHERE id = ?')
    .bind(id)
    .first<{ id: number; name: string; email: string; password_hash: string }>()

  if (!existing) return c.json({ error: 'Cliente não encontrado' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'JSON inválido' }, 400)

  const name = body.name !== undefined ? String(body.name).trim() : existing.name
  const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing.email
  const password = body.password !== undefined ? String(body.password) : undefined

  if (!name || !email) {
    return c.json({ error: 'Nome e e-mail não podem ficar vazios' }, 400)
  }
  if (!EMAIL_REGEX.test(email)) {
    return c.json({ error: 'Formato de e-mail inválido' }, 400)
  }
  if (password !== undefined && password.length < 6) {
    return c.json({ error: 'A senha deve ter pelo menos 6 caracteres' }, 400)
  }

  const passwordHash = password ? await hashPassword(password) : existing.password_hash

  try {
    const updated = await c.env.api_clientes_db
      .prepare(
        'UPDATE clients SET name = ?, email = ?, password_hash = ? WHERE id = ? RETURNING id, name, email, created_at'
      )
      .bind(name, email, passwordHash, id)
      .first()

    return c.json(updated)
  } catch (err: any) {
    if (err?.message?.includes('UNIQUE')) {
      return c.json({ error: 'E-mail já está em uso por outro cliente' }, 409)
    }
    throw err
  }
})

app.delete('/clients/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'ID de cliente inválido' }, 400)

  const result = await c.env.api_clientes_db
    .prepare('DELETE FROM clients WHERE id = ?')
    .bind(id)
    .run()

  if (!result.meta.changes) {
    return c.json({ error: 'Cliente não encontrado' }, 404)
  }

  return c.json({ message: 'Cliente excluído com sucesso' })
})

// --- PRODUTOS EXTERNOS (FAKE STORE API) ---

app.get('/products', async (c) => {
  const res = await fetchFakeStore<FakeStoreProduct[]>('/products')
  if (!res.ok) return c.json({ error: 'Erro ao consultar produtos externos' }, 502)
  return c.json(res.data ?? [])
})

app.get('/products/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'ID de produto inválido' }, 400)

  const res = await fetchFakeStore<FakeStoreProduct>(`/products/${id}`)
  if (!res.ok) return c.json({ error: 'Erro ao consultar produto externo' }, 502)
  if (!res.data) return c.json({ error: 'Produto não encontrado' }, 404)

  return c.json(res.data)
})

app.get('/categories', async (c) => {
  const res = await fetchFakeStore<string[]>('/products/categories')
  if (!res.ok) return c.json({ error: 'Erro ao consultar categorias externas' }, 502)
  return c.json(res.data ?? [])
})

// --- FAVORITOS ---

app.post('/clients/:id/favorites', async (c) => {
  const clientId = parseId(c.req.param('id'))
  if (!clientId) return c.json({ error: 'ID de cliente inválido' }, 400)

  const client = await c.env.api_clientes_db
    .prepare('SELECT id FROM clients WHERE id = ?')
    .bind(clientId)
    .first()

  if (!client) return c.json({ error: 'Cliente não encontrado' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'JSON inválido' }, 400)

  const productId = parseId(String(body.product_id ?? body.productId ?? ''))
  if (!productId) {
    return c.json({ error: 'Informe um product_id numérico válido' }, 400)
  }

  const productRes = await fetchFakeStore<FakeStoreProduct>(`/products/${productId}`)
  if (!productRes.ok) return c.json({ error: 'Erro ao validar produto na Fake Store API' }, 502)
  if (!productRes.data) return c.json({ error: 'Produto não encontrado na Fake Store API' }, 404)

  try {
    const favorite = await c.env.api_clientes_db
      .prepare(
        'INSERT INTO favorites (client_id, product_id) VALUES (?, ?) RETURNING id, client_id, product_id, created_at'
      )
      .bind(clientId, productId)
      .first()

    return c.json({ ...favorite, product: productRes.data }, 201)
  } catch (err: any) {
    if (err?.message?.includes('UNIQUE')) {
      return c.json({ error: 'Este produto já está nos favoritos do cliente' }, 409)
    }
    throw err
  }
})

app.get('/clients/:id/favorites', async (c) => {
  const clientId = parseId(c.req.param('id'))
  if (!clientId) return c.json({ error: 'ID de cliente inválido' }, 400)

  const client = await c.env.api_clientes_db
    .prepare('SELECT id FROM clients WHERE id = ?')
    .bind(clientId)
    .first()

  if (!client) return c.json({ error: 'Cliente não encontrado' }, 404)

  const { results } = await c.env.api_clientes_db
    .prepare('SELECT id, client_id, product_id, created_at FROM favorites WHERE client_id = ? ORDER BY id DESC')
    .bind(clientId)
    .all<{ id: number; client_id: number; product_id: number; created_at: string }>()

  if (!results.length) return c.json([])

  const productsRes = await fetchFakeStore<FakeStoreProduct[]>('/products')
  const productsMap = new Map(
    (productsRes.data ?? []).map((p) => [p.id, p])
  )

  const enriched = results.map((fav) => ({
    ...fav,
    product: productsMap.get(fav.product_id) ?? null
  }))

  return c.json(enriched)
})

app.delete('/clients/:id/favorites/:productId', async (c) => {
  const clientId = parseId(c.req.param('id'))
  const productId = parseId(c.req.param('productId'))
  if (!clientId || !productId) {
    return c.json({ error: 'IDs de cliente e produto devem ser numéricos válidos' }, 400)
  }

  const client = await c.env.api_clientes_db
    .prepare('SELECT id FROM clients WHERE id = ?')
    .bind(clientId)
    .first()

  if (!client) return c.json({ error: 'Cliente não encontrado' }, 404)

  const result = await c.env.api_clientes_db
    .prepare('DELETE FROM favorites WHERE client_id = ? AND product_id = ?')
    .bind(clientId, productId)
    .run()

  if (!result.meta.changes) {
    return c.json({ error: 'Produto não encontrado nos favoritos deste cliente' }, 404)
  }

  return c.json({ message: 'Produto removido dos favoritos com sucesso' })
})

app.notFound((c) => c.json({ error: 'Rota não encontrada' }, 404))

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Erro interno do servidor' }, 500)
})

export default app