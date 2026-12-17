# V78 compact PPT
Only PPT renderer and cache version change. Three/four pages typical target, not hard limit. Complete order tables unchanged; stats share slides with automatic overflow; PNG overview unchanged. Mock-canvas pagination: 10 orders, 3 departments, 10 machines fit one stats slide; 80 orders and oversized machine text paginate without lost cells. Real browser export unverified. No main deployment.

## 2026-12-17 驗收
- PPT 總覽改為四區統計，原 PNG 總覽維持既有配置。
- 已完成工單逐筆、多重集合核對；不依筆數省略，無法確認的原紀錄保留。
- 真實 Canvas 產生 PPTX，使用正式報表模型及計時程式搭配合成資料：10 筆全完成工單 3 頁；80 筆（含未完成與長內容）19 頁。逐欄核對工單與統計換行內容、ZIP CRC、PPTX 可解析、每張 3840×2160。
- 尚未使用正式登入資料或 Microsoft PowerPoint 實機測試；本機 Chromium 執行檔缺失，採原生 Canvas 測試環境。
- 上線前原版備份：backup/repair-ppt-before-v78-20261217（44945f2593792003c44d62639fa421559751c9dd）。
