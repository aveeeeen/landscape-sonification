# 樽見OTO鉄道システム

スマートフォンの背面カメラで撮影した車窓（16 点の RGB 値 / 4×4 グリッド）をリアルタイムで音階・音色へ変換し、PC ブラウザ上の内蔵ステレオ・デチューン FM シンセサイザーおよび Strudel REPL へ演奏ルーティングするシステムです。

## アーキテクチャ概要

```text
[Android スマホ (/pixel)]
   │  HTTPS POST /pixel (1Hz, 16x RGB JSON)
   ▼
[Mac ホストサーバー (Node.js + Hono)]  ── オニオンアーキテクチャ
   │  api (pixelRoutes, pageRoutes) → domain (PixelService, PixelSequence) ← repository (InMemoryPixelRepository)
   │  HTTP GET /sequence (1Hz ポーリング + ループ先頭スワップ)
   ▼
[PC フロントエンド (/sequencer)]
   ├── 内蔵 2ボイス・ステレオデチューン FM シンセ (Web Audio API)
   └── Web MIDI API ── IAC Driver Bus 2 (Note + CC#1) ──▶ [Strudel REPL]
                      ◀── IAC Driver Bus 1 (MIDI Clock) ──
```

## セットアップと起動

```bash
pnpm install
pnpm build
pnpm start
```

起動するとローカル HTTPS 証明書（`certs/`）が現在の LAN IP に合わせて自動生成され、PC 用 URL と Android 用 URL がコンソールに表示されます。

- PC シーケンサー: `http://localhost:3000/sequencer`
- Android カメラ送信（HTTPS）: `https://<MacのLAN IP>:3443/pixel`

## Android テザリング運用手順

Android テザリングだけでもオフラインのローカル LAN 通信が可能です。Android Chrome で `getUserMedia()`（カメラ API）を動作させるため、初回のみローカル CA 証明書を Android に登録してください。

1. Android の「アクセスポイント / テザリング」を有効化し、**「アクセスポイントを自動的に OFF にする」を無効**にする。
2. Mac をその Wi-Fi テザリングに接続し、`pnpm start` を実行する。
3. Android Chrome でコンソールに表示された `http://<MacのIP>:3000/ca.crt` を開き、証明書ファイルをダウンロードする。
4. Android の **設定 → セキュリティとプライバシー → 暗号化と認証情報 → 証明書をインストール → CA 証明書** からダウンロードした `tarumi-oto-rootCA.crt` をインストールする。
5. Android Chrome で `https://<MacのIP>:3443/pixel` を開く（IP が変わっても `pnpm start` 時にサーバー証明書が自動再発行されるため、CA の再登録は不要です）。

### 有線 USB フォールバック（最安定・証明書不要）

USB 接続できる環境では `adb reverse` を使うと、Android Chrome から `http://localhost:3000/pixel` で安全にカメラを利用できます。

```bash
adb reverse tcp:3000 tcp:3000
```

## macOS IAC Driver + Strudel 連携手順

1. macOS 標準アプリ「**Audio MIDI 設定**」を開き、メニューから「MIDI スタジオを表示」→「**IAC ドライバ**」をダブルクリック。
2. 「装置はオンライン」にチェックを入れ、ポートを **2 つ** 作成する：
   - `Bus 1`: Strudel → PC シーケンサー（MIDI Clock 送信）
   - `Bus 2`: PC シーケンサー → Strudel（MIDI Note / CC 送信）
3. Strudel REPL で以下を評価し、PC シーケンサー側で `Sync Clock With Strudel` / `Send Notes To Strudel` を ON にする。

```js
// Strudel -> PC Sequencer へ MIDI Clock 送信
$: midicmd("clock*96, <start>/16").midi('IAC Driver Bus 1')

// PC Sequencer -> Strudel で MIDI ノート受信
const otoNotes = await midikeys('IAC Driver Bus 2')
$: otoNotes().s('piano')
```

## 開発・テストコマンド

```bash
pnpm test       # Vitest ユニット・API 結合テスト
pnpm build      # TypeScript 型チェック + Vite マルチページビルド
pnpm certs      # ローカル CA / サーバー証明書の手動再生成
```
