<template>
  <div class="login-container">
    <!-- 中間的白色背景登入卡片 -->
    <div class="login-card">
      
      <!-- 系統標題 -->
      <h1 class="system-title">
        日常發票載具之個人碳足跡與隱形碳成本智慧盤查推估系統
      </h1>

      <!-- 登入表單 -->
      <form @submit.prevent="handleLogin">
        
        <!-- 帳號輸入框 -->
        <div class="form-group">
          <label class="form-label">帳號</label>
          <input 
            :value="phone" 
            @input="handlePhoneInput" 
            type="tel" 
            required
            maxlength="10"
            inputmode="numeric"
            autocomplete="username"
            placeholder="請輸入手機號碼 (例如: 0912345678)" 
            class="form-input"
          />
        </div>

        <!-- 密碼輸入框 -->
        <div class="form-group">
          <label class="form-label">密碼</label>
          <input 
            v-model="password" 
            type="password" 
            required
            autocomplete="current-password"
            placeholder="請輸入密碼" 
            class="form-input"
          />
        </div>

        <p v-if="errorMsg" class="error-msg">{{ errorMsg }}</p>

        <!-- 綠色登入按鈕（送出中會停用，避免重複送出） -->
        <button type="submit" class="login-btn" :disabled="loading">
          {{ loading ? '登入中...' : '登入' }}
        </button>
      </form>

      <!-- 下方先註冊按鈕 (無框線) -->
      <div class="register-container">
        <router-link to="/register" class="register-link">
          先註冊
        </router-link>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { apiFetch, session } from '../api'

const router = useRouter()
const route = useRoute()
const phone = ref('')
const password = ref('')
const loading = ref(false)
const errorMsg = ref('')

// 限制手機欄位只能輸入數字，並自動截斷至 10 碼
const handlePhoneInput = (e) => {
  phone.value = e.target.value.replace(/\D/g, '').slice(0, 10)
}

const handleLogin = async () => {
  if (loading.value) return
  errorMsg.value = ''

  // 手機號碼：09 開頭之 10 碼數字（表 4-1-2-1-1-2-1）
  if (!/^09\d{8}$/.test(phone.value)) {
    errorMsg.value = '手機號碼格式錯誤！請輸入以 09 開頭且共 10 碼的數字（例如: 0912345678）'
    return
  }
  if (!password.value) {
    errorMsg.value = '請輸入密碼'
    return
  }

  loading.value = true
  try {
    const data = await apiFetch('/api/login', {
      method: 'POST',
      auth: false,
      body: { phone: phone.value, password: password.value }
    })
    session.save({
      token: data.token,
      phone: phone.value,
      nickname: data.nickname,
      role: data.role
    })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    router.push(redirect || (data.role === 'admin' ? '/admin' : '/dashboard'))
  } catch (error) {
    // 後端訊息（例如「手機號碼或密碼錯誤」）直接顯示，不再一律顯示同一句
    errorMsg.value = error.message || '登入失敗，請稍後再試'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
/* 頁面整體背景與置中 */
.login-container {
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

/* 中間白色卡片 */
.login-card {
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
  font-size: 1.15rem;
  font-weight: bold;
  color: #1f2937;
  text-align: center;
  margin-bottom: 1.75rem;
  line-height: 1.5;
}

/* 表單欄位區塊 */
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

/* 有框線的文字輸入框 */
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

/* 綠色登入按鈕 */
.login-btn {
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

.login-btn:hover {
  background-color: #047857;
}

.login-btn:disabled {
  background-color: #6ee7b7;
  cursor: not-allowed;
}

.error-msg {
  color: #b91c1c;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 0.6rem 0.75rem;
  font-size: 0.85rem;
  margin: 0 0 0.5rem;
}

/* 下方先註冊按鈕 (無框線) */
.register-container {
  text-align: center;
  margin-top: 1.5rem;
}

.register-link {
  display: inline-block;
  font-size: 0.9rem;
  font-weight: 500;
  color: #059669;
  text-decoration: none;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}

.register-link:hover {
  color: #047857;
  text-decoration: underline;
}
</style>