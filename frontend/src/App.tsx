import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Heart,
  Loader2,
  Save,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { api } from './services/api'
import type { Client, Favorite, Product } from './types'

type Tab = 'catalog' | 'favorites' | 'register' | 'account'

interface Toast {
  type: 'success' | 'error'
  message: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const formatPrice = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'USD',
  }).format(value)

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('catalog')

  // Dados principais
  const [clients, setClients] = useState<Client[]>([])
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [favorites, setFavorites] = useState<Favorite[]>([])

  // Filtros do catálogo
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState<string>('')

  // Modal de detalhes
  const [modalProduct, setModalProduct] = useState<Product | null>(null)
  const [loadingModal, setLoadingModal] = useState(false)

  // Estados de carregamento
  const [loadingInitial, setLoadingInitial] = useState(true)
  const [loadingFavorites, setLoadingFavorites] = useState(false)
  const [busyProductId, setBusyProductId] = useState<number | null>(null)
  const [submittingRegister, setSubmittingRegister] = useState(false)
  const [submittingUpdate, setSubmittingUpdate] = useState(false)
  const [deletingClient, setDeletingClient] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Formulário de cadastro
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regError, setRegError] = useState<string | null>(null)

  // Formulário de edição
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [editError, setEditError] = useState<string | null>(null)

  // Notificações
  const [toast, setToast] = useState<Toast | null>(null)

  const showToast = useCallback((type: Toast['type'], message: string) => {
    setToast({ type, message })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const activeClient =
    clients.find((client) => client.id === selectedClientId) ?? null

  const favoriteProductIds = new Set(favorites.map((fav) => fav.product_id))

  // Sincroniza campos de edição quando o cliente ativo muda
  useEffect(() => {
    if (activeClient) {
      setEditName(activeClient.name)
      setEditEmail(activeClient.email)
      setEditPassword('')
      setEditError(null)
      setConfirmDelete(false)
    }
  }, [activeClient])

  // Carga inicial: clientes, produtos e categorias
  useEffect(() => {
    let active = true

    async function loadInitial() {
      setLoadingInitial(true)
      try {
        const [clientsData, productsData, categoriesData] = await Promise.all([
          api.getClients(),
          api.getProducts(),
          api.getCategories(),
        ])

        if (!active) return
        setClients(clientsData)
        setProducts(productsData)
        setCategories(categoriesData)
        if (clientsData.length > 0) {
          setSelectedClientId(clientsData[0].id)
        }
      } catch (err) {
        if (!active) return
        showToast(
          'error',
          err instanceof Error ? err.message : 'Erro ao carregar dados iniciais'
        )
      } finally {
        if (active) setLoadingInitial(false)
      }
    }

    loadInitial()
    return () => {
      active = false
    }
  }, [showToast])

  // Carrega favoritos sempre que trocar o cliente selecionado
  const fetchFavorites = useCallback(
    async (clientId: number) => {
      setLoadingFavorites(true)
      try {
        const data = await api.getFavorites(clientId)
        setFavorites(data)
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Erro ao carregar favoritos'
        )
      } finally {
        setLoadingFavorites(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    if (selectedClientId !== null) {
      fetchFavorites(selectedClientId)
    } else {
      setFavorites([])
    }
  }, [selectedClientId, fetchFavorites])

  // Abrir detalhe do produto consultando GET /products/:id
  async function handleOpenProduct(product: Product) {
    setModalProduct(product)
    setLoadingModal(true)
    try {
      const freshProduct = await api.getProduct(product.id)
      setModalProduct(freshProduct)
    } catch {
      // Mantém os dados já carregados na listagem caso a consulta individual oscile
    } finally {
      setLoadingModal(false)
    }
  }

  // Adicionar favorito (POST /clients/:id/favorites)
  async function handleAddFavorite(productId: number) {
    if (!selectedClientId) {
      showToast('error', 'Selecione ou cadastre um cliente antes de favoritar.')
      setActiveTab('register')
      return
    }

    setBusyProductId(productId)
    try {
      const created = await api.addFavorite(selectedClientId, productId)
      setFavorites((prev) => [created, ...prev])
      showToast('success', 'Produto adicionado aos favoritos!')
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Não foi possível favoritar'
      )
    } finally {
      setBusyProductId(null)
    }
  }

  // Remover favorito (DELETE /clients/:id/favorites/:productId)
  async function handleRemoveFavorite(productId: number) {
    if (!selectedClientId) return

    setBusyProductId(productId)
    try {
      await api.removeFavorite(selectedClientId, productId)
      setFavorites((prev) => prev.filter((item) => item.product_id !== productId))
      showToast('success', 'Produto removido dos favoritos.')
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Erro ao remover favorito'
      )
    } finally {
      setBusyProductId(null)
    }
  }

  // Cadastrar cliente (POST /clients)
  async function handleRegisterClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setRegError(null)

    const name = regName.trim()
    const email = regEmail.trim().toLowerCase()

    if (!name || !email || !regPassword) {
      setRegError('Preencha nome, e-mail e senha.')
      return
    }
    if (!EMAIL_REGEX.test(email)) {
      setRegError('Informe um endereço de e-mail válido.')
      return
    }
    if (regPassword.length < 6) {
      setRegError('A senha deve ter no mínimo 6 caracteres.')
      return
    }

    setSubmittingRegister(true)
    try {
      const created = await api.createClient({
        name,
        email,
        password: regPassword,
      })
      setClients((prev) => [...prev, created])
      setSelectedClientId(created.id)
      setRegName('')
      setRegEmail('')
      setRegPassword('')
      showToast('success', `Cliente ${created.name} cadastrado com sucesso!`)
      setActiveTab('catalog')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao cadastrar cliente'
      setRegError(msg)
      showToast('error', msg)
    } finally {
      setSubmittingRegister(false)
    }
  }

  // Atualizar cliente (PUT /clients/:id)
  async function handleUpdateClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!activeClient) return
    setEditError(null)

    const name = editName.trim()
    const email = editEmail.trim().toLowerCase()

    if (!name || !email) {
      setEditError('Nome e e-mail não podem ficar vazios.')
      return
    }
    if (!EMAIL_REGEX.test(email)) {
      setEditError('Informe um endereço de e-mail válido.')
      return
    }
    if (editPassword && editPassword.length < 6) {
      setEditError('A nova senha deve ter no mínimo 6 caracteres.')
      return
    }

    setSubmittingUpdate(true)
    try {
      const payload = editPassword
        ? { name, email, password: editPassword }
        : { name, email }

      const updated = await api.updateClient(activeClient.id, payload)
      setClients((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      )
      setEditPassword('')
      showToast('success', 'Cadastro atualizado com sucesso!')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar cadastro'
      setEditError(msg)
      showToast('error', msg)
    } finally {
      setSubmittingUpdate(false)
    }
  }

  // Excluir cliente (DELETE /clients/:id)
  async function handleDeleteClient() {
    if (!activeClient) return

    setDeletingClient(true)
    try {
      await api.deleteClient(activeClient.id)
      const remaining = clients.filter((item) => item.id !== activeClient.id)
      setClients(remaining)
      setSelectedClientId(remaining.length > 0 ? remaining[0].id : null)
      setConfirmDelete(false)
      showToast('success', 'Cliente excluído com sucesso.')
      if (remaining.length === 0) {
        setActiveTab('register')
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Erro ao excluir cliente'
      )
    } finally {
      setDeletingClient(false)
    }
  }

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      selectedCategory === 'all' || product.category === selectedCategory
    const matchesSearch =
      !searchTerm.trim() ||
      product.title.toLowerCase().includes(searchTerm.trim().toLowerCase())
    return matchesCategory && matchesSearch
  })

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-500 text-zinc-950">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight text-zinc-100">
                StoreFavoritos
              </h1>
              <p className="text-xs text-zinc-400">
                Cloudflare Workers · D1 · Fake Store API
              </p>
            </div>
          </div>

          {/* Seletor de Cliente Ativo */}
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-zinc-400" />
            <select
              aria-label="Cliente ativo"
              value={selectedClientId ?? ''}
              onChange={(e) =>
                setSelectedClientId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none sm:w-64"
            >
              {clients.length === 0 ? (
                <option value="">Nenhum cliente cadastrado</option>
              ) : (
                clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    #{client.id} · {client.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Navegação */}
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              activeTab === 'catalog'
                ? 'bg-orange-500 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            Catálogo
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('favorites')}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              activeTab === 'favorites'
                ? 'bg-orange-500 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
            }`}
          >
            <Heart className="h-4 w-4" />
            Meus Favoritos
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === 'favorites'
                  ? 'bg-zinc-950/20 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {favorites.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              activeTab === 'register'
                ? 'bg-orange-500 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Novo Cliente
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              activeTab === 'account'
                ? 'bg-orange-500 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
            }`}
          >
            <UserCog className="h-4 w-4" />
            Gerenciar Cadastro
          </button>
        </nav>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {loadingInitial ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-zinc-400">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            <p className="text-sm">Carregando clientes e catálogo da API...</p>
          </div>
        ) : (
          <>
            {/* ABA 1: CATÁLOGO */}
            {activeTab === 'catalog' && (
              <section className="space-y-6">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                        selectedCategory === 'all'
                          ? 'bg-orange-500 text-zinc-950'
                          : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      Todas ({products.length})
                    </button>
                    {categories.map((category) => (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setSelectedCategory(category)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                          selectedCategory === category
                            ? 'bg-orange-500 text-zinc-950'
                            : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {category}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full md:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar produto..."
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
                    Nenhum produto encontrado para este filtro.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {filteredProducts.map((product) => {
                      const isFav = favoriteProductIds.has(product.id)
                      const isBusy = busyProductId === product.id

                      return (
                        <article
                          key={product.id}
                          className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition hover:border-zinc-700"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenProduct(product)}
                            className="group relative flex h-48 w-full items-center justify-center bg-white p-5"
                          >
                            <img
                              src={product.image}
                              alt={product.title}
                              loading="lazy"
                              className="max-h-full max-w-full object-contain transition duration-200 group-hover:scale-105"
                            />
                            {isFav && (
                              <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-medium text-white shadow">
                                <Heart className="h-3 w-3 fill-current" />
                                Favorito
                              </span>
                            )}
                          </button>

                          <div className="flex flex-1 flex-col p-4">
                            <span className="mb-1 text-[11px] font-medium uppercase tracking-wide text-orange-400">
                              {product.category}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenProduct(product)}
                              className="line-clamp-2 text-left text-sm font-medium text-zinc-100 hover:text-orange-400"
                            >
                              {product.title}
                            </button>

                            <div className="mt-auto pt-4">
                              <p className="mb-3 text-lg font-bold text-zinc-100">
                                {formatPrice(product.price)}
                              </p>

                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleOpenProduct(product)}
                                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
                                >
                                  Detalhes
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleAddFavorite(product.id)}
                                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition disabled:opacity-60 ${
                                    isFav
                                      ? 'border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                                      : 'bg-orange-500 text-zinc-950 hover:bg-orange-400'
                                  }`}
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Heart
                                      className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`}
                                    />
                                  )}
                                  Favoritar
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ABA 2: MEUS FAVORITOS */}
            {activeTab === 'favorites' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">
                      Meus Favoritos
                    </h2>
                    <p className="text-sm text-zinc-400">
                      {activeClient
                        ? `Lista salva no D1 para ${activeClient.name} (${activeClient.email})`
                        : 'Selecione ou cadastre um cliente para visualizar os favoritos.'}
                    </p>
                  </div>
                </div>

                {!activeClient ? (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-10 text-center">
                    <p className="mb-4 text-sm text-zinc-400">
                      Nenhum cliente selecionado no momento.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('register')}
                      className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-orange-400"
                    >
                      Cadastrar primeiro cliente
                    </button>
                  </div>
                ) : loadingFavorites ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-400">
                    <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
                    Carregando favoritos...
                  </div>
                ) : favorites.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-10 text-center">
                    <p className="mb-4 text-sm text-zinc-400">
                      Este cliente ainda não possui produtos favoritos.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-orange-400"
                    >
                      Explorar catálogo
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {favorites.map((fav) => {
                      const product = fav.product
                      const isBusy = busyProductId === fav.product_id

                      return (
                        <article
                          key={fav.id}
                          className="flex gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4"
                        >
                          {product && (
                            <button
                              type="button"
                              onClick={() => handleOpenProduct(product)}
                              className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-white p-2"
                            >
                              <img
                                src={product.image}
                                alt={product.title}
                                className="max-h-full max-w-full object-contain"
                              />
                            </button>
                          )}

                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="text-[11px] uppercase tracking-wide text-orange-400">
                              {product?.category ?? `Produto #${fav.product_id}`}
                            </span>
                            <h3 className="line-clamp-2 text-sm font-medium text-zinc-100">
                              {product?.title ?? `Produto ID ${fav.product_id}`}
                            </h3>
                            {product && (
                              <p className="mt-1 text-base font-bold text-zinc-100">
                                {formatPrice(product.price)}
                              </p>
                            )}

                            <div className="mt-auto flex items-center gap-2 pt-3">
                              {product && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenProduct(product)}
                                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                                >
                                  Ver detalhes
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRemoveFavorite(fav.product_id)}
                                className="ml-auto flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-60"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                Remover
                              </button>
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ABA 3: CADASTRO DE CLIENTE */}
            {activeTab === 'register' && (
              <section className="mx-auto max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 p-6">
                <h2 className="text-lg font-semibold text-zinc-100">
                  Cadastrar Novo Cliente
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  A senha é protegida com hash PBKDF2 antes de ser gravada no
                  Cloudflare D1.
                </p>

                {regError && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}

                <form onSubmit={handleRegisterClient} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Nome completo
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Ex.: Ana Souza"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      E-mail
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="ana@exemplo.com"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Senha (mínimo 6 caracteres)
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingRegister}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:opacity-60"
                  >
                    {submittingRegister ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    {submittingRegister ? 'Cadastrando...' : 'Cadastrar Cliente'}
                  </button>
                </form>
              </section>
            )}

            {/* ABA 4: GERENCIAR CADASTRO */}
            {activeTab === 'account' && (
              <section className="mx-auto max-w-lg space-y-6">
                {!activeClient ? (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-center">
                    <p className="mb-4 text-sm text-zinc-400">
                      Selecione um cliente no topo ou crie um novo cadastro para
                      editar ou excluir.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('register')}
                      className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-orange-400"
                    >
                      Ir para cadastro
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-semibold text-zinc-100">
                          Editar Cadastro
                        </h2>
                        <span className="rounded-md bg-zinc-800 px-2.5 py-1 text-xs text-zinc-400">
                          ID #{activeClient.id}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        Criado em: {activeClient.created_at}
                      </p>

                      {editError && (
                        <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-300">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>{editError}</span>
                        </div>
                      )}

                      <form
                        onSubmit={handleUpdateClient}
                        className="mt-5 space-y-4"
                      >
                        <div>
                          <label
                            htmlFor="edit-name"
                            className="mb-1.5 block text-sm font-medium text-zinc-300"
                          >
                            Nome
                          </label>
                          <input
                            id="edit-name"
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="edit-email"
                            className="mb-1.5 block text-sm font-medium text-zinc-300"
                          >
                            E-mail
                          </label>
                          <input
                            id="edit-email"
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="edit-password"
                            className="mb-1.5 block text-sm font-medium text-zinc-300"
                          >
                            Nova senha (opcional)
                          </label>
                          <input
                            id="edit-password"
                            type="password"
                            value={editPassword}
                            onChange={(e) => setEditPassword(e.target.value)}
                            placeholder="Deixe em branco para manter a atual"
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submittingUpdate}
                          className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:opacity-60"
                        >
                          {submittingUpdate ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          {submittingUpdate ? 'Salvando...' : 'Salvar Alterações'}
                        </button>
                      </form>
                    </div>

                    {/* Zona de Exclusão */}
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-6">
                      <h3 className="text-sm font-semibold text-rose-300">
                        Excluir Cliente
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        Remove permanentemente o cadastro de{' '}
                        <strong className="text-zinc-200">
                          {activeClient.name}
                        </strong>{' '}
                        e todos os seus produtos favoritos vinculados no D1.
                      </p>

                      {!confirmDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-4 w-4" />
                          Excluir este cliente
                        </button>
                      ) : (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingClient}
                            onClick={handleDeleteClient}
                            className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                          >
                            {deletingClient ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                            {deletingClient
                              ? 'Excluindo...'
                              : 'Confirmar exclusão'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Modal de Detalhes do Produto */}
      {modalProduct && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setModalProduct(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Fechar detalhes"
              onClick={() => setModalProduct(null)}
              className="absolute right-3 top-3 z-10 rounded-lg border border-zinc-700 bg-zinc-900/90 p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="flex min-h-64 items-center justify-center bg-white p-8">
                <img
                  src={modalProduct.image}
                  alt={modalProduct.title}
                  className="max-h-64 max-w-full object-contain"
                />
              </div>

              <div className="flex flex-col p-6">
                <span className="text-xs font-medium uppercase tracking-wide text-orange-400">
                  {modalProduct.category}
                </span>
                <h3 className="mt-1 text-lg font-semibold leading-snug text-zinc-100">
                  {modalProduct.title}
                </h3>

                <div className="mt-3 flex items-center gap-3">
                  <span className="text-2xl font-bold text-zinc-100">
                    {formatPrice(modalProduct.price)}
                  </span>
                  {modalProduct.rating && (
                    <span className="flex items-center gap-1 rounded-full bg-zinc-800 px-2.5 py-1 text-xs text-amber-300">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {modalProduct.rating.rate} ({modalProduct.rating.count})
                    </span>
                  )}
                </div>

                <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                  {modalProduct.description}
                </p>

                {loadingModal && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-zinc-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Sincronizando detalhes com a API...
                  </p>
                )}

                <div className="mt-auto flex flex-wrap gap-2 pt-6">
                  <button
                    type="button"
                    disabled={busyProductId === modalProduct.id}
                    onClick={() => handleAddFavorite(modalProduct.id)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:opacity-60"
                  >
                    {busyProductId === modalProduct.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Heart className="h-4 w-4" />
                    )}
                    Adicionar aos Favoritos
                  </button>

                  {favoriteProductIds.has(modalProduct.id) && (
                    <button
                      type="button"
                      disabled={busyProductId === modalProduct.id}
                      onClick={() => handleRemoveFavorite(modalProduct.id)}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remover
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast de Feedback */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm shadow-2xl">
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          )}
          <span className="text-zinc-100">{toast.message}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setToast(null)}
            className="ml-2 text-zinc-500 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}