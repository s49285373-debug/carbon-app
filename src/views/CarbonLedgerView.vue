<template>
  <div class="ledger-container">
    <!-- 頂部導覽列 -->
    <header class="ledger-top-bar">
      <button class="back-btn" @click="$router.push('/dashboard')">
        &lt; 返回帳本
      </button>
      <span class="bar-title">🌱 個人碳帳本</span>
      <button class="advice-shortcut-btn" @click="$router.push('/advice')">
        減碳建議 &gt;
      </button>
    </header>

    <main class="ledger-main">
      <!-- 1. 選擇查看碳排時間區段 -->
      <section class="filter-card">
        <div class="period-mode-tabs">
          <button
            v-for="mode in ['week', 'month', 'custom']"
            :key="mode"
            class="mode-tab-btn"
            :class="{ active: rangeMode === mode }"
            @click="switchRangeMode(mode)"
          >
            {{ mode === 'week' ? '本週' : mode === 'month' ? '本月' : '自訂區間' }}
          </button>
        </div>

        <div class="date-range-row">
          <div class="date-input-group">
            <label>起始日期</label>
            <input type="date" v-model="startDate" class="date-control" />
          </div>
          <span class="range-sep">～</span>
          <div class="date-input-group">
            <label>結束日期</label>
            <input type="date" v-model="endDate" class="date-control" />
          </div>
          <button class="query-btn" @click="applyDateFilter">查詢</button>
        </div>
        <p v-if="rangeErrorMsg" class="range-error-text">⚠️ {{ rangeErrorMsg }}</p>
      </section>

      <!-- 數據呈現細分：總覽／類別佔比／碳排趨勢／碳排明細，一次只顯示一個區塊 -->
      <nav class="ledger-tabs" role="tablist">
        <button
          v-for="t in LEDGER_VIEWS"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="activeView === t.key"
          :class="['ledger-tab', { active: activeView === t.key }]"
          @click="setView(t.key)"
        >
          <span class="tab-icon">{{ t.icon }}</span>{{ t.label }}
        </button>
      </nav>

      <!-- 2. 摘要指標卡片（總碳排、家庭用電、高碳排 / 低碳排） -->
      <section v-show="activeView === 'overview'" class="summary-stack">
        <div class="kpi-card highlight-green">
          <span class="kpi-label">區間總碳排放量</span>
          <strong class="kpi-value">{{ totalCarbonKg.toFixed(2) }} <small>kg CO₂e</small></strong>
          <span class="kpi-sub">含隱形碳成本 {{ hiddenCarbonKg.toFixed(2) }} kg</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">相當於家庭用電</span>
          <strong class="kpi-value elec-val">{{ equivalentElectricityKwh }} <small>度</small></strong>
          <span class="kpi-sub">依經濟部能源署電力排碳係數 {{ ELECTRICITY_FACTOR }} kg CO₂e/度 換算</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">高碳排 / 低碳排</span>
          <strong class="kpi-value alert-val">{{ highCarbonItemCount }} <small>項</small></strong>
          <span class="kpi-sub">單項 ≥ {{ summary.high_carbon_threshold_kg ?? 0.5 }} kg 為高碳排；低碳排 {{ lowCarbonItemCount }} 項</span>
        </div>
      </section>

      <!-- 無資料提示 -->
      <section v-if="filteredCarbonRecords.length === 0 && activeView !== 'overview'" class="empty-card">
        <p>{{ isLoading ? '正在彙整碳足跡數據...' : '所選時間區段內尚無發票或餐點碳排紀錄' }}</p>
        <button class="primary-btn" @click="$router.push('/dashboard')">前往掃描發票或新增餐點</button>
      </section>

      <template v-else>
        <!-- 3. 消費類別碳排佔比 -->
        <section v-show="activeView === 'category'" class="chart-card">
          <div class="card-header-row">
            <h3>📊 消費類別碳排佔比</h3>
            <span class="badge-pill">共 {{ filteredCarbonRecords.length }} 筆明細</span>
          </div>

          <div class="pie-layout">
            <div class="donut-chart" :style="{ background: donutGradientStyle }">
              <div class="donut-hole">
                <span class="hole-title">總碳排</span>
                <strong class="hole-val">{{ totalCarbonKg.toFixed(1) }} kg</strong>
              </div>
            </div>

            <div class="pie-legend-list">
              <div
                v-for="cat in categoryBreakdown"
                :key="cat.name"
                class="legend-item"
              >
                <div class="legend-left">
                  <span class="color-dot" :style="{ backgroundColor: cat.color }"></span>
                  <span class="legend-name">{{ cat.name }}</span>
                </div>
                <div class="legend-right">
                  <strong>{{ cat.kg.toFixed(2) }} kg</strong>
                  <span class="legend-pct">({{ cat.percent }}%)</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 4. 碳排週比較與每日趨勢 -->
        <section v-show="activeView === 'trend'" class="chart-card">
          <div class="card-header-row">
            <h3>📈 碳排週比較與每日趨勢</h3>
          </div>

          <div class="trend-switch-row">
            <button
              type="button"
              class="trend-tab-btn"
              :class="{ active: trendView === 'weekly' }"
              @click="trendView = 'weekly'"
            >
              各週長條圖
            </button>
            <button
              type="button"
              class="trend-tab-btn"
              :class="{ active: trendView === 'daily' }"
              @click="trendView = 'daily'"
            >
              每日折線圖
            </button>
          </div>

          <!-- 各週長條圖 -->
          <div v-if="trendView === 'weekly'" class="weekly-bars-grid">
            <div v-for="wk in weeklySeries" :key="wk.label" class="week-col">
              <span class="week-val">{{ wk.kg.toFixed(1) }}</span>
              <div class="week-track">
                <div
                  class="week-fill"
                  :style="{ height: `${wk.heightPct}%` }"
                ></div>
              </div>
              <span class="week-label">{{ wk.label }}</span>
            </div>
          </div>

          <!-- 每日折線圖 -->
          <div v-else class="daily-line-box">
            <svg
              class="daily-line-svg"
              :viewBox="`0 0 ${Math.max(360, dailySeries.length * 56)} 180`"
              preserveAspectRatio="none"
            >
              <line
                x1="24"
                y1="145"
                :x2="Math.max(336, dailySeries.length * 56 - 24)"
                y2="145"
                stroke="#e5e7eb"
                stroke-width="1.5"
              />
              <polyline
                v-if="dailyPoints.length > 1"
                fill="none"
                stroke="#059669"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                :points="dailyPolylinePoints"
              />
              <g v-for="pt in dailyPoints" :key="pt.date">
                <circle :cx="pt.x" :cy="pt.y" r="4.5" fill="#059669" />
                <text :x="pt.x" :y="pt.y - 10" text-anchor="middle" class="svg-val-text">
                  {{ pt.kg.toFixed(2) }}
                </text>
                <text :x="pt.x" y="166" text-anchor="middle" class="svg-date-text">
                  {{ pt.shortDate }}
                </text>
              </g>
            </svg>
          </div>
        </section>

        <!-- 5. 碳排明細與信心分數列表 -->
        <section v-show="activeView === 'detail'" class="chart-card">
          <div class="card-header-row">
            <h3>🧾 碳排明細與 AI 語意對齊依據</h3>
            <label class="only-est-toggle">
              <input type="checkbox" v-model="onlyLowConfidence" />
              <span>僅看估算品項 (&lt;{{ CONFIDENCE_THRESHOLD }})</span>
            </label>
          </div>

          <div class="detail-table-wrap">
            <table class="carbon-detail-table">
              <thead>
                <tr>
                  <th class="col-raw">原始品名</th>
                  <th class="col-std">對齊標準名稱</th>
                  <th class="col-num">碳係數</th>
                  <th class="col-num">碳排量</th>
                  <th class="col-conf">信心分數</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in displayedDetailRows"
                  :key="row.uid"
                  class="clickable-row"
                  @click="selectedDetailRow = row"
                >
                  <td class="col-raw">
                    <div class="raw-name">{{ row.raw_name }}</div>
                    <small class="source-mini">{{ row.date }} · {{ row.source_badge }}</small>
                  </td>
                  <td class="col-std">
                    {{ row.standard_name }}
                    <small v-if="factorKind(row) === 'none'" class="factor-tag tag-none">無對應係數・類別平均估算</small>
                    <small v-else-if="factorKind(row) === 'ext'" class="factor-tag tag-ext">文獻推估</small>
                  </td>
                  <td class="num-col">{{ Number(row.unit_factor || 0).toFixed(2) }}</td>
                  <td class="num-col"><strong>{{ Number(row.carbon_kg || 0).toFixed(2) }}</strong> kg</td>
                  <td class="col-conf">
                    <span
                      class="conf-badge"
                      :class="isRowEstimated(row) ? 'is-estimated' : 'is-verified'"
                      :title="row.audit_status === 'corrected' ? '已由管理者校正' : row.audit_status === 'pending' ? '估算值，已計入碳帳本' : ''"
                    >
                      {{ Number(row.confidence || 0).toFixed(2) }}
                      <template v-if="isRowEstimated(row)"> 估算</template>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="table-hint">💡 點擊任一列可查看該品項的係數來源說明</p>
        </section>
      </template>
    </main>

    <!-- 係數來源說明彈窗（查詢係數來源()；一般民眾僅能查看，校正由管理者審核） -->
    <div v-if="selectedDetailRow" class="modal-overlay" @click.self="selectedDetailRow = null">
      <div class="modal-card">
        <h4>🔍 係數來源說明</h4>

        <div class="info-box">
          <p><strong>原始品名：</strong>{{ selectedDetailRow.raw_name }}（計算基數：{{ selectedDetailRow.effective_quantity }} {{ selectedDetailRow.declared_unit }}）</p>
          <p><strong>目前對齊：</strong>{{ selectedDetailRow.standard_name }}</p>
          <p v-if="factorKind(selectedDetailRow) === 'none'" class="warn-tag">
            ⚠️ 係數庫中找不到對應品項，暫以「{{ selectedDetailRow.category_label || '類別' }}」平均值估算（信心分數 0.00）
          </p>
          <p v-else-if="factorKind(selectedDetailRow) === 'ext'" class="warn-tag">
            📚 環境部係數庫無此品項，採國際文獻原料組成推估的補充係數
          </p>
          <p><strong>單位碳係數：</strong>{{ Number(selectedDetailRow.unit_factor || 0).toFixed(4) }} kg CO₂e / {{ selectedDetailRow.declared_unit }}</p>
          <p><strong>推估碳排量：</strong>{{ Number(selectedDetailRow.carbon_kg || 0).toFixed(4) }} kg CO₂e（隱形碳：{{ Number(selectedDetailRow.hidden_carbon_cost_kg || 0).toFixed(4) }} kg）</p>
          <p>
            <strong>信心分數：</strong>{{ Number(selectedDetailRow.confidence || 0).toFixed(2) }}
            <span v-if="isRowEstimated(selectedDetailRow)" class="warn-tag">
              （低於 {{ CONFIDENCE_THRESHOLD }} 或屬估算品項）
            </span>
          </p>
          <p><strong>係數來源：</strong>{{ selectedDetailRow.factor_source }}</p>
          <p v-if="selectedDetailRow.basis"><strong>計算依據：</strong>{{ selectedDetailRow.basis }}</p>
        </div>

        <div class="review-note" :class="{ warn: isRowEstimated(selectedDetailRow) }">
          <template v-if="selectedDetailRow.audit_status === 'corrected'">✅ 此筆已由管理者審核校正</template>
          <template v-else-if="selectedDetailRow.audit_status === 'pending'">
            ℹ️ 此筆為估算或低信心品項，估算值已計入碳帳本；若管理者日後校正係數，碳排會自動更新
          </template>
          <template v-else-if="factorKind(selectedDetailRow) === 'ext'">此筆已由文獻推估補充係數自動對齊</template>
          <template v-else>此筆已由標準碳排放係數庫自動對齊</template>
        </div>

        <div class="modal-actions">
          <button class="primary-btn" @click="selectedDetailRow = null">關閉</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { apiFetch, toIsoDate } from '../api'

// 數據呈現細分為四個區塊；網址帶 ?view= 可直接開啟指定區塊（例：/ledger?view=detail）
const LEDGER_VIEWS = [
  { key: 'overview', label: '總覽', icon: '📋' },
  { key: 'category', label: '類別佔比', icon: '📊' },
  { key: 'trend', label: '碳排趨勢', icon: '📈' },
  { key: 'detail', label: '碳排明細', icon: '🧾' }
]
const route = useRoute()
const router = useRouter()
const activeView = ref(LEDGER_VIEWS.some((v) => v.key === route.query.view) ? route.query.view : 'overview')
const setView = (key) => {
  activeView.value = key
  router.replace({ query: { ...route.query, view: key } }).catch(() => {})
}

// 碳帳本資料一律由後端「碳排推估紀錄」彙整（GET /api/ledger、/api/ledger/details）。
// 舊版每次開啟頁面都把所有發票品項重新送去語意對齊，且餐點資料讀自瀏覽器 localStorage。

const rangeMode = ref('month')
const startDate = ref('')
const endDate = ref('')
const rangeErrorMsg = ref('')
const isLoading = ref(false)
const onlyLowConfidence = ref(false)
const trendView = ref('weekly')

const summary = ref({})
const categoryBreakdownRaw = ref([])
const weeklyRaw = ref([])
const dailySeries = ref([])
const detailRows = ref([])
const selectedDetailRow = ref(null)

const ELECTRICITY_FACTOR = computed(() => Number(summary.value.electricity_factor || 0.471))
const CONFIDENCE_THRESHOLD = computed(() => Number(summary.value.confidence_threshold || 0.75))

// 係數類型：none＝係數庫查無、以類別平均估算；ext＝文獻推估補充係數；moenv＝環境部係數
const factorKind = (row) => {
  if (!row) return ''
  const code = String(row.factor_code || '')
  if (!code) return row.is_estimated ? 'none' : ''
  if (code.startsWith('EXT-')) return 'ext'
  return 'moenv'
}

const isRowEstimated = (row) => {
  if (!row) return false
  return Boolean(row.is_estimated) || Number(row.confidence ?? 0) < CONFIDENCE_THRESHOLD.value
}

const parseIsoDateLocal = (dateStr) => {
  const [y, m, d] = String(dateStr || '').split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : null
}

const switchRangeMode = (mode) => {
  rangeMode.value = mode
  rangeErrorMsg.value = ''
  const now = new Date()
  if (mode === 'week') {
    const start = new Date(now)
    start.setDate(now.getDate() - 6)
    startDate.value = toIsoDate(start)
    endDate.value = toIsoDate(now)
    loadAll()
  } else if (mode === 'month') {
    startDate.value = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1))
    endDate.value = toIsoDate(now)
    loadAll()
  }
}

// 時間查詢控制物件：檢核時間區間()（表 4-1-1-1-3-2-1）
const applyDateFilter = () => {
  rangeErrorMsg.value = ''
  if (!startDate.value || !endDate.value) {
    rangeErrorMsg.value = '請完整選擇起始日期與結束日期'
    return
  }
  if (endDate.value < startDate.value) {
    // 舊版只顯示錯誤但仍以全部資料呈現，這裡直接停止查詢
    rangeErrorMsg.value = '結束日期不可早於起始日期'
    return
  }
  loadAll()
}

const SOURCE_LABEL = { invoice: '發票', meal: '餐點' }

const toRow = (r) => ({
  uid: `rec-${r.record_id}`,
  record_id: r.record_id,
  date: r.date,
  source_badge: SOURCE_LABEL[r.source_kind] || r.source_kind,
  raw_name: r.raw_item_name,
  effective_quantity: r.effective_units,
  category: r.display_category,
  standard_name: r.standard_name,
  factor_code: r.factor_code,
  category_label: r.category_label,
  unit_factor: r.unit_factor,
  carbon_kg: r.total_carbon,
  hidden_carbon_cost_kg: r.hidden_carbon,
  declared_unit: r.declared_unit || '件',
  confidence: r.confidence,
  is_estimated: r.is_estimated,
  audit_status: r.audit_status,
  factor_source: r.factor_source,
  basis: r.basis
})

const loadAll = async () => {
  isLoading.value = true
  rangeErrorMsg.value = ''
  const query = { start_date: startDate.value, end_date: endDate.value }
  try {
    const [ledger, details] = await Promise.all([
      apiFetch('/api/ledger', { query }),
      apiFetch('/api/ledger/details', { query })
    ])
    summary.value = ledger.data.summary || {}
    categoryBreakdownRaw.value = ledger.data.category_breakdown || []
    weeklyRaw.value = ledger.data.weekly_series || []
    dailySeries.value = (ledger.data.daily_series || []).map((d) => ({
      date: d.date,
      shortDate: d.date.slice(5),
      kg: Number(Number(d.kg).toFixed(2))
    }))
    detailRows.value = (details.data || []).map(toRow)
  } catch (err) {
    // 伺服器異常或網路中斷（例外狀況 3）
    rangeErrorMsg.value = err.message
  } finally {
    isLoading.value = false
  }
}

const filteredCarbonRecords = computed(() => detailRows.value)
const totalCarbonKg = computed(() => Number(summary.value.total_carbon_kg || 0))
const hiddenCarbonKg = computed(() => Number(summary.value.hidden_carbon_kg || 0))
// 換算用電度數()：用電度數 = 碳排 ÷ 電力排碳係數
const equivalentElectricityKwh = computed(() => Number(summary.value.electricity_kwh || 0))
const highCarbonItemCount = computed(() => Number(summary.value.high_carbon_count || 0))
const lowCarbonItemCount = computed(() => Number(summary.value.low_carbon_count || 0))

const CATEGORY_COLORS = { 食品飲料: '#10b981', 日用品: '#f59e0b', 包裝耗材: '#3b82f6' }
const categoryBreakdown = computed(() =>
  categoryBreakdownRaw.value.map((c) => ({
    name: c.name,
    kg: Number(c.kg || 0),
    percent: Number(c.percent || 0),
    color: CATEGORY_COLORS[c.name] || '#9ca3af'
  }))
)

const donutGradientStyle = computed(() => {
  let acc = 0
  const segments = categoryBreakdown.value.map((c) => {
    const start = acc
    acc += c.percent
    return `${c.color} ${start}% ${acc}%`
  })
  if (acc === 0) return 'conic-gradient(#e5e7eb 0% 100%)'
  return `conic-gradient(${segments.join(', ')})`
})

// 統計週別碳排()：後端以起始日起每 7 天一週加總
const weeklySeries = computed(() => {
  const maxKg = Math.max(...weeklyRaw.value.map((w) => Number(w.kg || 0)), 0.1)
  return weeklyRaw.value.map((w) => {
    const kg = Number(Number(w.kg || 0).toFixed(2))
    return {
      label: w.label,
      kg,
      heightPct: kg > 0 ? Math.max(12, Math.round((kg / maxKg) * 100)) : 4
    }
  })
})

const dailyPoints = computed(() => {
  const list = dailySeries.value
  if (list.length === 0) return []
  const maxKg = Math.max(...list.map((d) => d.kg), 0.1)
  return list.map((item, idx) => ({
    ...item,
    x: 28 + idx * 56,
    y: 140 - (item.kg / maxKg) * 105
  }))
})

const dailyPolylinePoints = computed(() => dailyPoints.value.map((p) => `${p.x},${p.y}`).join(' '))

const displayedDetailRows = computed(() => {
  if (!onlyLowConfidence.value) return detailRows.value
  return detailRows.value.filter((r) => isRowEstimated(r))
})

onMounted(() => {
  switchRangeMode('month')
})
</script>

<style scoped>
.ledger-container {
  min-height: 100vh;
  background-color: #064e3b;
  color: #1f2937;
  padding: 1rem 1rem 3rem 1rem;
  font-family: sans-serif;
  box-sizing: border-box;
}

.ledger-top-bar {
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
.advice-shortcut-btn {
  background: rgba(255, 255, 255, 0.12);
  border: none;
  color: #fef3c7;
  font-size: 0.85rem;
  font-weight: 600;
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  cursor: pointer;
}

.ledger-main {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.filter-card,
.chart-card,
.empty-card {
  background-color: #ffffff;
  border-radius: 20px;
  padding: 1.25rem;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}

.period-mode-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.85rem;
}

.mode-tab-btn {
  flex: 1;
  padding: 0.5rem;
  border-radius: 10px;
  border: 1px solid #d1d5db;
  background-color: #f9fafb;
  font-weight: 700;
  color: #374151;
  cursor: pointer;
}

.mode-tab-btn.active {
  background-color: #059669;
  border-color: #059669;
  color: #ffffff;
}

.date-range-row {
  display: flex;
  align-items: flex-end;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.date-input-group {
  flex: 1;
  min-width: 120px;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.date-input-group label {
  font-size: 0.78rem;
  color: #6b7280;
  font-weight: 600;
}

.date-control {
  height: 40px;
  padding: 0 0.65rem;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  font-size: 0.88rem;
  background-color: #ffffff;
  color: #111827;
}

.range-sep {
  padding-bottom: 0.55rem;
  color: #6b7280;
  font-weight: 700;
}

.query-btn {
  height: 40px;
  padding: 0 1.2rem;
  border: none;
  border-radius: 10px;
  background-color: #3e2723;
  color: #ffffff;
  font-weight: 700;
  cursor: pointer;
}

.range-error-text {
  margin: 0.6rem 0 0 0;
  font-size: 0.82rem;
  color: #dc2626;
  font-weight: 600;
}

.ledger-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  background: #fff;
  border-radius: 16px;
  padding: 8px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
}
.ledger-tab {
  border: none;
  background: transparent;
  border-radius: 10px;
  padding: 10px 6px;
  font-size: 14px;
  font-weight: 700;
  color: #4b5563;
  cursor: pointer;
  white-space: nowrap;
}
.ledger-tab:hover { background: #f0fdf4; }
.ledger-tab.active { background: #059669; color: #fff; }
.tab-icon { margin-right: 4px; }
@media (max-width: 480px) {
  .ledger-tab { font-size: 12px; padding: 8px 2px; }
  .tab-icon { display: block; margin: 0 0 2px; }
}
.summary-stack {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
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
  font-size: 1.65rem;
  font-weight: 800;
  color: #065f46;
}

.kpi-value.elec-val {
  color: #3e2723;
}

.kpi-value.alert-val {
  color: #111827;
}

.kpi-value small {
  font-size: 0.9rem;
  font-weight: 700;
}

.kpi-sub {
  font-size: 0.78rem;
  color: #6b7280;
}

.card-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 0.85rem;
}

.card-header-row h3 {
  margin: 0;
  font-size: 1.02rem;
  color: #111827;
}

.badge-pill {
  background-color: #ecfdf5;
  color: #047857;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.25rem 0.7rem;
  border-radius: 999px;
}

.pie-layout {
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.donut-chart {
  width: 150px;
  height: 150px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.donut-hole {
  width: 92px;
  height: 92px;
  background-color: #ffffff;
  border-radius: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.hole-title {
  font-size: 0.72rem;
  color: #6b7280;
}

.hole-val {
  font-size: 0.98rem;
  color: #111827;
}

.pie-legend-list {
  flex: 1;
  min-width: 210px;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.legend-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.45rem 0.75rem;
  background-color: #f9fafb;
  border-radius: 10px;
}

.legend-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.color-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.legend-name {
  font-size: 0.9rem;
  font-weight: 600;
}

.legend-pct {
  font-size: 0.8rem;
  color: #6b7280;
  margin-left: 0.3rem;
}

.trend-switch-row {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.trend-tab-btn {
  padding: 0.42rem 0.9rem;
  border-radius: 10px;
  border: 1px solid #d1d5db;
  background-color: #f9fafb;
  color: #374151;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
}

.trend-tab-btn.active {
  background-color: #059669;
  border-color: #059669;
  color: #ffffff;
}

.weekly-bars-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.75rem;
  align-items: end;
  padding-top: 0.35rem;
}

.week-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.45rem;
}

.week-val {
  font-size: 0.8rem;
  font-weight: 700;
  color: #374151;
  font-variant-numeric: tabular-nums;
}

.week-track {
  width: 100%;
  max-width: 58px;
  height: 125px;
  background-color: #f3f4f6;
  border-radius: 12px;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}

.week-fill {
  width: 100%;
  background: linear-gradient(180deg, #10b981 0%, #047857 100%);
  border-radius: 10px 10px 0 0;
  transition: height 0.25s ease;
}

.week-label {
  font-size: 0.8rem;
  color: #4b5563;
  font-weight: 600;
}

.daily-line-box {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.daily-line-svg {
  width: 100%;
  min-width: 360px;
  height: 180px;
  display: block;
}

.svg-val-text {
  font-size: 11px;
  font-weight: 700;
  fill: #065f46;
}

.svg-date-text {
  font-size: 11px;
  fill: #6b7280;
}

.only-est-toggle {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.82rem;
  color: #4b5563;
  cursor: pointer;
}

.detail-table-wrap {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.carbon-detail-table {
  width: 100%;
  min-width: 540px;
  border-collapse: collapse;
  font-size: 0.86rem;
}

.carbon-detail-table th {
  text-align: left;
  padding: 0.6rem 0.55rem;
  background-color: #f3f4f6;
  color: #374151;
  font-weight: 700;
  white-space: nowrap;
}

.carbon-detail-table td {
  padding: 0.65rem 0.55rem;
  border-bottom: 1px solid #e5e7eb;
  vertical-align: middle;
}

.col-raw {
  min-width: 120px;
  word-break: break-word;
}

.col-std {
  min-width: 130px;
  line-height: 1.4;
  word-break: break-word;
}

.col-conf {
  white-space: nowrap;
}

.clickable-row {
  cursor: pointer;
  transition: background-color 0.15s;
}

.clickable-row:hover {
  background-color: #f0fdf4;
}

.raw-name {
  font-weight: 700;
  color: #111827;
}

.source-mini {
  color: #6b7280;
  font-size: 0.74rem;
}

.num-col {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.factor-tag {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 8px;
  font-size: 11px;
  white-space: nowrap;
}
.factor-tag.tag-none {
  background: #fff4e5;
  color: #b45309;
}
.factor-tag.tag-ext {
  background: #eef4ff;
  color: #3b5bdb;
}
.conf-badge {
  display: inline-block;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  white-space: nowrap;
}

.conf-badge.is-verified {
  background-color: #d1fae5;
  color: #065f46;
}

.conf-badge.is-estimated {
  background-color: #fef3c7;
  color: #92400e;
}

.table-hint {
  margin: 0.75rem 0 0 0;
  font-size: 0.78rem;
  color: #6b7280;
}

.empty-card {
  text-align: center;
  padding: 2.5rem 1rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
}

.primary-btn {
  background-color: #059669;
  color: #ffffff;
  border: none;
  padding: 0.65rem 1.25rem;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 2000;
}

.modal-card {
  background: #ffffff;
  color: #111827;
  border-radius: 20px;
  padding: 1.4rem;
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.modal-card h4 {
  margin: 0;
  font-size: 1.08rem;
  color: #111827;
}

.info-box {
  background: #f9fafb;
  color: #1f2937;
  padding: 0.85rem;
  border-radius: 12px;
  font-size: 0.86rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.info-box p {
  margin: 0;
}

.warn-tag {
  color: #b45309;
  font-weight: 700;
}

.review-note {
  font-size: 0.85rem;
  line-height: 1.5;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: #ecfdf5;
  color: #065f46;
}

.review-note.warn {
  background: #fffbeb;
  color: #92400e;
}

.select-control {
  height: 42px;
  border-radius: 10px;
  border: 1.5px solid #cbd5e1;
  padding: 0 0.75rem;
  font-size: 0.88rem;
  background-color: #ffffff;
  color: #111827;
}

.select-control option {
  background-color: #ffffff;
  color: #111827;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}

.cancel-btn {
  background: #e5e7eb;
  color: #374151;
  border: none;
  padding: 0.65rem 1.1rem;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
}
</style>