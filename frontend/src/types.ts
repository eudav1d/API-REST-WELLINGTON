export interface Client {
  id: number
  name: string
  email: string
  created_at: string
}

export interface ProductRating {
  rate: number
  count: number
}

export interface Product {
  id: number
  title: string
  price: number
  description: string
  category: string
  image: string
  rating?: ProductRating
}

export interface Favorite {
  id: number
  client_id: number
  product_id: number
  created_at: string
  product: Product | null
}

export interface CreateClientInput {
  name: string
  email: string
  password: string
}

export interface UpdateClientInput {
  name?: string
  email?: string
  password?: string
}