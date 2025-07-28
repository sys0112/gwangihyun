# Smart DDS Client

Electron.js,Vue.js CDN 기반의 OpenLayers 지원 클라이언트 애플리케이션

## 🚀 시작하기

### 환경 설정

```bash
# 의존성 설치
npm install
```

### 개발 서버 실행

```bash
# 로컬 환경 (기본)
npm run dev:electron
```

## 📁 프로젝트 구조

```
├── db/
│   ├── data.db            # 데이터베이스
├── pages/
│   ├── index.html         # 홈 페이지
├── repositories/
│   ├── logs/              # sqlite3 기반 에러 및 쿼리 실행 로그 파일들
│   ├── utils/             # sqlite3 관련 공통 코드 작성 하느곳 EX 데이터베이스 관련한 로그 같은 함수를 넣는곳
├── static/
│   ├── css/               # 스타일시트
│   │   ├── app.css
│   │   ├── components.css
│   │   └── layout.css
│   └── js/
│       ├── common/        # 공통 유틸리티
│       ├── components/    # Vue 컴포넌트
│       ├── pages/         # 페이지 컴포넌트
│       └── library/       # 라이브러리 js 넣는곳
├── preload.js             # Ipc 핸들링 파일
└── package.json           # 의존성 설정
```