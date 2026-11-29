<template>
  <div class="advice-container">
    <!-- 頂部導覽列 -->
    <header class="advice-top-bar">
      <button class="back-btn" @click="$router.push('/ledger')">
        &lt; 返回碳帳本
      </button>
      <span class="bar-title">🌿 低碳替代建議</span>
      <button class="home-btn" @click="$router.push('/dashboard')">
        首頁
      </button>
    </header>

    <main class="advice-main">
      <!-- 1. 減碳潛力總覽 -->
      <section class="summary-grid">
        <div class="kpi-card highlight-green">
          <span class="kpi-label">預估可減少碳排</span>
          <strong class="kpi-value">{{ totalSavedCarbonKg.toFixed(4) }} <small>kg CO₂e</small></strong>
          <span class="kpi-sub">共 {{ adviceList.length }} 組高／低碳替代方案</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">預估可省下金額</span>
          <strong class="kpi-value money-val">NT$ {{ totalSavedMoney }} <small>元</small></strong>
          <span class="kpi-sub">已加入清單：{{ addedIds.length }} 項</span>
        </div>
      </section>

      <!-- 2. 分類篩選與排序 -->
      <section class="filter-card">
        <div class="filter-row">
          <div class="chip-group">
            <button
              type="button"
              class="chip-btn"
              :class="{ active: categoryFilter === 'all' }"
              @click="categoryFilter = 'all'"
            >
              全部
            </button>
            <button
              type="button"
              class="chip-btn"
              :class="{ active: categoryFilter === 'beverage' }"
              @click="categoryFilter = 'beverage'"
            >
              飲品／瓶裝
            </button>
            <button
              type="button"
              class="chip-btn"
              :class="{ active: categoryFilter === 'food' }"
              @click="categoryFilter = 'food'"
            >
              餐食／肉類
            </button>
            <button
              type="button"
              class="chip-btn"
              :class="{ active: categoryFilter === 'living' }"
              @click="categoryFilter = 'living'"
            >
              日用／包裝
            </button>
          </div>

          <select v-model="sortBy" class="sort-select">
            <option value="carbon">依預估減碳量排序</option>
            <option value="money">依預估省下金額排序</option>
          </select>
        </div>
      </section>

      <!-- 3. 高碳排 vs 低碳替代建議卡片列表（對應資料詞彙 A / B / C / D） -->
      <section v-if="displayedAdviceList.length === 0" class="empty-card">
        <p>目前此分類沒有符合條件的低碳替代建議</p>
        <button class="primary-btn" @click="categoryFilter = 'all'">顯示全部建議</button>
      </section>

      <section v-else class="advice-list">
        <article
          v-for="item in displayedAdviceList"
          :key="item.id"
          class="advice-card"
        >
          <!-- A. 高碳排品項 & B. 建議替代 對比區 -->
          <div class="compare-grid">
            <div class="box-high">
              <div class="box-tag high-tag">▲ 高碳排品項（A）</div>
              <div class="item-title">{{ item.high_carbon_item }}</div>
              <div class="item-meta">
                預估碳排：<strong>{{ item.current_carbon_kg.toFixed(4) }}</strong> kg CO₂e
              </div>
            </div>

            <div class="arrow-badge">➔</div>

            <div class="box-low">
              <div class="box-tag low-tag">▼ 建議替代（B）</div>
              <div class="item-title">{{ item.suggested_alternative }}</div>
              <div class="item-meta">
                替代後約：<strong>{{ item.alternative_carbon_kg.toFixed(4) }}</strong> kg CO₂e
              </div>
            </div>
          </div>

          <!-- C. 預估減碳量 & D. 預估省下金額 數據列 -->
          <div class="metrics-bar">
            <div class="metric-cell">
              <span class="metric-label">預估減碳量（C）</span>
              <strong class="metric-green">{{ item.estimated_reduction_kg.toFixed(4) }} kg CO₂e</strong>
            </div>
            <div class="metric-divider"></div>
            <div class="metric-cell">
              <span class="metric-label">預估省下金額（D）</span>
              <strong class="metric-brown">{{ item.estimated_savings_ntd }} 新台幣元</strong>
            </div>
          </div>

          <!-- 說明與操作 -->
          <div class="card-footer">
            <p class="reason-text">💡 {{ item.reason }}</p>
            <button
              type="button"
              class="action-btn"
              :class="{ added: addedIds.includes(item.id) }"
              @click="toggleShoppingList(item.id)"
            >
              {{ addedIds.includes(item.id) ? '✓ 已加入低碳清單' : '+ 加入低碳清單' }}
            </button>
          </div>
        </article>
      </section>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://carbon-backend-production-fcf9bbe5.up.railway.app'
).replace(/\/+$/, '')

const categoryFilter = ref('all')
const sortBy = ref('carbon')
const addedIds = ref([])
const adviceList = ref([])

const DEFAULT_ADVICE_ITEMS = [
  {
    id: 'adv-1',
    category: 'beverage',
    high_carbon_item: '瓶裝紅茶 ×4',
    current_carbon_kg: 2.1200,
    suggested_alternative: '自備環保杯',
    alternative_carbon_kg: 0.3200,
    estimated_reduction_kg: 1.8000,
    estimated_savings_ntd: 120,
    reason: '減少一次性寶特瓶包裝碳排，並享自備環保杯折抵或自沖茶飲優惠。'
  },
  {
    id: 'adv-2',
    category: 'food',
    high_carbon_item: '國產豬肉 ×150g',
    current_carbon_kg: 2.1750,
    suggested_alternative: '板豆腐／豆干 ×200g',
    alternative_carbon_kg: 0.5400,
    estimated_reduction_kg: 1.6350,
    estimated_savings_ntd: 65,
    reason: '植物性蛋白碳足跡遠低於畜牧肉品，每餐替換部分肉量可顯著降碳。'
  },
  {
    id: 'adv-3',
    category: 'beverage',
    high_carbon_item: '手搖含糖拿鐵 ×2',
    current_carbon_kg: 1.4600,
    suggested_alternative: '美式咖啡（自備杯）×2',
    alternative_carbon_kg: 0.4200,
    estimated_reduction_kg: 1.0400,
    estimated_savings_ntd: 40,
    reason: '降低乳製品與糖漿供應鏈碳排，同時減少單杯消費支出。'
  },
  {
    id: 'adv-4',
    category: 'living',
    high_carbon_item: '拋棄式購物袋／餐具組 ×5',
    current_carbon_kg: 0.9500,
    suggested_alternative: '可重複使用摺疊袋＋隨身餐具',
    alternative_carbon_kg: 0.1500,
    estimated_reduction_kg: 0.8000,
    estimated_savings_ntd: 25,
    reason: '避免重複購買塑膠與一次性耗材，兼顧日常便利與減碳。'
  }
]

const normalizeAdviceRows = (rows) => {
  return rows.map((r, idx) => {
    const highItem = String(r.high_carbon_item || r.high_item || '').trim()
    const altItem = String(r.suggested_alternative || r.low_carbon_item || '').trim()
    const reduction = Number(r.estimated_reduction_kg ?? r.reduction_kg ?? 0)
    const savings = Math.round(Number(r.estimated_savings_ntd ?? r.savings_ntd ?? 0))
    const curKg = Number(r.current_carbon_kg ?? Math.max(reduction + 0.2, reduction * 1.2))
    const altKg = Number(r.alternative_carbon_kg ?? Math.max(0, curKg - reduction))
    const cat =
      r.category ||
      (/茶|咖啡|拿鐵|飲|杯|水/.test(highItem)
        ? 'beverage'
        : /肉|飯|麵|蛋|餐|食/.test(highItem)
          ? 'food'
          : 'living')

    return {
      id: r.id || `adv-${idx + 1}`,
      category: cat,
      high_carbon_item: highItem,
      current_carbon_kg: Number(curKg.toFixed(4)),
      suggested_alternative: altItem,
      alternative_carbon_kg: Number(altKg.toFixed(4)),
      estimated_reduction_kg: Number(reduction.toFixed(4)),
      estimated_savings_ntd: savings,
      reason: r.reason || '替換為低碳排且機能相近之選項，降低日常碳足跡。'
    }
  })
}

const loadAdviceData = async () => {
  const phone = (localStorage.getItem('user_phone') || '').trim()
  try {
    const query = phone ? `?phone=${encodeURIComponent(phone)}` : ''
    const res = await fetch(`${API_BASE_URL}/api/carbon/advice${query}`)
    if (res.ok) {
      const data = await res.json()
      const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : null
      if (list && list.length > 0) {
        adviceList.value = normalizeAdviceRows(list)
        return
      }
    }
  } catch (err) {
    console.warn('載入後端低碳替代建議失敗，使用預設建議：', err)
  }
  adviceList.value = normalizeAdviceRows(DEFAULT_ADVICE_ITEMS)
}

const toggleShoppingList = (id) => {
  if (addedIds.value.includes(id)) {
    addedIds.value = addedIds.value.filter((x) => x !== id)
  } else {
    addedIds.value.push(id)
  }
}

const displayedAdviceList = computed(() => {
  const filtered =
    categoryFilter.value === 'all'
      ? adviceList.value
      : adviceList.value.filter((item) => item.category === categoryFilter.value)

  return [...filtered].sort((a, b) => {
    if (sortBy.value === 'money') {
      return b.estimated_savings_ntd - a.estimated_savings_ntd
    }
    return b.estimated_reduction_kg - a.estimated_reduction_kg
  })
})

const totalSavedCarbonKg = computed(() => {
  const sum = adviceList.value.reduce((acc, item) => acc + Number(item.estimated_reduction_kg || 0), 0)
  return Number(sum.toFixed(4))
})

const totalSavedMoney = computed(() => {
  return adviceList.value.reduce((acc, item) => acc + Number(item.estimated_savings_ntd || 0), 0)
})

onMounted(async () => {
  await loadAdviceData()
})
</script>

<style scoped>
.advice-container {
  min-height: 100vh;
  background-color: #064e3b;
  color: #1f2937;
  padding: 1rem 1rem 3rem 1rem;
  font-family: sans-serif;
  box-sizing: border-box;
}

.advice-top-bar {
  max-width: 900px;
  margin: 0 auto 1.25rem auto;
  background-color: #3e2723;
  border: 1px solid #5d4037;
  color: #ffffff;
  border-radius: 20px;
  padding: 0.9rem 1.25rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28);
}

.bar-title {
  font-size: 1.08rem;
  font-weight: 700;
}

.back-btn,
.home-btn {
  background: rgba(255, 255, 255, 0.12);
  border: none;
  color: #fef3c7;
  font-size: 0.85rem;
  font-weight: 600;
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  cursor: pointer;
}

.advice-main {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 0.9rem;
}

.kpi-card {
  background-color: #ffffff;
  border-radius: 18px;
  padding: 1.2rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.35rem;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.14);
}

.kpi-card.highlight-green {
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
  border: 1.5px solid #10b981;
}

.kpi-label {
  font-size: 0.85rem;
  color: #4b5563;
  font-weight: 600;
}

.kpi-value {
  font-size: 1.55rem;
  font-weight: 800;
  color: #065f46;
}

.kpi-value.money-val {
  color: #3e2723;
}

.kpi-value small {
  font-size: 0.88rem;
  font-weight: 700;
}

.kpi-sub {
  font-size: 0.78rem;
  color: #6b7280;
}

.filter-card,
.advice-card,
.empty-card {
  background-color: #ffffff;
  border-radius: 20px;
  padding: 1.15rem 1.25rem;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}

.filter-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.chip-group {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.chip-btn {
  padding: 0.42rem 0.85rem;
  border-radius: 999px;
  border: 1px solid #d1d5db;
  background-color: #f9fafb;
  color: #374151;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.chip-btn.active {
  background-color: #059669;
  border-color: #059669;
  color: #ffffff;
}

.sort-select {
  height: 36px;
  padding: 0 0.7rem;
  border-radius: 10px;
  border: 1px solid #cbd5e1;
  background-color: #ffffff;
  color: #111827;
  font-size: 0.84rem;
  font-weight: 600;
}

.advice-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.compare-grid {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.75rem;
}

@media (max-width: 640px) {
  .compare-grid {
    grid-template-columns: 1fr;
  }
  .arrow-badge {
    transform: rotate(90deg);
    justify-self: center;
  }
}

.box-high {
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 14px;
  padding: 0.85rem 1rem;
}

.box-low {
  background-color: #ecfdf5;
  border: 1px solid #a7f3d0;
  border-radius: 14px;
  padding: 0.85rem 1rem;
}

.box-tag {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 700;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  margin-bottom: 0.4rem;
}

.high-tag {
  background-color: #fee2e2;
  color: #991b1b;
}

.low-tag {
  background-color: #d1fae5;
  color: #065f46;
}

.item-title {
  font-size: 1rem;
  font-weight: 800;
  color: #111827;
  margin-bottom: 0.25rem;
}

.item-meta {
  font-size: 0.8rem;
  color: #4b5563;
}

.arrow-badge {
  font-size: 1.1rem;
  font-weight: 800;
  color: #059669;
  padding: 0 0.2rem;
}

.metrics-bar {
  margin-top: 0.85rem;
  background-color: #f9fafb;
  border-radius: 14px;
  padding: 0.75rem 1rem;
  display: flex;
  justify-content: space-around;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.metric-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
}

.metric-label {
  font-size: 0.76rem;
  color: #6b7280;
  font-weight: 600;
}

.metric-green {
  font-size: 0.98rem;
  font-weight: 800;
  color: #047857;
}

.metric-brown {
  font-size: 0.98rem;
  font-weight: 800;
  color: #3e2723;
}

.metric-divider {
  width: 1px;
  height: 30px;
  background-color: #e5e7eb;
}

.card-footer {
  margin-top: 0.85rem;
  padding-top: 0.75rem;
  border-top: 1px solid #f3f4f6;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.reason-text {
  margin: 0;
  font-size: 0.82rem;
  color: #4b5563;
  flex: 1;
  min-width: 200px;
}

.action-btn {
  background-color: #059669;
  color: #ffffff;
  border: none;
  padding: 0.5rem 0.95rem;
  border-radius: 10px;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.action-btn.added {
  background-color: #3e2723;
  color: #fef3c7;
}

.empty-card {
  text-align: center;
  padding: 2rem 1rem;
}

.primary-btn {
  background-color: #059669;
  color: #ffffff;
  border: none;
  padding: 0.6rem 1.2rem;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
}
</style>