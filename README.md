# 5分钟人生 (5 Minutes Life)

> 基于联合国人口司 (UN WPP 2024)、世界卫生组织 (WHO GHE) 与世界银行 (World Bank) 真实统计数据的严肃社会学人生模拟游戏。

---

## 🎨 视觉与交互特色

* **温暖亚麻手账 + Bento 便当盒网格风**：告别冰冷报纸排版，采用奶油亚麻纸底（`#FAF6EE`）、森林松针绿（`#2E5A4C`）与陶土暖橘（`#D46A43`）。
* **四大时代时空引擎**：过去的世界（1900–2000）/ 现在的世界（2026）/ 未来的世界（2026–2075）/ 随机。
* **深度人生经营**：16 种天生特质、10 条职业晋升树、年度现金流明细、独立亲友关系互动。
* **长线元玩法**：地球百人村立体图鉴、电子追思馆（点蜡烛/留寄语）、代际传承（以子女视角续玩下一代）。
* **全端原生适配**：支持桌面宽屏（双栏手账）、移动端响应式，以及通过 **Capacitor** 封装的 **iOS** 和 **Android** 原生应用。

---

## 📱 移动端打包与安装 (iOS & Android)

本项目通过 `@capacitor/cli` 原生桥接，同时维护标准的 Android Studio 与 iOS Xcode 工程。

### 1. Android 原生应用 (APK)
* **现成编译产物**：根目录下已编译好测试版安装包：
  `5minuteslife-android-debug.apk`（可直接通过微信/文件传输发送到 Android 手机安装）。
* **源码本地编译**：
  ```bash
  cd game
  npm run build
  npx cap sync android
  cd android
  .\gradlew.bat assembleDebug
  # 产物输出路径：game/android/app/build/outputs/apk/debug/app-debug.apk
  ```
* **在 Android Studio 中打开**：
  ```bash
  cd game
  npx cap open android
  ```

### 2. iOS 原生应用 (Xcode)
* **工程路径**：`game/ios/App/App.xcworkspace`
* **在 Mac 电脑上编译**：
  ```bash
  cd game
  npm run build
  npx cap sync ios
  npx cap open ios  # 自动打开 Xcode，选择真机或模拟器点击运行/打包
  ```
* **云端自动编译**：仓库已配置 GitHub Actions 脚本（`.github/workflows/build-mobile.yml`），每次提交代码可在 GitHub 云端 macOS 环境自动构建。

---

## 💻 Web 本地开发与试玩

```bash
cd game
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```
* 本机访问：`http://localhost:5173/`
* 同局域网手机访问：`http://[你的电脑IP]:5173/`

---

## 📄 文档索引
* [需求规范说明书 (PRD)](1in8b_game_requirements_doc.md)
* [系统与数学架构设计规范](GAME_SYSTEMS_DESIGN.md)
* [逆向工程与数据提取规范](REVERSE_ENGINEERING_SPEC.md)
