# V58 計時後端候選

此目錄不是 GitHub Pages 入口，不會啟用或部署程式。測試沒有連線正式 Apps Script、寫入工單或發送 LINE。

## 已實作
- 狀態與計時異動的伺服器端核心，經授權後核對工單世代、版本、事件 ID 與結案條件。
- Google Sheets 追加式紀錄候選：呼叫端供應隔離事件表，欄名依序為 `key`、`version`、`eventJson`、`status`。在 Apps Script 可取得的同一把 Script Lock 內驗證、追加與 flush；不自動建立表格。
- 事件的狀態與遞增版號同列儲存。伺服器回覆中斷後，重送同一事件會回讀原紀錄，不另加一筆。

## 接線條件
1. 以現行工單後端的登入與角色檢查驗證操作，再由其可信工單來源供應不可重用的工單世代、正式報修時間、停機分類與工單狀態。沒有紀錄的歷史工單不可推造時間。
2. 先接測試專案並驗證工單重建及並發；驗證正式儲存運作後，原有工單狀態須從同一事件來源讀取或做可重試的投影，不能宣稱跨兩張表原子寫入。舊 `timerAction`、人工補時間與新寫入路徑須避免並行修改同一工單。
3. 確認月份完整性與各廠、機台、產線歸屬後，才由受權月報端提供 V58 快照。此目錄的測試確認跨月數值，不等於正式月報、PDF、PPT 或月底封存已串接。
4. 附件權限與 LINE 純文字路徑分開驗收，保留 V57；未取得授權時不得開放 Drive 檔案。

本地驗證：
```sh
node docs/repair-quick-v4-492/repair-time-v58.test.cjs
node integrations/repair-v58/repair-time-write-v58.test.cjs
node integrations/repair-v58/repair-time-store-gas-v58.test.cjs
```
