<template>
  <!-- 宣導圖：碳足跡像冰山，看得到的直接碳排只是水面上的一角，水面下是隱形碳成本 -->
  <div class="promo-card">
    <h3 v-if="title" class="promo-title">{{ title }}</h3>
    <svg class="promo-svg" viewBox="0 0 320 230" role="img" aria-label="碳足跡冰山圖：水面上是直接碳排，水面下是隱形碳成本">
      <rect x="0" y="0" width="320" height="92" fill="#e0f2fe" />
      <rect x="0" y="92" width="320" height="138" fill="#0c4a6e" />
      <path d="M0 92 Q20 86 40 92 T80 92 T120 92 T160 92 T200 92 T240 92 T280 92 T320 92" fill="none" stroke="#7dd3fc" stroke-width="2" />
      <polygon points="160,22 196,92 124,92" fill="#ffffff" stroke="#bae6fd" stroke-width="2" />
      <polygon points="124,92 196,92 236,150 214,206 160,222 104,204 84,148" fill="#7dd3fc" opacity="0.85" />
      <text x="206" y="48" font-size="12" font-weight="700" fill="#0c4a6e">看得到：直接碳排</text>
      <text x="206" y="66" font-size="15" font-weight="800" fill="#0369a1">{{ directKg.toFixed(2) }} kg</text>
      <text x="160" y="150" font-size="12" font-weight="700" fill="#0c4a6e" text-anchor="middle">看不到：隱形碳成本</text>
      <text x="160" y="172" font-size="17" font-weight="800" fill="#0c4a6e" text-anchor="middle">{{ hiddenKg.toFixed(2) }} kg</text>
      <text x="160" y="190" font-size="10" fill="#0c4a6e" text-anchor="middle">生產・運輸・包裝・冷藏</text>
    </svg>
    <p class="promo-lead">
      <slot name="lead">
        每一張發票背後，除了商品本身，還有生產、運輸、包裝與冷藏等<strong>看不見的碳排</strong>。
        本月你的消費中，約有 <strong>{{ hiddenPct }}%</strong> 藏在水面下。
      </slot>
    </p>
    <ul class="promo-tips">
      <li><span>♻️</span><b>自備杯袋</b><small>少用一次性包裝</small></li>
      <li><span>🥬</span><b>在地當季</b><small>縮短運輸距離</small></li>
      <li><span>🛒</span><b>買得剛好</b><small>不囤貨不浪費</small></li>
    </ul>
    <slot name="footer" />
  </div>
</template>

<script setup>
// 首頁與低碳替代建議頁共用的宣導圖。
// 有傳入 totalKg / hiddenKg 就直接顯示；沒有傳入時自行讀取本月的碳排明細。
import { ref, computed, onMounted } from 'vue'
import { apiFetch, toIsoDate } from '../api'

const props = defineProps({
  title: { type: String, default: '' },
  totalKg: { type: Number, default: null },
  hiddenKg: { type: Number, default: null }
})

const fetchedTotal = ref(0)
const fetchedHidden = ref(0)

const total = computed(() => (props.totalKg ?? fetchedTotal.value) || 0)
const hiddenKg = computed(() => (props.hiddenKg ?? fetchedHidden.value) || 0)
const directKg = computed(() => Math.max(total.value - hiddenKg.value, 0))
const hiddenPct = computed(() => (total.value > 0 ? Math.round((hiddenKg.value / total.value) * 100) : 0))

onMounted(async () => {
  if (props.totalKg !== null && props.hiddenKg !== null) return
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  try {
    const result = await apiFetch(`/api/ledger/details?start_date=${toIsoDate(start)}&end_date=${toIsoDate(now)}`)
    let t = 0
    let h = 0
    for (const r of result?.data || []) {
      t += Number(r.total_carbon || 0)
      h += Number(r.hidden_carbon || 0)
    }
    fetchedTotal.value = t
    fetchedHidden.value = h
  } catch (err) {
    console.warn('讀取本月碳排失敗：', err)
  }
})
</script>

<style scoped>
.promo-card { background: #fff; border-radius: 18px; padding: 1rem 1.1rem 1.1rem; display: flex; flex-direction: column; gap: 0.75rem; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12); color: #1f2937; }
.promo-title { margin: 0; font-size: 1.05rem; color: #065f46; text-align: center; }
.promo-svg { width: 100%; height: auto; border-radius: 14px; display: block; }
.promo-lead { margin: 0; font-size: 0.88rem; line-height: 1.7; color: #374151; text-align: left; }
.promo-lead :deep(strong) { color: #0369a1; }
.promo-tips { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; }
.promo-tips li { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; padding: 0.6rem 0.3rem; border-radius: 12px; background: #f0fdf4; }
.promo-tips span { font-size: 1.3rem; }
.promo-tips b { font-size: 0.85rem; color: #065f46; }
.promo-tips small { font-size: 0.7rem; color: #6b7280; }
</style>
