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
                <td colspan="4" class="empty-cell">正在從碳帳本彙整高碳排品項...</td>
              </tr>
              <tr v-else-if="adviceRows.length === 0">
                <td colspan="4" class="empty-cell">碳帳本目前尚無可產生替代建議的高碳排品項</td>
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

const cleanItemQueryText = (text = '') => {
  return String(text || '')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const normalizeDateDash = (str) => {
  return String(str || '').trim().replaceAll('/', '-').slice(0, 10)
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
        carbon_kg: Number(totalKg.toFixed(4))
      }
    }
  } catch (err) {
    console.warn('對齊碳帳本品項碳排失敗：', err)
  }
  return {
    standard_name: normalizedName,
    carbon_kg: Number((cleanQty * 0.75).toFixed(4))
  }
}

const buildAlternativeFromLedgerRow = (row) => {
  const s = `${row.raw_name} ${row.standard_name}`
  const currentKg = Number(row.carbon_kg || 0)
  const qty = Math.max(1, Number(row.display_qty || 1))

  if (/牛|牛排|牛肉/.test(s)) {
    return {
      suggested_alternative: '雞肉便當',
      reduction_ratio: 0.65,
      unit_savings_ntd: 15,
      qty
    }
  }
  if (/豬|豬肉|控肉|排骨/.test(s)) {
    return {
      suggested_alternative: '板豆腐／豆干',
      reduction_ratio: 0.55,
      unit_savings_ntd: 20,
      qty
    }
  }
  if (/瓶裝|寶特瓶|紅茶|綠茶|奶茶|飲料|飲品/.test(s)) {
    return {
      suggested_alternative: '自備環保杯',
      reduction_ratio: 0.75,
      unit_savings_ntd: 30,
      qty
    }
  }
  if (/咖啡|拿鐵/.test(s)) {
    return {
      suggested_alternative: '自備杯美式咖啡',
      reduction_ratio: 0.5,
      unit_savings_ntd: 20,
      qty
    }
  }
  if (/泡麵|杯麵|麵/.test(s)) {
    return {
      suggested_alternative: '自煮原型食物／全穀麵',
      reduction_ratio: 0.45,
      unit_savings_ntd: 15,
      qty
    }
  }
  if (currentKg >= 0.5) {
    return {
      suggested_alternative: '低碳排／可重複使用替代品',
      reduction_ratio: 0.5,
      unit_savings_ntd: 20,
      qty
    }
  }
  return null
}

const loadAdviceFromLedger = async () => {
  isLoading.value = true
  const phone = (localStorage.getItem('user_phone') || '').trim()
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - 6)
  const weekStartStr = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`

  const ledgerRows = []
  const alignmentTasks = []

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
      console.warn('讀取碳帳本發票失敗：', err)
    }
  }

  invoices.forEach((inv, invIdx) => {
    const dateDash = normalizeDateDash(inv.purchase_date)
    const items = Array.isArray(inv.items) ? inv.items : []
    items.forEach((it, itemIdx) => {
      if (isDiscountOrInvalidItem(it)) return
      const qty = Math.max(1, Number(it.quantity || 1))
      const cleanedName = cleanItemQueryText(it.item_name)
      alignmentTasks.push(
        requestItemAlignment({
          itemName: cleanedName,
          quantity: qty,
          fallbackCategoryKey: 'living'
        }).then((aligned) => {
          ledgerRows.push({
            uid: `inv-${inv.id || invIdx}-${itemIdx}`,
            date: dateDash,
            raw_name: cleanedName,
            display_label: qty > 1 ? `${cleanedName} ×${qty}` : cleanedName,
            display_qty: qty,
            standard_name: aligned.standard_name,
            carbon_kg: aligned.carbon_kg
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
        const dateDash = normalizeDateDash(meal.created_date)
        const ings = Array.isArray(meal.ingredients) ? meal.ingredients : []
        ings.forEach((ing, iIdx) => {
          const portion = Number(ing.portion_amount || 0)
          const cleanedIngName = cleanItemQueryText(ing.ingredient_name)
          if (!cleanedIngName || portion <= 0) return
          const unitLabel = ing.unit || 'g'
          const { queryName, queryQty } = buildIngredientQuery(cleanedIngName, portion, unitLabel)
          alignmentTasks.push(
            requestItemAlignment({
              itemName: queryName,
              quantity: queryQty,
              fallbackCategoryKey: 'food'
            }).then((aligned) => {
              ledgerRows.push({
                uid: `meal-${meal.record_id || mIdx}-${iIdx}`,
                date: dateDash,
                raw_name: cleanedIngName,
                display_label: `${cleanedIngName} (${portion}${unitLabel})`,
                display_qty: 1,
                standard_name: aligned.standard_name,
                carbon_kg: aligned.carbon_kg
              })
            })
          )
        })
      })
    }
  } catch (err) {
    console.warn('讀取碳帳本餐點失敗：', err)
  }

  await Promise.all(alignmentTasks)

  // 優先取本週碳帳本明細；若本週無明細則取全部碳帳本明細
  const weeklyRows = ledgerRows.filter((r) => !r.date || r.date >= weekStartStr)
  const sourceRows = weeklyRows.length > 0 ? weeklyRows : ledgerRows

  const mapped = sourceRows
    .map((row) => {
      const alt = buildAlternativeFromLedgerRow(row)
      if (!alt) return null
      const reductionKg = Number((Number(row.carbon_kg || 0) * alt.reduction_ratio).toFixed(2))
      const savingsNtd = Math.round(alt.unit_savings_ntd * alt.qty)
      return {
        id: row.uid,
        high_carbon_item: row.display_label,
        suggested_alternative: alt.suggested_alternative,
        estimated_reduction_kg: reductionKg,
        estimated_savings_ntd: savingsNtd
      }
    })
    .filter(Boolean)

  // 若碳帳本明細尚未有高碳排品項，仍列出碳帳本內碳排最高的品項供參考
  if (mapped.length === 0 && sourceRows.length > 0) {
    const topRow = [...sourceRows].sort((a, b) => b.carbon_kg - a.carbon_kg)[0]
    const reductionKg = Number((Number(topRow.carbon_kg || 0) * 0.4).toFixed(2))
    adviceRows.value = [
      {
        id: topRow.uid,
        high_carbon_item: topRow.display_label,
        suggested_alternative: '低碳排替代選項',
        estimated_reduction_kg: reductionKg,
        estimated_savings_ntd: 15
      }
    ]
  } else {
    adviceRows.value = mapped
  }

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