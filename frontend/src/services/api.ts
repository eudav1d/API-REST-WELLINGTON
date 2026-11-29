import type {
  Client,
  CreateClientInput,
  Favorite,
  Product,
  UpdateClientInput,
} from '../types'

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'https://api-clientes-favoritos.eudav1d.workers.dev'
).replace(/\/+$/, '')

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String(data.error)
        : `Erro HTTP ${response.status}`
    throw new Error(message)
  }

  return data as T
}

export const api = {
  // Clientes
  getClients: () => request<Client[]>('/clients'),
  getClient: (id: number) => request<Client>(`/clients/${id}`),
  createClient: (payload: CreateClientInput) =>
    request<Client>('/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateClient: (id: number, payload: UpdateClientInput) =>
    request<Client>(`/clients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteClient: (id: number) =>
    request<{ message: string }>(`/clients/${id}`, {
      method: 'DELETE',
    }),

  // Produtos externos (Fake Store API via Worker)
  getProducts: () => request<Product[]>('/products'),
  getProduct: (id: number) => request<Product>(`/products/${id}`),
  getCategories: () => request<string[]>('/categories'),

  // Favoritos
  getFavorites: (clientId: number) =>
    request<Favorite[]>(`/clients/${clientId}/favorites`),
  addFavorite: (clientId: number, productId: number) =>
    request<Favorite>(`/clients/${clientId}/favorites`, {
      method: 'POST',
      body: JSON.stringify({ product_id: productId }),
    }),
  removeFavorite: (clientId: number, productId: number) =>
    request<{ message: string }>(`/clients/${clientId}/favorites/${productId}`, {
      method: 'DELETE',
    }),
}