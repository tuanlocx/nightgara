# GARA ĐÊM — Night Tuners 🏍️🌃

Game web độ xe máy & đua Drag 2D đường phố ban đêm, thuần Việt. Xây dựng bằng **React 18 + TypeScript (strict) + Vite + Tailwind CSS + Zustand**, toàn bộ đồ họa vẽ bằng **Canvas 2D thủ tục** và âm thanh tổng hợp bằng **Web Audio API** — không dùng bất kỳ ảnh, âm thanh hay font bên ngoài nào.

## Chạy nhanh

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc --noEmit && vite build → dist/
npm run preview  # xem bản build production
```

## Tính năng chính

- **Gara & bộ sưu tập 18 xe (4 phân khúc)**:
  - *Xe số*: Wave Street 110 (sở hữu sẵn), Classic Dream.
  - *Xe tay côn*: MSX 125, Exciter 135 5-Số, Underbone X150, Winner X 150, Exciter 155 VVA, Satria F150, Hyper Sonic 150R, Raider R150 Fi.
  - *Mô tô*: CBR150R Repsol, YZF-R15 V4, Yamaha YZF-R3, Kawasaki Ninja 400.
  - *Phân khối lớn (PKL)*: Honda CBR650R, Kawasaki Z900, BMW S1000RR, Suzuki Hayabusa 1340.
  - Có bộ lọc phân khúc trong showroom, mỗi xe có thông số thực tế, hộp số, số xy-lanh (1 / 2 / 4 máy với tiếng pô riêng) và màu sơn riêng.
- **44 phụ tùng / 9 hạng mục** (Động cơ, Pô, IC & ECU, Nồi, Lốp, Gắp, Tản nhiệt, NOS, Dàn đầu) gồm các cấp Zin → Phổ Thông → Nâng Cao → Race Spec / SBK (Trái 62zz, Pô Yoshimura R77, Full System Titan SBK 4-2-1, ECU Quickshifter, Ly hợp khô MotoGP, Lốp Supercorsa SC1...). Mua, lắp, tháo từng món, tháo toàn bộ về zin một chạm, xem trước chênh lệch thông số & tổng giá trị đồ chơi đang lắp.
- **Ngoại hình**: màu thân, màu nhấn, kiểu mâm, kiểu pô, tem xe, đèn gầm neon — hiển thị trực tiếp trong showroom có đèn spotlight, bụi sáng, sàn phản chiếu & bóng tiếp đất.
- **Bảo dưỡng**: máy / lốp / nồi hao mòn sau mỗi trận (càng abuse càng nhanh tã), sửa lẻ hoặc gói bảo dưỡng toàn bộ (giảm 10% từ 2 hạng mục).
- **Canh chỉnh & Dyno**: 6 thông số canh chỉnh (tỉ số truyền, hòa khí AFR, góc đánh lửa, canh cam, độ bám nồi, áp suất lốp) kèm preset nhanh (Cân bằng, Đề-pa 400m, Đường trường); chạy Dyno với đường cong HP/Mô-men, đèn redline, so sánh với lần chỉnh trước (đường nét đứt).
- **5 giải đấu** (Sân Tập 400m, Phố Đêm 400m, Đường Trường 800m, Giải Vô Địch Đêm 1200m, **Đại Chiến PKL 1600m**) với 15 đối thủ AI (có Boss), 3 loại thời tiết (Khô / Ẩm sương / Mưa phùn), 3 mức cược (An Toàn, x1.5, x2.5).
- **Vật lý đua sâu**: công suất/mô-men theo vòng tua, tỉ số truyền, ly hợp trượt khi đề-pa, độ bám theo thời tiết & lốp, bốc đầu (wheelie) và wheelspin, nhiệt độ máy → quá nhiệt lột dên (DNF), Perfect Start, Perfect Shift theo vùng RPM, NOS, núp gió.
- **Chế độ Bóng Ma (Ghost)**: mỗi cự ly lưu PB + tốc độ bẫy + bản ghi chuyển động 20Hz; đua trực tiếp với bóng ma cyan của chính mình (miễn lệ phí, không thưởng tiền).
- **14 kèo thử thách** (Bounty) và danh hiệu để săn thưởng, cộng lịch sử thi đấu & bộ sưu tập kỷ lục cá nhân.
- **Lưu tiến trình tự động + Sao lưu/Khôi phục JSON** (xuất & nhập file `.json` trong Cài đặt để không bao giờ mất dữ liệu hoặc chuyển giữa PC và điện thoại).
- **Điều khiển**: bàn phím trên desktop, nút cảm ứng đa điểm trên mobile; tùy chỉnh âm lượng, gợi ý phím, rung màn hình.

## Điều khiển

| Hành động | Bàn phím | Cảm ứng |
| --- | --- | --- |
| Giữ ga | `Space` | nút **GA** (giữ) |
| Sang số | `W` / `↑` | nút **SANG SỐ** |
| Núp gió | `Shift` (giữ) | nút **NÚP GIÓ** (giữ) |
| Phun NOS | `N` | nút **NOS** |
| Bỏ cuộc | `Esc` (2 lần) | nút mũi tên bên phải |

> Mẹo: trong lúc đếm ngược hãy giữ ga sao cho kim RPM nằm trong **vùng vàng** (ví dụ 3.3k–4.7k với Wave 110), rồi giữ ga lúc đèn xanh để nhận **Perfect Start**. Khi đua, sang số trong **vùng xanh lá** để nhận **Perfect Shift**.

## Cấu trúc thư mục

```
src/
├── types/        # Kiểu dữ liệu: bike, race, game
├── data/         # Toàn bộ dữ liệu cân bằng: bikes, parts, tracks, bounties
├── game/         # Lõi game thuần TS (không import React/Zustand)
│   ├── physics.ts    # Mô phỏng vật lý xe, đề-pa, sang số, nhiệt, độ mòn
│   ├── ai.ts         # Tay đua AI (phản xạ, chiến thuật ga/số/NOS/núp gió)
│   ├── raceEngine.ts # Vòng lặp 120Hz cố định, đếm ngược, input, ghi Ghost
│   ├── renderer.ts   # Canvas 2D: đường đêm, xe, cảnh vật, hạt, thời tiết
│   ├── bikeArt.ts    # Vẽ xe thủ tục (dùng chung cho gara & đường đua)
│   ├── dyno.ts       # Mô phỏng kéo Dyno
│   └── audio.ts      # EngineAudio — tổng hợp âm thanh Web Audio
├── store/        # useGameStore (Zustand + persist)
├── hooks/        # useRaceLoop, useAudioToggle
├── components/   # layout / garage / dyno / race / bounties / common
├── utils/        # format, math
├── App.tsx
└── main.tsx
```

## Ghi chú kỹ thuật

- `src/game/*` là TypeScript thuần, có thể chạy độc lập không cần DOM/React.
- Vòng lặp mô phỏng chạy bước cố định 1/120s, render 60fps; HUD nhận snapshot đã tiết chế (~20–25Hz) qua `useRaceLoop`.
- Âm thanh là singleton `EngineAudio` dùng chung cho Dyno và đường đua, tự mở khóa sau thao tác đầu tiên của người dùng.
- Chế độ Ghost không trừ lệ phí, không có thưởng tiền và không tính các kèo "thắng trận" — tránh cày tiền vô hạn.
