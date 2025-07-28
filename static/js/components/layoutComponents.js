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
                            <li class="nav-item">
                                <a class="nav-link" href="#" @click.prevent="navigate('network', '../pages/network.html')">
                                    <i class="fas fa-home"></i> 네트워크
                                </a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link" href="../pages/data.html">
                                    <i class="fas fa-tachometer-alt"></i> 데이터
                                </a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link" href="../pages/analysis.html">
                                    <i class="fas fa-chart-bar"></i> 대안별 분석
                                </a>
                            </li>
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