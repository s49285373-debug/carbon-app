<template>
  <div class="admin-page">
    <header class="admin-header">
      <div>
        <h1>系統管理者後台</h1>
        <p class="sub">{{ nickname }}（管理者）</p>
      </div>
      <div class="header-actions">
        <button class="ghost-btn" @click="$router.push('/member')">會員設定</button>
        <button class="ghost-btn danger" @click="logout">登出</button>
      </div>
    </header>

    <nav class="tab-bar">
      <button
        v-for="t in TABS"
        :key="t.key"
        class="tab-btn"
        :class="{ active: tab === t.key }"
        @click="switchTab(t.key)"
      >
        {{ t.label }}
        <span v-if="t.key === 'review' && pendingCount > 0" class="tab-badge">{{ pendingCount }}</span>
      </button>
    </nav>

    <p v-if="message" :class="['msg', isError ? 'msg-error' : 'msg-success']">{{ message }}</p>

    <!-- 4.2.1.1 審核語意對齊結果 -->
    <section v-if="tab === 'review'" class="panel">
      <div class="filter-row">
        <label>狀態
          <select v-model="reviewStatus" @change="loadReview">
            <option value="pending">待確認</option>
            <option value="corrected">已修正</option>
            <option value="confirmed">已確認</option>
            <option value="all">全部</option>
          </select>
        </label>
        <label>起始日 <input type="date" v-model="reviewStart" /></label>
        <label>結束日 <input type="date" v-model="reviewEnd" /></label>
        <button class="primary-btn" @click="loadReview">查詢</button>
        <label class="remember-toggle">
          <input type="checkbox" v-model="rememberCorrection" />
          修正後寫入校正記憶（相同品名之後自動套用）
        </label>
      </div>

      <!-- 審核不是強制的：待確認品項已用估算值計入碳帳本，有空再批次確認或逐筆修正即可 -->
      <div v-if="reviewStatus === 'pending'" class="batch-row">
        <span class="muted-inline">
          待確認品項已以估算值計入使用者的碳帳本，不審核也不影響使用；有空時可批次確認，或只修正明顯對錯的品項。
        </span>
        <div class="batch-actions">
          <button class="ghost-btn" :disabled="batchBusy || selectedIds.length === 0" @click="batchConfirm(false)">
            確認勾選（{{ selectedIds.length }}）
          </button>
          <button class="ghost-btn" :disabled="batchBusy || selectedIds.length === 0" @click="removeRows(selectedIds)">
            刪除勾選（{{ selectedIds.length }}）
          </button>
          <button class="primary-btn" :disabled="batchBusy || reviewRows.length === 0" @click="batchConfirm(true)">
            {{ batchBusy ? '處理中...' : '全部確認' }}
          </button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th v-if="reviewStatus === 'pending'" class="check-col">
                <input type="checkbox" :checked="allSelected" @change="toggleAll($event.target.checked)" title="全選" />
              </th>
              <th>原始品名</th>
              <th>目前對齊</th>
              <th>信心分數</th>
              <th>狀態</th>
              <th>修正（候選係數）</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading.review"><td :colspan="reviewCols" class="empty">載入中...</td></tr>
            <tr v-else-if="reviewRows.length === 0"><td :colspan="reviewCols" class="empty">沒有符合條件的推估紀錄</td></tr>
            <tr v-for="row in reviewRows" :key="row.record_id">
              <td v-if="reviewStatus === 'pending'" class="check-col">
                <input type="checkbox" :value="row.record_id" v-model="selectedIds" />
              </td>
              <td>
                {{ row.raw_item_name }}
                <small class="muted">{{ row.date }} · {{ row.source_kind === 'invoice' ? '發票' : '餐點' }}</small>
              </td>
              <td>
                {{ row.standard_name }}
                <small class="muted">{{ row.total_carbon.toFixed(3) }} kg CO₂e</small>
              </td>
              <td>
                <span class="conf" :class="row.confidence < reviewThreshold || row.is_estimated ? 'low' : 'ok'">
                  {{ row.confidence.toFixed(2) }}<template v-if="row.is_estimated">（估算）</template>
                </span>
              </td>
              <td>{{ STATUS_LABEL[row.audit_status] || row.audit_status }}</td>
              <td>
                <select v-model="reviewChoice[row.record_id]" class="factor-select">
                  <option value="">— 確認原結果 —</option>
                  <optgroup v-if="row.candidates.length" label="向量檢索候選（前三筆）">
                    <option v-for="c in row.candidates" :key="'c' + c.factor_code" :value="c.factor_code">
                      {{ c.factor_name }}（{{ c.kg_co2e }} / {{ c.declared_unit }}）
                    </option>
                  </optgroup>
                  <optgroup label="全部標準係數">
                    <option v-for="f in factorList" :key="f.factor_code" :value="f.factor_code">
                      {{ f.factor_name }}（{{ f.kg_co2e }} / {{ f.declared_unit }}）
                    </option>
                  </optgroup>
                </select>
                <!-- 前三筆候選直接列出，不必打開下拉選單也能比較；點一下即選取 -->
                <ul v-if="row.candidates.length" class="cand-list">
                  <li
                    v-for="(c, i) in row.candidates"
                    :key="'l' + c.factor_code"
                    :class="{ picked: reviewChoice[row.record_id] === c.factor_code }"
                    @click="reviewChoice[row.record_id] = c.factor_code"
                  >
                    {{ i + 1 }}. {{ c.factor_name }}
                    <span class="cand-sim">相似度 {{ Number(c.similarity || 0).toFixed(2) }}</span>
                  </li>
                </ul>
                <small v-else class="muted cand-none">查無相近候選，請從下拉選單的全部係數中挑選</small>
              </td>
              <td>
                <button class="primary-btn small" :disabled="savingId === row.record_id" @click="decide(row)">
                  {{ savingId === row.record_id ? '處理中' : '確認修正' }}
                </button>
                <button class="delete-btn" :disabled="savingId !== null || batchBusy" @click="removeRows([row.record_id])">
                  刪除
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 4.2.1.3 維護標準碳排放係數 -->
    <section v-if="tab === 'factors'" class="panel">
      <div class="factor-layout">
        <div>
          <div class="filter-row">
            <input v-model="factorQuery" placeholder="搜尋品名或代碼" class="search-input" @keyup.enter="loadFactors" />
            <select v-model="factorCategory" @change="loadFactors">
              <option value="">全部類別</option>
              <option v-for="(label, key) in categories" :key="key" :value="key">{{ label }}</option>
            </select>
            <button class="primary-btn" @click="loadFactors">搜尋</button>
            <button class="ghost-btn" @click="newFactor">＋ 新增係數</button>
          </div>
          <div class="table-wrap tall">
            <table class="data-table">
              <thead>
                <tr><th>係數編號</th><th>標準品名</th><th>類別</th><th>單位碳係數</th><th>隱形碳係數</th><th>資料來源</th></tr>
              </thead>
              <tbody>
                <tr v-if="loading.factors"><td colspan="6" class="empty">載入中...</td></tr>
                <tr
                  v-for="f in factorList"
                  :key="f.factor_code"
                  class="clickable"
                  :class="{ selected: editing.factor_code === f.factor_code }"
                  @click="editFactor(f)"
                >
                  <td class="mono">{{ f.factor_code }}</td>
                  <td>{{ f.factor_name }}</td>
                  <td>{{ f.category_label }}</td>
                  <td>{{ f.kg_co2e }} / {{ f.declared_unit }}</td>
                  <td>{{ f.hidden_supply_kg_co2e ?? '—' }}</td>
                  <td class="muted">{{ f.source }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <form class="factor-form" @submit.prevent="saveFactor">
          <h3>{{ editing.factor_code ? `編輯 ${editing.factor_code}` : '新增標準碳排放係數' }}</h3>
          <label>標準品名 *<input v-model="editing.factor_name" maxlength="50" required /></label>
          <label>消費類別 *
            <select v-model="editing.category_key" required>
              <option v-for="(label, key) in categories" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <div class="two-col">
            <label>功能單位<input v-model="editing.declared_unit" maxlength="30" placeholder="公斤(kg)" /></label>
            <label>每單位公克／毫升數<input type="number" step="any" min="0.0001" v-model.number="editing.unit_to_base_gram" /></label>
          </div>
          <label class="check"><input type="checkbox" v-model="editing.is_weight_unit" /> 以重量計（公斤、公克）</label>
          <div class="two-col">
            <label>單位碳係數 *<input type="number" step="0.0001" min="0" v-model.number="editing.kg_co2e" required /></label>
            <label>隱形碳成本係數<input type="number" step="0.0001" min="0" v-model.number="editing.hidden_supply_kg_co2e" placeholder="預設 30%" /></label>
          </div>
          <label>關鍵字（以逗號分隔）<input v-model="editing.keywordsText" placeholder="豆腐,板豆腐" /></label>
          <label>資料來源<input v-model="editing.source_name" maxlength="60" /></label>
          <button class="primary-btn" type="submit" :disabled="loading.saveFactor">
            {{ loading.saveFactor ? '儲存並同步向量庫中...' : '確認儲存' }}
          </button>
        </form>
      </div>
    </section>

    <!-- 4.2.1.2 全站碳排統計數據 ＋ AI 語意對齊數據 -->
    <section v-if="tab === 'stats'" class="panel">
      <div class="filter-row">
        <label>起始日 <input type="date" v-model="statsStart" /></label>
        <label>結束日 <input type="date" v-model="statsEnd" /></label>
        <button class="primary-btn" @click="loadStats">查詢</button>
      </div>

      <template v-if="stats">
        <div class="kpi-grid">
          <div class="kpi"><span>盤查發票張數</span><strong>{{ stats.carbon.invoice_count }}</strong></div>
          <div class="kpi"><span>全站總碳排放量</span><strong>{{ stats.carbon.total_carbon_kg.toFixed(2) }} kg</strong></div>
          <div class="kpi"><span>隱形碳成本總額</span><strong>{{ stats.carbon.hidden_carbon_kg.toFixed(2) }} kg</strong></div>
          <div class="kpi"><span>平均信心分數</span><strong>{{ stats.alignment.avg_confidence }}</strong></div>
          <div class="kpi"><span>自動確認率</span><strong>{{ stats.alignment.auto_confirm_rate }}%</strong></div>
          <div class="kpi"><span>低信心估算比例</span><strong>{{ stats.alignment.estimated_ratio }}%</strong></div>
        </div>

        <div class="chart-grid">
          <div class="chart-card">
            <h4>類別碳排佔比</h4>
            <div class="donut" :style="{ background: donutStyle }"></div>
            <ul class="legend">
              <li v-for="c in stats.carbon.category_breakdown" :key="c.name">
                <span class="dot" :style="{ background: CAT_COLORS[c.name] }"></span>
                {{ c.name }} {{ c.kg.toFixed(2) }} kg（{{ c.percent }}%）
              </li>
            </ul>
          </div>

          <div class="chart-card">
            <h4>全站碳排趨勢（每日）</h4>
            <svg v-if="trendPoints.length" class="trend-svg" :viewBox="`0 0 ${trendWidth} 160`" preserveAspectRatio="none">
              <polyline :points="trendPoints.map((p) => `${p.x},${p.y}`).join(' ')" fill="none" stroke="#059669" stroke-width="3" />
              <g v-for="p in trendPoints" :key="p.date">
                <circle :cx="p.x" :cy="p.y" r="4" fill="#059669" />
                <text :x="p.x" y="155" text-anchor="middle" class="svg-label">{{ p.date.slice(5) }}</text>
              </g>
            </svg>
            <p v-else class="muted">期間內尚無資料</p>
          </div>

          <div class="chart-card">
            <h4>信心分數分布</h4>
            <div class="bar-list">
              <div v-for="h in stats.alignment.confidence_histogram" :key="h.range" class="bar-row">
                <span class="bar-label">{{ h.range }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: `${histPct(h.count)}%` }"></div></div>
                <span class="bar-val">{{ h.count }}</span>
              </div>
            </div>
          </div>

          <div class="chart-card">
            <h4>待校正之高頻品名</h4>
            <ol v-if="stats.alignment.top_pending_items.length" class="rank-list">
              <li v-for="t in stats.alignment.top_pending_items" :key="t.name">{{ t.name }}（{{ t.count }} 筆）</li>
            </ol>
            <p v-else class="muted">目前沒有待校正品項</p>
          </div>
        </div>
      </template>
    </section>

    <!-- 4.2.2.1 異常示警 -->
    <section v-if="tab === 'alerts'" class="panel">
      <div class="kpi-grid" v-if="alertSummary">
        <div class="kpi"><span>待確認品項總數</span><strong>{{ alertSummary.pending_count }}</strong></div>
        <div class="kpi"><span>目前平均信心分數</span><strong>{{ alertSummary.avg_confidence }}</strong></div>
        <div class="kpi"><span>高頻未匹配品名</span><strong class="small-text">{{ alertSummary.top_unmatched_item || '—' }}</strong></div>
      </div>
      <div class="filter-row">
        <button class="primary-btn" @click="checkAlerts">立即檢查並示警</button>
        <button class="ghost-btn" @click="switchTab('review')">前往審核</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>時間</th><th>類型</th><th>內容</th><th>待校正數</th><th>推播狀態</th></tr></thead>
          <tbody>
            <tr v-if="alertLogs.length === 0"><td colspan="5" class="empty">尚無示警紀錄</td></tr>
            <tr v-for="a in alertLogs" :key="a.alert_id">
              <td>{{ a.created_at }}</td>
              <td>{{ a.alert_type === 'low_confidence' ? '低信心累積' : a.alert_type }}</td>
              <td>{{ a.message }}</td>
              <td>{{ a.pending_count }}</td>
              <td>{{ PUSH_LABEL[a.push_status] || a.push_status }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted">推播需於後端設定 FIREBASE_CREDENTIALS_JSON，並由管理者 APP 回傳裝置 Token；未設定時僅記錄示警。</p>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { apiFetch, session, toIsoDate } from '../api'

const router = useRouter()
const route = useRoute()

const TABS = [
  { key: 'review', label: '審核語意對齊' },
  { key: 'factors', label: '標準碳係數維護' },
  { key: 'stats', label: '全站數據' },
  { key: 'alerts', label: '異常示警' }
]
const STATUS_LABEL = { pending: '待確認', corrected: '已修正', confirmed: '已確認', auto: '自動對齊' }
const PUSH_LABEL = { logged: '已記錄', sent: '已推播', failed: '推播失敗' }
const CAT_COLORS = { 食品飲料: '#10b981', 日用品: '#f59e0b', 包裝耗材: '#3b82f6' }

const nickname = session.nickname
const tab = ref(TABS.some((t) => t.key === route.query.tab) ? route.query.tab : 'review')
const message = ref('')
const isError = ref(false)
const loading = reactive({ review: false, factors: false, saveFactor: false })

const showMsg = (text, error = false) => {
  message.value = text
  isError.value = error
  if (!error) setTimeout(() => { if (message.value === text) message.value = '' }, 3000)
}

// ---- 審核 ----
const reviewStatus = ref(['pending', 'corrected', 'confirmed', 'all'].includes(route.query.status) ? route.query.status : 'pending')
const reviewStart = ref('')
const reviewEnd = ref('')
const reviewRows = ref([])
const reviewThreshold = ref(0.75)
const reviewChoice = reactive({})
const rememberCorrection = ref(true)
const savingId = ref(null)
const pendingCount = ref(0)
const selectedIds = ref([])
const batchBusy = ref(false)
const reviewCols = computed(() => (reviewStatus.value === 'pending' ? 7 : 6))
const allSelected = computed(
  () => reviewRows.value.length > 0 && selectedIds.value.length === reviewRows.value.length
)
const toggleAll = (checked) => {
  selectedIds.value = checked ? reviewRows.value.map((r) => r.record_id) : []
}

// 批次確認：沿用目前的對齊（或估算）結果
const batchConfirm = async (all) => {
  const count = all ? pendingCount.value || reviewRows.value.length : selectedIds.value.length
  if (!confirm(all ? `確定要確認全部 ${count} 筆待確認品項嗎？（沿用目前的對齊結果）` : `確定要確認勾選的 ${count} 筆品項嗎？`)) return
  batchBusy.value = true
  try {
    const res = await apiFetch('/api/admin/review/batch', {
      method: 'POST',
      body: all ? { all_pending: true } : { record_ids: selectedIds.value }
    })
    showMsg(res.message)
    selectedIds.value = []
    await loadReview()
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    batchBusy.value = false
  }
}

const loadReview = async () => {
  if (reviewStart.value && reviewEnd.value && reviewEnd.value < reviewStart.value) {
    showMsg('結束日不可早於起始日', true)
    return
  }
  loading.review = true
  try {
    const res = await apiFetch('/api/admin/review', {
      query: { status: reviewStatus.value, start_date: reviewStart.value, end_date: reviewEnd.value }
    })
    reviewRows.value = res.data
    selectedIds.value = []
    reviewThreshold.value = res.threshold
    res.data.forEach((r) => { reviewChoice[r.record_id] = '' })
    if (reviewStatus.value === 'pending' && !reviewStart.value && !reviewEnd.value) {
      pendingCount.value = res.data.length
    }
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    loading.review = false
  }
}

const decide = async (row) => {
  savingId.value = row.record_id
  try {
    const res = await apiFetch(`/api/admin/review/${row.record_id}`, {
      method: 'POST',
      body: { factor_code: reviewChoice[row.record_id] || null, remember: rememberCorrection.value }
    })
    showMsg(res.message)
    await loadReview()
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    savingId.value = null
  }
}

// 刪除錯誤品項（單筆或勾選多筆），會一併從使用者的碳帳本扣除
const removeRows = async (ids) => {
  const targets = [...ids]
  if (!targets.length || !confirm(`確定要刪除 ${targets.length} 筆品項嗎？會一併從使用者的碳帳本移除，無法復原。`)) return
  batchBusy.value = true
  let done = 0
  try {
    for (const id of targets) {
      await apiFetch(`/api/admin/review/${id}`, { method: 'DELETE' })
      done += 1
    }
    showMsg(`已刪除 ${done} 筆品項`)
  } catch (err) {
    showMsg(`已刪除 ${done} 筆，其餘失敗：${err.message}`, true)
  } finally {
    // 只看「待確認」且未篩日期時，loadReview 會重新計算待確認數
    await loadReview()
    batchBusy.value = false
  }
}

// ---- 係數維護 ----
const factorList = ref([])
const categories = ref({})
const factorQuery = ref('')
const factorCategory = ref('')
const emptyFactor = () => ({
  factor_code: '',
  factor_name: '',
  category_key: 'food',
  declared_unit: '公斤(kg)',
  unit_to_base_gram: 1000,
  is_weight_unit: true,
  kg_co2e: 0,
  hidden_supply_kg_co2e: null,
  keywordsText: '',
  source_name: '環境部產品碳足跡資訊網'
})
const editing = ref(emptyFactor())

const loadFactors = async () => {
  loading.factors = true
  try {
    const res = await apiFetch('/api/admin/factors', {
      query: { q: factorQuery.value, category_key: factorCategory.value }
    })
    factorList.value = res.data
    categories.value = res.categories
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    loading.factors = false
  }
}

const newFactor = () => { editing.value = emptyFactor() }

const editFactor = (f) => {
  editing.value = {
    factor_code: f.factor_code,
    factor_name: f.factor_name,
    category_key: f.category_key,
    declared_unit: f.declared_unit || '件',
    unit_to_base_gram: Number(f.unit_to_base_gram || 1),
    is_weight_unit: Boolean(f.is_weight_unit),
    kg_co2e: Number(f.kg_co2e),
    hidden_supply_kg_co2e: f.hidden_supply_kg_co2e,
    keywordsText: (f.keywords || []).join(','),
    source_name: f.source || ''
  }
}

// 檢查數值格式()：係數須 ≥ 0、隱形碳係數不可大於單位碳係數
const saveFactor = async () => {
  const f = editing.value
  if (!f.factor_name.trim()) return showMsg('標準品名不可空白', true)
  if (!(f.kg_co2e >= 0)) return showMsg('單位碳係數需為 ≥ 0 的數字', true)
  const hidden = f.hidden_supply_kg_co2e === '' || f.hidden_supply_kg_co2e === null ? null : Number(f.hidden_supply_kg_co2e)
  if (hidden !== null && (hidden < 0 || hidden > f.kg_co2e)) {
    return showMsg('隱形碳成本係數需介於 0 與單位碳係數之間', true)
  }
  const body = {
    factor_name: f.factor_name.trim(),
    category_key: f.category_key,
    declared_unit: f.declared_unit,
    unit_to_base_gram: Number(f.unit_to_base_gram) || 1,
    is_weight_unit: f.is_weight_unit,
    kg_co2e: Number(f.kg_co2e),
    hidden_supply_kg_co2e: hidden,
    keywords: f.keywordsText.split(/[,，]/).map((k) => k.trim()).filter(Boolean),
    source_name: f.source_name || '管理者維護'
  }
  loading.saveFactor = true
  try {
    const res = f.factor_code
      ? await apiFetch(`/api/admin/factors/${encodeURIComponent(f.factor_code)}`, { method: 'PUT', body })
      : await apiFetch('/api/admin/factors', { method: 'POST', body })
    showMsg(`${res.message}${res.vector_synced === false ? '（向量庫同步失敗，將使用關鍵字比對）' : ''}`)
    if (res.factor_code) editing.value.factor_code = res.factor_code
    await loadFactors()
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    loading.saveFactor = false
  }
}

// ---- 全站數據 ----
const statsStart = ref('')
const statsEnd = ref('')
const stats = ref(null)

const loadStats = async () => {
  if (statsStart.value && statsEnd.value && statsEnd.value < statsStart.value) {
    showMsg('結束日不可早於起始日', true)
    return
  }
  try {
    const res = await apiFetch('/api/admin/stats', { query: { start_date: statsStart.value, end_date: statsEnd.value } })
    stats.value = res.data
  } catch (err) {
    showMsg(err.message, true)
  }
}

const donutStyle = computed(() => {
  if (!stats.value) return '#e5e7eb'
  let acc = 0
  const segs = stats.value.carbon.category_breakdown.map((c) => {
    const s = acc
    acc += c.percent
    return `${CAT_COLORS[c.name]} ${s}% ${acc}%`
  })
  return acc > 0 ? `conic-gradient(${segs.join(', ')})` : 'conic-gradient(#e5e7eb 0% 100%)'
})

const trendWidth = computed(() => Math.max(320, (stats.value?.carbon.daily_series.length || 0) * 50 + 40))
const trendPoints = computed(() => {
  const list = stats.value?.carbon.daily_series || []
  const max = Math.max(...list.map((d) => d.kg), 0.1)
  return list.map((d, i) => ({ ...d, x: 24 + i * 50, y: 130 - (d.kg / max) * 110 }))
})

const histPct = (count) => {
  const max = Math.max(...(stats.value?.alignment.confidence_histogram || []).map((h) => h.count), 1)
  return Math.round((count / max) * 100)
}

// ---- 異常示警 ----
const alertSummary = ref(null)
const alertLogs = ref([])

const loadAlerts = async () => {
  try {
    const res = await apiFetch('/api/admin/alerts')
    alertSummary.value = res.summary
    alertLogs.value = res.data
    pendingCount.value = res.summary.pending_count
  } catch (err) {
    showMsg(err.message, true)
  }
}

const checkAlerts = async () => {
  try {
    const res = await apiFetch('/api/admin/alerts/check', { method: 'POST' })
    showMsg(res.data.alerted ? res.data.message : `未觸發示警（${res.data.reason || '待確認筆數未達門檻'}）`)
    await loadAlerts()
  } catch (err) {
    showMsg(err.message, true)
  }
}

const switchTab = async (key) => {
  tab.value = key
  message.value = ''
  router.replace({ query: { tab: key } })
  if (key === 'review') await Promise.all([loadReview(), factorList.value.length ? null : loadFactors()])
  if (key === 'factors') await loadFactors()
  if (key === 'stats') await loadStats()
  if (key === 'alerts') await loadAlerts()
}

const logout = () => {
  if (confirm('確定要登出系統嗎？')) {
    session.clear()
    router.push('/login')
  }
}

onMounted(() => {
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), 1)
  statsStart.value = toIsoDate(start)
  statsEnd.value = toIsoDate(end)
  switchTab(tab.value)
  loadAlerts()
})
</script>

<style scoped>
.admin-page {
  min-height: 100vh;
  background: #f0fdf4;
  color: #1f2937;
  padding: 1.5rem;
  box-sizing: border-box;
  font-family: system-ui, 'Segoe UI', 'Noto Sans TC', sans-serif;
}

.admin-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #064e3b;
  color: #ecfdf5;
  border-radius: 16px;
  padding: 1rem 1.5rem;
}

.admin-header h1 { margin: 0; font-size: 1.25rem; color: #ecfdf5; }
.sub { margin: 0.2rem 0 0; font-size: 0.85rem; color: #a7f3d0; }
.header-actions { display: flex; gap: 0.5rem; }

.tab-bar { display: flex; gap: 0.5rem; margin: 1rem 0; flex-wrap: wrap; }

.tab-btn {
  background: #fff;
  border: 1px solid #d1fae5;
  border-radius: 999px;
  padding: 0.5rem 1rem;
  cursor: pointer;
  font-weight: 600;
  color: #065f46;
  position: relative;
}

.tab-btn.active { background: #059669; color: #fff; border-color: #059669; }

.tab-badge {
  background: #f59e0b;
  color: #fff;
  border-radius: 999px;
  font-size: 0.7rem;
  padding: 0 0.45rem;
  margin-left: 0.35rem;
}

.panel { background: #fff; border-radius: 16px; padding: 1.25rem; box-shadow: 0 4px 16px rgba(6, 78, 59, 0.08); }

.filter-row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; margin-bottom: 1rem; font-size: 0.85rem; }
.filter-row input, .filter-row select, .search-input { padding: 0.45rem 0.6rem; border: 1px solid #d1d5db; border-radius: 8px; margin-left: 0.25rem; }
.remember-toggle { color: #374151; }

.primary-btn { background: #059669; color: #fff; border: none; border-radius: 8px; padding: 0.5rem 1rem; font-weight: 600; cursor: pointer; }
.primary-btn:disabled { background: #6ee7b7; cursor: not-allowed; }
.primary-btn.small { padding: 0.35rem 0.7rem; font-size: 0.8rem; }
.batch-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; margin: 0.25rem 0 0.75rem; }
.batch-actions { display: flex; gap: 0.5rem; }
.muted-inline { font-size: 0.82rem; opacity: 0.8; flex: 1 1 280px; }
.check-col { width: 2rem; text-align: center; }
.primary-btn:disabled, .ghost-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.ghost-btn { background: transparent; border: 1px solid #6ee7b7; color: inherit; border-radius: 8px; padding: 0.45rem 0.9rem; cursor: pointer; }
.panel .ghost-btn { color: #065f46; }
.delete-btn { display: block; margin: 6px auto 0; padding: 4px 14px; border: 1px solid #fca5a5; border-radius: 8px; background: #fff; color: #b91c1c; cursor: pointer; white-space: nowrap; }
.delete-btn:disabled { opacity: .5; cursor: default; }
.ghost-btn.danger { border-color: #fca5a5; color: #fecaca; }

.table-wrap { overflow-x: auto; max-height: 520px; overflow-y: auto; }
.table-wrap.tall { max-height: 640px; }
.data-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.data-table th { position: sticky; top: 0; background: #ecfdf5; text-align: left; padding: 0.6rem; color: #065f46; }
.data-table td { padding: 0.6rem; border-bottom: 1px solid #f3f4f6; vertical-align: top; }
.data-table tr.clickable { cursor: pointer; }
.data-table tr.clickable:hover, .data-table tr.selected { background: #f0fdf4; }
.empty { text-align: center; color: #9ca3af; padding: 1.5rem; }
.muted { display: block; color: #9ca3af; font-size: 0.75rem; }
.mono { font-family: ui-monospace, Consolas, monospace; }

.conf { padding: 0.15rem 0.5rem; border-radius: 999px; font-weight: 600; font-size: 0.78rem; }
.conf.ok { background: #d1fae5; color: #065f46; }
.conf.low { background: #fef3c7; color: #92400e; }

.data-table .conf, .data-table .primary-btn.small { white-space: nowrap; }
.data-table td:nth-child(5) { white-space: nowrap; }
.cand-list { list-style: none; margin: 0.4rem 0 0; padding: 0; font-size: 0.8rem; text-align: left; }
.cand-list li { padding: 0.15rem 0.4rem; border-radius: 6px; cursor: pointer; color: #374151; }
.cand-list li:hover { background: #ecfdf5; }
.cand-list li.picked { background: #d1fae5; color: #065f46; font-weight: 600; }
.cand-sim { color: #6b7280; margin-left: 0.3rem; font-weight: 400; }
.cand-none { display: block; margin-top: 0.4rem; font-size: 0.78rem; }
.factor-select { max-width: 280px; padding: 0.35rem; border: 1px solid #d1d5db; border-radius: 6px; }

.factor-layout { display: grid; grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr); gap: 1.25rem; }
.factor-form { display: flex; flex-direction: column; gap: 0.6rem; background: #f9fafb; border-radius: 12px; padding: 1rem; font-size: 0.85rem; }
.factor-form h3 { margin: 0 0 0.25rem; font-size: 1rem; color: #065f46; }
.factor-form label { display: flex; flex-direction: column; gap: 0.25rem; color: #374151; font-weight: 600; }
.factor-form label.check { flex-direction: row; align-items: center; gap: 0.4rem; font-weight: 500; }
.factor-form input, .factor-form select { padding: 0.45rem 0.6rem; border: 1px solid #d1d5db; border-radius: 8px; font-weight: 400; }
.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }

.kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.75rem; margin-bottom: 1rem; }
.kpi { background: #ecfdf5; border-radius: 12px; padding: 0.9rem; display: flex; flex-direction: column; gap: 0.3rem; }
.kpi span { font-size: 0.78rem; color: #047857; }
.kpi strong { font-size: 1.3rem; color: #064e3b; }
.kpi strong.small-text { font-size: 0.95rem; }

.chart-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; }
.chart-card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 1rem; }
.chart-card h4 { margin: 0 0 0.75rem; color: #065f46; }
.donut { width: 140px; height: 140px; border-radius: 50%; margin: 0 auto 0.75rem; -webkit-mask: radial-gradient(circle, transparent 40%, #000 41%); mask: radial-gradient(circle, transparent 40%, #000 41%); }
.legend { list-style: none; padding: 0; margin: 0; font-size: 0.82rem; }
.legend li { margin: 0.25rem 0; }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 0.35rem; }
.trend-svg { width: 100%; height: 160px; }
.svg-label { font-size: 10px; fill: #6b7280; }
.bar-list { display: flex; flex-direction: column; gap: 0.5rem; }
.bar-row { display: grid; grid-template-columns: 80px 1fr 32px; align-items: center; gap: 0.5rem; font-size: 0.8rem; }
.bar-track { background: #f3f4f6; border-radius: 999px; height: 12px; overflow: hidden; }
.bar-fill { background: #10b981; height: 100%; }
.rank-list { margin: 0; padding-left: 1.2rem; font-size: 0.85rem; }

.msg { padding: 0.6rem 0.9rem; border-radius: 8px; font-size: 0.85rem; margin: 0 0 1rem; }
.msg-success { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
.msg-error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }

@media (max-width: 860px) {
  .factor-layout { grid-template-columns: 1fr; }
}
</style>
