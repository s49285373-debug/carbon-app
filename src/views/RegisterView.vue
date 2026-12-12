<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { apiFetch } from '../api'

const router = useRouter()

const phone = ref('')
const password = ref('')
const nickname = ref('')
const message = ref('')
const isSuccess = ref(false)
const submitting = ref(false)
let redirectTimer = null

const handlePhoneInput = (e) => {
  phone.value = e.target.value.replace(/\D/g, '').slice(0, 10)
}

// 檢查格式是否正確()：依表 4-1-2-1-1-2-2 APP 會員註冊資料詞彙
const validate = () => {
  if (!/^09\d{8}$/.test(phone.value)) {
    return '手機號碼格式錯誤！請輸入以 09 開頭且共 10 碼的數字（例如: 0912345678）'
  }
  if (!/^[A-Za-z0-9]{6,20}$/.test(password.value)) {
    return '密碼需為 6～20 碼英文字母或數字'
  }
  const nick = nickname.value.trim()
  if (nick.length < 1 || nick.length > 20) {
    return '暱稱需為 1～20 個字元'
  }
  return ''
}

const handleRegister = async () => {
  if (submitting.value) return
  const err = validate()
  if (err) {
    isSuccess.value = false
    message.value = err
    return
  }

  submitting.value = true
  try {
    const result = await apiFetch('/api/register', {
      method: 'POST',
      auth: false,
      body: { phone: phone.value, password: password.value, nickname: nickname.value.trim() }
    })
    isSuccess.value = true
    message.value = `${result.message || '註冊成功'}，3 秒後將跳轉至登入頁面...`
    redirectTimer = setTimeout(() => router.push('/login'), 3000)
  } catch (error) {
    isSuccess.value = false
    message.value = error.message || '註冊失敗，請檢查輸入內容。'
  } finally {
    submitting.value = false
  }
}

onBeforeUnmount(() => {
  if (redirectTimer) clearTimeout(redirectTimer)
})
</script>

<template>
  <!-- 背景與置中容器 -->
  <div class="register-container">
    <!-- 中間白色背景長方形卡片容器 -->
    <div class="register-card">
      
      <!-- 標題 -->
      <h2 class="system-title">
        註冊
      </h2>

      <form class="space-y-4" @submit.prevent="handleRegister">
        <!-- 手機號碼欄位 -->
        <div class="form-group">
          <label for="phone" class="form-label">手機號碼 (帳號)</label>
          <input 
            :value="phone" 
            @input="handlePhoneInput" 
            id="phone" 
            name="phone" 
            type="tel" 
            required 
            maxlength="10"
            inputmode="numeric"
            class="form-input" 
            placeholder="請輸入手機號碼 (例如: 0912345678)">
        </div>

        <!-- 密碼欄位 -->
        <div class="form-group">
          <label for="password" class="form-label">密碼</label>
          <input v-model="password" id="password" name="password" type="password" required
            maxlength="20" autocomplete="new-password"
            class="form-input"
            placeholder="6～20 碼英文字母或數字">
        </div>

        <!-- 暱稱欄位 -->
        <div class="form-group">
          <label for="nickname" class="form-label">暱稱</label>
          <input v-model="nickname" id="nickname" name="nickname" type="text" required
            maxlength="20"
            class="form-input"
            placeholder="請輸入您的暱稱（最多 20 字）">
        </div>

        <!-- 註冊按鈕 -->
        <div class="pt-2">
          <button type="submit" class="register-btn" :disabled="submitting">
            {{ submitting ? '註冊中...' : '確認註冊' }}
          </button>
        </div>
      </form>

      <div class="back-login">
        <router-link to="/login" class="back-login-link">已有帳號？返回登入</router-link>
      </div>

      <!-- 顯示後端或前端驗證回傳的訊息 -->
      <div v-if="message" :class="isSuccess ? 'msg-success' : 'msg-error'" class="msg-box">
        {{ message }}
      </div>

    </div>
  </div>
</template>

<style scoped>
/* 頁面整體背景與置中 */
.register-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background-image: url('../assets/forest-bg.jpg');
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  padding: 1rem;
}

/* 中間白色卡片容器 */
.register-card {
  width: 100%;
  max-width: 440px;
  background-color: #ffffff;
  border-radius: 16px;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2);
  padding: 2.5rem 2rem;
  box-sizing: border-box;
}

/* 標題樣式 */
.system-title {
  font-size: 1.5rem;
  font-weight: bold;
  color: #1f2937;
  text-align: center;
  margin-bottom: 1.5rem;
}

/* 表單群組 */
.form-group {
  margin-bottom: 1.25rem;
}

.form-label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  color: #374151;
  margin-bottom: 0.35rem;
}

/* 輸入框樣式 */
.form-input {
  width: 100%;
  padding: 0.75rem 1rem;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 10px;
  font-size: 0.95rem;
  color: #1f2937;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.2s;
}

.form-input:focus {
  border-color: #059669;
  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.15);
}

/* 確認註冊按鈕 */
.register-btn {
  width: 100%;
  background-color: #059669;
  color: #ffffff;
  font-weight: 600;
  padding: 0.75rem;
  border: none;
  border-radius: 10px;
  font-size: 1rem;
  cursor: pointer;
  transition: background-color 0.2s;
  box-shadow: 0 4px 6px -1px rgba(5, 150, 105, 0.3);
  margin-top: 0.5rem;
}

.register-btn:hover {
  background-color: #047857;
}

.register-btn:disabled {
  background-color: #6ee7b7;
  cursor: not-allowed;
}

.back-login {
  text-align: center;
  margin-top: 1rem;
}

.back-login-link {
  color: #059669;
  font-size: 0.9rem;
  text-decoration: none;
}

/* 訊息提示框 */
.msg-box {
  margin-top: 1rem;
  padding: 0.75rem;
  border-radius: 8px;
  text-align: center;
  font-size: 0.9rem;
  font-weight: 500;
  border: 1px solid;
}

.msg-success {
  color: #047857;
  background-color: #ecfdf5;
  border-color: #a7f3d0;
}

.msg-error {
  color: #b91c1c;
  background-color: #fef2f2;
  border-color: #fecaca;
}
</style>