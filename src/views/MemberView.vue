<template>
  <div class="member-container">
    <!-- 頂部導覽列 -->
    <header class="header">
      <div class="title-area">
        <button @click="goBack" class="back-btn">&lt; 返回</button>
        <h1>會員中心 / 設定</h1>
      </div>
    </header>

    <main class="main-content">
      <div class="settings-card">
        <div class="setting-section-title">個人資料管理</div>

        <!-- 個人資料：暱稱（可編輯）、手機號碼（唯讀） -->
        <div class="form-block">
          <label class="field-label">手機號碼（帳號）</label>
          <div class="readonly-value">{{ maskedPhone }}</div>

          <label class="field-label" for="nickname-input">暱稱</label>
          <div class="inline-row">
            <input
              id="nickname-input"
              v-model="nicknameInput"
              maxlength="20"
              class="text-input"
              placeholder="1～20 個字元"
            />
            <button class="save-btn" :disabled="savingProfile" @click="saveProfile">
              {{ savingProfile ? '儲存中...' : '儲存' }}
            </button>
          </div>
        </div>

        <!-- 綁定載具條碼（表 4-1-2-1-2-2-1：/ 開頭，後接 7 碼大寫英數字或 + - .） -->
        <div class="form-block">
          <label class="field-label" for="carrier-input">手機條碼載具</label>
          <div class="inline-row">
            <input
              id="carrier-input"
              :value="carrierInput"
              @input="onCarrierInput"
              maxlength="8"
              class="text-input mono"
              placeholder="/AB12+34"
            />
            <button class="save-btn" :disabled="savingCarrier" @click="saveCarrier">
              {{ savingCarrier ? '綁定中...' : '確認綁定' }}
            </button>
          </div>
          <p class="hint-text">
            目前綁定：<strong>{{ currentCarrier || '尚未綁定' }}</strong>
            <button v-if="currentCarrier" class="link-btn" @click="removeCarrier">解除綁定</button>
          </p>
          <p class="hint-text muted">
            本期尚未串接財政部 API 自動下載明細，發票請以掃描 QR Code 或手動輸入登錄。
          </p>
        </div>

        <!-- APP 推播通知 UI：通知開關 -->
        <div class="form-block">
          <label class="field-label">推播通知</label>
          <label class="toggle-row">
            <input type="checkbox" :checked="notifyEnabled" :disabled="savingNotify" @change="toggleNotify($event.target.checked)" />
            <span>本週消費碳排超過門檻時通知我</span>
          </label>
        </div>

        <p v-if="message" :class="['msg', isError ? 'msg-error' : 'msg-success']">{{ message }}</p>

        <div class="setting-section-title mt-4">帳號安全</div>

        <div class="setting-item logout-item" @click="handleLogout">
          <div class="setting-text">
            <span class="setting-title-text text-red">登出系統</span>
            <span class="setting-desc">安全登出目前帳號並返回登入頁</span>
          </div>
          <span class="arrow text-red">&gt;</span>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiFetch, session } from '../api'

const router = useRouter()
const CARRIER_REGEX = /^\/[0-9A-Z+\-.]{7}$/

const phone = ref(session.phone)
const nicknameInput = ref(session.nickname)
const carrierInput = ref('')
const currentCarrier = ref('')
const savingProfile = ref(false)
const savingCarrier = ref(false)
const notifyEnabled = ref(true)
const savingNotify = ref(false)
const message = ref('')
const isError = ref(false)

const maskedPhone = computed(() =>
  phone.value.length === 10 ? `${phone.value.slice(0, 4)}***${phone.value.slice(7)}` : phone.value
)

const showMsg = (text, error = false) => {
  message.value = text
  isError.value = error
}

const goBack = () => router.push(session.isAdmin ? '/admin' : '/dashboard')

const loadProfile = async () => {
  try {
    const { data } = await apiFetch('/api/users/me')
    phone.value = data.phone
    nicknameInput.value = data.nickname
    currentCarrier.value = data.carrier_barcode || ''
    carrierInput.value = data.carrier_barcode || ''
    notifyEnabled.value = data.notify_enabled !== false
  } catch (err) {
    showMsg(err.message, true)
  }
}

const saveProfile = async () => {
  const nick = nicknameInput.value.trim()
  if (nick.length < 1 || nick.length > 20) {
    showMsg('暱稱需為 1～20 個字元', true)
    return
  }
  savingProfile.value = true
  try {
    const res = await apiFetch('/api/users/me', { method: 'PUT', body: { nickname: nick } })
    session.setNickname(nick)
    showMsg(res.message || '個人資料已更新')
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    savingProfile.value = false
  }
}

// 自動轉大寫並限制可用字元
const onCarrierInput = (e) => {
  carrierInput.value = e.target.value.toUpperCase().replace(/[^0-9A-Z+\-./]/g, '').slice(0, 8)
}

const saveCarrier = async () => {
  const code = carrierInput.value.trim()
  if (!CARRIER_REGEX.test(code)) {
    showMsg('載具條碼格式錯誤：需以 / 開頭，後接 7 碼大寫英數字或 + - . 符號', true)
    return
  }
  savingCarrier.value = true
  try {
    const res = await apiFetch('/api/users/me/carrier', { method: 'PUT', body: { carrier_barcode: code } })
    currentCarrier.value = res.data.carrier_barcode
    showMsg(res.message)
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    savingCarrier.value = false
  }
}

const removeCarrier = async () => {
  if (!confirm('確定要解除載具條碼綁定嗎？')) return
  try {
    const res = await apiFetch('/api/users/me/carrier', { method: 'DELETE' })
    currentCarrier.value = ''
    carrierInput.value = ''
    showMsg(res.message)
  } catch (err) {
    showMsg(err.message, true)
  }
}

const toggleNotify = async (enabled) => {
  savingNotify.value = true
  try {
    await apiFetch('/api/users/me/notify', { method: 'PUT', body: { notify_enabled: enabled } })
    notifyEnabled.value = enabled
    showMsg(enabled ? '已開啟每週高碳排通知' : '已關閉每週高碳排通知')
  } catch (err) {
    showMsg(err.message, true)
  } finally {
    savingNotify.value = false
  }
}

const handleLogout = () => {
  if (confirm('確定要登出系統嗎？')) {
    session.clear()
    router.push('/login')
  }
}

onMounted(loadProfile)
</script>

<style scoped>
/* 頁面整體深綠色系背景 */
.member-container {
  min-height: 100vh;
  background-color: #064e3b;
  color: #f3f4f6;
  padding: 2rem 1.5rem;
  font-family: sans-serif;
  box-sizing: border-box;
}

/* 頂部導覽列 */
.header {
  max-width: 600px;
  margin: 0 auto 1.5rem auto;
  display: flex;
  align-items: center;
  background-color: #3e2723;
  border: 1px solid #5d4037;
  padding: 1rem 1.5rem;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
}

.title-area {
  display: flex;
  align-items: center;
  gap: 1rem;
  width: 100%;
}

.back-btn {
  background-color: #8d6e63;
  color: white;
  border: none;
  padding: 0.35rem 0.8rem;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 500;
  transition: background 0.2s;
}

.back-btn:hover {
  background-color: #6d4c41;
}

.title-area h1 {
  font-size: 1.1rem;
  font-weight: bold;
  color: #efebe9;
  margin: 0;
}

/* 主要內容卡片 */
.main-content {
  max-width: 600px;
  margin: 0 auto;
}

.settings-card {
  background-color: #ffffff;
  color: #1f2937;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
  overflow: hidden;
  padding: 0.5rem 0;
}

.setting-section-title {
  font-size: 0.85rem;
  font-weight: bold;
  color: #6b7280;
  padding: 1rem 1.5rem 0.5rem 1.5rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.mt-4 {
  margin-top: 1rem;
  border-top: 1px solid #f3f4f6;
}

.setting-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  cursor: pointer;
  border-bottom: 1px solid #f3f4f6;
  transition: background-color 0.15s;
}

.setting-item:hover {
  background-color: #f9fafb;
}

.setting-text {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.setting-title-text {
  font-size: 0.95rem;
  font-weight: 600;
  color: #1f2937;
}

.setting-desc {
  font-size: 0.78rem;
  color: #6b7280;
}

.arrow {
  font-size: 1rem;
  color: #9ca3af;
  font-weight: bold;
}

.logout-item {
  border-bottom: none;
}

.text-red {
  color: #dc2626 !important;
}

.form-block {
  padding: 0.75rem 1.5rem 1rem;
  border-bottom: 1px solid #f3f4f6;
}

.field-label {
  display: block;
  font-size: 0.85rem;
  font-weight: 600;
  color: #374151;
  margin: 0.5rem 0 0.35rem;
}

.readonly-value {
  font-size: 0.95rem;
  color: #111827;
  padding: 0.4rem 0;
}

.inline-row {
  display: flex;
  gap: 0.5rem;
}

.text-input {
  flex: 1;
  padding: 0.6rem 0.8rem;
  border: 1px solid #d1d5db;
  border-radius: 10px;
  font-size: 0.95rem;
  color: #111827;
  background: #fff;
}

.text-input.mono {
  font-family: ui-monospace, Consolas, monospace;
  letter-spacing: 0.08em;
}

.save-btn {
  background-color: #059669;
  color: #fff;
  border: none;
  border-radius: 10px;
  padding: 0 1rem;
  font-weight: 600;
  cursor: pointer;
}

.save-btn:disabled {
  background-color: #6ee7b7;
  cursor: not-allowed;
}

.hint-text {
  font-size: 0.8rem;
  color: #374151;
  margin: 0.5rem 0 0;
}

.hint-text.muted {
  color: #6b7280;
}

.link-btn {
  background: none;
  border: none;
  color: #dc2626;
  cursor: pointer;
  font-size: 0.8rem;
  margin-left: 0.5rem;
}

.toggle-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  color: #374151;
  cursor: pointer;
}

.toggle-row input {
  width: 20px;
  height: 20px;
  accent-color: #059669;
}

.msg {
  margin: 0.75rem 1.5rem;
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  font-size: 0.85rem;
}

.msg-success {
  color: #047857;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
}

.msg-error {
  color: #b91c1c;
  background: #fef2f2;
  border: 1px solid #fecaca;
}
</style>