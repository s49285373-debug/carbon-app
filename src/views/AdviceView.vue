<template>
  <div class="advice-page">
    <div class="advice-card">
      <!-- 卡片頂部標題列 -->
      <div class="card-top-bar">
        <div class="card-title-group">
          <span class="title-icon">🌿</span>
          <h1 class="card-title">低碳替代建議</h1>
        </div>

        <div class="card-actions">
          <span class="total-badge">
            合計預估減碳 {{ totalReductionKg.toFixed(2) }} kg · 省下 NT$ {{ totalSavingsNtd }}
          </span>
          <button class="ghost-btn" @click="$router.push('/ledger')">
            &lt; 返回碳帳本
          </button>
          <button class="ghost-btn" @click="$router.push('/dashboard')">
            首頁
          </button>
        </div>
      </div>

      <!-- 分頁：本週替代建議 / 低碳購物清單（EcoSuggestion.addToShoppingList()） -->
      <div class="tab-row">
        <button class="tab-btn" :class="{ active: tab === 'advice' }" @click="tab = 'advice'">本週替代建議</button>
        <button class="tab-btn" :class="{ active: tab === 'list' }" @click="openShoppingList">
          🛒 低碳購物清單<span v-if="shoppingList.length" class="tab-count">{{ shoppingList.length }}</span>
        </button>
      </div>

      <template v-if="tab === 'advice'">
      <p class="range-note">
        彙整期間：{{ rangeText }}（依本期高碳排品項比對相似機能之低碳替代品）
      </p>

      <!-- 表格區塊 -->
      <div class="table-responsive">
        <table class="advice-table">
          <thead>
            <tr>
              <th>高碳排品項</th>
              <th>建議替代</th>
              <th>預估減碳量</th>
              <th>預估省下金額</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="5" class="empty-cell">正在彙整高碳排品項...</td>
            </tr>
            <tr v-else-if="errorMsg">
              <td colspan="5" class="empty-cell">⚠️ {{ errorMsg }}</td>
            </tr>
            <tr v-else-if="adviceRows.length === 0">
              <td colspan="5" class="empty-cell">{{ emptyMsg }}</td>
            </tr>
            <tr v-else v-for="row in adviceRows" :key="row.suggestion_id" :title="row.basis">
              <td class="col-item">
                {{ row.high_carbon_item }}
                <small class="item-sub">{{ row.date }} · {{ Number(row.original_carbon_kg).toFixed(2) }} kg</small>
              </td>
              <td class="col-alt">{{ row.suggested_alternative }}</td>
              <td class="col-num">{{ Number(row.estimated_reduction_kg).toFixed(2) }} kg</td>
              <td class="col-money">NT$ {{ row.estimated_savings_ntd }}</td>
              <td class="col-action">
                <button
                  class="list-btn"
                  :class="{ added: row.in_shopping_list }"
                  :disabled="busyId === row.suggestion_id"
                  @click="toggleShopping(row)"
                >
                  {{ row.in_shopping_list ? '✓ 已加入' : '加入購物清單' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="basis-note">💡 將滑鼠移到列上可看到估算依據；減碳量 = 原品項碳排量 − 同份量替代品碳排量（替代品係數取自標準碳排放係數庫）。</p>
      </template>

      <template v-else>
        <p class="range-note">
          清單共 {{ shoppingList.length }} 項，下次購買時改選可再減碳 {{ listReductionKg.toFixed(2) }} kg、省下約 NT$ {{ listSavingsNtd }}
        </p>
        <div v-if="listLoading" class="empty-box">讀取購物清單中...</div>
        <div v-else-if="shoppingList.length === 0" class="empty-box">購物清單是空的，可在「本週替代建議」按下「加入購物清單」</div>
        <ul v-else class="shopping-list">
          <li v-for="row in shoppingList" :key="row.suggestion_id">
            <div>
              <strong>{{ row.suggested_alternative }}</strong>
              <small class="item-sub">取代「{{ row.high_carbon_item }}」· 減碳 {{ Number(row.estimated_reduction_kg).toFixed(2) }} kg · 省 NT$ {{ row.estimated_savings_ntd }}</small>
            </div>
            <button class="list-btn remove" :disabled="busyId === row.suggestion_id" @click="toggleShopping(row)">移除</button>
          </li>
        </ul>
      </template>
    </div>

    <!-- 看完建議後再宣導一次：提醒水面下的隱形碳成本，並引導回首頁看本月進度 -->
    <div class="advice-promo">
      <CarbonIcebergCard title="🧊 別忘了水面下的隱形碳成本">
        <template #footer>
          <button type="button" class="promo-home-btn" @click="$router.push('/dashboard')">回首頁看本月減碳進度 &gt;</button>
        </template>
      </CarbonIcebergCard>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { apiFetch } from '../api'
import CarbonIcebergCard from '../components/CarbonIcebergCard.vue'

// 建議控制物件：彙整高碳排品項()、比對替代商品()、計算預估減碳量() 皆在後端執行（GET /api/advice）。
// 舊版在沒有資料時會顯示寫死的示範資料（豬肉、紅茶、杯麵），容易被誤認為真實紀錄。

const isLoading = ref(false)
const errorMsg = ref('')
const emptyMsg = ref('本週沒有可替代的高碳排品項')
const adviceRows = ref([])
const totalReductionKg = ref(0)
const totalSavingsNtd = ref(0)
const rangeText = ref('最近 7 天')
const route = useRoute()
// 從首頁「購物清單」摘要進來時（/advice?tab=list）直接打開購物清單分頁
const tab = ref(route.query.tab === 'list' ? 'list' : 'advice')
const shoppingList = ref([])
const listLoading = ref(false)
const busyId = ref(null)
const listReductionKg = computed(() => shoppingList.value.reduce((s, r) => s + Number(r.estimated_reduction_kg || 0), 0))
const listSavingsNtd = computed(() => shoppingList.value.reduce((s, r) => s + Number(r.estimated_savings_ntd || 0), 0))

const loadShoppingList = async () => {
  listLoading.value = true
  try {
    const res = await apiFetch('/api/shopping-list')
    shoppingList.value = res.data || []
  } catch (err) {
    console.warn('讀取購物清單失敗：', err)
  } finally {
    listLoading.value = false
  }
}

const openShoppingList = async () => {
  tab.value = 'list'
  await loadShoppingList()
}

// addToShoppingList()：加入（或移出）低碳購物清單
const toggleShopping = async (row) => {
  busyId.value = row.suggestion_id
  try {
    const add = !row.in_shopping_list
    const res = await apiFetch(`/api/advice/${row.suggestion_id}/shopping-list`, { method: 'POST', body: { add } })
    const target = adviceRows.value.find((r) => r.suggestion_id === row.suggestion_id)
    if (target) target.in_shopping_list = res.data.in_shopping_list
    await loadShoppingList()
  } catch (err) {
    alert(`操作失敗：${err.message}`)
  } finally {
    busyId.value = null
  }
}

const loadAdvice = async () => {
  isLoading.value = true
  errorMsg.value = ''
  try {
    const { data } = await apiFetch('/api/advice')
    adviceRows.value = data.suggestions || []
    totalReductionKg.value = Number(data.total_reduction_kg || 0)
    totalSavingsNtd.value = Number(data.total_savings_ntd || 0)
    if (data.range?.start_date) rangeText.value = `${data.range.start_date} ～ ${data.range.end_date}`
    if (data.message) emptyMsg.value = data.message
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  await loadAdvice()
  await loadShoppingList()
})
</script>

<style scoped>
.tab-row {
  display: flex;
  gap: 0.5rem;
  margin: 0.75rem 0 0.25rem;
}

.tab-btn {
  border: 1.5px solid #d1fae5;
  background: #ffffff;
  color: #065f46;
  border-radius: 999px;
  padding: 0.4rem 0.9rem;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}

.tab-btn.active {
  background: #065f46;
  border-color: #065f46;
  color: #ffffff;
}

.tab-count {
  margin-left: 0.35rem;
  background: #f59e0b;
  color: #ffffff;
  border-radius: 999px;
  padding: 0 0.4rem;
  font-size: 0.72rem;
}

.col-action {
  text-align: right;
  white-space: nowrap;
}

.list-btn {
  border: none;
  background: #059669;
  color: #ffffff;
  border-radius: 8px;
  padding: 0.35rem 0.7rem;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}

.list-btn.added {
  background: #d1fae5;
  color: #065f46;
}

.list-btn.remove {
  background: #fee2e2;
  color: #b91c1c;
}

.list-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

.shopping-list {
  list-style: none;
  padding: 0;
  margin: 0.5rem 0 0;
}

.shopping-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.7rem 0.25rem;
  border-bottom: 1px solid #e5e7eb;
  color: #111827;
}

.empty-box {
  padding: 1.5rem 0.5rem;
  text-align: center;
  color: #6b7280;
  font-size: 0.88rem;
}

.range-note,
.basis-note {
  font-size: 0.8rem;
  color: #6b7280;
  margin: 0.5rem 0;
}

.item-sub {
  display: block;
  font-size: 0.72rem;
  color: #9ca3af;
  font-weight: 400;
}

.advice-page {
  min-height: 100vh;
  background-color: #0b4f32;
  padding: 1.5rem 1.25rem 3rem 1.25rem;
  font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif;
  box-sizing: border-box;
}

.advice-card {
  max-width: 1120px;
  margin: 0 auto;
  background-color: #ffffff;
  border-radius: 22px;
  padding: 1.75rem 2.25rem 2.25rem 2.25rem;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.22);
}

@media (max-width: 640px) {
  .advice-card {
    padding: 1.25rem 1rem 1.6rem 1rem;
    border-radius: 16px;
  }
}

.card-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1.35rem;
}

.card-title-group {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.title-icon {
  font-size: 1.35rem;
}

.card-title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 800;
  color: #111827;
  letter-spacing: 0.02em;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.total-badge {
  font-size: 0.9rem;
  font-weight: 700;
  color: #1f2937;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  padding: 0.42rem 0.95rem;
  border-radius: 999px;
}

.ghost-btn {
  background-color: #f3f4f6;
  border: 1px solid #d1d5db;
  color: #1f2937;
  font-size: 0.85rem;
  font-weight: 700;
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  cursor: pointer;
}

.ghost-btn:hover {
  background-color: #e5e7eb;
}

.table-responsive {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.advice-table {
  width: 100%;
  min-width: 600px;
  border-collapse: collapse;
  text-align: center;
  font-size: 1rem;
  color: #111827;
}

.advice-table thead th {
  background-color: #f3f4f6;
  color: #1f2937;
  font-weight: 700;
  padding: 0.95rem 1rem;
  border-bottom: 1px solid #e5e7eb;
  width: 25%;
}

.advice-table tbody td {
  padding: 1.25rem 1rem;
  border-bottom: 1px solid #e5e7eb;
  background-color: #ffffff;
  font-weight: 500;
}

.advice-table tbody tr:last-child td {
  border-bottom: none;
}

.col-item {
  font-weight: 700;
  color: #111827;
}

.col-num,
.col-money {
  font-variant-numeric: tabular-nums;
}

.empty-cell {
  color: #6b7280;
  padding: 1.75rem;
}
.advice-promo { max-width: 560px; margin: 1.2rem auto 0; }
.promo-home-btn { align-self: center; border: none; background: #059669; color: #fff; font-weight: 700; border-radius: 999px; padding: 0.55rem 1.2rem; cursor: pointer; }
</style>