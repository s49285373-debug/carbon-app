<template>
  <div class="advice-page">
    <!-- 頂部導覽列 -->
    <header class="advice-top-bar">
      <button class="nav-btn" @click="$router.push('/ledger')">
        &lt; 返回碳帳本
      </button>
      <span class="nav-title">🌿 減碳建議</span>
      <button class="nav-btn" @click="$router.push('/dashboard')">
        首頁
      </button>
    </header>

    <!-- 主卡片 -->
    <main class="advice-sheet">
      <div class="sheet-banner">
        <h1>低碳替代建議</h1>
      </div>

      <div class="sheet-body">
        <div class="section-head">
          <h2 class="sub-heading">本週高碳排品項與替代建議</h2>
          <span class="total-badge">
            合計預估減碳 {{ totalReductionKg.toFixed(2) }} kg · 省下 NT$ {{ totalSavingsNtd }}
          </span>
        </div>

        <div class="table-responsive">
          <table class="advice-table">
            <thead>
              <tr>
                <th>高碳排品項</th>
                <th>建議替代</th>
                <th>預估減碳量</th>
                <th>預估省下金額</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="isLoading">
                <td colspan="4" class="empty-cell">正在彙整碳排明細...</td>
              </tr>
              <tr v-else-if="adviceRows.length === 0">
                <td colspan="4" class="empty-cell">目前尚無碳排明細資料</td>
              </tr>
              <tr v-else v-for="row in adviceRows" :key="row.id">
                <td class="col-item">{{ row.high_carbon_item }}</td>
                <td class="col-alt">{{ row.suggested_alternative }}</td>
                <td class="col-num">{{ Number(row.estimated_reduction_kg).toFixed(2) }} kg</td>
                <td class="col-money">NT$ {{ row.estimated_savings_ntd }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://carbon-backend-production-fcf9bbe5.up.railway.app'
).replace(/\/+$/, '')

const isLoading = ref(false)
const adviceRows = ref([])

// 對齊碳排明細 3 筆資料的預設基準
const LEDGER_SNAPSHOT_ROWS = [
  {
    id: 'snap-pork',
    raw_name: '國產豬肉 (150 g)',
    standard_name: '環境部 - 豬肉（台灣國產，生鮮）',
    carbon_kg: 0.98,
    qty: 1,
    amount: 45
  },
  {
    id: 'snap-tea',
    raw_name: '茉莉茶園-蘋果紅茶TR600',
    standard_name: '環境部 - 茶飲料（含糖，發酵，包裝）',
    carbon_kg: 0.53,
    qty: 1,
    amount: 25
  },
  {
    id: 'snap-noodle',
    raw_name: '(A)來一客杯麵鮮蝦魚板風味',
    standard_name: '環境部 - 速食麵（具動物性成分，含湯）',
    carbon_kg: 0.09,
    qty: 1,
    amount: 25
  }
]

const cleanItemQueryText = (text = '') => {
  return String(text || '')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const formatUnitShort = (unit = '') => {
  const u = String(unit || '').trim()
  if (!u || u === '公克' || u === '公克 (g)' || u.toLowerCase() === 'g') return 'g'
  if (u === '毫升' || u === '毫升 (ml)' || u.toLowerCase() === 'ml') return 'ml'
  if (u === '公斤' || u === '公斤 (kg)' || u.toLowerCase() === 'kg') return 'kg'
  return u
}

const isDiscountOrInvalidItem = (item) => {
  const name = String(item?.item_name || '').trim()
  const amt = Number(item?.amount || 0)
  if (!name || amt <= 0) return true
  if (item?.is_substantive === false) return true
  return /折扣|折讓|折抵|特價|調整|滿額贈|點數折/.test(name)
}

const buildIngredientQuery = (name, portion, unit) => {
  const cleanName = cleanItemQueryText(name)
  const u = String(unit || '').trim()
  const uLower = u.toLowerCase()
  const p = Number(portion || 0)

  if (/蛋/.test(cleanName) && (u === '顆' || u === '個' || u === '份' || !u)) {
    return { queryName: `${cleanName} ${p}顆`, queryQty: Math.max(0.01, p) }
  }
  if (u === '公克' || u.includes('公克') || uLower === 'g' || uLower.includes('(g)')) {
    return { queryName: `${cleanName} ${p}g`, queryQty: 1 }
  }
  if (u === '公斤' || u.includes('公斤') || uLower === 'kg' || uLower.includes('(kg)')) {
    return { queryName: `${cleanName} ${p * 1000}g`, queryQty: 1 }
  }
  if (u === '毫升' || u.includes('毫升') || uLower === 'ml' || uLower.includes('(ml)')) {
    return { queryName: `${cleanName} ${p}ml`, queryQty: 1 }
  }
  return { queryName: cleanName, queryQty: Math.max(0.01, p) }
}

const requestItemAlignment = async ({ itemName, quantity = 1, fallbackCategoryKey = 'food' }) => {
  const normalizedName = cleanItemQueryText(itemName)
  const cleanQty = Math.max(0.01, Number(quantity || 1))
  try {
    const res = await fetch(`${API_BASE_URL}/api/carbon/ai/align-item`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_name: normalizedName,
        quantity: cleanQty,
        fallback_category_key: fallbackCategoryKey
      })
    })
    if (res.ok) {
      const data = await res.json()
      const totalKg = Number(data.total_kg_co2e ?? data.kg_co2e ?? 0)
      return {
        standard_name: data.factor_name || data.standard_name || normalizedName,
        carbon_kg: Number(totalKg.toFixed(2))
      }
    }
  } catch (err) {
    console.warn('對齊碳排明細失敗：', err)
  }
  return {
    standard_name: normalizedName,
    carbon_kg: 0
  }
}

// 差額公式：預估減碳量 = 原品項碳排量 - 替代品碳排量（上限不超過原品項碳排量）
const calculateReductionKg = (originalCarbonKg, altCarbonKg) => {
  const orig = Math.max(0, Number(originalCarbonKg || 0))
  const alt = Math.max(0, Number(altCarbonKg || 0))
  return Number(Math.min(orig, Math.max(0, orig - alt)).toFixed(2))
}

// 差額公式：預估省下金額 = 原品項金額 - 替代品金額（>= 0）
const calculateSavingsNtd = (originalAmount, altAmount) => {
  const diff = Number(originalAmount || 0) - Number(altAmount || 0)
  return Math.max(0, Math.round(diff))
}

const mapDetailToAdvice = (item) => {
  const text = `${item.raw_name} ${item.standard_name}`
  const originalKg = Math.max(0, Number(item.carbon_kg || 0))
  const qty = Math.max(1, Number(item.qty || 1))
  const baseAmt = Number(item.amount || 0) > 0 ? Number(item.amount) : qty * 30

  if (/豬|豬肉/.test(text)) {
    // 替代品（板豆腐/豆干）碳排約為原肉品碳排的 25%（且不超過原碳排）
    const altCarbonKg = Math.min(originalKg, originalKg * 0.25)
    const altAmount = Math.max(0, baseAmt - 20)
    return {
      suggested_alternative: '板豆腐 / 豆干',
      estimated_reduction_kg: calculateReductionKg(originalKg, altCarbonKg),
      estimated_savings_ntd: calculateSavingsNtd(baseAmt, altAmount)
    }
  }

  if (/紅茶|綠茶|奶茶|茶|飲料|飲品/.test(text)) {
    // 替代品（自備環保杯）碳排約為原包裝茶飲的 26%
    const altCarbonKg = Math.min(originalKg, originalKg * 0.26)
    const altAmount = Math.max(0, baseAmt - 10)
    return {
      suggested_alternative: '自備環保杯',
      estimated_reduction_kg: calculateReductionKg(originalKg, altCarbonKg),
      estimated_savings_ntd: calculateSavingsNtd(baseAmt, altAmount)
    }
  }

  if (/杯麵|泡麵|速食麵|麵/.test(text)) {
    // 替代品（自煮原型麵食）碳排約為原速食麵的 55%
    const altCarbonKg = Math.min(originalKg, originalKg * 0.55)
    const altAmount = Math.max(0, baseAmt - 10)
    return {
      suggested_alternative: '自煮原型麵食',
      estimated_reduction_kg: calculateReductionKg(originalKg, altCarbonKg),
      estimated_savings_ntd: calculateSavingsNtd(baseAmt, altAmount)
    }
  }

  const altCarbonKg = Math.min(originalKg, originalKg * 0.5)
  const altAmount = Math.max(0, baseAmt - 10)
  return {
    suggested_alternative: '低碳排替代品',
    estimated_reduction_kg: calculateReductionKg(originalKg, altCarbonKg),
    estimated_savings_ntd: calculateSavingsNtd(baseAmt, altAmount)
  }
}

const loadAdviceFromLedger = async () => {
  isLoading.value = true
  const phone = (localStorage.getItem('user_phone') || '').trim()
  const detailRows = []
  const tasks = []

  let invoices = []
  if (phone) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices?phone=${encodeURIComponent(phone)}`)
      if (res.ok) {
        const result = await res.json()
        if (result?.status === 'success' && Array.isArray(result.data)) {
          invoices = result.data
        }
      }
    } catch (err) {
      console.warn('讀取發票明細失敗：', err)
    }
  }

  invoices.forEach((inv, invIdx) => {
    const items = Array.isArray(inv.items) ? inv.items : []
    items.forEach((it, itemIdx) => {
      if (isDiscountOrInvalidItem(it)) return
      const qty = Math.max(1, Number(it.quantity || 1))
      const amt = Number(it.amount || 0)
      const cleanedName = cleanItemQueryText(it.item_name)
      tasks.push(
        requestItemAlignment({
          itemName: cleanedName,
          quantity: qty,
          fallbackCategoryKey: 'living'
        }).then((aligned) => {
          detailRows.push({
            id: `inv-${inv.id || invIdx}-${itemIdx}`,
            raw_name: cleanedName,
            standard_name: aligned.standard_name,
            carbon_kg: aligned.carbon_kg,
            qty,
            amount: amt
          })
        })
      )
    })
  })

  try {
    const rawMeals = localStorage.getItem(`carbon_meal_records_${phone || 'guest'}`)
    const meals = rawMeals ? JSON.parse(rawMeals) : []
    if (Array.isArray(meals)) {
      meals.forEach((meal, mIdx) => {
        const ings = Array.isArray(meal.ingredients) ? meal.ingredients : []
        ings.forEach((ing, iIdx) => {
          const portion = Number(ing.portion_amount || 0)
          const cleanedIngName = cleanItemQueryText(ing.ingredient_name)
          if (!cleanedIngName || portion <= 0) return
          const unitLabel = ing.unit || 'g'
          const unitShort = formatUnitShort(unitLabel)
          const { queryName, queryQty } = buildIngredientQuery(cleanedIngName, portion, unitLabel)
          tasks.push(
            requestItemAlignment({
              itemName: queryName,
              quantity: queryQty,
              fallbackCategoryKey: 'food'
            }).then((aligned) => {
              detailRows.push({
                id: `meal-${meal.record_id || mIdx}-${iIdx}`,
                raw_name: `${cleanedIngName} (${portion} ${unitShort})`,
                standard_name: aligned.standard_name,
                carbon_kg: aligned.carbon_kg,
                qty: 1,
                amount: Number(ing.amount || 0)
              })
            })
          )
        })
      })
    }
  } catch (err) {
    console.warn('讀取餐點明細失敗：', err)
  }

  await Promise.all(tasks)

  const sourceRows = detailRows.length > 0 ? detailRows : LEDGER_SNAPSHOT_ROWS

  adviceRows.value = [...sourceRows]
    .sort((a, b) => Number(b.carbon_kg || 0) - Number(a.carbon_kg || 0))
    .map((item) => {
      const adv = mapDetailToAdvice(item)
      return {
        id: item.id,
        high_carbon_item: item.raw_name,
        suggested_alternative: adv.suggested_alternative,
        estimated_reduction_kg: adv.estimated_reduction_kg,
        estimated_savings_ntd: adv.estimated_savings_ntd
      }
    })

  isLoading.value = false
}

const totalReductionKg = computed(() => {
  return adviceRows.value.reduce((acc, r) => acc + Number(r.estimated_reduction_kg || 0), 0)
})

const totalSavingsNtd = computed(() => {
  return adviceRows.value.reduce((acc, r) => acc + Number(r.estimated_savings_ntd || 0), 0)
})

onMounted(() => {
  loadAdviceFromLedger()
})
</script>

<style scoped>
.advice-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #d7e6ec 0%, #eef2e6 52%, #e9dec8 100%);
  padding: 1.25rem 1rem 3rem 1rem;
  font-family: "Microsoft JhengHei", "PingFang TC", sans-serif;
  box-sizing: border-box;
}

.advice-top-bar {
  max-width: 920px;
  margin: 0 auto 1rem auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.nav-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: #2f6b3b;
}

.nav-btn {
  background-color: #ffffff;
  border: 1px solid #cbd5e1;
  color: #2f6b3b;
  font-size: 0.85rem;
  font-weight: 700;
  padding: 0.42rem 0.9rem;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);
}

.nav-btn:hover {
  background-color: #f0fdf4;
}

.advice-sheet {
  max-width: 920px;
  margin: 0 auto;
  background-color: #ffffff;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.08);
  overflow: hidden;
}

.sheet-banner {
  background-color: #dfeedf;
  padding: 1.15rem 1.5rem;
  text-align: center;
}

.sheet-banner h1 {
  margin: 0;
  font-size: 1.65rem;
  font-weight: 800;
  color: #38763d;
  letter-spacing: 0.04em;
}

.sheet-body {
  padding: 1.6rem 2rem 2.4rem 2rem;
  background-color: #ffffff;
}

@media (max-width: 600px) {
  .sheet-body {
    padding: 1.2rem 1rem 1.8rem 1rem;
  }
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.95rem;
}

.sub-heading {
  margin: 0;
  font-size: 1.12rem;
  font-weight: 800;
  color: #2f6b3b;
}

.total-badge {
  font-size: 0.82rem;
  font-weight: 700;
  color: #2f6b3b;
  background-color: #edf7ed;
  padding: 0.28rem 0.75rem;
  border-radius: 999px;
}

.table-responsive {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.advice-table {
  width: 100%;
  min-width: 520px;
  border-collapse: collapse;
  text-align: center;
  font-size: 0.96rem;
  color: #1f2937;
}

.advice-table th {
  background-color: #ededed;
  color: #111827;
  font-weight: 800;
  padding: 0.85rem 0.75rem;
  border: 1px solid #d9d9d9;
  width: 25%;
}

.advice-table td {
  padding: 0.85rem 0.75rem;
  border: 1px solid #d9d9d9;
  background-color: #ffffff;
  font-weight: 500;
}

.advice-table tbody tr:nth-child(even) td {
  background-color: #f9f9f9;
}

.col-num,
.col-money {
  font-variant-numeric: tabular-nums;
}

.empty-cell {
  color: #6b7280;
  padding: 1.5rem;
}
</style>