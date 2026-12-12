import { createRouter, createWebHistory } from 'vue-router'
import { session } from '../api'
import LoginView from '../views/LoginView.vue'
import RegisterView from '../views/RegisterView.vue'
import DashboardView from '../views/DashboardView.vue'
import MemberView from '../views/MemberView.vue'
import CarbonLedgerView from '../views/CarbonLedgerView.vue'
import AdviceView from '../views/AdviceView.vue'
import AdminView from '../views/AdminView.vue'

const routes = [
  { path: '/', redirect: '/login' },
  { path: '/login', component: LoginView, meta: { guestOnly: true } },
  { path: '/register', component: RegisterView, meta: { guestOnly: true } },
  { path: '/dashboard', component: DashboardView, meta: { requiresAuth: true } },
  { path: '/member', component: MemberView, meta: { requiresAuth: true } },
  { path: '/ledger', component: CarbonLedgerView, meta: { requiresAuth: true } },
  { path: '/advice', component: AdviceView, meta: { requiresAuth: true } },
  { path: '/admin', component: AdminView, meta: { requiresAuth: true, requiresAdmin: true } },
  // 管理端推播的導向連結（4.2.2.1）：/admin/review?status=pending → 盤查品項審核分頁
  {
    path: '/admin/review',
    redirect: (to) => ({ path: '/admin', query: { tab: 'review', status: to.query.status || 'pending' } })
  },
  { path: '/:pathMatch(.*)*', redirect: '/login' }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// 未登入不可進入會員頁面；非管理者不可進入後台；已登入者不需再看到登入／註冊頁
router.beforeEach((to) => {
  if (to.meta.requiresAuth && !session.isLoggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !session.isAdmin) {
    return '/dashboard'
  }
  if (to.meta.guestOnly && session.isLoggedIn) {
    return session.isAdmin ? '/admin' : '/dashboard'
  }
  return true
})

export default router
