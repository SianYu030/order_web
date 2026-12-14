# 機修課 Web Push 第一階段（隔離開發）
基準 main 711083e7e3596ba9f72a67099bb14422c1b93a48。本分支不修改正式 docs/repair-quick-v4-492 或既有 Supabase 服務。
- docs/repair-webpush-pilot: PWA、局部 Service Worker、本機通知測試、虛構通知中心、未讀、篩選、點擊測試工單、遠端訂閱與解除訂閱。
- supabase/functions/repair-webpush-pilot: 只送虛構訊息的候選，未部署；不存訂閱；預設不允許發送。部署前補持久限流、單次短效邀請、Deno npm 加密實測、金鑰僅存 server secrets。
- integrations/repair-webpush/schema-review.sql: 四張資料表草案，禁止前端直接存取；未執行。
- 正式整合需後端驗證 Apps Script sessionToken、帳號/角色/廠別、登出及撤權，不能相信瀏覽器角色或公開 listTestOrders。使用 MR+epoch 深連結；正式事件須從權威寫入確認後建立，避免前端假成功。歷史需保留，不可月結清除。
- 正式發送：事件與收件人去重、佇列原子領取、429/5xx退避、404/410停用、服務接受不等於已讀、停線 LINE 備援。鎖屏預設不露姓名及詳細異常。
- 測試方式：獨立 HTTPS 路徑；iPhone 加入主畫面測試本機通知、點擊、篩選、未讀。後端未部署，不能測遠端。正式網站及資料庫無異動。
- 尚未完成手機實測、PNG 安裝圖示、後端授權及資料庫持久化。