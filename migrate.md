# Spring Boot 정적 웹 클라이언트 마이그레이션 가이드

이 문서는 Green Smart Client를 Spring Boot 프로젝트의 정적 웹으로 마이그레이션하는 방법을 설명합니다.

## 📁 마이그레이션할 폴더 및 파일

### 1. 복사할 폴더 구조

```
green-smart-client/
├── pages/              ✅ 복사 필요
│   ├── index.html
│   ├── sample1.html
│   └── sample2.html
├── static/             ✅ 복사 필요
│   ├── css/            ✅ 모든 CSS 파일
│   │   ├── app.css
│   │   ├── components.css
│   │   └── layout.css
│   └── js/             ✅ 모든 JavaScript 파일
│       ├── api/        ❌ API 클라이언트 (수정 필요)
│       ├── common/     ✅ CDN 로더
│       ├── components/ ✅ Vue 컴포넌트들
│       ├── pages/      ✅ 페이지 컴포넌트들
│       └── utils/      ✅ 유틸리티 함수들
├── data/               ⚠️  선택사항 (JSON 파일들)
└── server/             ❌ 복사하지 않음 (Node.js 서버)
```

## 🚀 단계별 마이그레이션 과정

### Step 1: Spring Boot 프로젝트에 폴더 복사

```bash
# Spring Boot 프로젝트의 static 폴더로 이동
cd /path/to/your-spring-boot-project/src/main/resources/static

# Green Smart Client 파일들 복사
cp -r /path/to/green-smart-client/pages ./
cp -r /path/to/green-smart-client/static/css ./
cp -r /path/to/green-smart-client/static/js ./

# 선택사항: JSON 데이터 파일들
cp -r /path/to/green-smart-client/data ./
```

### Step 2: HTML 파일 경로 수정

각 HTML 파일(`pages/index.html`, `pages/sample1.html`, `pages/sample2.html`)에서 상대 경로를 수정해야 합니다.

**변경 전:**
```html
<!-- CSS 파일 경로 -->
<link rel="stylesheet" href="../static/css/app.css">
<link rel="stylesheet" href="../static/css/components.css">
<link rel="stylesheet" href="../static/css/layout.css">

<!-- JavaScript 파일 경로 -->
<script src="../static/js/common/cdnLoader.js"></script>

<!-- 스크립트 내부 경로들 -->
const scripts = [
    '../static/js/utils/mapUtils.js',
    '../static/js/api/apiClient.js',
    '../static/js/components/layoutComponents.js',
    '../static/js/components/mapComponent.js',
    '../static/js/components/apiControls.js',
    '../static/js/pages/home.js'
];
```

**변경 후:**
```html
<!-- CSS 파일 경로 -->
<link rel="stylesheet" href="/css/app.css">
<link rel="stylesheet" href="/css/components.css">
<link rel="stylesheet" href="/css/layout.css">

<!-- JavaScript 파일 경로 -->
<script src="/js/common/cdnLoader.js"></script>

<!-- 스크립트 내부 경로들 -->
const scripts = [
    '/js/utils/mapUtils.js',
    '/js/api/apiClient.js',
    '/js/components/layoutComponents.js',
    '/js/components/mapComponent.js',
    '/js/components/apiControls.js',
    '/js/pages/home.js'
];
```

### Step 3: 네비게이션 링크 수정

`js/components/layoutComponents.js` 파일에서 네비게이션 링크를 수정합니다.

**변경 전:**
```javascript
<a class="navbar-brand" href="/pages/index.html">
<a class="nav-link" href="/pages/index.html">
<a class="nav-link" href="/pages/sample1.html">
<a class="nav-link" href="/pages/sample2.html">
```

**변경 후:**
```javascript
<a class="navbar-brand" href="/pages/index.html">        <!-- 그대로 유지 -->
<a class="nav-link" href="/pages/index.html">           <!-- 그대로 유지 -->
<a class="nav-link" href="/pages/sample1.html">         <!-- 그대로 유지 -->
<a class="nav-link" href="/pages/sample2.html">         <!-- 그대로 유지 -->
```

### Step 4: API 클라이언트 수정

`js/api/apiClient.js` 파일에서 API 엔드포인트를 Spring Boot API로 변경합니다.

**변경 전:**
```javascript
const API_BASE_URL = '/api';  // Node.js 서버 API
```

**변경 후:**
```javascript
const API_BASE_URL = '/api';  // Spring Boot API (동일한 경로 사용 가능)
```

Spring Boot에서 API를 제공한다면 엔드포인트는 동일하게 유지할 수 있습니다.

## 📋 마이그레이션 체크리스트

### ✅ 필수 작업

- [ ] `pages/` 폴더 복사
- [ ] `static/css/` 폴더 복사  
- [ ] `static/js/` 폴더 복사
- [ ] HTML 파일들의 CSS 경로 수정 (`../static/css/` → `/css/`)
- [ ] HTML 파일들의 JS 경로 수정 (`../static/js/` → `/js/`)
- [ ] Spring Boot 애플리케이션 재시작

### ⚠️ 주의사항

- [ ] API 엔드포인트가 Spring Boot에서 제공되는지 확인
- [ ] CORS 설정이 필요한지 확인
- [ ] JSON 데이터 파일 경로 확인

### 🧪 선택사항

- [ ] `data/` 폴더 복사 (JSON 파일들)
- [ ] Spring Boot Controller에서 페이지 라우팅 설정
- [ ] 향후 Thymeleaf 템플릿으로 전환 고려

## 🌐 최종 Spring Boot 폴더 구조

```
src/main/resources/static/
├── pages/
│   ├── index.html
│   ├── sample1.html
│   └── sample2.html
├── css/
│   ├── app.css
│   ├── components.css
│   └── layout.css
├── js/
│   ├── api/
│   │   └── apiClient.js
│   ├── common/
│   │   └── cdnLoader.js
│   ├── components/
│   │   ├── layoutComponents.js
│   │   ├── mapComponent.js
│   │   └── apiControls.js
│   ├── pages/
│   │   ├── home.js
│   │   ├── sample1.js
│   │   └── sample2.js
│   └── utils/
│       └── mapUtils.js
└── data/           (선택사항)
    ├── users.json
    ├── analytics.json
    ├── locations.json
    └── projects.json
```

## 🚀 접속 URL

마이그레이션 완료 후 다음 URL로 접속할 수 있습니다:

- **홈페이지**: `http://localhost:8080/pages/index.html`
- **데이터 관리**: `http://localhost:8080/pages/sample1.html`
- **지도 분석**: `http://localhost:8080/pages/sample2.html`

## 🔧 자동화 스크립트

### migrate.sh

```bash
#!/bin/bash

# 설정
SPRING_PROJECT_PATH="$1"
CURRENT_PATH="$(pwd)"

if [ -z "$SPRING_PROJECT_PATH" ]; then
    echo "❌ Spring Boot 프로젝트 경로를 입력하세요."
    echo "사용법: ./migrate.sh /path/to/spring-boot-project"
    exit 1
fi

STATIC_PATH="$SPRING_PROJECT_PATH/src/main/resources/static"

echo "🚀 Spring Boot 정적 웹 마이그레이션 시작..."
echo "📁 대상 경로: $STATIC_PATH"

# static 폴더 생성
mkdir -p "$STATIC_PATH"

# 파일 복사
echo "📁 파일 복사 중..."
cp -r "$CURRENT_PATH/pages" "$STATIC_PATH/"
cp -r "$CURRENT_PATH/static/css" "$STATIC_PATH/"
cp -r "$CURRENT_PATH/static/js" "$STATIC_PATH/"

# 선택사항: data 폴더 복사
if [ -d "$CURRENT_PATH/data" ]; then
    echo "📊 데이터 파일 복사 중..."
    cp -r "$CURRENT_PATH/data" "$STATIC_PATH/"
fi

# 경로 수정
echo "🔧 HTML 파일 경로 수정 중..."
find "$STATIC_PATH/pages" -name "*.html" -exec sed -i.bak 's|../static/css/|/css/|g' {} \;
find "$STATIC_PATH/pages" -name "*.html" -exec sed -i.bak 's|../static/js/|/js/|g' {} \;

# 백업 파일 삭제
find "$STATIC_PATH/pages" -name "*.bak" -delete

echo "✅ 마이그레이션 완료!"
echo "🌐 접속 URL: http://localhost:8080/pages/index.html"
echo ""
echo "📋 다음 단계:"
echo "1. Spring Boot 애플리케이션 재시작"
echo "2. API 엔드포인트 확인"
echo "3. 브라우저에서 동작 테스트"
```

### 사용법

```bash
# 실행 권한 부여
chmod +x migrate.sh

# 마이그레이션 실행
./migrate.sh /path/to/your-spring-boot-project
```

이 가이드를 따라하면 Green Smart Client를 Spring Boot 정적 웹으로 성공적으로 마이그레이션할 수 있습니다.