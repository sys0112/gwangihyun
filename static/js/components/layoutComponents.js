// Layout Components
window.LayoutComponents = {};

// Header Component
window.LayoutComponents.HeaderComponent = {
    template: `
        <header class="app-header">
        <nav class="navbar navbar-expand-lg navbar-dark bg-primary">
            <div class="container-fluid">
            <a class="navbar-brand" href="../pages/index.html">
                <i class="fas fa-leaf"></i> Decision Making
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
                <span class="navbar-toggler-icon"></span>
            </button>

            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav ms-auto">

                <!-- 네트워크 -->
                <li class="nav-item">
                    <a class="nav-link" href="#" @click.prevent="navigate('network', '../pages/network.html')">
                    <i class="fas fa-home"></i> 네트워크
                    </a>
                </li>

                <!-- 데이터 (드롭다운 + 호버 오픈) -->
                <li class="nav-item dropdown"
                    @mouseenter="open = 'data'"
                    @mouseleave="open = null">
                    <a class="nav-link dropdown-toggle"
                    href="#"
                    role="button"
                    :aria-expanded="open === 'data'">
                    <i class="fas fa-database"></i> 데이터
                    </a>
                    <ul class="dropdown-menu" :class="{ show: open === 'data' }">
                    <li>
                        <a class="dropdown-item"
                        href="#"
                        @click.prevent="navigate('data', '../pages/data.html#view')">
                        데이터 조회
                        </a>
                    </li>
                    <li>
                        <a class="dropdown-item"
                        href="#"
                        @click.prevent="navigate('data', '../pages/data.html#input')">
                        데이터 입력
                        </a>
                    </li>
                    </ul>
                </li>

                <!-- 대안별 분석 -->
                <li class="nav-item">
                    <a class="nav-link" href="../pages/analysis.html">
                    <i class="fas fa-chart-bar"></i> 대안별 분석
                    </a>
                </li>

                <!-- 결과 -->
                <li class="nav-item">
                    <a class="nav-link" href="../pages/result.html">
                    <i class="fas fa-map"></i> 결과
                    </a>
                </li>

                </ul>
            </div>
            </div>
        </nav>
        </header>
    `,
    data() {
        return {
        open: null   // 현재 열린 드롭다운 ID (예: 'data')
        };
    },
    methods: {
        navigate(menu, url) {
            sessionStorage.setItem('activeMenu', menu);   // ✅ 상태 저장
            window.location.href = url;                   // ✅ 페이지 이동
          }
    }
};

// Main Layout Component
window.LayoutComponents.LayoutComponent = {
    template: `
        <div class="app-layout">
            <app-header @change-menu="activeMenu = $event"></app-header>
            <div class="app-body">
                <app-sidebar v-if="showSidebar" :activeMenu="activeMenu"></app-sidebar>
                <main class="app-main" :class="{ 'with-sidebar': showSidebar }">
                    <div class="container-fluid p-4">
                        <slot></slot>
                    </div>
                </main>
            </div>
            <app-footer></app-footer>
            <!-- 로딩중 모달 -->
            <div class="modal fade show preLoader" id="preLoader" tabindex="-1" style="display: none;">
                <div class="modal-dialog modal-dialog-centered modal-lg justify-content-center align-items-center flex-column">
                    <div class="spinner-border text-primary"></div>
                    <div><p class="mt-2" id="loadingMsg2"></p></div>
                </div>
            </div>

            <!-- 확인/취소 모달 -->
            <div id="confirmModal" class="modal fade" tabindex="-1" aria-hidden="true" data-bs-backdrop="static" data-bs-keyboard="false">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Modal title</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body"></div>
                        <div class="modal-footer">
                            <button class="btn btn-secondary cancel" data-bs-dismiss="modal">취소</button>
                            <button class="btn btn-primary confirm" data-bs-dismiss="modal">확인</button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- 경고 모달 -->
            <div id="dangerModal" class="modal fade" tabindex="-1" aria-hidden="true" data-bs-backdrop="static" data-bs-keyboard="false">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content bg-danger">
                    <div class="modal-header">
                        <h5 class="modal-title text-white">Modal title</h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body text-white"></div>
                    <div class="modal-footer">
                        <button class="btn btn-light confirm" data-bs-dismiss="modal">확인</button>
                    </div>
                    </div>
                </div>
            </div>

            <!-- 주의 모달 -->
            <div id="warningModal" class="modal fade" tabindex="-1" aria-hidden="true" data-bs-backdrop="static" data-bs-keyboard="false">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content bg-warning">
                    <div class="modal-header">
                        <h5 class="modal-title text-dark">Modal title</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body text-dark"></div>
                    <div class="modal-footer">
                        <button class="btn btn-dark confirm" data-bs-dismiss="modal">확인</button>
                    </div>
                    </div>
                </div>
            </div>

            <!-- 알림 모달 -->
            <div id="alertModal" class="modal fade" tabindex="-1" aria-hidden="true" data-bs-backdrop="static" data-bs-keyboard="false">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Modal title</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body"></div>
                    <div class="modal-footer">
                        <button class="btn btn-light confirm" data-bs-dismiss="modal">확인</button>
                    </div>
                    </div>
                </div>
            </div>
        </div>
    `,
    components: {
        'app-header': window.LayoutComponents.HeaderComponent,
        'app-sidebar': window.LayoutComponents.SidebarComponent,
        'app-footer': window.LayoutComponents.FooterComponent
    },
    props: {
        showSidebar: {
            type: Boolean,
            default: true,
        }
    },
    data() {
        return {
            activeMenu: 'network'  // ✅ 여기로 옮겨야 동작합니다!
        };
    },
    mounted() {
        const saved = sessionStorage.getItem('activeMenu');
        if (saved) this.activeMenu = saved;
    }
};