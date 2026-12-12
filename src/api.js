// 前端共用 API 與登入狀態工具
// - 所有請求自動帶入 Authorization: Bearer <token>
// - 後端回傳 401（未登入／逾時）時清除登入狀態並導回登入頁

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://carbon-backend-production-fcf9bbe5.up.railway.app'
).replace(/\/+$/, '')

const KEYS = {
  token: 'carbon_token',
  phone: 'user_phone',
  nickname: 'user_nickname',
  role: 'user_role'
}

export const session = {
  get token() {
    return localStorage.getItem(KEYS.token) || ''
  },
  get phone() {
    return localStorage.getItem(KEYS.phone) || ''
  },
  get nickname() {
    return localStorage.getItem(KEYS.nickname) || '使用者'
  },
  get role() {
    return localStorage.getItem(KEYS.role) || 'general'
  },
  get isLoggedIn() {
    return Boolean(localStorage.getItem(KEYS.token))
  },
  get isAdmin() {
    return localStorage.getItem(KEYS.role) === 'admin'
  },
  save({ token, phone, nickname, role }) {
    localStorage.setItem(KEYS.token, token)
    localStorage.setItem(KEYS.phone, phone)
    localStorage.setItem(KEYS.nickname, nickname || '使用者')
    localStorage.setItem(KEYS.role, role || 'general')
  },
  setNickname(nickname) {
    localStorage.setItem(KEYS.nickname, nickname)
  },
  clear() {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k))
    // 舊版殘留的本機資料一併清除
    ;['user_barcode', 'carbon_user', 'user'].forEach((k) => localStorage.removeItem(k))
    Object.keys(localStorage)
      .filter((k) => k.startsWith('carbon_meal_records_'))
      .forEach((k) => localStorage.removeItem(k))
  }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

const formatDetail = (detail) => {
  if (!detail) return ''
  if (typeof detail === 'string') return detail
  // FastAPI 422 驗證錯誤為陣列
  if (Array.isArray(detail)) {
    return detail.map((d) => d?.msg || JSON.stringify(d)).join('；')
  }
  return JSON.stringify(detail)
}

/**
 * apiFetch('/api/invoices', { method: 'POST', body: {...}, query: {...} })
 * 成功回傳 JSON；失敗丟出 ApiError（message 為後端 detail）。
 */
export async function apiFetch(path, { method = 'GET', body, query, auth = true } = {}) {
  const url = new URL(`${API_BASE_URL}${path}`)
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  })

  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && session.token) headers.Authorization = `Bearer ${session.token}`

  let res
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  } catch (err) {
    throw new ApiError('無法連線至後端伺服器，請稍後再試', 0, null)
  }

  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && auth) {
    session.clear()
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login')
    }
  }
  if (!res.ok) {
    throw new ApiError(formatDetail(data?.detail) || `請求失敗（${res.status}）`, res.status, data)
  }
  return data
}

// 日期工具（本地時區）
export const toIsoDate = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const todayIso = () => toIsoDate(new Date())
