<template>
  <div class="dashboard-container" :class="{ 'scan-mode': currentTab === 'scan' || currentTab === 'manual' || currentTab === 'meal' }">

    <!-- 頂部導覽列：僅在「首頁 (home)」時顯示 -->
    <header class="header" v-if="currentTab === 'home'">
      <div class="title-area">
        <div class="logo-circle">
          <span>🧾</span>
        </div>
        <span class="user-nickname-tag">{{ nickname }}</span>
        <h1>帳本</h1>
      </div>
      <!-- APP 推播通知 UI：接收推播() -->
      <button class="bell-btn" title="通知" @click="openNotifications">
        🔔<span v-if="unreadCount > 0" class="bell-badge">{{ unreadCount }}</span>
      </button>
    </header>

    <!-- 主要內容區塊 -->
    <main class="main-content">

      <!-- 1. 【首頁】分頁內容 -->
      <template v-if="currentTab === 'home'">
        <section class="banner-card">
          <div class="carbon-summary-board">
            <div class="carbon-board-header">
              <span class="carbon-board-title">🎯 本月減碳目標</span>
              <button type="button" class="banner-ledger-btn" @click="$router.push('/ledger')">
                碳足跡明細 &gt;
              </button>
            </div>
            <div class="carbon-total-box">
              <div class="carbon-total-number">{{ monthGoal.thisMonth.toFixed(2) }}</div>
              <div class="carbon-total-unit">本月 Kg CO₂e</div>
            </div>

            <!-- NDC 3.0 個人月目標：以過去月平均為基準，套用國家 2030 年較基準減量 28% 的比例 -->
            <div v-if="monthGoal.target > 0" class="goal-box">
              <div class="goal-row">
                <span>個人月目標 {{ monthGoal.target.toFixed(2) }} kg</span>
                <strong :class="monthGoal.usedPct > 100 ? 'over' : ''">已用 {{ Math.round(monthGoal.usedPct) }}%</strong>
              </div>
              <div class="goal-track">
                <div
                  class="goal-fill"
                  :class="{ warn: monthGoal.usedPct > monthGoal.monthPct, over: monthGoal.usedPct > 100 }"
                  :style="{ width: Math.min(monthGoal.usedPct, 100) + '%' }"
                ></div>
                <div class="goal-today" :style="{ left: monthGoal.monthPct + '%' }" title="本月已過天數"></div>
              </div>
              <p class="goal-note">
                依 NDC 3.0「2030 年較基準減量 28%」換算：過去 {{ monthGoal.baseMonths }} 個月平均 {{ monthGoal.baseline.toFixed(2) }} kg × 72%
              </p>
            </div>
            <p v-else class="goal-note">累積滿一個月的紀錄後，系統會依 NDC 3.0 減量比例為你設定個人月目標</p>

            <div class="goal-stats">
              <div class="goal-stat">
                <span>比上月</span>
                <strong v-if="monthGoal.lastMonth > 0" :class="monthGoal.diffPct <= 0 ? 'down' : 'up'">
                  {{ monthGoal.diffPct <= 0 ? '▼' : '▲' }} {{ Math.abs(monthGoal.diffPct).toFixed(0) }}%
                </strong>
                <strong v-else>—</strong>
                <small>上月 {{ monthGoal.lastMonth.toFixed(2) }} kg</small>
              </div>
              <div class="goal-stat">
                <span>累計碳排</span>
                <strong>{{ Number(totalCarbonKg || 0).toFixed(2) }}</strong>
                <small>kg CO₂e</small>
              </div>
            </div>
          </div>
        </section>

        <!-- 我可以做什麼：依自己本月的碳足跡與隱形碳成本，列出可以自己做到的減碳行動 -->
        <section class="section-group">
          <h3 class="section-title">🙋 我可以做什麼</h3>
          <div class="self-card">
            <div class="self-hidden">
              <span>本月隱形碳成本</span>
              <strong>{{ monthGoal.hidden.toFixed(2) }} kg</strong>
              <small>佔本月碳排 {{ monthGoal.thisMonth > 0 ? Math.round((monthGoal.hidden / monthGoal.thisMonth) * 100) : 0 }}%，來自生產、運輸與包裝等看不見的環節</small>
            </div>

            <ol v-if="selfActions.length" class="self-list">
              <li v-for="a in selfActions" :key="a.suggestion_id" @click="$router.push('/advice')">
                <span class="self-text">把「{{ a.high_carbon_item }}」換成「{{ shortName(a.suggested_alternative) }}」</span>
                <span class="self-row">
                  <span class="self-gain">
                    −{{ Number(a.estimated_reduction_kg).toFixed(2) }} kg<template v-if="a.estimated_savings_ntd > 0"> · 省 NT$ {{ a.estimated_savings_ntd }}</template>
                  </span>
                  <!-- 首頁直接加入／移出低碳購物清單，與減碳建議頁同步 -->
                  <button
                    type="button"
                    class="self-cart"
                    :class="{ added: a.in_shopping_list }"
                    :disabled="cartBusyId === a.suggestion_id"
                    @click.stop="toggleCart(a)"
                  >
                    {{ a.in_shopping_list ? '✓ 已在清單' : '＋ 購物清單' }}
                  </button>
                </span>
              </li>
            </ol>
            <p v-else class="self-empty">這週沒有需要替換的高碳排品項，繼續保持 👍</p>

            <p v-if="selfActions.length && monthGoal.target > 0" class="self-summary">
              全部照做可減 <strong>{{ selfReduction.toFixed(2) }} kg</strong>，本月碳排降到目標的
              <strong :class="selfAfterPct > 100 ? 'over' : 'ok'">{{ Math.round(selfAfterPct) }}%</strong>
            </p>
            <!-- 低碳購物清單摘要：點擊直接開啟購物清單分頁 -->
            <button v-if="cart.count" type="button" class="self-cart-summary" @click="$router.push('/advice?tab=list')">
              🛒 購物清單 {{ cart.count }} 項・下次採買可減 <strong>{{ cart.kg.toFixed(2) }} kg</strong><template v-if="cart.ntd > 0">、省 NT$ {{ cart.ntd }}</template> &gt;
            </button>
            <button type="button" class="self-more" @click="$router.push('/advice')">查看完整低碳替代建議 &gt;</button>
          </div>
        </section>

        <!-- 宣導圖：碳足跡像冰山，看得到的直接碳排只是水面上的一角，水面下是隱形碳成本 -->
        <section class="section-group">
          <h3 class="section-title">🧊 為什麼要重視隱形碳成本？</h3>
          <CarbonIcebergCard :total-kg="monthGoal.thisMonth" :hidden-kg="monthGoal.hidden" />
        </section>

        <section class="section-group">
          <h3 class="section-title">✨ 常用功能</h3>
          <div class="task-list">
            <div class="task-card">
              <div class="task-info">
                <div class="task-icon green-bg">📷</div>
                <div>
                  <h4>發票掃描</h4>
                  <p>掃描電子發票證明聯 QR Code，自動擷取消費與品項明細</p>
                </div>
              </div>
              <button class="action-plus-btn" @click="openScanTab">+</button>
            </div>

            <div class="task-card">
              <div class="task-info">
                <div class="task-icon purple-bg">✍️</div>
                <div>
                  <h4>手動輸入發票</h4>
                  <p>登錄傳統發票或手動填寫發票日期、號碼、金額與商品明細</p>
                </div>
              </div>
              <button class="action-plus-btn" @click="openManualTab">+</button>
            </div>

            <div class="task-card">
              <div class="task-info">
                <div class="task-icon yellow-bg">🍱</div>
                <div>
                  <h4>新增餐點</h4>
                  <p>輸入餐點名稱、食材品項與食用份量，建立個人餐點紀錄</p>
                </div>
              </div>
              <button class="action-plus-btn" @click="openMealTab">+</button>
            </div>
          </div>
        </section>
      </template>

      <!-- 2. 【發票存摺】分頁內容 -->
      <template v-if="currentTab === 'invoices'">
        <div class="passbook-wrapper">
          <div class="passbook-top-bar">
            <button class="passbook-icon-btn" @click="toggleSearchInput" title="搜尋發票、地點或品項">🔍</button>
            <span class="passbook-bar-title">發票存摺</span>
            <button class="passbook-icon-btn" @click="openManualTab" title="手動輸入發票">＋</button>
          </div>

          <div v-if="showSearchBar" class="passbook-search-bar">
            <input
              type="text"
              v-model="searchKeyword"
              placeholder="搜尋發票號碼、購買地點或品項..."
              class="passbook-search-input"
            />
          </div>

          <div class="passbook-body">
            <div class="period-selector">
              <button class="period-arrow-btn" @click="prevPeriod">&lt;</button>
              <span class="period-text">{{ periods[currentPeriodIndex] }}</span>
              <button class="period-arrow-btn" @click="nextPeriod">&gt;</button>
            </div>

            <div class="period-summary-card">
              <span class="summary-corner-badge">本期紀錄</span>
              <div class="summary-subtitle">本期消費總金額</div>
              <div class="summary-main-row">
                <span class="summary-amount">TWD {{ filteredTotalAmount.toLocaleString() }}</span>
                <span class="summary-divider">|</span>
                <span class="summary-count">{{ (filteredInvoices || []).length }} 張</span>
              </div>
              <div class="summary-info-pill">
                📦 本期共 <strong>{{ filteredTotalItemsCount }}</strong> 項商品明細
              </div>
            </div>

            <!-- 匯入財政部雲端發票：至平台「手機條碼發票查詢」下載 CSV 後上傳 -->
            <div
              class="moea-import-card"
              :class="{ 'is-dragover': csvDragOver }"
              @dragenter.prevent="csvDragOver = true"
              @dragover.prevent="csvDragOver = true"
              @dragleave.prevent="onCsvDragLeave"
              @drop.prevent="onCsvDrop"
            >
              <div class="moea-import-text">
                <strong>☁️ 匯入財政部雲端發票</strong>
                <small>點「前往財政部下載」→ 登入後查詢期間 → 下載 CSV，再把檔案<b>直接拖到這個框</b>，或按「上傳 CSV 匯入」</small>
              </div>
              <div class="moea-import-actions">
                <a class="moea-link-btn" :href="MOF_EINVOICE_URL" target="_blank" rel="noopener">前往財政部下載 ↗</a>
                <label class="moea-upload-btn" :class="{ busy: csvImporting }">
                  {{ csvImporting ? `匯入中 ${csvProgress}` : '上傳 CSV 匯入' }}
                  <input type="file" accept=".csv,text/csv" hidden :disabled="csvImporting" @change="importMofCsv" />
                </label>
              </div>
              <p v-if="csvResultMsg" class="moea-import-result">{{ csvResultMsg }}</p>
              <div v-if="csvDragOver" class="moea-drop-hint">放開即可匯入 CSV</div>
            </div>

            <div class="passbook-filter-row">
              <div class="filter-left-group">
                <button class="filter-pill-btn" @click="cycleSourceFilter">
                  🧾 {{ sourceFilterLabel }}
                </button>
                <button class="manual-entry-pill-btn" @click="openManualTab">
                  ✍️ 手動輸入
                </button>
              </div>
              <button class="sort-text-btn" @click="toggleSortOrder">
                ⇅ {{ sortDesc ? '日期新到舊' : '日期舊到新' }}
              </button>
            </div>

            <div class="invoice-record-list" v-if="(filteredInvoices || []).length > 0">
              <div
                class="invoice-record-item"
                v-for="inv in filteredInvoices"
                :key="inv.id"
                @click="openInvoiceDetail(inv)"
              >
                <div class="record-top-meta">
                  <span>{{ inv.purchase_date }}</span>
                  <span class="meta-sep">|</span>
                  <span>{{ inv.invoice_number }}</span>
                  <span class="meta-sep">|</span>
                  <span>{{ inv.merchant_name }}</span>
                </div>

                <div class="record-middle-main">
                  <div class="record-title">
                    {{ inv.summary_title }}
                  </div>
                  <div class="record-amount">
                    TWD {{ inv.total_amount }}
                  </div>
                </div>

                <div class="record-bottom-tags">
                  <span class="tag-items">📦 {{ getSubstantiveItems(inv?.items || []).length }} 項 · ☁️ {{ Number(inv.carbon_kg || 0).toFixed(2) }} kg CO₂e</span>
                  <div class="record-right-actions">
                    <span
                      class="tag-source"
                      :class="inv.source_type === 'traditional' ? 'source-traditional' : 'source-electronic'"
                    >
                      {{ inv.source_type === 'traditional' ? '傳統發票' : '電子發票' }}
                    </span>
                    <button
                      type="button"
                      class="tag-delete-btn"
                      @click.stop="deleteInvoice(inv.id)"
                    >
                      刪除
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="empty-invoice-state">
              <p>{{ isSyncingInvoices ? '正在同步雲端發票...' : '尚未掃描或登錄任何發票' }}</p>
              <div v-if="!isSyncingInvoices" class="empty-action-group">
                <button class="primary-action-btn" @click="openScanTab">前往掃描發票</button>
                <button class="secondary-manual-btn" @click="openManualTab">手動輸入發票</button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 3. 【掃 QR（僅電子發票）】分頁內容 -->
      <template v-if="currentTab === 'scan'">
        <div class="scanner-wrapper">
          <div class="scanner-top-bar">
            <button class="scanner-text-btn" @click="currentTab = 'home'">
              &lt; 返回
            </button>
            <span class="scanner-bar-title">掃描發票</span>
            <span class="scanner-topbar-spacer"></span>
          </div>

          <div class="camera-viewport" ref="viewportRef">
            <video
              ref="videoRef"
              class="native-camera-video"
              autoplay
              playsinline
              webkit-playsinline
              muted
            ></video>
            <canvas ref="decodeCanvasRef" class="hidden-decode-canvas"></canvas>

            <div class="qr-bounding-layer">
              <div
                v-for="(box, idx) in detectedBoxes"
                :key="idx"
                class="qr-live-green-box"
                :style="box.style"
              ></div>
            </div>

            <div class="camera-overlay-content">
              <div class="camera-controls-top">
                <button
                  class="icon-circle-btn"
                  :class="{ active: flashOn }"
                  @click="toggleTorch"
                  title="切換閃光燈"
                >
                  {{ flashOn ? '⚡' : '🔦' }}
                </button>
                <button
                  class="icon-circle-btn"
                  :class="{ active: soundOn }"
                  @click="soundOn = !soundOn"
                  title="掃描音效"
                >
                  {{ soundOn ? '🔊' : '🔇' }}
                </button>
              </div>

              <div
                class="focus-frame"
                :class="{ 'is-detected': (detectedBoxes || []).length > 0 || qrPulseDetected }"
              >
                <span class="corner top-left"></span>
                <span class="corner top-right"></span>
                <span class="corner bottom-left"></span>
                <span class="corner bottom-right"></span>

                <div v-if="duplicateAlertMsg" class="duplicate-pill-toast">
                  <span class="dup-icon">!</span>
                  <span>{{ duplicateAlertMsg }}</span>
                </div>

                <div v-else-if="successToastMsg" class="success-pill-toast">
                  <span>✅ {{ successToastMsg }}</span>
                </div>

                <div class="camera-hint-box" v-else-if="isExtracting || scanError || !isCameraRunning">
                  <p v-if="isExtracting" class="hint-text">⏳ 正在解析發票資料...</p>
                  <div v-else-if="scanError" class="error-hint-box">
                    <p class="error-text">⚠️ {{ cameraStatusMsg || '無法啟動相機，請確認 HTTPS 與相機權限' }}</p>
                    <button class="retry-btn" @click="startCameraScanner">重新開啟相機</button>
                  </div>
                  <p v-else class="hint-text">正在啟動相機，請稍候...</p>
                </div>
              </div>

              <div class="camera-controls-bottom">
                <button class="help-circle-btn" @click="alertHelp" title="掃描說明">?</button>

                <div class="continuous-toggle">
                  <span>連續掃描</span>
                  <label class="switch">
                    <input type="checkbox" v-model="continuousScan">
                    <span class="slider round"></span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div class="scanner-bottom-sheet">
            <div class="single-mode-badge">
              電子發票證明聯
            </div>

            <div v-if="lastExtractedInvoice" class="latest-extracted-box">
              <div class="latest-extracted-header">
                <span>
                  ✅ <strong>{{ lastExtractedInvoice.invoice_number }}</strong>｜{{ lastExtractedInvoice.merchant_name }}（{{ lastExtractedInvoice.purchase_date }}）
                </span>
                <div class="latest-extracted-actions">
                  <button class="view-passbook-link" @click="currentTab = 'invoices'">前往發票存摺 &gt;</button>
                  <button class="view-passbook-link" @click="lastExtractedInvoice = null">清除</button>
                </div>
              </div>
              <div v-if="(lastExtractedInvoice.items || []).length > 0" class="latest-extracted-items">
                <span
                  v-for="(item, idx) in (lastExtractedInvoice.items || [])"
                  :key="idx"
                  class="item-chip"
                  :class="{ 'discount-chip': !isSubstantiveProductItem(item) }"
                >
                  {{ item.item_name }} × {{ item.quantity }}（${{ item.amount }}）
                </span>
              </div>
              <div v-else class="fallback-preview-text">
                📌 {{ lastExtractedInvoice.calc_label || `實付金額：TWD ${Number(lastExtractedInvoice.total_amount || 0).toLocaleString()}` }}
              </div>
            </div>

            <div class="invoice-guide-illustration">
              <div class="guide-corners">
                <div class="mock-receipt">
                  <div class="receipt-header">電子發票證明聯</div>
                  <div class="receipt-period">{{ periods[currentPeriodIndex] }}</div>
                  <div class="receipt-num">FG-49916892</div>
                  <div class="receipt-barcode">|||| ||| || |||| |||</div>
                  <div class="receipt-qrs">
                    <div class="qr-box">QR左</div>
                    <div class="qr-box">QR右</div>
                  </div>
                </div>
              </div>
            </div>
            <p class="scanner-footer-note">
              左右 QR Code 可同時入鏡合併建檔；若分開掃描，系統會短暫等待另一側 QR Code 補齊明細後再寫入。
            </p>
          </div>
        </div>
      </template>

      <!-- 4. 【手動輸入（編輯）】獨立畫面 -->
      <template v-if="currentTab === 'manual'">
        <div class="scanner-wrapper is-trad-editor">
          <div class="scanner-top-bar official-editor-header">
            <button
              class="scanner-text-btn"
              @click="currentTab = previousTabBeforeManual"
            >
              &lt; 返回
            </button>
            <span class="scanner-bar-title">編輯</span>
            <span class="scanner-topbar-spacer"></span>
          </div>

          <div class="official-editor-body">
            <!-- 手動輸入消費明細（表 4-1-2-1-2-2-1）：消費日期、品名、數量、單價為必填 -->
            <div class="official-field">
              <div class="official-label-row">
                <label class="official-label">
                  <span>消費日期 <span class="official-req">*</span></span>
                </label>
              </div>
              <input
                type="date"
                v-model="tradEditorForm.purchase_date"
                :max="todayIso()"
                class="official-control official-manual-date"
              />
            </div>

            <div class="official-items-block">
              <div class="official-items-title">消費明細 <span class="official-req">*</span></div>

              <div
                v-for="(item, idx) in (tradEditorForm.items || [])"
                :key="idx"
                class="official-item-box"
              >
                <div class="official-item-top">
                  <span>品項 {{ idx + 1 }}</span>
                  <button type="button" class="official-item-del" @click="removeTradItemRow(idx)">移除</button>
                </div>
                <input
                  type="text"
                  v-model="item.item_name"
                  maxlength="60"
                  placeholder="品名（必填，例如：國產豬肉 300g）"
                  class="official-control official-item-name"
                />
                <div class="official-item-grid">
                  <label class="official-mini-label">
                    數量
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      v-model.number="item.quantity"
                      placeholder="數量"
                      class="official-control"
                    />
                  </label>
                  <label class="official-mini-label">
                    單價
                    <input
                      type="number"
                      min="0"
                      step="1"
                      v-model.number="item.unit_price"
                      placeholder="單價"
                      class="official-control"
                    />
                  </label>
                </div>
                <div class="official-item-subtotal">小計 NT$ {{ (Number(item.quantity || 0) * Number(item.unit_price || 0)).toFixed(0) }}</div>
              </div>

              <div class="official-manual-total">合計 NT$ {{ manualItemsTotal.toFixed(0) }}</div>

              <button type="button" class="official-add-item-btn" @click="addTradItemRow">
                <span class="official-plus-circle">+</span>
                <span>新增商品明細</span>
              </button>

              <details class="official-optional-box">
                <summary>其他資訊（選填）</summary>
                <div class="official-field">
                  <label class="official-label"><span>發票類型</span></label>
                  <div class="official-select-wrap">
                    <select v-model="tradEditorForm.invoice_type_label" class="official-control official-select">
                      <option value="傳統發票">傳統發票</option>
                      <option value="電子發票">電子發票</option>
                    </select>
                    <span class="official-select-arrow">⌄</span>
                  </div>
                </div>
                <div class="official-field">
                  <label class="official-label"><span>發票號碼（未填由系統自動編號）</span></label>
                  <div class="official-code-split">
                    <input
                      type="text"
                      v-model="tradEditorForm.track_alpha"
                      maxlength="2"
                      placeholder="EF"
                      class="official-control official-alpha"
                    />
                    <input
                      type="text"
                      v-model="tradEditorForm.track_digits"
                      maxlength="8"
                      inputmode="numeric"
                      placeholder="54403818"
                      class="official-control official-digits"
                    />
                  </div>
                </div>
                <div class="official-field">
                  <label class="official-label">
                    <span>商家名稱 <span class="official-count">{{ (tradEditorForm.merchant_name || '').length }}/20</span></span>
                  </label>
                  <input
                    type="text"
                    maxlength="20"
                    v-model="tradEditorForm.merchant_name"
                    placeholder="請輸入商家名稱"
                    class="official-control"
                  />
                </div>
              </details>

              <button
                type="button"
                class="official-confirm-passbook-btn"
                :disabled="isSavingManual"
                @click="submitTraditionalInvoice"
              >
                {{ isSavingManual ? '儲存並推估碳排中...' : '確認儲存' }}
              </button>

              <button
                type="button"
                class="official-modal-delete-btn"
                @click="resetTradEditorForm"
              >
                刪除
              </button>

              <div class="official-notice-card">
                <div class="official-notice-title">
                  <span class="official-notice-icon">!</span>
                  <span>注意事項</span>
                </div>
                <p class="official-notice-text">
                  自行輸入之發票僅提供對獎服務，非屬中獎之領獎憑據，請務必保留紙本發票；發票如有中獎，請於領獎期限內攜帶身分證
                </p>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 4-B. 【新增餐點／食材】獨立畫面 -->
      <template v-if="currentTab === 'meal'">
        <div class="scanner-wrapper is-trad-editor">
          <div class="scanner-top-bar official-editor-header">
            <button
              class="scanner-text-btn"
              @click="currentTab = previousTabBeforeMeal"
            >
              &lt; 返回
            </button>
            <span class="scanner-bar-title">新增餐點</span>
            <span class="scanner-topbar-spacer"></span>
          </div>

          <div class="official-editor-body">
            <div class="official-field">
              <div class="official-label-row">
                <label class="official-label">
                  <span>餐點名稱 <span class="official-req">*</span> <span class="official-count">{{ (mealForm.meal_name || '').length }}/20</span></span>
                </label>
              </div>
              <input
                type="text"
                maxlength="20"
                :value="mealForm.meal_name"
                @input="mealForm.meal_name = sanitizeMealName($event.target.value)"
                placeholder="例如：蒜泥白肉套餐"
                class="official-control"
              />
            </div>

            <div class="official-items-block">
              <div class="official-items-title">食材品項與份量</div>

              <div
                v-for="(ing, idx) in (mealForm.ingredients || [])"
                :key="idx"
                class="official-item-box"
              >
                <div class="official-item-top">
                  <span>食材 {{ idx + 1 }}</span>
                </div>

                <div class="quick-ing-row">
                  <button
                    v-for="qName in QUICK_MEAL_INGREDIENTS"
                    :key="qName"
                    type="button"
                    class="quick-ing-chip"
                    @click="selectQuickIngredient(idx, qName)"
                  >
                    {{ qName }}
                  </button>
                </div>

                <input
                  type="text"
                  maxlength="30"
                  v-model="ing.ingredient_name"
                  placeholder="點選上方食材或輸入食材（如：國產豬肉）"
                  class="official-control official-item-name"
                />

                <div class="official-item-grid">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    v-model.number="ing.portion_amount"
                    @blur="ing.portion_amount = roundDecimalTwo(ing.portion_amount) || 0.01"
                    placeholder="150.00"
                    class="official-control"
                  />
                  <select v-model="ing.unit" class="official-control official-select">
                    <option value="g">公克 (g)</option>
                    <option value="份">份</option>
                  </select>
                </div>
              </div>

              <button type="button" class="official-add-item-btn" @click="addMealIngredientRow">
                <span class="official-plus-circle">+</span>
                <span>新增食材品項</span>
              </button>

              <button
                type="button"
                class="official-confirm-passbook-btn"
                :disabled="isSavingMeal"
                @click="submitMealRecord"
              >
                {{ isSavingMeal ? '儲存中...' : '確認儲存餐點' }}
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- 5. 【餐點（已新增餐點列表）】分頁內容 -->
      <template v-if="currentTab === 'meals'">
        <div class="passbook-wrapper">
          <div class="passbook-top-bar">
            <span class="passbook-topbar-spacer"></span>
            <span class="passbook-bar-title">已新增餐點</span>
            <span class="passbook-topbar-spacer"></span>
          </div>

          <div class="passbook-body">
            <div class="period-selector">
              <button class="period-arrow-btn" @click="prevMealPeriod">&lt;</button>
              <span class="period-text">{{ mealPeriods[currentMealPeriodIndex] }}</span>
              <button class="period-arrow-btn" @click="nextMealPeriod">&gt;</button>
            </div>

            <div class="meal-list-stack" v-if="(filteredMeals || []).length > 0">
              <div
                class="meal-record-card is-clickable"
                v-for="meal in filteredMeals"
                :key="meal.record_id || meal.id"
                @click="openMealDetail(meal)"
              >
                <div class="meal-record-top">
                  <span>{{ meal.created_date || meal.meal_date }}</span>
                  <span class="tag-items">{{ (meal.ingredients || []).length }} 項食材</span>
                </div>

                <div class="meal-record-main">
                  <div class="meal-record-title">{{ meal.meal_name }}</div>
                  <span class="meal-carbon-badge">{{ getMealCarbonDisplay(meal) }} kg CO₂e</span>
                </div>

                <div class="meal-record-ingredients">
                  <span
                    v-for="(ing, i) in (meal.ingredients || [])"
                    :key="i"
                    class="meal-ing-chip"
                  >
                    {{ ing.ingredient_name }} {{ Number(ing.portion_amount || 0).toFixed(2) }}{{ ing.unit }}
                  </span>
                </div>
              </div>
            </div>

            <div v-else class="empty-invoice-state">
              <p>{{ isSyncingMeals ? '正在同步雲端餐點紀錄...' : '此期尚無已新增的餐點紀錄' }}</p>
              <div v-if="!isSyncingMeals" class="empty-action-group">
                <button class="primary-action-btn" @click="openMealTab">前往新增餐點</button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 6. 【設定會員】分頁內容 -->
      <template v-if="currentTab === 'member'">
        <section class="page-card">
          <h3 class="section-title mb-3 text-dark">⚙️ 設定會員</h3>
          <div class="settings-list-card">
            <div class="setting-item" @click="$router.push('/member')">
              <div class="setting-text">
                <span class="setting-title-text">個人資料設定</span>
                <span class="setting-desc">管理您的暱稱與基本資料</span>
              </div>
              <span class="arrow">&gt;</span>
            </div>

            <div class="setting-item" @click="$router.push('/member')">
              <div class="setting-text">
                <span class="setting-title-text">綁定載具條碼</span>
                <span class="setting-desc">手機條碼設定與雲端發票同步</span>
              </div>
              <span class="arrow">&gt;</span>
            </div>

            <div class="setting-item logout-item" @click="handleLogout">
              <div class="setting-text">
                <span class="setting-title-text text-red">登出系統</span>
                <span class="setting-desc">安全登出目前帳號並返回登入頁</span>
              </div>
              <span class="arrow text-red">&gt;</span>
            </div>
          </div>
        </section>
      </template>

    </main>

    <!-- 通知列表彈窗 -->
    <div v-if="showNotifications" class="manual-modal-overlay" @click.self="showNotifications = false">
      <div class="manual-modal-card receipt-detail-modal">
        <div class="notify-head">
          <h4>🔔 通知</h4>
          <button v-if="unreadCount > 0" class="view-passbook-link" @click="markAllRead">全部標為已讀</button>
        </div>
        <p class="notify-hint">
          每週（週一至週日）消費碳排超過 {{ weeklyThresholdKg }} kg CO₂e 時會提醒你
          <template v-if="!notifyEnabled">（目前已在會員中心關閉通知）</template>
        </p>
        <div v-if="notifications.length === 0" class="fallback-detail-note">目前沒有通知</div>
        <div
          v-for="n in notifications"
          :key="n.id"
          class="notify-item"
          :class="{ unread: !n.is_read }"
          @click="openNotification(n)"
        >
          <div class="notify-title">
            <span>{{ n.title }}</span>
            <small>{{ (n.created_at || '').slice(5, 16) }}</small>
          </div>
          <p>{{ n.message }}</p>
        </div>
        <div class="modal-btn-row">
          <button class="primary-action-btn" @click="showNotifications = false">關閉</button>
        </div>
      </div>
    </div>

    <!-- 餐點明細檢視彈窗 -->
    <div v-if="selectedMealDetail" class="manual-modal-overlay" @click.self="selectedMealDetail = null">
      <div class="manual-modal-card receipt-detail-modal">
        <div class="detail-top-header">
          <span class="detail-period-badge">{{ formatRocPeriodBadge(selectedMealDetail.created_date || selectedMealDetail.meal_date) }}</span>
          <h4 class="detail-invoice-no">{{ selectedMealDetail.meal_name }}</h4>
          <p class="detail-date-line">記錄編號：{{ selectedMealDetail.record_id }} · {{ selectedMealDetail.created_date || selectedMealDetail.meal_date }}</p>
        </div>

        <div class="detail-meta-box">
          <p><strong>碳足跡數值：</strong>{{ getMealCarbonDisplay(selectedMealDetail) }} kg CO₂e</p>
          <p><strong>食材品項數：</strong>{{ (selectedMealDetail.ingredients || []).length }} 項</p>
        </div>

        <div class="detail-items-section" v-if="(selectedMealDetail.ingredients || []).length > 0">
          <div class="detail-items-head">
            <span>食材名稱</span>
            <span>份量</span>
            <span>碳排 kg</span>
          </div>
          <div
            class="detail-item-row"
            v-for="(ing, idx) in (selectedMealDetail.ingredients || [])"
            :key="idx"
          >
            <span class="detail-item-name">
              {{ ing.ingredient_name }}
              <small v-if="ing.factor_name" class="item-carbon-note" :class="{ 'is-est': ing.is_estimated }">
                {{ ing.factor_name }}<template v-if="ing.is_estimated">（估算）</template>
              </small>
            </span>
            <span class="detail-item-qty">{{ Number(ing.portion_amount || 0).toFixed(2) }} {{ ing.unit }}</span>
            <span class="detail-item-amt">{{ Number(ing.carbon_kg || 0).toFixed(2) }}</span>
          </div>
        </div>

        <div class="modal-btn-row">
          <button
            class="delete-modal-btn"
            @click="deleteMealRecord(selectedMealDetail.id)"
          >
            刪除此筆
          </button>
          <button class="primary-action-btn" @click="selectedMealDetail = null">關閉</button>
        </div>
      </div>
    </div>

    <!-- 掃描結果 UI（4.1.2.2.1）：顯示解析與語意對齊結果，可修正後確認儲存 -->
    <div v-if="scanConfirm" class="manual-modal-overlay">
      <div class="manual-modal-card receipt-detail-modal scan-confirm-modal">
        <h4 class="scan-confirm-title">確認掃描結果</h4>
        <p v-if="scanConfirm.is_duplicate" class="scan-confirm-dup">⚠️ 此發票已登錄過，無法重複儲存</p>
        <div class="scan-confirm-grid">
          <label>發票號碼
            <input v-model="scanConfirm.invoice_number" maxlength="10" class="official-control" />
          </label>
          <label>開立日期
            <input type="date" v-model="scanConfirm.purchase_date" :max="todayIso()" class="official-control" />
          </label>
        </div>
        <p class="scan-confirm-store">{{ scanConfirm.store_name || '未提供店家' }} · {{ scanConfirm.category_name || '一般消費' }}</p>

        <div class="scan-confirm-items">
          <div v-for="(item, idx) in scanConfirm.items" :key="idx" class="scan-confirm-item">
            <input v-model="item.item_name" maxlength="60" class="official-control scan-item-name" placeholder="品名" />
            <div class="scan-item-row">
              <label>數量<input type="number" min="0.01" step="0.01" v-model.number="item.quantity" class="official-control" /></label>
              <label>單價<input type="number" step="1" v-model.number="item.unit_price" class="official-control" /></label>
              <button type="button" class="official-item-del" @click="scanConfirm.items.splice(idx, 1)">移除</button>
            </div>
            <small v-if="item.standard_name" class="item-carbon-note" :class="{ 'is-est': item.is_estimated }">
              ≈ {{ Number(item.carbon_kg || 0).toFixed(2) }} kg CO₂e · {{ item.standard_name }} · 信心 {{ Number(item.confidence || 0).toFixed(2) }}<template v-if="item.is_estimated">（估算值，已可計入碳帳本）</template>
            </small>
            <small v-else class="item-carbon-note">不列入碳排（折扣或非商品）</small>
          </div>
        </div>

        <div class="detail-total-bar carbon-total-bar">
          <span>預估碳足跡</span>
          <strong>{{ Number(scanConfirm.carbon_kg || 0).toFixed(2) }} kg CO₂e</strong>
        </div>
        <p v-if="scanConfirmError" class="scan-confirm-dup">{{ scanConfirmError }}</p>

        <div class="modal-btn-row">
          <button class="delete-modal-btn" :disabled="scanConfirmBusy" @click="cancelScanConfirm">取消</button>
          <button class="secondary-action-btn" :disabled="scanConfirmBusy" @click="recalcScanConfirm">修正</button>
          <button class="primary-action-btn" :disabled="scanConfirmBusy || scanConfirm.is_duplicate" @click="confirmScanSave">
            {{ scanConfirmBusy ? '處理中...' : '確認儲存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 發票明細檢視彈窗 -->
    <div v-if="selectedInvoiceDetail" class="manual-modal-overlay" @click.self="selectedInvoiceDetail = null">
      <div class="manual-modal-card receipt-detail-modal">
        <div class="detail-top-header">
          <span class="detail-period-badge">{{ formatRocPeriodBadge(selectedInvoiceDetail.purchase_date) }}</span>
          <h4 class="detail-invoice-no">{{ selectedInvoiceDetail.invoice_number }}</h4>
          <p class="detail-date-line">{{ selectedInvoiceDetail.purchase_date }}</p>
        </div>

        <div class="detail-meta-box">
          <p>
            <strong>店家／類別：</strong>
            {{
              selectedInvoiceDetail.merchant_name ||
              `${selectedInvoiceDetail.store_name || '未提供店家'} · ${selectedInvoiceDetail.category_name || '一般消費'}`
            }}
          </p>
          <p v-if="selectedInvoiceDetail.seller_tax_id">
            <strong>營業人統編：</strong>{{ selectedInvoiceDetail.seller_tax_id }}
          </p>
          <p v-if="selectedInvoiceDetail.random_code">
            <strong>隨機碼：</strong>{{ selectedInvoiceDetail.random_code }}
          </p>
          <p>
            <strong>登錄方式：</strong>
            {{ selectedInvoiceDetail.source_type === 'traditional' ? '傳統發票（手動輸入）' : '電子發票' }}
          </p>
        </div>

        <div class="detail-items-section" v-if="(selectedInvoiceDetail.items || []).length > 0">
          <div class="detail-items-head">
            <span>品名</span>
            <span>數量</span>
            <span>小計</span>
          </div>
          <div
            class="detail-item-row"
            :class="{ 'is-discount-row': !isSubstantiveProductItem(item) }"
            v-for="(item, idx) in (selectedInvoiceDetail.items || [])"
            :key="idx"
          >
            <span class="detail-item-name">
              {{ item.item_name }}
              <small v-if="!isSubstantiveProductItem(item)" class="discount-tag">折扣／折讓</small>
              <small v-else-if="item.record_id" class="item-carbon-note" :class="{ 'is-est': item.is_estimated }">
                ≈ {{ Number(item.carbon_kg || 0).toFixed(2) }} kg CO₂e · {{ item.standard_name }} · 信心 {{ Number(item.confidence || 0).toFixed(2) }}<template v-if="item.is_estimated">（估算）</template>
              </small>
            </span>
            <span class="detail-item-qty">x{{ item.quantity }}</span>
            <span class="detail-item-amt">{{ item.amount }}</span>
          </div>
          <div v-if="Number(selectedInvoiceDetail.unmatched_diff || 0) > 0" class="detail-diff-row">
            <span>其他／未列明細金額</span>
            <span>+{{ Number(selectedInvoiceDetail.unmatched_diff).toLocaleString() }}</span>
          </div>
        </div>
        <p v-else class="fallback-detail-note">
          此筆發票無逐項商品明細。
        </p>

        <div class="detail-total-bar">
          <span>合計金額</span>
          <strong>TWD {{ Number(selectedInvoiceDetail.total_amount || 0).toLocaleString() }}</strong>
        </div>
        <div class="detail-total-bar carbon-total-bar">
          <span>碳足跡（含隱形碳 {{ Number(selectedInvoiceDetail.hidden_carbon_kg || 0).toFixed(2) }} kg）</span>
          <strong>{{ Number(selectedInvoiceDetail.carbon_kg || 0).toFixed(2) }} kg CO₂e</strong>
        </div>
        <p v-if="invoiceCarbonSummary.count > 0" class="invoice-carbon-summary">
          整張發票合併計算：{{ invoiceCarbonSummary.count }} 個品項碳足跡加總，平均信心 {{ invoiceCarbonSummary.avgConfidence.toFixed(2) }}<template v-if="invoiceCarbonSummary.estimated">（其中 {{ invoiceCarbonSummary.estimated }} 項為估算）</template>
        </p>

        <div class="modal-btn-row">
          <button class="delete-modal-btn" @click="deleteInvoice(selectedInvoiceDetail.id)">刪除此筆</button>
          <button class="primary-action-btn" @click="selectedInvoiceDetail = null">關閉</button>
        </div>
      </div>
    </div>

    <!-- 底部固定導覽列 -->
    <nav class="bottom-nav" v-if="currentTab !== 'scan' && currentTab !== 'manual' && currentTab !== 'meal'">
      <div class="nav-item" :class="{ active: currentTab === 'home' }" @click="currentTab = 'home'">
        <span class="nav-icon">🏠</span>
        <span class="nav-label">首頁</span>
      </div>
      <div class="nav-item" :class="{ active: currentTab === 'invoices' }" @click="currentTab = 'invoices'">
        <span class="nav-icon">🧾</span>
        <span class="nav-label">發票存摺</span>
      </div>
      <div class="nav-item" :class="{ active: currentTab === 'meals' }" @click="currentTab = 'meals'">
        <span class="nav-icon">🍱</span>
        <span class="nav-label">餐點</span>
      </div>
      <div class="nav-item" @click="$router.push('/ledger')">
        <span class="nav-icon">🌱</span>
        <span class="nav-label">碳足跡</span>
      </div>
      <div class="nav-item" :class="{ active: currentTab === 'member' }" @click="currentTab = 'member'">
        <span class="nav-icon">👤</span>
        <span class="nav-label">會員</span>
      </div>
    </nav>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'
import jsQR from 'jsqr'
import { apiFetch, session, todayIso, toIsoDate } from '../api'
import CarbonIcebergCard from '../components/CarbonIcebergCard.vue'

const router = useRouter()
const nickname = ref('使用者')
const userPhone = ref('')
const currentTab = ref('home')
const previousTabBeforeManual = ref('home')
const previousTabBeforeMeal = ref('home')

const totalCarbonKg = ref(0)
const QUICK_MEAL_INGREDIENTS = [
  '國產豬肉',
  '白飯',
  '青菜',
  '雞胸肉',
  '雞蛋',
  '豆腐'
]

const viewportRef = ref(null)
const videoRef = ref(null)
const decodeCanvasRef = ref(null)
const mediaStream = ref(null)
const flashOn = ref(false)
const soundOn = ref(true)
const continuousScan = ref(true)
const scanError = ref(false)
const isExtracting = ref(false)
const isSyncingInvoices = ref(false)
const isSyncingMeals = ref(false)
const isSavingMeal = ref(false)
const isSavingManual = ref(false)
const lastExtractedInvoice = ref(null)
const isCameraRunning = ref(false)
const cameraStatusMsg = ref('')

const detectedBoxes = ref([])
const qrPulseDetected = ref(false)
const duplicateAlertMsg = ref('')
const successToastMsg = ref('')
let scanLoopTimer = null
let qrPulseTimer = null

let pendingLeftQr = null
let pendingRightItems = []
let pendingRightAt = 0
let mergeFlushTimer = null
let rightFallbackTimer = null
const RIGHT_QR_HOLD_MS = 6000
const LEFT_WAIT_RIGHT_MS = 1800

// 發票期別（雙月）：自動產生最近 6 期，不再寫死 115 年的 3 個期別
const buildPeriods = (count = 6) => {
  const now = new Date()
  let year = now.getFullYear()
  let endMonth = now.getMonth() + 1
  if (endMonth % 2 === 1) endMonth += 1
  const list = []
  for (let i = 0; i < count; i++) {
    const startMonth = endMonth - 1
    const pad = (n) => String(n).padStart(2, '0')
    list.unshift(`${year - 1911}年${pad(startMonth)}–${pad(endMonth)}月`)
    endMonth -= 2
    if (endMonth <= 0) {
      endMonth += 12
      year -= 1
    }
  }
  return list
}
const periods = buildPeriods()
const currentPeriodIndex = ref(periods.length - 1)
const mealPeriods = periods
const currentMealPeriodIndex = ref(periods.length - 1)

const showSearchBar = ref(false)
const searchKeyword = ref('')
const sourceFilter = ref('all')
const sortDesc = ref(true)
const selectedInvoiceDetail = ref(null)
const selectedMealDetail = ref(null)
const invoiceList = ref([])

const mealList = ref([])
const mealForm = ref({
  meal_name: '',
  ingredients: [
    { ingredient_name: '', portion_amount: 150.0, unit: 'g' }
  ]
})

const TRACK_CATEGORY_MAP = {
  FT: '一般消費',
  FG: '餐飲消費'
}

const sanitizeMealName = (raw) => {
  return String(raw || '').replace(/[^\u4e00-\u9fffA-Za-z\s]/g, '').slice(0, 20)
}

const roundDecimalTwo = (val) => {
  const num = Number(val)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Number(num.toFixed(2))
}

const selectQuickIngredient = (idx, name) => {
  if (!Array.isArray(mealForm.value.ingredients) || !mealForm.value.ingredients[idx]) return
  mealForm.value.ingredients[idx].ingredient_name = String(name || '').slice(0, 30)
}

const getTodayFormatted = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}/${m}/${d}`
}

const normalizeDateOnly = (rawVal) => {
  const str = String(rawVal || '')
    .trim()
    .replaceAll('—', '-')
    .replaceAll('–', '-')

  if (!str) return getTodayFormatted()

  const rocMatch = str.match(/^(\d{2,3})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*日?$/)
  if (rocMatch) {
    const adYear = Number(rocMatch[1]) + 1911
    const mm = rocMatch[2].padStart(2, '0')
    const dd = rocMatch[3].padStart(2, '0')
    return `${adYear}/${mm}/${dd}`
  }

  const adMatch = str.match(/^(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*日?$/)
  if (adMatch) {
    const yyyy = adMatch[1]
    const mm = adMatch[2].padStart(2, '0')
    const dd = adMatch[3].padStart(2, '0')
    return `${yyyy}/${mm}/${dd}`
  }

  return str.slice(0, 10).replaceAll('-', '/')
}

const formatRocPeriodBadge = (dateStr) => {
  const match = String(dateStr || '').match(/^(\d{4})[/-](\d{2})[/-](\d{2})/)
  if (!match) return periods[currentPeriodIndex.value]
  const year = Number(match[1])
  const month = Number(match[2])
  const rocYear = year - 1911
  const evenEnd = month % 2 === 0 ? month : month + 1
  const oddStart = evenEnd - 1
  const pad = (n) => String(n).padStart(2, '0')
  return `${rocYear}年${pad(oddStart)}–${pad(evenEnd)}月`
}

// 後端餐點資料 → 畫面使用格式
const UNIT_SHORT = { '公克 (g)': 'g', '公斤 (kg)': 'kg', '毫升 (ml)': 'ml', 份: '份' }
const normalizeMealRecord = (raw) => {
  const safeRaw = raw && typeof raw === 'object' ? raw : {}
  const ingredients = (Array.isArray(safeRaw.items) ? safeRaw.items : []).map((it) => ({
    ingredient_name: String(it.ingredient_name || '').trim(),
    portion_amount: Number(it.quantity || 0),
    unit: UNIT_SHORT[it.unit] || it.unit || 'g',
    carbon_kg: Number(it.carbon_kg || 0),
    factor_name: it.factor_name || null,
    confidence: it.confidence,
    is_estimated: Boolean(it.is_estimated)
  }))
  const createdDate = normalizeDateOnly(safeRaw.meal_date || getTodayFormatted())
  return {
    id: safeRaw.id ?? null,
    record_id: safeRaw.record_no || String(safeRaw.id ?? ''),
    meal_name: String(safeRaw.meal_name || ''),
    created_date: createdDate,
    meal_date: createdDate,
    carbon_kg: Number(safeRaw.carbon_kg || 0),
    hidden_carbon_kg: Number(safeRaw.hidden_carbon_kg || 0),
    is_estimated: Boolean(safeRaw.is_estimated),
    ingredients,
    items: ingredients
  }
}

const syncMealsFromCloud = async () => {
  isSyncingMeals.value = true
  try {
    const result = await apiFetch('/api/meals')
    mealList.value = (result.data || []).map(normalizeMealRecord)
  } catch (err) {
    console.warn('同步雲端餐點紀錄失敗：', err)
  } finally {
    isSyncingMeals.value = false
  }
}

// 餐點記錄管理物件：儲存餐點記錄()，碳足跡與隱形碳成本由後端計算
const saveMealToCloud = async (record) => {
  try {
    const result = await apiFetch('/api/meals', {
      method: 'POST',
      body: {
        meal_name: record.meal_name,
        meal_date: todayIso(),
        items: (record.ingredients || []).map((ing) => ({
          ingredient_name: ing.ingredient_name,
          quantity: roundDecimalTwo(ing.portion_amount),
          unit: ing.unit === '份' ? '份' : '公克 (g)'
        }))
      }
    })
    handleWeeklyAlert(result?.weekly_alert)
    return result?.data ? normalizeMealRecord(result.data) : null
  } catch (err) {
    alert(`儲存餐點失敗：${err.message}`)
    return null
  }
}

const openMealTab = () => {
  if (currentTab.value !== 'meal') {
    previousTabBeforeMeal.value = currentTab.value
  }
  currentTab.value = 'meal'
}

const addMealIngredientRow = () => {
  if (!Array.isArray(mealForm.value.ingredients)) {
    mealForm.value.ingredients = []
  }
  mealForm.value.ingredients.push({
    ingredient_name: '',
    portion_amount: 100.0,
    unit: 'g'
  })
}

const submitMealRecord = async () => {
  if (isSavingMeal.value) return
  const mealName = sanitizeMealName(mealForm.value.meal_name || '').trim()
  mealForm.value.meal_name = mealName
  if (!mealName) {
    alert('請輸入餐點名稱（限中英文字元，最多 20 字元）')
    return
  }

  const validIngredients = (Array.isArray(mealForm.value.ingredients) ? mealForm.value.ingredients : [])
    .map((ing) => ({
      ingredient_name: String(ing?.ingredient_name || '').trim().slice(0, 30),
      portion_amount: roundDecimalTwo(ing?.portion_amount),
      unit: ing?.unit === '份' ? '份' : 'g'
    }))
    .filter((ing) => ing.ingredient_name && ing.portion_amount > 0)

  if (validIngredients.length === 0) {
    alert('請至少輸入一項食材品項，且食用份量需大於 0')
    return
  }
  if (validIngredients.some((ing) => ing.portion_amount > 999.99)) {
    alert('食用份量需介於 0.01～999.99 之間')
    return
  }

  isSavingMeal.value = true
  try {
    const savedRecord = await saveMealToCloud({ meal_name: mealName, ingredients: validIngredients })
    if (!savedRecord) return

    mealList.value.unshift(savedRecord)
    await refreshTotalCarbonKg()
    notifyEstimatedItems(savedRecord.ingredients, '食材')
    mealForm.value = {
      meal_name: '',
      ingredients: [{ ingredient_name: '', portion_amount: 150.0, unit: 'g' }]
    }
    currentMealPeriodIndex.value = mealPeriods.length - 1
    currentTab.value = 'meals'
  } finally {
    isSavingMeal.value = false
  }
}

const openMealDetail = (meal) => {
  selectedMealDetail.value = normalizeMealRecord(meal)
}

const deleteMealRecord = async (mealId) => {
  if (!mealId || !confirm('確定要刪除這筆餐點紀錄嗎？')) return
  try {
    await apiFetch(`/api/meals/${encodeURIComponent(mealId)}`, { method: 'DELETE' })
  } catch (err) {
    alert(`刪除失敗：${err.message}`)
    return
  }
  mealList.value = (mealList.value || []).filter((item) => item.id !== mealId)
  if (selectedMealDetail.value?.id === mealId) selectedMealDetail.value = null
  await refreshTotalCarbonKg()
}

const filteredMeals = computed(() => {
  const activePeriod = mealPeriods[currentMealPeriodIndex.value]
  return (Array.isArray(mealList.value) ? mealList.value : []).filter(
    (m) => m && formatRocPeriodBadge(m.created_date || m.meal_date) === activePeriod
  )
})

const prevMealPeriod = () => {
  if (currentMealPeriodIndex.value > 0) currentMealPeriodIndex.value--
}

const nextMealPeriod = () => {
  if (currentMealPeriodIndex.value < mealPeriods.length - 1) currentMealPeriodIndex.value++
}

const tradEditorForm = ref({
  invoice_type_label: '傳統發票',
  purchase_date: '',
  track_alpha: '',
  track_digits: '',
  total_amount: 0,
  merchant_name: '',
  items: []
})

const resetTradEditorForm = () => {
  tradEditorForm.value = {
    invoice_type_label: '傳統發票',
    purchase_date: '',
    track_alpha: '',
    track_digits: '',
    total_amount: 0,
    merchant_name: '',
    items: []
  }
}

const isNonProductCode = (name) => {
  const s = String(name || '').trim()
  if (!s || s.length > 100) return true
  if (/^\*+$/.test(s)) return true
  if (/^-?\d+(\.\d+)?$/.test(s)) return true
  if (/^[A-Za-z]{1,4}\d{1,}$/.test(s)) return true
  if (/^[012]$/.test(s)) return true
  return false
}

const isSubstantiveProductItem = (item) => {
  const name = String(item?.item_name || '').trim()
  const amount = Number(item?.amount || 0)
  // 金額 0 的套餐內含品（例：套餐的薯條、飲料）仍是實際商品，要計碳；只有負數才是折扣
  if (!name || amount < 0) return false
  if (/折扣|折讓|折抵|特價|調整|滿額贈|點數折/.test(name)) return false
  return true
}

const getSubstantiveItems = (items = []) => {
  return (Array.isArray(items) ? items : []).filter(isSubstantiveProductItem)
}

const buildSummaryTitle = (items = [], merchantName = '') => {
  const substantive = getSubstantiveItems(items)
  if (substantive.length > 1) {
    return `${substantive[0].item_name} 等 ${substantive.length} 項`
  }
  if (substantive.length === 1) {
    return substantive[0].item_name
  }
  return `${merchantName || '一般消費'}（無逐項明細）`
}

const decodeTextSafely = (str) => {
  const cleaned = String(str || '').trim()
  if (!cleaned) return ''
  if (cleaned.length >= 4 && cleaned.length % 4 === 0 && /^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    try {
      const binary = atob(cleaned)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i)
      }
      for (const enc of ['utf-8', 'big5']) {
        try {
          const decoded = new TextDecoder(enc, { fatal: true }).decode(bytes).trim()
          if (decoded && !/[\x00-\x08\x0E-\x1F\uFFFD]/.test(decoded)) {
            return decoded
          }
        } catch {
          // 嘗試下一個編碼
        }
      }
    } catch {
      // 非 Base64 則維持原字串
    }
  }
  return cleaned
}

const normalizeItemRow = (item) => {
  const name = decodeTextSafely(item?.item_name ?? item?.name ?? '').trim()
  const qtyNum = Number(String(item?.quantity ?? item?.qty ?? 1).replaceAll(',', ''))
  const quantity = Number.isFinite(qtyNum) && qtyNum !== 0 ? Math.abs(qtyNum) : 1
  const rawPrice = Number(String(item?.unit_price ?? item?.price ?? '').replaceAll(',', ''))
  const rawAmt = Number(String(item?.amount ?? '').replaceAll(',', ''))

  const unitPrice = Number.isFinite(rawPrice) && rawPrice !== 0
    ? rawPrice
    : Number.isFinite(rawAmt) && rawAmt !== 0
    ? Number((rawAmt / quantity).toFixed(2))
    : 0

  const amount = Number.isFinite(rawAmt) && rawAmt !== 0
    ? Number(rawAmt.toFixed(2))
    : Number((quantity * unitPrice).toFixed(2))

  const row = {
    item_name: name,
    quantity,
    unit_price: unitPrice,
    amount
  }

  return {
    ...row,
    is_substantive: isSubstantiveProductItem(row)
  }
}

const isValidParsedItem = (item) => {
  const name = String(item?.item_name || '').trim()
  if (isNonProductCode(name)) return false
  return Number.isFinite(Number(item?.amount)) && Number(item?.amount) !== 0 && Math.abs(Number(item?.amount)) < 1000000
}

const mergeUniqueItems = (baseItems = [], extraItems = []) => {
  const merged = []
  const seen = new Set()
  const safeBase = Array.isArray(baseItems) ? baseItems : []
  const safeExtra = Array.isArray(extraItems) ? extraItems : []
  for (const raw of [...safeBase, ...safeExtra]) {
    const norm = normalizeItemRow(raw)
    if (!isValidParsedItem(norm)) continue
    const key = `${norm.item_name}__${norm.quantity}__${norm.unit_price}__${norm.amount}`
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(norm)
    }
  }
  return merged
}

const reconcileInvoiceAmounts = (items = [], qrTotalAmount = 0) => {
  const cleanItems = mergeUniqueItems(Array.isArray(items) ? items : [], [])
  const itemsSum = Number(
    cleanItems.reduce((acc, it) => acc + Number(it.amount || 0), 0).toFixed(2)
  )

  const totalAmount =
    Number(qrTotalAmount) > 0 ? Number(qrTotalAmount) : itemsSum

  const diff = Number((totalAmount - itemsSum).toFixed(2))

  if (cleanItems.length > 0 && Number(qrTotalAmount) > 0 && diff < 0) {
    return {
      items: mergeUniqueItems(cleanItems, [
        {
          item_name: '折扣／折讓調整',
          quantity: 1,
          unit_price: diff,
          amount: diff
        }
      ]),
      totalAmount,
      unmatchedDiff: 0
    }
  }

  return {
    items: cleanItems,
    totalAmount,
    unmatchedDiff: diff > 0 ? diff : 0
  }
}

// ---- 推播通知（每週高碳排提醒）----
const notifications = ref([])
const unreadCount = ref(0)
const notifyEnabled = ref(true)
const weeklyThresholdKg = ref(15)
const showNotifications = ref(false)

const loadNotifications = async () => {
  try {
    const res = await apiFetch('/api/notifications')
    notifications.value = res.data || []
    unreadCount.value = Number(res.unread_count || 0)
    notifyEnabled.value = Boolean(res.notify_enabled)
    weeklyThresholdKg.value = Number(res.weekly_threshold_kg || 15)
  } catch (err) {
    console.warn('讀取通知失敗：', err)
  }
}

const openNotifications = async () => {
  await loadNotifications()
  showNotifications.value = true
}

// 開啟減碳建議頁()：點選通知後標示已讀並前往低碳替代建議
const openNotification = async (n) => {
  try {
    const res = await apiFetch(`/api/notifications/${n.id}/read`, { method: 'POST' })
    showNotifications.value = false
    router.push(res.link || '/advice')
  } catch (err) {
    alert(err.message)
  }
}

const markAllRead = async () => {
  try {
    await apiFetch('/api/notifications/read-all', { method: 'POST' })
    await loadNotifications()
  } catch (err) {
    alert(err.message)
  }
}

// 新增發票／餐點後若觸發本週高碳排提醒，立即顯示
const handleWeeklyAlert = (weekly) => {
  if (weekly?.notified) {
    unreadCount.value += 1
    alert(`🔔 本週碳排已達 ${weekly.week_carbon_kg} kg CO₂e，超過每週門檻 ${weekly.threshold_kg} kg。點右上角通知可查看低碳替代建議。`)
  }
}

const loadUserSession = () => {
  nickname.value = session.nickname
  userPhone.value = session.phone
}

// ---- 匯入財政部電子發票整合服務平台 CSV（手機條碼發票查詢 → 下載）----
const MOF_EINVOICE_URL = 'https://www.einvoice.nat.gov.tw/portal/btc/mobile/btc502w/detail'
const csvImporting = ref(false)
const csvProgress = ref('')
const csvResultMsg = ref('')

const decodeCsvBytes = (buf) => {
  for (const enc of ['utf-8', 'big5']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(buf).replace(/^\uFEFF/, '')
    } catch {
      // 換下一種編碼
    }
  }
  return new TextDecoder('utf-8').decode(buf)
}

const parseCsv = (text) => {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows
}

const guessCsvCategory = (store, items) => {
  if (/便利|統一超商|全家|萊爾富|OK|來來/.test(store)) return '便利商店'
  if (/全聯|家樂福|大潤發|好市多|愛買|美廉社|超市|量販/.test(store)) return '量販超市'
  const food = /堡|飯|麵|薯|派|蛋|雞|豬|牛|奶|茶|咖啡|飲|餐|便當|巧克力|餅|湯|吐司|沙拉|可樂|雪碧|果汁|豆漿|乳|零食|洋芋片|海苔|糖/
  const nonFood = /飯店|茶樹|菜瓜布|奶瓶/g // 含食物字但不是食物
  if (/餐|食|小吃|廚|鍋|外送/.test(store) || items.some((it) => it.amount >= 0 && food.test(it.item_name.replace(nonFood, '')))) return '餐飲消費'
  return '一般消費'
}

const buildInvoicesFromCsv = (rows) => {
  const header = rows[0].map((h) => h.trim())
  const col = (...must) => header.findIndex((h) => must.every((m) => h.includes(m)))
  const c = {
    no: col('發票號碼'), date: col('發票日期'), total: col('發票金額'), status: col('發票狀態'),
    sellerId: col('賣方', '統'), seller: col('賣方名稱'), name: col('品名'),
    qty: col('數量'), price: col('單價'), amount: col('消費明細', '金額')
  }
  if (c.no < 0 || c.date < 0 || c.name < 0) throw new Error('這不是財政部「手機條碼發票查詢」下載的 CSV（找不到發票號碼、發票日期或品名欄位）')
  const get = (r, i) => (i >= 0 && i < r.length ? String(r[i]).trim() : '')
  const num = (s, d = 0) => { const n = Number(String(s).replace(/,/g, '')); return Number.isFinite(n) && s !== '' ? n : d }
  // 蝦皮等平台的發票號碼末 3 碼會被遮成 ***：依日期與賣方補上固定數字，重複匯入時仍能辨識為同一張
  const fillMasked = (no, key) => {
    const stars = (no.match(/\*/g) || []).length
    if (!stars) return no
    let h = 0
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 1000000007
    const digits = String(h % 10 ** stars).padStart(stars, '0')
    let k = 0
    return no.replace(/\*/g, () => digits[k++])
  }
  const map = new Map()
  let voided = 0
  for (const r of rows.slice(1)) {
    const rawNo = get(r, c.no).replace(/[^A-Za-z0-9*]/g, '').toUpperCase()
    if (!/^[A-Z]{2}[0-9*]{8}$/.test(rawNo)) continue
    if (get(r, c.status).includes('作廢')) { voided++; continue }
    const groupKey = `${rawNo}|${get(r, c.date)}|${get(r, c.sellerId)}`
    const no = fillMasked(rawNo, groupKey)
    if (!map.has(groupKey)) {
      const d = get(r, c.date).replace(/\D/g, '')
      const date = d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`
        : d.length === 7 ? `${Number(d.slice(0, 3)) + 1911}-${d.slice(3, 5)}-${d.slice(5, 7)}` : null
      const taxId = get(r, c.sellerId).replace(/\D/g, '')
      map.set(groupKey, {
        invoice_number: no, purchase_date: date, store_name: get(r, c.seller) || null,
        seller_tax_id: taxId.length === 8 ? taxId : null, total_amount: num(get(r, c.total)),
        source_type: 'qr', items: []
      })
    }
    const name = get(r, c.name)
    if (!name) continue
    let qty = num(get(r, c.qty), 1)
    let price = num(get(r, c.price), 0)
    let amount = num(get(r, c.amount), qty * price)
    if (qty <= 0) { qty = 1; price = 0; amount = 0 }
    if (amount < 0 && price > 0) price = -price
    map.get(groupKey).items.push({ item_name: name.slice(0, 120), quantity: qty, unit_price: price, amount })
  }
  const list = [...map.values()].filter((inv) => inv.purchase_date && inv.items.length)
  list.forEach((inv) => {
    inv.category_name = guessCsvCategory(inv.store_name || '', inv.items)
    // 財政部 CSV 的「發票金額」欄每列填的是該品項金額，不是整張總額：改用明細加總（含折扣負數）
    const itemsSum = Number(inv.items.reduce((acc, it) => acc + Number(it.amount || 0), 0).toFixed(2))
    if (inv.items.length > 1 || itemsSum > 0) inv.total_amount = Math.max(itemsSum, 0)
  })
  return { list, voided }
}

const csvDragOver = ref(false)

const onCsvDragLeave = (event) => {
  // 只有真的離開卡片（而不是移到卡片內的子元素）才取消高亮
  if (!event.currentTarget.contains(event.relatedTarget)) csvDragOver.value = false
}

const onCsvDrop = async (event) => {
  csvDragOver.value = false
  if (csvImporting.value) return
  const file = event.dataTransfer?.files?.[0]
  if (!file) return
  if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
    csvResultMsg.value = '⚠️ 請拖入財政部下載的 .csv 檔案'
    return
  }
  await importCsvFile(file)
}

const importMofCsv = async (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  await importCsvFile(file)
}

const importCsvFile = async (file) => {
  csvResultMsg.value = ''
  let parsed
  try {
    const rows = parseCsv(decodeCsvBytes(await file.arrayBuffer()))
    if (rows.length < 2) throw new Error('CSV 沒有資料')
    parsed = buildInvoicesFromCsv(rows)
  } catch (err) {
    csvResultMsg.value = `⚠️ ${err.message}`
    return
  }
  if (!parsed.list.length) {
    csvResultMsg.value = '⚠️ CSV 裡沒有可匯入的發票'
    return
  }
  if (!confirm(`讀到 ${parsed.list.length} 張發票（略過作廢 ${parsed.voided} 張），確定匯入嗎？`)) return
  csvImporting.value = true
  let ok = 0, dup = 0, fail = 0
  for (const [i, inv] of parsed.list.entries()) {
    csvProgress.value = `${i + 1}/${parsed.list.length}`
    try {
      await apiFetch('/api/invoices', { method: 'POST', body: inv })
      ok++
    } catch (err) {
      if (err.status === 409) dup++
      else { fail++; console.warn('匯入失敗', inv.invoice_number, err) }
    }
  }
  csvImporting.value = false
  csvProgress.value = ''
  csvResultMsg.value = `✅ 新匯入 ${ok} 張、已存在略過 ${dup} 張${fail ? `、失敗 ${fail} 張` : ''}`
  await syncInvoicesFromCloud()
  await refreshTotalCarbonKg()
  // 切到最新一張匯入發票所在的期別，匯入完立刻看得到
  const latest = parsed.list.map((inv) => inv.purchase_date).sort().pop()
  const idx = periods.indexOf(formatRocPeriodBadge(latest))
  if (idx >= 0) currentPeriodIndex.value = idx
}

const syncInvoicesFromCloud = async () => {
  isSyncingInvoices.value = true
  try {
    const result = await apiFetch('/api/invoices')
    invoiceList.value = (result.data || []).filter((inv) => inv && typeof inv === 'object').map(fromServerInvoice)
  } catch (err) {
    console.warn('同步雲端發票失敗：', err)
  } finally {
    isSyncingInvoices.value = false
  }
}

// 後端發票資料 → 畫面使用格式（明細已含後端計算的碳排與信心分數）
const fromServerInvoice = (inv) => {
  const items = (Array.isArray(inv.items) ? inv.items : []).map((it) => ({
    ...it,
    is_substantive: isSubstantiveProductItem(it)
  }))
  const itemsSum = Number(items.reduce((acc, it) => acc + Number(it.amount || 0), 0).toFixed(2))
  const total = Number(inv.total_amount || 0)
  return {
    ...inv,
    purchase_date: normalizeDateOnly(inv.purchase_date),
    total_amount: total,
    unmatched_diff: items.length > 0 && total - itemsSum > 0 ? Number((total - itemsSum).toFixed(2)) : 0,
    summary_title: buildSummaryTitle(items, inv.store_name || inv.merchant_name),
    items
  }
}

// 儲存發票主檔與明細；碳排一律由後端逐項語意對齊後計算（舊版未送出碳排，資料庫碳排恆為 0）
// 發票已存在時後端回傳 409，丟出錯誤讓呼叫端顯示「發票已存在」
const saveInvoiceToCloud = async (record, sourceType = 'qr') => {
  const result = await apiFetch('/api/invoices', { method: 'POST', body: buildInvoiceBody(record, sourceType) })
  handleWeeklyAlert(result.weekly_alert)
  return fromServerInvoice(result.data)
}

// 整張發票的合併摘要：已計碳的品項數、平均信心（依各品項碳排加權）
const invoiceCarbonSummary = computed(() => {
  const rows = (selectedInvoiceDetail.value?.items || []).filter((it) => it.record_id)
  const totalKg = rows.reduce((acc, it) => acc + Number(it.carbon_kg || 0), 0)
  const avgConfidence = !rows.length ? 0
    : totalKg > 0
      ? rows.reduce((acc, it) => acc + Number(it.confidence || 0) * Number(it.carbon_kg || 0), 0) / totalKg
      : rows.reduce((acc, it) => acc + Number(it.confidence || 0), 0) / rows.length
  return { count: rows.length, avgConfidence, estimated: rows.filter((it) => it.is_estimated).length }
})

const openInvoiceDetail = (inv) => {
  selectedInvoiceDetail.value = inv
}

const triggerGreenPulse = () => {
  qrPulseDetected.value = true
  if (qrPulseTimer) clearTimeout(qrPulseTimer)
  qrPulseTimer = setTimeout(() => {
    qrPulseDetected.value = false
  }, 1100)
}

const clearPendingTimersOnly = () => {
  if (mergeFlushTimer) {
    clearTimeout(mergeFlushTimer)
    mergeFlushTimer = null
  }
  if (rightFallbackTimer) {
    clearTimeout(rightFallbackTimer)
    rightFallbackTimer = null
  }
}

const resetPendingQrMerge = () => {
  clearPendingTimersOnly()
  pendingLeftQr = null
  pendingRightItems = []
  pendingRightAt = 0
}

const stopScanLoop = () => {
  if (scanLoopTimer) {
    clearInterval(scanLoopTimer)
    scanLoopTimer = null
  }
  if (qrPulseTimer) {
    clearTimeout(qrPulseTimer)
    qrPulseTimer = null
  }
  resetPendingQrMerge()
  detectedBoxes.value = []
  qrPulseDetected.value = false
}

const addTradItemRow = () => {
  if (!Array.isArray(tradEditorForm.value.items)) {
    tradEditorForm.value.items = []
  }
  tradEditorForm.value.items.push({
    item_name: '',
    quantity: 1,
    unit_price: null
  })
}

const removeTradItemRow = (idx) => {
  if (Array.isArray(tradEditorForm.value.items)) {
    tradEditorForm.value.items.splice(idx, 1)
  }
}

// 手動輸入消費明細：檢查欄位格式()（表 4-1-2-1-2-2-1）
//   必填：消費日期（不得晚於今日）、品名、數量（> 0）、單價（≥ 0）；金額 = 數量 × 單價
//   選填：發票號碼（未填由後端自動產生 MN 流水號）、商家名稱
const manualItemsTotal = computed(() =>
  (tradEditorForm.value.items || []).reduce(
    (sum, it) => sum + Number(it.quantity || 0) * Number(it.unit_price || 0),
    0
  )
)

const submitTraditionalInvoice = async () => {
  if (isSavingManual.value) return
  const alpha = String(tradEditorForm.value.track_alpha || '').toUpperCase().replace(/[^A-Z]/g, '')
  const digits = String(tradEditorForm.value.track_digits || '').replace(/\D/g, '')
  const manualDate = String(tradEditorForm.value.purchase_date || '').trim()
  const isElectronicManual = tradEditorForm.value.invoice_type_label === '電子發票'

  if (!/^\d{4}-\d{2}-\d{2}$/.test(manualDate)) {
    alert('請選擇消費日期')
    return
  }
  if (manualDate > todayIso()) {
    alert('消費日期不得晚於今日')
    return
  }
  const hasNumber = alpha.length > 0 || digits.length > 0
  if (hasNumber && (alpha.length !== 2 || digits.length !== 8)) {
    alert('發票號碼需為 2 碼英文＋8 碼數字，或留空由系統自動編號')
    return
  }

  const rawItems = (Array.isArray(tradEditorForm.value.items) ? tradEditorForm.value.items : [])
    .filter((it) => String(it?.item_name || '').trim().length > 0)
  if (rawItems.length === 0) {
    alert('請至少輸入一筆消費明細（品名、數量、單價）')
    return
  }
  if (rawItems.some((it) => !(Number(it.quantity) > 0))) {
    alert('數量需大於 0')
    return
  }
  if (rawItems.some((it) => it.unit_price === '' || it.unit_price === null || it.unit_price === undefined || Number(it.unit_price) < 0)) {
    alert('請輸入單價，且單價不可為負數')
    return
  }
  const validItems = rawItems.map((it) => {
    const qty = Number(Number(it.quantity).toFixed(2))
    const price = Number(Number(it.unit_price).toFixed(2))
    return {
      item_name: String(it.item_name || '').trim().slice(0, 60),
      quantity: qty,
      unit_price: price,
      amount: Number((qty * price).toFixed(2))
    }
  })
  const finalTotalAmount = validItems.reduce((sum, it) => sum + it.amount, 0)

  const defaultTypeLabel = isElectronicManual ? '電子發票' : '手動輸入'
  const storeName = String(tradEditorForm.value.merchant_name || '').trim() || defaultTypeLabel
  const sourceType = isElectronicManual ? 'electronic' : 'traditional'

  isSavingManual.value = true
  try {
    const saved = await saveInvoiceToCloud(
      {
        invoice_number: hasNumber ? `${alpha}${digits}` : null,
        purchase_date: manualDate,
        store_name: storeName,
        category_name: (hasNumber && TRACK_CATEGORY_MAP[alpha]) || '一般消費',
        total_amount: finalTotalAmount,
        items: validItems
      },
      sourceType
    )
    invoiceList.value.unshift(saved)
    lastExtractedInvoice.value = saved
    await refreshTotalCarbonKg()
    resetTradEditorForm()
    notifyEstimatedItems(saved.items, '商品')
    currentPeriodIndex.value = Math.max(0, periods.indexOf(formatRocPeriodBadge(saved.purchase_date)))
    currentTab.value = 'invoices'
  } catch (err) {
    alert(err.status === 409 ? '此發票已登錄過，請勿重複輸入' : `儲存失敗：${err.message}`)
  } finally {
    isSavingManual.value = false
  }
}

// 例外狀況：資料庫中無對應品項 → 以類別平均估算並提醒使用者
const notifyEstimatedItems = (items = [], label = '食材') => {
  const est = (items || []).filter((it) => it.is_estimated).map((it) => it.item_name || it.ingredient_name)
  if (est.length === 0) return
  alert(`資料庫中無對應${label}「${est.join('、')}」，已以類別平均估算碳排並計入碳帳本。`)
}

const parseTaiwanInvoiceQr = (rawPayload) => {
  const result = {
    isExtensionOnly: false,
    invoiceNumber: '',
    rocDate: '',
    isoDate: '',
    randomCode: '',
    salesAmount: 0,
    totalAmount: 0,
    buyerBan: '',
    sellerBan: '',
    merchantName: '',
    expectedItemCount: 0,
    items: []
  }

  if (typeof rawPayload !== 'string') return result
  const text = rawPayload.trim()
  if (!text) return result

  const normalizeTokens = (str) => {
    const decoded = decodeTextSafely(str)
    return decoded
      .replaceAll('：', ':')
      .replaceAll('｜', ':')
      .replaceAll('|', ':')
      .replaceAll('\r\n', ':')
      .replaceAll('\n', ':')
      .split(':')
      .map((t) => decodeTextSafely(t).trim())
      .filter(Boolean)
  }

  const parseReceiptItems = (tokens = []) => {
    const parsedItems = []
    let i = 0

    while (i < tokens.length) {
      const t0 = decodeTextSafely(tokens[i] || '').trim()
      const t1 = String(tokens[i + 1] || '').trim().replaceAll(',', '')
      const t2 = String(tokens[i + 2] || '').trim().replaceAll(',', '')

      if (
        i + 2 < tokens.length &&
        !isNonProductCode(t0) &&
        /^-?\d+(\.\d+)?$/.test(t1) &&
        /^-?\d+(\.\d+)?$/.test(t2)
      ) {
        const qty = Number(t1)
        const priceOrAmt = Number(t2)
        if (
          Number.isFinite(qty) &&
          Number.isFinite(priceOrAmt) &&
          qty > 0 &&
          qty < 10000 &&
          priceOrAmt !== 0 &&
          Math.abs(priceOrAmt) < 1000000
        ) {
          const cleanQty = Number(qty.toFixed(2))
          const amount =
            priceOrAmt < 0
              ? Number(priceOrAmt.toFixed(2))
              : Number((cleanQty * priceOrAmt).toFixed(2))

          parsedItems.push({
            item_name: t0,
            quantity: cleanQty,
            unit_price: priceOrAmt,
            amount
          })
          i += 3
          continue
        }
      }

      if (
        i + 1 < tokens.length &&
        !isNonProductCode(t0) &&
        /^-\d+(\.\d+)?$/.test(t1)
      ) {
        const negAmt = Number(t1)
        if (Number.isFinite(negAmt) && negAmt < 0 && Math.abs(negAmt) < 1000000) {
          parsedItems.push({
            item_name: t0,
            quantity: 1,
            unit_price: Number(negAmt.toFixed(2)),
            amount: Number(negAmt.toFixed(2))
          })
          i += 2
          continue
        }
      }

      i += 1
    }

    return mergeUniqueItems([], parsedItems)
  }

  if (text.startsWith('**')) {
    result.isExtensionOnly = true
    const rawTokens = normalizeTokens(text.slice(2))
    let startIdx = 0
    if (
      rawTokens.length >= 3 &&
      /^\d+$/.test(rawTokens[0]) &&
      /^[012]$/.test(rawTokens[1])
    ) {
      startIdx = 2
    }
    result.items = parseReceiptItems(rawTokens.slice(startIdx))
    return result
  }

  if (text.length >= 21 && /^[A-Z]{2}\d{8}/i.test(text)) {
    result.invoiceNumber = text.slice(0, 10).toUpperCase()

    const roc = text.slice(10, 17)
    if (/^\d{7}$/.test(roc)) {
      result.rocDate = roc
      const westernYear = Number(roc.slice(0, 3)) + 1911
      const mm = roc.slice(3, 5)
      const dd = roc.slice(5, 7)
      result.isoDate = `${westernYear}/${mm}/${dd}`
    }

    const rand = text.slice(17, 21)
    if (/^\d{4}$/.test(rand)) {
      result.randomCode = rand
    }

    if (text.length >= 37) {
      const salesHex = text.slice(21, 29)
      const totalHex = text.slice(29, 37)
      const parseAmountField = (str) => {
        if (!str || str === '00000000') return 0
        if (/^[0-9A-Fa-f]{8}$/.test(str)) {
          const hexVal = parseInt(str, 16)
          if (!Number.isNaN(hexVal) && hexVal > 0 && hexVal < 100000000) {
            return hexVal
          }
        }
        const decVal = Number(str)
        return Number.isFinite(decVal) && decVal > 0 ? decVal : 0
      }
      result.salesAmount = parseAmountField(salesHex)
      result.totalAmount = parseAmountField(totalHex) || result.salesAmount
    }

    if (text.length >= 53) {
      const buyer = text.slice(37, 45)
      const seller = text.slice(45, 53)
      if (/^\d{8}$/.test(buyer) && buyer !== '00000000') {
        result.buyerBan = buyer
      }
      if (/^\d{8}$/.test(seller)) {
        result.sellerBan = seller
      }
    }

    if (text.length > 77) {
      const parts = normalizeTokens(text.slice(77))
      if (parts.length > 0 && parts[0].startsWith('**')) {
        parts.shift()
      }
      if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
        result.expectedItemCount = Number(parts[0])
        parts.shift()
        if (parts.length > 0 && /^[012]$/.test(parts[0])) {
          parts.shift()
        }
      }
      result.items = parseReceiptItems(parts)
    }
  }

  return result
}

const flushPendingInvoice = async () => {
  clearPendingTimersOnly()
  if (!pendingLeftQr || isExtracting.value || scanConfirm.value) return

  const leftSnapshot = pendingLeftQr
  const hasFreshRight =
    pendingRightItems.length > 0 && Date.now() - pendingRightAt <= RIGHT_QR_HOLD_MS
  const rightSnapshot = hasFreshRight ? [...pendingRightItems] : []

  pendingLeftQr = null
  pendingRightItems = []
  pendingRightAt = 0

  const mergedItems = mergeUniqueItems(leftSnapshot.parsed.items || [], rightSnapshot)

  await processInvoiceLookup(
    {
      invoiceType: 'electronic',
      invoiceNumber: leftSnapshot.parsed.invoiceNumber,
      invoiceDate: leftSnapshot.parsed.isoDate,
      randomCode: leftSnapshot.parsed.randomCode,
      totalAmount: leftSnapshot.parsed.totalAmount,
      merchantName: leftSnapshot.parsed.merchantName,
      sellerBan: leftSnapshot.parsed.sellerBan,
      items: mergedItems
    },
    leftSnapshot.rawText,
    'qr'
  )
}

const scheduleFlushForLeftQr = () => {
  if (mergeFlushTimer) {
    clearTimeout(mergeFlushTimer)
    mergeFlushTimer = null
  }
  if (!pendingLeftQr) return

  const expectedCount = Number(pendingLeftQr.parsed.expectedItemCount || 0)
  const currentCount = (pendingLeftQr.parsed.items || []).length + pendingRightItems.length
  const hasAllExpectedItems = expectedCount > 0 && currentCount >= expectedCount

  if (hasAllExpectedItems || pendingRightItems.length > 0) {
    flushPendingInvoice()
    return
  }

  successToastMsg.value = `已掃描 ${pendingLeftQr.parsed.invoiceNumber}，可靠近右 QR 補明細`

  mergeFlushTimer = setTimeout(() => {
    successToastMsg.value = ''
    flushPendingInvoice()
  }, LEFT_WAIT_RIGHT_MS)
}

const handleFrameQrTexts = async (rawTexts = []) => {
  if (scanConfirm.value) return // 確認畫面開啟時暫停辨識
  const uniqueTexts = Array.from(
    new Set((Array.isArray(rawTexts) ? rawTexts : []).map((t) => String(t || '').trim()).filter(Boolean))
  )
  if (uniqueTexts.length === 0) return

  triggerGreenPulse()

  const leftEntries = []
  const rightEntries = []

  for (const text of uniqueTexts) {
    const parsed = parseTaiwanInvoiceQr(text)
    if (parsed.isExtensionOnly || text.startsWith('**')) {
      rightEntries.push({ rawText: text, parsed })
    } else if (parsed.invoiceNumber && /^[A-Z]{2}\d{8}$/.test(parsed.invoiceNumber)) {
      leftEntries.push({ rawText: text, parsed })
    }
  }

  if (leftEntries.length > 0 && rightEntries.length > 0) {
    clearPendingTimersOnly()
    const mainLeft = leftEntries[0]
    const exists = (invoiceList.value || []).some(
      (inv) => inv?.invoice_number === mainLeft.parsed.invoiceNumber
    )
    if (exists) {
      pendingLeftQr = null
      pendingRightItems = []
      pendingRightAt = 0
      duplicateAlertMsg.value = '發票已存在'
      setTimeout(() => {
        duplicateAlertMsg.value = ''
      }, 2200)
      return
    }

    let combinedRightItems = [...pendingRightItems]
    for (const r of rightEntries) {
      combinedRightItems = mergeUniqueItems(combinedRightItems, r.parsed.items || [])
    }
    const mergedItems = mergeUniqueItems(mainLeft.parsed.items || [], combinedRightItems)

    pendingLeftQr = null
    pendingRightItems = []
    pendingRightAt = 0

    await processInvoiceLookup(
      {
        invoiceType: 'electronic',
        invoiceNumber: mainLeft.parsed.invoiceNumber,
        invoiceDate: mainLeft.parsed.isoDate,
        randomCode: mainLeft.parsed.randomCode,
        totalAmount: mainLeft.parsed.totalAmount,
        merchantName: mainLeft.parsed.merchantName,
        sellerBan: mainLeft.parsed.sellerBan,
        items: mergedItems
      },
      mainLeft.rawText,
      'qr'
    )
    return
  }

  if (rightEntries.length > 0) {
    for (const r of rightEntries) {
      pendingRightItems = mergeUniqueItems(pendingRightItems, r.parsed.items || [])
    }
    pendingRightAt = Date.now()

    if (pendingLeftQr) {
      await flushPendingInvoice()
      return
    }

    if (rightFallbackTimer) clearTimeout(rightFallbackTimer)
    rightFallbackTimer = setTimeout(() => {
      if (!pendingLeftQr && pendingRightItems.length > 0) {
        pendingRightItems = []
        pendingRightAt = 0
      }
    }, RIGHT_QR_HOLD_MS)
    return
  }

  if (leftEntries.length > 0) {
    const mainLeft = leftEntries[0]
    const exists = (invoiceList.value || []).some(
      (inv) => inv?.invoice_number === mainLeft.parsed.invoiceNumber
    )
    if (exists) {
      duplicateAlertMsg.value = '發票已存在'
      setTimeout(() => {
        duplicateAlertMsg.value = ''
      }, 2200)
      return
    }

    if (pendingLeftQr && pendingLeftQr.parsed.invoiceNumber !== mainLeft.parsed.invoiceNumber) {
      await flushPendingInvoice()
    }

    pendingLeftQr = mainLeft
    scheduleFlushForLeftQr()
  }
}

const computeViewportBoxStyle = (x, y, w, h, srcW, srcH, viewport) => {
  const vpRect = viewport.getBoundingClientRect()
  const scale = Math.max(vpRect.width / srcW, vpRect.height / srcH)
  const renderedW = srcW * scale
  const renderedH = srcH * scale
  const offsetX = (vpRect.width - renderedW) / 2
  const offsetY = (vpRect.height - renderedH) / 2

  return {
    left: `${x * scale + offsetX}px`,
    top: `${y * scale + offsetY}px`,
    width: `${w * scale}px`,
    height: `${h * scale}px`
  }
}

const decodeCanvasFrame = (srcVideo, tempCanvas, cropRect) => {
  const vw = srcVideo.videoWidth
  const vh = srcVideo.videoHeight
  const sx = Math.max(0, Math.floor((cropRect?.x ?? 0) * vw))
  const sy = Math.max(0, Math.floor((cropRect?.y ?? 0) * vh))
  const sw = Math.max(1, Math.floor((cropRect?.w ?? 1) * vw))
  const sh = Math.max(1, Math.floor((cropRect?.h ?? 1) * vh))

  const targetW = Math.min(sw, 640)
  const targetH = Math.max(1, Math.round((sh / sw) * targetW))
  if (tempCanvas.width !== targetW || tempCanvas.height !== targetH) {
    tempCanvas.width = targetW
    tempCanvas.height = targetH
  }

  const ctx = tempCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []

  ctx.drawImage(srcVideo, sx, sy, sw, sh, 0, 0, targetW, targetH)
  const imageData = ctx.getImageData(0, 0, targetW, targetH)
  const code = jsQR(imageData.data, targetW, targetH, {
    inversionAttempts: 'attemptBoth'
  })

  if (!code || !code.data) return []

  const xs = [
    code.location.topLeftCorner.x,
    code.location.topRightCorner.x,
    code.location.bottomLeftCorner.x,
    code.location.bottomRightCorner.x
  ]
  const ys = [
    code.location.topLeftCorner.y,
    code.location.topRightCorner.y,
    code.location.bottomLeftCorner.y,
    code.location.bottomRightCorner.y
  ]
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)

  return [
    {
      rawValue: code.data,
      normBox: {
        x: (sx + (minX / targetW) * sw) / vw,
        y: (sy + (minY / targetH) * sh) / vh,
        w: (Math.max(maxX - minX, 20) / targetW) * sw / vw,
        h: (Math.max(maxY - minY, 20) / targetH) * sh / vh
      }
    }
  ]
}

const startNativeQrLoop = () => {
  stopScanLoop()

  const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window
  let detector = null
  if (hasBarcodeDetector) {
    try {
      detector = new window.BarcodeDetector({ formats: ['qr_code'] })
    } catch {
      detector = null
    }
  }

  scanLoopTimer = setInterval(async () => {
    if (
      !isCameraRunning.value ||
      currentTab.value !== 'scan' ||
      isExtracting.value
    ) return

    const video = videoRef.value
    const canvas = decodeCanvasRef.value
    const viewport = viewportRef.value
    if (!video || !canvas || !viewport || video.readyState < 2 || !video.videoWidth) return

    const vw = video.videoWidth
    const vh = video.videoHeight

    const hits = []
    const seenValues = new Set()
    const pushHits = (arr) => {
      for (const item of arr || []) {
        const val = (item.rawValue || '').trim()
        if (val && !seenValues.has(val)) {
          seenValues.add(val)
          hits.push({ ...item, rawValue: val })
        }
      }
    }

    if (detector) {
      try {
        const barcodes = await detector.detect(video)
        if (barcodes && barcodes.length > 0) {
          pushHits(
            barcodes.map((b) => ({
              rawValue: b.rawValue,
              normBox: {
                x: b.boundingBox.x / vw,
                y: b.boundingBox.y / vh,
                w: b.boundingBox.width / vw,
                h: b.boundingBox.height / vh
              }
            }))
          )
        }
      } catch {
        // 改走 jsQR 備援
      }
    }

    try {
      const hasLeft = hits.some((h) => !h.rawValue.startsWith('**'))
      const hasRight = hits.some((h) => h.rawValue.startsWith('**'))

      if (!hasLeft || !hasRight) {
        pushHits(decodeCanvasFrame(video, canvas, { x: 0, y: 0.12, w: 0.65, h: 0.76 }))
        pushHits(decodeCanvasFrame(video, canvas, { x: 0.35, y: 0.12, w: 0.65, h: 0.76 }))
      }
      if (hits.length === 0) {
        pushHits(decodeCanvasFrame(video, canvas, { x: 0, y: 0, w: 1, h: 1 }))
      }

      if (hits.length > 0) {
        detectedBoxes.value = hits.map((h) => ({
          rawValue: h.rawValue,
          style: computeViewportBoxStyle(
            h.normBox.x * vw,
            h.normBox.y * vh,
            h.normBox.w * vw,
            h.normBox.h * vh,
            vw,
            vh,
            viewport
          )
        }))
        await handleFrameQrTexts(hits.map((h) => h.rawValue))
      } else {
        detectedBoxes.value = []
      }
    } catch {
      // 忽略單幀例外
    }
  }, 220)
}

const stopCameraScanner = async () => {
  if (pendingLeftQr) {
    await flushPendingInvoice()
  }
  stopScanLoop()
  if (mediaStream.value) {
    mediaStream.value.getTracks().forEach((track) => track.stop())
    mediaStream.value = null
  }
  if (videoRef.value) {
    videoRef.value.srcObject = null
  }
  isCameraRunning.value = false
  flashOn.value = false
}

const startCameraScanner = async () => {
  if (currentTab.value !== 'scan') return
  if (isCameraRunning.value) return

  scanError.value = false
  duplicateAlertMsg.value = ''
  successToastMsg.value = ''
  cameraStatusMsg.value = ''
  await nextTick()

  const video = videoRef.value
  if (!video || !navigator.mediaDevices?.getUserMedia) {
    scanError.value = true
    cameraStatusMsg.value = '此瀏覽器不支援相機存取，請使用 HTTPS 並允許相機權限'
    return
  }

  try {
    await stopCameraScanner()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    })
    mediaStream.value = stream
    video.srcObject = stream
    video.setAttribute('playsinline', 'true')
    video.setAttribute('webkit-playsinline', 'true')
    video.muted = true
    await video.play()

    isCameraRunning.value = true
    startNativeQrLoop()
  } catch (err) {
    console.error('啟動原生相機失敗：', err)
    isCameraRunning.value = false
    scanError.value = true
    cameraStatusMsg.value = err?.message || '無法存取相機，請確認使用 HTTPS 並允許相機權限'
  }
}

// 手電筒：裝置不支援時維持原狀態並提示（舊版失敗時仍把圖示切成開啟）
const toggleTorch = async () => {
  const nextTorch = !flashOn.value
  const track = mediaStream.value?.getVideoTracks?.()?.[0]
  const caps = track?.getCapabilities?.() || {}
  if (!track || !caps.torch) {
    cameraStatusMsg.value = '此裝置或瀏覽器不支援手電筒'
    successToastMsg.value = '此裝置不支援手電筒'
    setTimeout(() => { successToastMsg.value = '' }, 1800)
    return
  }
  try {
    await track.applyConstraints({ advanced: [{ torch: nextTorch }] })
    flashOn.value = nextTorch
  } catch (err) {
    console.warn('切換手電筒失敗：', err)
  }
}

// 掃描成功提示音（可由喇叭按鈕關閉）
const playBeep = () => {
  if (!soundOn.value) return
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 1200
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.12)
    osc.onended = () => ctx.close()
  } catch {
    // 忽略音效錯誤
  }
}

const getMealCarbonDisplay = (meal) => Number(meal?.carbon_kg || 0).toFixed(2)

// 首頁累計碳排：直接讀取後端碳帳本彙總（舊版每次重新對齊所有品項，會呼叫大量 API）
// 首頁「我可以做什麼」：取本週低碳替代建議中減碳量最大的三項
const selfActions = ref([])
const selfReduction = computed(() => selfActions.value.reduce((sum, a) => sum + Number(a.estimated_reduction_kg || 0), 0))
const selfAfterPct = computed(() =>
  monthGoal.value.target > 0 ? (Math.max(monthGoal.value.thisMonth - selfReduction.value, 0) / monthGoal.value.target) * 100 : 0
)
const shortName = (name) => String(name || '').replace(/[（(].*?[)）]/g, '').trim()
const cart = ref({ count: 0, kg: 0, ntd: 0 })
const cartBusyId = ref(null)
const refreshCart = async () => {
  try {
    const res = await apiFetch('/api/shopping-list')
    const rows = res?.data || []
    cart.value = {
      count: rows.length,
      kg: rows.reduce((s, r) => s + Number(r.estimated_reduction_kg || 0), 0),
      ntd: rows.reduce((s, r) => s + Number(r.estimated_savings_ntd || 0), 0)
    }
  } catch (err) {
    console.warn('讀取購物清單失敗：', err)
  }
}
const toggleCart = async (a) => {
  cartBusyId.value = a.suggestion_id
  try {
    const res = await apiFetch(`/api/advice/${a.suggestion_id}/shopping-list`, { method: 'POST', body: { add: !a.in_shopping_list } })
    a.in_shopping_list = res?.data?.in_shopping_list ?? !a.in_shopping_list
    await refreshCart()
  } catch (err) {
    alert(`操作失敗：${err.message}`)
  } finally {
    cartBusyId.value = null
  }
}
const refreshSelfActions = async () => {
  try {
    const result = await apiFetch('/api/advice')
    const list = result?.data?.suggestions || []
    selfActions.value = [...list].sort((x, y) => y.estimated_reduction_kg - x.estimated_reduction_kg).slice(0, 3)
  } catch (err) {
    console.warn('讀取減碳建議失敗：', err)
  }
  await refreshCart()
}

// 國家自定貢獻 NDC 3.0：2030 年溫室氣體淨排放量較 2005 年減量 28%±2%（2035 年 38%±2%）
const NDC_2030_REDUCTION = 0.28
const monthGoal = ref({ thisMonth: 0, hidden: 0, lastMonth: 0, diffPct: 0, baseline: 0, baseMonths: 0, target: 0, usedPct: 0, monthPct: 0 })

const refreshMonthGoal = async () => {
  const now = new Date()
  const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const start = new Date(now.getFullYear(), now.getMonth() - 3, 1)
  try {
    const result = await apiFetch(`/api/ledger/details?start_date=${toIsoDate(start)}&end_date=${toIsoDate(now)}`)
    const sums = {}
    const hiddenSums = {}
    for (const r of result?.data || []) {
      const key = String(r.date || r.record_date || '').replaceAll('/', '-').slice(0, 7)
      sums[key] = (sums[key] || 0) + Number(r.total_carbon || 0)
      hiddenSums[key] = (hiddenSums[key] || 0) + Number(r.hidden_carbon || 0)
    }
    const thisKey = ym(now)
    const lastKey = ym(new Date(now.getFullYear(), now.getMonth() - 1, 1))
    const past = [1, 2, 3].map((i) => sums[ym(new Date(now.getFullYear(), now.getMonth() - i, 1))] || 0).filter((v) => v > 0)
    const baseline = past.length ? past.reduce((a, b) => a + b, 0) / past.length : 0
    const target = baseline * (1 - NDC_2030_REDUCTION)
    const thisMonth = sums[thisKey] || 0
    const lastMonth = sums[lastKey] || 0
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    monthGoal.value = {
      thisMonth,
      hidden: hiddenSums[thisKey] || 0,
      lastMonth,
      diffPct: lastMonth > 0 ? ((thisMonth - lastMonth) / lastMonth) * 100 : 0,
      baseline,
      baseMonths: past.length,
      target,
      usedPct: target > 0 ? (thisMonth / target) * 100 : 0,
      monthPct: (now.getDate() / daysInMonth) * 100
    }
  } catch (err) {
    console.warn('讀取本月減碳目標失敗：', err)
  }
}

const refreshTotalCarbonKg = async () => {
  try {
    const result = await apiFetch('/api/ledger')
    totalCarbonKg.value = Number(result?.data?.summary?.total_carbon_kg || 0)
  } catch (err) {
    console.warn('讀取累計碳排失敗：', err)
  }
  await Promise.all([refreshMonthGoal(), refreshSelfActions()])
}

watch(currentTab, async (newTab, oldTab) => {
  if (newTab === 'scan') {
    await startCameraScanner()
    return
  }
  if (oldTab === 'scan') {
    await stopCameraScanner()
  }
  if (newTab === 'invoices') await syncInvoicesFromCloud()
  if (newTab === 'meals') await syncMealsFromCloud()
  if (newTab === 'home') await Promise.all([refreshTotalCarbonKg(), loadNotifications()])
})

onMounted(async () => {
  loadUserSession()
  await Promise.all([syncInvoicesFromCloud(), syncMealsFromCloud(), refreshTotalCarbonKg(), loadNotifications()])
  if (currentTab.value === 'scan') {
    startCameraScanner()
  }
})

onBeforeUnmount(() => {
  void stopCameraScanner()
})

const openScanTab = async () => {
  lastExtractedInvoice.value = null
  scanError.value = false
  duplicateAlertMsg.value = ''
  successToastMsg.value = ''
  if (currentTab.value === 'scan') {
    await startCameraScanner()
  } else {
    currentTab.value = 'scan'
  }
}

const openManualTab = () => {
  if (currentTab.value !== 'manual') {
    previousTabBeforeManual.value = currentTab.value
  }
  if (!tradEditorForm.value.purchase_date) tradEditorForm.value.purchase_date = todayIso()
  if (!(tradEditorForm.value.items || []).length) addTradItemRow()
  currentTab.value = 'manual'
}

const deleteInvoice = async (targetId) => {
  if (!targetId || !confirm('確定要刪除這張發票嗎？')) return
  try {
    await apiFetch(`/api/invoices/${encodeURIComponent(targetId)}`, { method: 'DELETE' })
  } catch (err) {
    alert(`刪除失敗：${err.message}`)
    return
  }
  invoiceList.value = (invoiceList.value || []).filter((item) => item?.id !== targetId)
  if (selectedInvoiceDetail.value?.id === targetId) selectedInvoiceDetail.value = null
  await refreshTotalCarbonKg()
}

const sourceFilterLabel = computed(() => {
  if (sourceFilter.value === 'electronic') return '僅看電子發票'
  if (sourceFilter.value === 'traditional') return '僅看傳統發票'
  return '全部發票來源'
})

const filteredInvoices = computed(() => {
  const base = Array.isArray(invoiceList.value) ? invoiceList.value : []
  const activePeriod = periods[currentPeriodIndex.value]
  // 舊版只顯示期別文字但沒有依期別篩選，「本期消費總金額」實際上是全部發票
  let list = base.filter((i) => i && typeof i === 'object' && formatRocPeriodBadge(i.purchase_date) === activePeriod)

  if (sourceFilter.value === 'electronic') {
    list = list.filter((i) => i.source_type !== 'traditional')
  } else if (sourceFilter.value === 'traditional') {
    list = list.filter((i) => i.source_type === 'traditional')
  }

  if (searchKeyword.value.trim()) {
    const kw = searchKeyword.value.trim().toLowerCase()
    list = list.filter(
      (i) =>
        (i.invoice_number || '').toLowerCase().includes(kw) ||
        (i.merchant_name || '').toLowerCase().includes(kw) ||
        (i.summary_title || '').toLowerCase().includes(kw) ||
        (Array.isArray(i.items) && i.items.some((it) => (it?.item_name || '').toLowerCase().includes(kw)))
    )
  }

  return [...list].sort((a, b) => {
    const dateA = String(a.purchase_date || '').replace(/\D/g, '')
    const dateB = String(b.purchase_date || '').replace(/\D/g, '')
    return sortDesc.value ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB)
  })
})

const filteredTotalAmount = computed(() => {
  const list = Array.isArray(filteredInvoices.value) ? filteredInvoices.value : []
  return list.reduce((acc, item) => acc + Number(item?.total_amount || 0), 0)
})

const filteredTotalItemsCount = computed(() => {
  const list = Array.isArray(filteredInvoices.value) ? filteredInvoices.value : []
  return list.reduce(
    (acc, item) => acc + getSubstantiveItems(item?.items || []).length,
    0
  )
})

const prevPeriod = () => {
  if (currentPeriodIndex.value > 0) currentPeriodIndex.value--
}

const nextPeriod = () => {
  if (currentPeriodIndex.value < periods.length - 1) currentPeriodIndex.value++
}

const toggleSearchInput = () => {
  showSearchBar.value = !showSearchBar.value
  if (!showSearchBar.value) searchKeyword.value = ''
}

const cycleSourceFilter = () => {
  if (sourceFilter.value === 'all') {
    sourceFilter.value = 'electronic'
  } else if (sourceFilter.value === 'electronic') {
    sourceFilter.value = 'traditional'
  } else {
    sourceFilter.value = 'all'
  }
}

const toggleSortOrder = () => {
  sortDesc.value = !sortDesc.value
}

const alertHelp = () => {
  alert('【掃描說明】\n電子發票證明聯：左右 QR Code 可同時入鏡合併；若分開掃描，系統會短暫等待另一側 QR Code 補齊明細後再寫入。\n若要手動輸入發票，請由首頁「手動輸入發票」或發票存摺內的「手動輸入」進入。')
}

const resolveInvoiceRecord = (inputMeta = {}, backendData = {}) => {
  const cleanNum = (
    backendData.invoice_number ||
    inputMeta.invoiceNumber ||
    '未提供字軌'
  )
    .toUpperCase()
    .replaceAll('-', '')
    .trim()

  const trackPrefix = cleanNum.slice(0, 2)
  const sellerBan = String(
    backendData.seller_tax_id || backendData.seller_ban || inputMeta.sellerBan || ''
  ).trim()
  const categoryName =
    backendData.category_name ||
    inputMeta.categoryName ||
    TRACK_CATEGORY_MAP[trackPrefix] ||
    '一般消費'

  const rawBackendMerchant = String(backendData.merchant_name || '').trim()
  const cleanBackendMerchant = rawBackendMerchant.includes(' · ')
    ? rawBackendMerchant.split(' · ')[0].trim()
    : rawBackendMerchant

  const isGenericBackendMerchant =
    !cleanBackendMerchant ||
    /^賣方\s*\d+$/.test(cleanBackendMerchant) ||
    /^統編\s*\d+$/.test(cleanBackendMerchant) ||
    /字軌$/.test(cleanBackendMerchant) ||
    cleanBackendMerchant === sellerBan

  const storeDisplay =
    (!isGenericBackendMerchant && cleanBackendMerchant) ||
    inputMeta.merchantName ||
    (sellerBan ? `統編 ${sellerBan}` : `${trackPrefix}字軌`)

  const merchantName = `${storeDisplay} · ${categoryName}`

  const formattedDate = normalizeDateOnly(
    inputMeta.invoiceDate || backendData.purchase_date || backendData.purchase_datetime || getTodayFormatted()
  )

  const qrItems = mergeUniqueItems(Array.isArray(inputMeta.items) ? inputMeta.items : [], [])
  const backendItems = mergeUniqueItems(Array.isArray(backendData.items) ? backendData.items : [], [])
  const rawItems = qrItems.length > 0 ? qrItems : backendItems

  const rawTotalAmount =
    Number(inputMeta.totalAmount) > 0
      ? Number(inputMeta.totalAmount)
      : Number(backendData.total_amount) > 0
      ? Number(backendData.total_amount)
      : 0

  const reconciled = reconcileInvoiceAmounts(rawItems, rawTotalAmount)
  const items = reconciled.items
  const totalAmount = reconciled.totalAmount
  const substantiveCount = getSubstantiveItems(items).length
  const calcLabel =
    substantiveCount > 0
      ? '逐項商品明細'
      : `發票總金額（${categoryName}）`

  const summaryTitle = buildSummaryTitle(items, merchantName)

  return {
    id: backendData.invoice_id || backendData.id || Date.now() + Math.random(),
    invoice_number: cleanNum,
    merchant_name: merchantName,
    store_name: storeDisplay,
    category_name: categoryName,
    seller_tax_id: sellerBan,
    purchase_date: formattedDate,
    random_code: inputMeta.randomCode || backendData.random_code || '',
    summary_title: summaryTitle,
    total_amount: totalAmount,
    unmatched_diff: reconciled.unmatchedDiff,
    calc_label: calcLabel,
    source_type: 'electronic',
    items
  }
}

// 掃描電子發票：上傳發票資料 → 後端解析／語意對齊／計算碳排 → 顯示結果
const processInvoiceLookup = async (inputMeta, rawPayload, sourceType = 'qr') => {
  if (isExtracting.value) return
  isExtracting.value = true
  scanError.value = false

  try {
    const alreadyExists = (invoiceList.value || []).some(
      (inv) => inv?.invoice_number === String(inputMeta.invoiceNumber || '').toUpperCase()
    )
    if (alreadyExists) {
      showDuplicateToast()
      return
    }

    // 後端解析失敗（例如 QR 字串不完整）時仍以前端解析結果建檔
    let backendData = {}
    try {
      const result = await apiFetch('/api/invoices/extract', {
        method: 'POST',
        body: { invoice_type: 'electronic', source_type: sourceType, qr_raw_data: rawPayload }
      })
      backendData = result?.data || {}
      if (backendData.store_name) backendData.merchant_name = backendData.store_name
    } catch (err) {
      console.warn('後端解析失敗，改用前端 QR 解析結果：', err.message)
    }

    const record = resolveInvoiceRecord(inputMeta, backendData)
    playBeep()
    // 掃描結果 UI：先預覽語意對齊與碳排，由使用者確認（或修正）後才寫入資料庫
    await openScanConfirm(record, sourceType)
  } catch (err) {
    scanError.value = true
    cameraStatusMsg.value = `發票解析失敗：${err?.message || '請稍後再試'}`
  } finally {
    isExtracting.value = false
  }
}

// ---- 掃描結果確認（顯示掃描結果()、修正()、確認儲存()、取消()） ----
const scanConfirm = ref(null)
const scanConfirmBusy = ref(false)
const scanConfirmError = ref('')
let scanConfirmMeta = null

const buildInvoiceBody = (record, sourceType) => ({
  invoice_number: record.invoice_number || null,
  purchase_date: String(normalizeDateOnly(record.purchase_date)).replaceAll('/', '-'),
  random_code: record.random_code || null,
  seller_tax_id: record.seller_tax_id || null,
  store_name: record.store_name || null,
  category_name: record.category_name || null,
  total_amount: Number(record.total_amount || 0),
  source_type: sourceType,
  items: (Array.isArray(record.items) ? record.items : []).map((it) => {
    const quantity = Number(it.quantity || 1)
    const unitPrice = Number(it.unit_price || 0)
    return {
      item_name: String(it.item_name || '').trim(),
      quantity,
      unit_price: unitPrice,
      amount: it.amount !== undefined && it.amount !== null ? Number(it.amount) : quantity * unitPrice
    }
  })
})

const applyPreview = (data) => {
  scanConfirm.value = {
    ...scanConfirm.value,
    is_duplicate: Boolean(data.is_duplicate),
    carbon_kg: Number(data.carbon_kg || 0),
    total_amount: Number(data.total_amount || 0),
    store_name: data.store_name || scanConfirm.value?.store_name,
    category_name: data.category_name || scanConfirm.value?.category_name,
    items: (data.items || []).map((it) => ({ ...it }))
  }
}

const openScanConfirm = async (record, sourceType) => {
  scanConfirmMeta = { record, sourceType }
  scanConfirmError.value = ''
  const res = await apiFetch('/api/invoices/preview', { method: 'POST', body: buildInvoiceBody(record, sourceType) })
  scanConfirm.value = {
    invoice_number: record.invoice_number,
    purchase_date: String(normalizeDateOnly(record.purchase_date)).replaceAll('/', '-'),
    store_name: record.store_name,
    category_name: record.category_name
  }
  applyPreview(res.data)
}

const editedScanRecord = () => {
  const c = scanConfirm.value
  return {
    ...scanConfirmMeta.record,
    invoice_number: String(c.invoice_number || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
    purchase_date: c.purchase_date,
    total_amount: 0, // 由明細重新加總
    items: (c.items || [])
      .filter((it) => String(it.item_name || '').trim())
      .map((it) => ({
        item_name: it.item_name,
        quantity: Number(it.quantity || 1),
        unit_price: Number(it.unit_price || 0),
        amount: Number(it.quantity || 1) * Number(it.unit_price || 0)
      }))
  }
}

const validateScanEdit = (rec) => {
  if (!/^[A-Z]{2}\d{8}$/.test(rec.invoice_number)) return '發票號碼需為 2 碼英文＋8 碼數字'
  if (!rec.purchase_date || rec.purchase_date > todayIso()) return '開立日期不得空白或晚於今日'
  if (rec.items.some((it) => !(it.quantity > 0))) return '數量需大於 0'
  return ''
}

const recalcScanConfirm = async () => {
  const rec = editedScanRecord()
  scanConfirmError.value = validateScanEdit(rec)
  if (scanConfirmError.value) return
  scanConfirmBusy.value = true
  try {
    const res = await apiFetch('/api/invoices/preview', {
      method: 'POST',
      body: buildInvoiceBody(rec, scanConfirmMeta.sourceType)
    })
    scanConfirm.value.invoice_number = rec.invoice_number
    applyPreview(res.data)
  } catch (err) {
    scanConfirmError.value = err.message
  } finally {
    scanConfirmBusy.value = false
  }
}

const cancelScanConfirm = () => {
  scanConfirm.value = null
  scanConfirmMeta = null
  scanConfirmError.value = ''
}

const confirmScanSave = async () => {
  const rec = editedScanRecord()
  scanConfirmError.value = validateScanEdit(rec)
  if (scanConfirmError.value) return
  scanConfirmBusy.value = true
  try {
    const saved = await saveInvoiceToCloud(rec, scanConfirmMeta.sourceType)
    lastExtractedInvoice.value = saved
    invoiceList.value.unshift(saved)
    cancelScanConfirm()
    successToastMsg.value = `已儲存 ${saved.invoice_number}，碳排 ${Number(saved.carbon_kg || 0).toFixed(2)} kg`
    setTimeout(() => {
      successToastMsg.value = ''
    }, 2200)
    refreshTotalCarbonKg()
    if (!continuousScan.value) {
      await stopCameraScanner()
      currentPeriodIndex.value = Math.max(0, periods.indexOf(formatRocPeriodBadge(saved.purchase_date)))
      currentTab.value = 'invoices'
    }
  } catch (err) {
    if (err?.status === 409) {
      scanConfirm.value.is_duplicate = true
      scanConfirmError.value = '此發票已登錄過'
    } else {
      scanConfirmError.value = `儲存失敗：${err?.message || '請稍後再試'}`
    }
  } finally {
    scanConfirmBusy.value = false
  }
}

const showDuplicateToast = () => {
  duplicateAlertMsg.value = '發票已存在'
  setTimeout(() => {
    duplicateAlertMsg.value = ''
  }, 2200)
}

const handleLogout = async () => {
  if (confirm('確定要登出系統嗎？')) {
    await stopCameraScanner()
    session.clear()
    router.push('/login')
  }
}
</script>

<style scoped>
.bell-btn {
  position: relative;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(215, 204, 200, 0.3);
  border-radius: 50%;
  width: 40px;
  height: 40px;
  font-size: 1.1rem;
  cursor: pointer;
  flex-shrink: 0;
}

.bell-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  background: #ef4444;
  color: #fff;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 18px;
}

.notify-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.notify-hint {
  margin: 0;
  font-size: 0.8rem;
  color: #6b7280;
}

.notify-item {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 0.7rem 0.85rem;
  cursor: pointer;
  background: #fff;
}

.notify-item.unread {
  border-color: #f59e0b;
  background: #fffbeb;
}

.notify-item p {
  margin: 0.3rem 0 0;
  font-size: 0.85rem;
  color: #374151;
  line-height: 1.5;
}

.notify-title {
  display: flex;
  justify-content: space-between;
  font-weight: 700;
  color: #111827;
  font-size: 0.92rem;
}

.notify-title small {
  color: #9ca3af;
  font-weight: 400;
}

.item-carbon-note {
  display: block;
  font-size: 0.72rem;
  color: #047857;
  margin-top: 0.15rem;
  font-weight: 400;
}

.item-carbon-note.is-est {
  color: #b45309;
}

.carbon-total-bar {
  margin-top: 0.4rem;
  background: #ecfdf5 !important;
  color: #065f46 !important;
}

.dashboard-container {
  min-height: 100vh;
  background-color: #064e3b;
  color: #f3f4f6;
  padding: 2rem 2rem 7rem 2rem;
  font-family: sans-serif;
  box-sizing: border-box;
  position: relative;
}

.dashboard-container.scan-mode {
  min-height: 100vh;
  padding: 0.75rem 0.75rem 2rem 0.75rem;
}

.header {
  max-width: 900px;
  margin: 0 auto 1.5rem auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #3e2723;
  border: 1px solid #5d4037;
  padding: 1rem 1.75rem;
  border-radius: 20px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
  box-sizing: border-box;
}

.title-area {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.logo-circle {
  width: 38px;
  height: 38px;
  background-color: #d7ccc8;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.1rem;
  box-shadow: 0 2px 5px rgba(0,0,0,0.2);
  flex-shrink: 0;
}

.user-nickname-tag {
  font-size: 0.9rem;
  color: #d7ccc8;
  background-color: rgba(255, 255, 255, 0.08);
  padding: 0.3rem 0.75rem;
  border-radius: 8px;
  border: 1px solid rgba(215, 204, 200, 0.2);
  margin: 0 0.25rem;
}

.title-area h1 {
  font-size: 1.15rem;
  font-weight: bold;
  color: #efebe9;
  margin: 0;
}

.main-content {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  box-sizing: border-box;
}

.banner-card {
  background: linear-gradient(135deg, #047857 0%, #065f46 100%);
  border: 1px solid #10b981;
  border-radius: 24px;
  padding: 1.35rem;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  gap: 1rem;
  box-sizing: border-box;
}

.carbon-summary-board {
  background-color: rgba(2, 44, 34, 0.55);
  border: 1px solid rgba(167, 243, 208, 0.3);
  border-radius: 18px;
  padding: 1rem 1.15rem 1.2rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.carbon-board-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: nowrap;
}

.carbon-board-title {
  font-size: 1.05rem;
  font-weight: 800;
  color: #ffffff;
  white-space: nowrap;
}

.banner-ledger-btn {
  background-color: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  border: 1px solid rgba(167, 243, 208, 0.45);
  border-radius: 999px;
  padding: 0.35rem 0.85rem;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}

.banner-ledger-btn:hover {
  background-color: rgba(255, 255, 255, 0.24);
}

.carbon-total-box {
  background-color: #059669;
  border: 1px solid #34d399;
  border-radius: 14px;
  padding: 0.9rem 1rem;
  text-align: center;
}

.carbon-total-number {
  font-size: 2.25rem;
  font-weight: 900;
  color: #fde047;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.carbon-total-unit {
  font-size: 0.92rem;
  font-weight: 700;
  color: #ecfdf5;
  margin-top: 0.2rem;
}

/* 首頁「我可以做什麼」 */
.self-card { background: #fff; border-radius: 18px; padding: 1rem 1.1rem; display: flex; flex-direction: column; gap: 0.75rem; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12); color: #1f2937; }
.self-hidden { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; padding: 0.7rem; border-radius: 14px; background: #fff7ed; }
.self-hidden span { font-size: 0.82rem; color: #9a3412; font-weight: 700; }
.self-hidden strong { font-size: 1.5rem; color: #c2410c; font-variant-numeric: tabular-nums; }
.self-hidden small { font-size: 0.72rem; color: #9a3412; text-align: center; line-height: 1.5; }
.self-list { margin: 0; padding-left: 1.3rem; display: flex; flex-direction: column; gap: 0.5rem; text-align: left; }
.self-list li { cursor: pointer; font-size: 0.88rem; line-height: 1.5; }
.self-list li::marker { color: #059669; font-weight: 800; }
.self-text { display: block; color: #1f2937; }
.self-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-top: 0.1rem; }
.self-cart { border: 1px solid #059669; background: #fff; color: #059669; border-radius: 999px; padding: 0.15rem 0.6rem; font-size: 0.74rem; font-weight: 700; cursor: pointer; white-space: nowrap; }
.self-cart.added { background: #059669; color: #fff; }
.self-cart:disabled { opacity: 0.6; }
.self-cart-summary { border: 1px dashed #059669; background: #f0fdf4; color: #065f46; border-radius: 12px; padding: 0.55rem 0.7rem; font-size: 0.82rem; cursor: pointer; text-align: center; }
.self-cart-summary strong { color: #047857; }
.self-gain { display: inline-block; margin-top: 0.1rem; padding: 0.05rem 0.5rem; border-radius: 999px; background: #d1fae5; color: #065f46; font-size: 0.78rem; font-weight: 700; }
.self-empty { margin: 0; text-align: center; color: #6b7280; font-size: 0.86rem; }
.self-summary { margin: 0; text-align: center; font-size: 0.84rem; color: #374151; }
.self-summary strong { color: #059669; }
.self-summary strong.over { color: #dc2626; }
.self-more { align-self: center; border: none; background: #059669; color: #fff; font-weight: 700; border-radius: 999px; padding: 0.5rem 1.1rem; cursor: pointer; font-size: 0.85rem; }

/* NDC 3.0 個人月目標 */
.goal-box { display: flex; flex-direction: column; gap: 0.4rem; }
.goal-row { display: flex; justify-content: space-between; align-items: baseline; color: #d1fae5; font-size: 0.88rem; font-weight: 700; }
.goal-row strong { color: #fde047; font-size: 1rem; }
.goal-row strong.over { color: #fca5a5; }
.goal-track { position: relative; height: 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.18); overflow: visible; }
.goal-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #34d399, #10b981); transition: width 0.4s; }
.goal-fill.warn { background: linear-gradient(90deg, #fbbf24, #f59e0b); }
.goal-fill.over { background: linear-gradient(90deg, #f87171, #ef4444); }
.goal-today { position: absolute; top: -3px; width: 2px; height: 18px; background: #ecfdf5; border-radius: 1px; }
.goal-note { margin: 0; color: #a7f3d0; font-size: 0.74rem; line-height: 1.5; text-align: center; }
.goal-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
.goal-stat { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; padding: 0.55rem 0.4rem; border-radius: 12px; background: rgba(255, 255, 255, 0.08); color: #d1fae5; font-size: 0.78rem; }
.goal-stat strong { font-size: 1.15rem; color: #ecfdf5; font-variant-numeric: tabular-nums; }
.goal-stat strong.down { color: #6ee7b7; }
.goal-stat strong.up { color: #fca5a5; }
.goal-stat small { color: #a7f3d0; font-size: 0.7rem; }

.section-group {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.section-title {
  font-size: 1.05rem;
  color: #d1fae5;
  margin: 0 0 0.2rem 0;
}

.text-dark {
  color: #1f2937 !important;
}

.mb-3 {
  margin-bottom: 1rem;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.task-card {
  background-color: #ffffff;
  color: #1f2937;
  padding: 1.1rem 1.5rem;
  border-radius: 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.15);
  box-sizing: border-box;
  transition: transform 0.2s;
}

.task-card:hover {
  transform: translateY(-2px);
}

.task-info {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.task-icon {
  width: 45px;
  height: 45px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.3rem;
  flex-shrink: 0;
}

.green-bg { background-color: #d1fae5; }
.purple-bg { background-color: #ede9fe; }
.yellow-bg { background-color: #fef9c3; }

.task-info h4 {
  font-size: 1rem;
  font-weight: bold;
  color: #111827;
  margin: 0 0 0.2rem 0;
}

.task-info p {
  font-size: 0.825rem;
  color: #4b5563;
  margin: 0;
}

.action-plus-btn {
  width: 36px;
  height: 36px;
  background-color: #f3f4f6;
  color: #4b5563;
  border: 1px solid #e5e7eb;
  border-radius: 50%;
  font-size: 1.2rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
}

.action-plus-btn:hover {
  background-color: #059669;
  color: white;
  border-color: #059669;
}

.meal-list-stack {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.meal-record-card {
  border: 1px solid #e5e7eb;
  background-color: #f9fafb;
  border-radius: 14px;
  padding: 0.95rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  transition: background-color 0.15s, border-color 0.15s;
}

.meal-record-card.is-clickable {
  cursor: pointer;
}

.meal-record-card.is-clickable:hover {
  background-color: #f3f4f6;
  border-color: #d1d5db;
}

.meal-record-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.82rem;
  color: #6b7280;
}

.meal-record-main {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
}

.meal-record-title {
  font-size: 1.02rem;
  font-weight: 700;
  color: #111827;
}

.meal-carbon-badge {
  font-size: 0.9rem;
  font-weight: 800;
  color: #065f46;
  background-color: #d1fae5;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.meal-record-ingredients {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.meal-ing-chip {
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  color: #374151;
  font-size: 0.78rem;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
}

.passbook-wrapper {
  background-color: #ffffff;
  color: #1f2937;
  border-radius: 24px;
  overflow: hidden;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.28);
  border: 1px solid #3e2723;
}

.passbook-top-bar {
  background-color: #3e2723;
  color: #ffffff;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.9rem 1.25rem;
}

.passbook-bar-title {
  font-size: 1.08rem;
  font-weight: bold;
  letter-spacing: 0.5px;
}

.passbook-icon-btn {
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: #efebe9;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  font-size: 1rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.passbook-search-bar {
  padding: 0.75rem 1.25rem;
  background-color: #f9fafb;
  border-bottom: 1px solid #e5e7eb;
}

.passbook-search-input {
  width: 100%;
  padding: 0.6rem 0.9rem;
  border: 1px solid #d1d5db;
  border-radius: 10px;
  font-size: 0.9rem;
  box-sizing: border-box;
  outline: none;
}

.passbook-body {
  padding: 1.25rem 1.5rem 1.75rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.period-selector {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.25rem 0.5rem;
}

.period-arrow-btn {
  background: none;
  border: none;
  font-size: 1.3rem;
  font-weight: bold;
  color: #374151;
  cursor: pointer;
  padding: 0.25rem 0.75rem;
}

.period-text {
  font-size: 1.18rem;
  font-weight: 700;
  color: #111827;
  letter-spacing: 0.5px;
}

.period-summary-card {
  position: relative;
  border: 2px solid #f59e0b;
  border-radius: 18px;
  padding: 2.25rem 1.25rem 1.1rem 1.25rem;
  background-color: #fffdf7;
  box-shadow: 0 4px 12px rgba(245, 158, 11, 0.12);
}

.summary-corner-badge {
  position: absolute;
  top: 0;
  left: 0;
  background-color: #fde68a;
  color: #78350f;
  font-size: 0.82rem;
  font-weight: bold;
  padding: 0.32rem 0.95rem;
  border-top-left-radius: 15px;
  border-bottom-right-radius: 14px;
}

.summary-subtitle {
  font-size: 0.88rem;
  color: #4b5563;
  margin-bottom: 0.35rem;
}

.summary-main-row {
  display: flex;
  align-items: baseline;
  gap: 0.65rem;
  margin-bottom: 0.9rem;
}

.summary-amount {
  font-size: 1.35rem;
  font-weight: 800;
  color: #111827;
}

.summary-divider {
  color: #d1d5db;
  font-weight: bold;
}

.summary-count {
  font-size: 1.1rem;
  font-weight: 700;
  color: #374151;
}

.summary-info-pill {
  background-color: #fef3c7;
  color: #78350f;
  border: 1px solid #fde68a;
  border-radius: 10px;
  padding: 0.55rem 0.85rem;
  font-size: 0.86rem;
  text-align: center;
}

.moea-import-card {
  border: 1.5px dashed #93c5fd;
  background-color: #eff6ff;
  border-radius: 14px;
  padding: 0.8rem 1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.moea-import-card {
  position: relative;
  transition: background-color 0.15s, border-color 0.15s;
}

.moea-import-card.is-dragover {
  background-color: #dbeafe;
  border-color: #2563eb;
  border-style: solid;
}

.moea-drop-hint {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background-color: rgba(37, 99, 235, 0.88);
  color: #ffffff;
  font-weight: 800;
  font-size: 1rem;
  pointer-events: none;
}

.moea-import-text {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  color: #1e3a8a;
  flex: 1 1 240px;
}

.moea-import-text small {
  color: #475569;
  font-size: 0.76rem;
  line-height: 1.4;
}

.moea-import-actions {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.moea-link-btn,
.moea-upload-btn {
  border-radius: 999px;
  padding: 0.42rem 0.9rem;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
}

.moea-link-btn {
  background-color: #ffffff;
  color: #1d4ed8;
  border: 1px solid #93c5fd;
}

.moea-upload-btn {
  background-color: #2563eb;
  color: #ffffff;
}

.moea-upload-btn.busy {
  opacity: 0.7;
  cursor: wait;
}

.moea-import-result {
  width: 100%;
  margin: 0;
  font-size: 0.82rem;
  color: #1e3a8a;
  font-weight: 600;
}

.passbook-filter-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.filter-left-group {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.filter-pill-btn {
  background-color: #ede9fe;
  color: #4c1d95;
  border: none;
  padding: 0.42rem 0.95rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}

.manual-entry-pill-btn {
  background-color: #7c5dfa;
  color: #ffffff;
  border: none;
  padding: 0.42rem 0.95rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}

.sort-text-btn {
  background: none;
  border: none;
  color: #374151;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
}

.invoice-record-list {
  display: flex;
  flex-direction: column;
}

.invoice-record-item {
  padding: 1rem 0.25rem;
  border-bottom: 1px solid #e5e7eb;
  cursor: pointer;
  transition: background-color 0.15s;
}

.invoice-record-item:hover {
  background-color: #f9fafb;
}

.record-top-meta {
  font-size: 0.85rem;
  color: #6b7280;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.35rem;
}

.meta-sep {
  color: #d1d5db;
}

.record-middle-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 0.55rem;
}

.record-title {
  font-size: 1.02rem;
  font-weight: 700;
  color: #111827;
  line-height: 1.4;
}

.record-amount {
  font-size: 1.05rem;
  font-weight: 800;
  color: #111827;
  white-space: nowrap;
}

.record-bottom-tags {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.record-right-actions {
  display: flex;
  gap: 0.45rem;
  align-items: center;
}

.tag-items {
  background-color: #f3f4f6;
  color: #374151;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 0.22rem 0.65rem;
  border-radius: 6px;
}

.tag-source {
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.22rem 0.65rem;
  border-radius: 6px;
}

.source-electronic {
  background-color: #e0e7ff;
  color: #3730a3;
}

.source-traditional {
  background-color: #fef3c7;
  color: #92400e;
}

.tag-delete-btn {
  background-color: #fee2e2;
  color: #b91c1c;
  border: none;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.22rem 0.65rem;
  border-radius: 6px;
  cursor: pointer;
}

.tag-delete-btn:hover {
  background-color: #fecaca;
}

.empty-invoice-state {
  text-align: center;
  padding: 2.25rem 1rem;
  color: #6b7280;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
}

.empty-invoice-state p {
  margin: 0;
}

.empty-action-group {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  justify-content: center;
}

.secondary-manual-btn {
  background-color: #7c5dfa;
  color: #ffffff;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
}

.latest-extracted-box {
  width: 100%;
  background-color: #ecfdf5;
  border: 1px solid #6ee7b7;
  border-radius: 14px;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.latest-extracted-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.86rem;
  color: #065f46;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.latest-extracted-actions {
  display: flex;
  gap: 0.6rem;
  align-items: center;
  flex-shrink: 0;
}

.view-passbook-link {
  background: none;
  border: none;
  color: #047857;
  font-weight: bold;
  cursor: pointer;
  text-decoration: underline;
  font-size: 0.82rem;
}

.latest-extracted-items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.item-chip {
  background-color: #ffffff;
  color: #1f2937;
  border: 1px solid #a7f3d0;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  font-size: 0.78rem;
}

.item-chip.discount-chip {
  background-color: #fef3c7;
  border-color: #fcd34d;
  color: #92400e;
}

.fallback-preview-text {
  font-size: 0.82rem;
  color: #065f46;
}

.receipt-detail-modal {
  max-width: 420px;
  max-height: 85vh;
  overflow-y: auto;
  gap: 0.85rem;
}

.detail-top-header {
  text-align: center;
  padding-bottom: 0.5rem;
  border-bottom: 1px dashed #d1d5db;
}

.detail-period-badge {
  display: inline-block;
  font-size: 0.78rem;
  font-weight: 700;
  color: #4c1d95;
  background-color: #ede9fe;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  margin-bottom: 0.35rem;
}

.detail-invoice-no {
  margin: 0.15rem 0;
  font-size: 1.35rem;
  font-weight: 800;
  color: #111827;
  letter-spacing: 0.5px;
}

.detail-date-line {
  margin: 0;
  font-size: 0.88rem;
  color: #4b5563;
}

.detail-meta-box {
  background-color: #f9fafb;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  font-size: 0.88rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.detail-meta-box p {
  margin: 0;
}

.detail-items-section {
  border-top: 1px solid #e5e7eb;
  padding-top: 0.65rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.detail-items-head {
  display: grid;
  grid-template-columns: 1fr 48px 72px;
  gap: 0.5rem;
  font-size: 0.8rem;
  font-weight: 700;
  color: #6b7280;
  padding-bottom: 0.25rem;
  border-bottom: 1px solid #f3f4f6;
}

.detail-items-head span:nth-child(2),
.detail-items-head span:nth-child(3) {
  text-align: right;
}

.detail-item-row {
  display: grid;
  grid-template-columns: 1fr 48px 72px;
  gap: 0.5rem;
  align-items: start;
  font-size: 0.88rem;
  color: #1f2937;
}

.detail-item-row.is-discount-row {
  color: #92400e;
}

.detail-item-name {
  word-break: break-word;
  line-height: 1.35;
}

.discount-tag {
  display: inline-block;
  margin-left: 0.35rem;
  padding: 0.08rem 0.4rem;
  font-size: 0.7rem;
  background-color: #fef3c7;
  color: #92400e;
  border-radius: 4px;
}

.detail-item-qty,
.detail-item-amt {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.detail-diff-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.82rem;
  color: #6b7280;
  padding-top: 0.25rem;
  border-top: 1px dashed #e5e7eb;
}

.detail-total-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.65rem 0.85rem;
  background-color: #ecfdf5;
  border-radius: 10px;
  font-size: 0.95rem;
  color: #065f46;
}

.fallback-detail-note {
  font-size: 0.85rem;
  color: #6b7280;
  margin: 0;
}

.page-card {
  background-color: #ffffff;
  color: #1f2937;
  padding: 2rem;
  border-radius: 20px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
  box-sizing: border-box;
}

.primary-action-btn {
  background-color: #059669;
  color: white;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.2s;
}

.primary-action-btn:hover {
  background-color: #047857;
}

.delete-modal-btn {
  background-color: #fee2e2;
  color: #b91c1c;
  border: none;
  padding: 0.7rem 1.2rem;
  border-radius: 10px;
  cursor: pointer;
  font-weight: 600;
}

.settings-list-card {
  background-color: #ffffff;
  border-radius: 16px;
  overflow: hidden;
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

.scanner-wrapper {
  background-color: #000000;
  border-radius: 24px;
  overflow: hidden;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  border: 1px solid #3e2723;
}

.scanner-wrapper.is-trad-editor {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
}

.scanner-top-bar {
  background-color: #3e2723;
  color: #ffffff;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.9rem 1.25rem;
  border-bottom: 1px solid #5d4037;
}

.scanner-top-bar.official-editor-header {
  background-color: #7c5dfa;
  border-bottom: none;
}

.scanner-bar-title {
  font-size: 1.05rem;
  font-weight: bold;
  letter-spacing: 0.5px;
}

.scanner-text-btn {
  background: none;
  border: none;
  color: #ffffff;
  font-size: 0.95rem;
  font-weight: 500;
  cursor: pointer;
  padding: 0.25rem 0.4rem;
}

.scanner-topbar-spacer {
  width: 44px;
}

.camera-viewport {
  background-color: #0a0a0a;
  padding: 0.85rem 1rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 360px;
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
}

.native-camera-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 1;
  background: #000;
}

.hidden-decode-canvas {
  display: none;
}

.qr-bounding-layer {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.qr-live-green-box {
  position: absolute;
  border: 3px solid #22c55e;
  background-color: rgba(34, 197, 94, 0.22);
  box-shadow: 0 0 12px rgba(34, 197, 94, 0.85);
  border-radius: 4px;
}

.camera-overlay-content {
  position: relative;
  z-index: 3;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  pointer-events: none;
}

.camera-controls-top,
.camera-controls-bottom,
.retry-btn {
  pointer-events: auto;
}

.camera-controls-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.icon-circle-btn {
  background: rgba(0, 0, 0, 0.45);
  border: none;
  color: #ffffff;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 1rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-circle-btn.active {
  background: #f59e0b;
  color: #000000;
}

.focus-frame {
  position: relative;
  width: 210px;
  height: 210px;
  margin: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border-radius: 16px;
  transition: all 0.2s ease;
}

.corner {
  position: absolute;
  width: 30px;
  height: 30px;
  border-color: rgba(255, 255, 255, 0.92);
  border-style: solid;
  transition: border-color 0.2s ease;
}

.focus-frame.is-detected .corner {
  border-color: #22c55e;
}

.top-left {
  top: 0; left: 0;
  border-width: 4px 0 0 4px;
  border-top-left-radius: 12px;
}

.top-right {
  top: 0; right: 0;
  border-width: 4px 4px 0 0;
  border-top-right-radius: 12px;
}

.bottom-left {
  bottom: 0; left: 0;
  border-width: 0 0 4px 4px;
  border-bottom-left-radius: 12px;
}

.bottom-right {
  bottom: 0; right: 0;
  border-width: 0 4px 4px 0;
  border-bottom-right-radius: 12px;
}

.duplicate-pill-toast {
  background-color: rgba(239, 68, 68, 0.92);
  color: #ffffff;
  padding: 0.45rem 1.1rem;
  border-radius: 999px;
  font-size: 0.98rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
  letter-spacing: 0.5px;
}

.dup-icon {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: #ffffff;
  color: #ef4444;
  font-size: 0.78rem;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.success-pill-toast {
  background-color: rgba(16, 185, 129, 0.92);
  color: #ffffff;
  padding: 0.45rem 1.05rem;
  border-radius: 999px;
  font-size: 0.92rem;
  font-weight: 700;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
}

.camera-hint-box {
  text-align: center;
  max-width: 220px;
  background-color: rgba(0, 0, 0, 0.65);
  padding: 0.5rem 0.75rem;
  border-radius: 10px;
}

.hint-text {
  color: #e5e7eb;
  font-size: 0.86rem;
  line-height: 1.45;
  margin: 0;
}

.error-hint-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
}

.error-text {
  color: #fca5a5;
  font-size: 0.86rem;
  font-weight: bold;
  margin: 0;
}

.retry-btn {
  background-color: #059669;
  color: #ffffff;
  border: none;
  padding: 0.35rem 0.9rem;
  border-radius: 999px;
  font-size: 0.8rem;
  cursor: pointer;
}

.camera-controls-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.help-circle-btn {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background-color: #ffffff;
  color: #111827;
  border: none;
  font-weight: bold;
  font-size: 0.85rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.continuous-toggle {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  color: #ffffff;
  font-size: 0.88rem;
  text-shadow: 0 1px 3px rgba(0,0,0,0.6);
}

.switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
}
.switch input { opacity: 0; width: 0; height: 0; }
.slider {
  position: absolute;
  cursor: pointer;
  top: 0; left: 0; right: 0; bottom: 0;
  background-color: #4b5563;
  transition: .3s;
}
.slider:before {
  position: absolute;
  content: "";
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: .3s;
}
input:checked + .slider { background-color: #22c55e; }
input:checked + .slider:before { transform: translateX(20px); }
.slider.round { border-radius: 24px; }
.slider.round:before { border-radius: 50%; }

.scanner-bottom-sheet {
  background-color: #ffffff;
  color: #1f2937;
  border-top-left-radius: 24px;
  border-top-right-radius: 24px;
  padding: 1.25rem 1.25rem 1.75rem 1.25rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
  margin-top: -12px;
  position: relative;
  z-index: 4;
}

.single-mode-badge {
  background-color: #f3f4f6;
  color: #111827;
  padding: 0.45rem 1.5rem;
  border-radius: 9999px;
  font-size: 0.9rem;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

.official-editor-body {
  min-height: calc(100vh - 70px);
  background-color: #ffffff;
  color: #111827;
  padding: 1.25rem 1.25rem 1.75rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1.05rem;
  box-sizing: border-box;
}

.official-field {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.official-label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
}

.official-label {
  font-size: 0.98rem;
  font-weight: 600;
  color: #111827;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin: 0;
}

.official-req {
  color: #ef4444;
  font-weight: 700;
}

.official-count {
  font-size: 0.95rem;
  font-weight: 600;
  color: #111827;
  margin-left: 0.25rem;
}

.official-control {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  height: 48px;
  padding: 0 0.9rem;
  border: 1.5px solid #cbd5e1;
  border-radius: 12px;
  font-size: 0.98rem;
  color: #111827;
  background-color: #ffffff;
  box-sizing: border-box;
  outline: none;
}

.official-control:focus {
  border-color: #7c5dfa;
}

.official-manual-date {
  text-align: left;
}

.official-select-wrap {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
}

.official-select {
  appearance: none;
  padding-right: 2.2rem;
  font-weight: 500;
}

.official-select-arrow {
  position: absolute;
  right: 0.95rem;
  font-size: 1.15rem;
  color: #374151;
  pointer-events: none;
}

.official-code-split {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 0.65rem;
  width: 100%;
  box-sizing: border-box;
}

.official-alpha {
  text-transform: uppercase;
  font-weight: 500;
}

.official-digits {
  font-weight: 500;
}

.official-items-block {
  padding-top: 0.35rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.official-items-title {
  font-size: 1.05rem;
  font-weight: 700;
  color: #111827;
}

.official-item-box {
  border: 1px solid #e5e7eb;
  background-color: #f9fafb;
  border-radius: 12px;
  padding: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  box-sizing: border-box;
}

.official-item-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.88rem;
  font-weight: 600;
  color: #4b5563;
}

.quick-ing-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.quick-ing-chip {
  background-color: #ffffff;
  border: 1px solid #cbd5e1;
  color: #374151;
  font-size: 0.76rem;
  font-weight: 600;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  cursor: pointer;
}

.quick-ing-chip:hover {
  background-color: #d1fae5;
  border-color: #059669;
  color: #065f46;
}

.official-item-del {
  background: none;
  border: none;
  color: #dc2626;
  font-size: 0.88rem;
  cursor: pointer;
}

.official-item-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.65rem;
}

.official-add-item-btn {
  width: 100%;
  height: 50px;
  border: 1.5px solid #9ca3af;
  border-radius: 999px;
  background-color: #ffffff;
  color: #111827;
  font-size: 1rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  cursor: pointer;
}

.official-plus-circle {
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background-color: #111827;
  color: #ffffff;
  font-size: 0.95rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.official-confirm-passbook-btn {
  width: 100%;
  height: 50px;
  border: none;
  border-radius: 999px;
  background-color: #e5e7eb;
  color: #374151;
  font-size: 0.98rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
}

.official-confirm-passbook-btn:hover:not(:disabled) {
  background-color: #7c5dfa;
  color: #ffffff;
}

.official-confirm-passbook-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.official-modal-delete-btn {
  width: 100%;
  background: none;
  border: none;
  color: #dc2626;
  font-size: 1rem;
  font-weight: 700;
  padding: 0.45rem 0;
  cursor: pointer;
}

.official-notice-card {
  background-color: #f3f4f6;
  border-radius: 12px;
  padding: 1rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.official-notice-title {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.95rem;
  font-weight: 700;
  color: #111827;
}

.official-notice-icon {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: #111827;
  color: #ffffff;
  font-size: 0.78rem;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.official-notice-text {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.6;
  color: #4b5563;
}

.invoice-guide-illustration {
  padding: 0.35rem;
}

.guide-corners {
  border: 2px dashed #d1d5db;
  border-radius: 12px;
  padding: 0.75rem 1.25rem;
  background-color: #f9fafb;
}

.mock-receipt {
  width: 160px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 0.6rem;
  text-align: center;
  box-shadow: 0 2px 6px rgba(0,0,0,0.06);
}

.receipt-header {
  font-size: 0.72rem;
  font-weight: bold;
  color: #1f2937;
}

.receipt-period {
  font-size: 0.78rem;
  font-weight: bold;
  color: #374151;
  margin-top: 2px;
}

.receipt-num {
  font-size: 0.75rem;
  color: #059669;
  font-weight: bold;
  margin-bottom: 4px;
}

.receipt-barcode {
  font-size: 0.65rem;
  letter-spacing: 1px;
  color: #4b5563;
  margin-bottom: 6px;
}

.receipt-qrs {
  display: flex;
  justify-content: center;
  gap: 6px;
}

.qr-box {
  width: 44px;
  height: 44px;
  border: 2px solid #10b981;
  background-color: #ecfdf5;
  color: #047857;
  font-size: 0.65rem;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.scanner-footer-note {
  font-size: 0.82rem;
  color: #4b5563;
  text-align: center;
  max-width: 440px;
  line-height: 1.5;
  margin: 0;
}

.manual-modal-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 1rem;
}

.manual-modal-card {
  background-color: #ffffff;
  color: #1f2937;
  width: 100%;
  max-width: 400px;
  border-radius: 20px;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
}

.manual-modal-card h4 {
  margin: 0;
  font-size: 1.1rem;
  color: #111827;
}

.modal-btn-row {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.bottom-nav {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 900px;
  background-color: #3e2723;
  border: 1px solid #5d4037;
  border-top-left-radius: 20px;
  border-top-right-radius: 20px;
  display: flex;
  justify-content: space-around;
  align-items: center;
  padding: 0.6rem 1rem;
  box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.4);
  z-index: 1000;
  box-sizing: border-box;
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  color: #d7ccc8;
  flex: 1;
  padding: 0.25rem 0;
  transition: color 0.2s;
}

.nav-icon {
  font-size: 1.3rem;
  margin-bottom: 0.15rem;
}

.nav-label {
  font-size: 0.75rem;
  font-weight: 500;
}

.nav-item.active {
  color: #ffeb3b;
}
/* ---- 手動輸入消費明細 ---- */
.official-mini-label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.78rem;
  color: #6b7280;
  font-weight: 600;
}

.official-item-subtotal {
  text-align: right;
  font-size: 0.8rem;
  color: #065f46;
  font-weight: 700;
  margin-top: 0.35rem;
}

.official-manual-total {
  text-align: right;
  font-size: 0.95rem;
  font-weight: 800;
  color: #111827;
  margin: 0.25rem 0 0.75rem;
}

.official-optional-box {
  border: 1px dashed #cbd5e1;
  border-radius: 12px;
  padding: 0.6rem 0.8rem;
  margin-bottom: 0.9rem;
  background: #f8fafc;
}

.official-optional-box summary {
  cursor: pointer;
  font-size: 0.88rem;
  font-weight: 700;
  color: #374151;
}

.official-optional-box .official-field {
  margin-top: 0.7rem;
}

/* ---- 掃描結果確認 ---- */
.scan-confirm-modal {
  max-height: 88vh;
  overflow-y: auto;
}

.scan-confirm-title {
  margin: 0 0 0.6rem;
  font-size: 1.1rem;
  color: #064e3b;
}

.scan-confirm-dup {
  color: #b91c1c;
  font-size: 0.85rem;
  font-weight: 700;
  margin: 0.3rem 0;
}

.scan-confirm-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.6rem;
}

.scan-confirm-grid label,
.scan-item-row label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.76rem;
  color: #6b7280;
  font-weight: 600;
}

.scan-confirm-store {
  font-size: 0.82rem;
  color: #4b5563;
  margin: 0.5rem 0;
}

.scan-confirm-items {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-bottom: 0.6rem;
}

.scan-confirm-item {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 0.55rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.scan-item-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: 0.5rem;
  align-items: end;
}

.secondary-action-btn {
  background-color: #ecfdf5;
  color: #065f46;
  border: 1.5px solid #10b981;
  padding: 0.75rem 1.2rem;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
}

.primary-action-btn:disabled,
.secondary-action-btn:disabled,
.delete-modal-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.invoice-carbon-summary {
  margin: 6px 4px 0;
  font-size: 12px;
  color: #4b5563;
  text-align: center;
  line-height: 1.5;
}
</style>
