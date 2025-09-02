// /static/js/common/common.js
// 전역 유틸 모음
(function (global) {
  // ───────────────── 캐시 ─────────────────
  let _sggCache = null;

  // ───────────────── 데이터 로더 ─────────────────
  async function loadSggOptions() {
    try {
      // DB 호출
      const rows = await global.DB.getSggList(); // (preload.js에서 window.DB로 노출)
      const list = (rows || []).map(r => ({
        bjcd: String(r.bjcd ?? r.BJCD ?? ''),
        name: String(r.name ?? r.NAME ?? ''),
      }));

      // 캐시 갱신
      _sggCache = list;

      // 현재 주입 대상 컴포넌트가 있으면 즉시 반영
      const vm = global.__sggVm;
      if (vm && Array.isArray(vm.sggOptions)) {
        vm.sggOptions = list;
        // if (!vm.region && list.length) vm.region = list[0].bjcd; // 자동 선택 원치 않으면 이 줄 제거
      }
      return list;
    } catch (e) {
      console.error('getSggList 실패:', e);
      return [];
    }
  }

  // 전역 함수로 노출 → mounted()에서 한 줄로 호출 가능
  global.loadSggOptions = loadSggOptions;

  // ───────────────── Vue 앱에 자동 주입(믹스인) ─────────────────
  // Vue 3 글로벌 빌드 가정: window.Vue.createApp 존재
  if (global.Vue && typeof global.Vue.createApp === 'function') {
    const _origCreateApp = global.Vue.createApp;
    global.Vue.createApp = function (...args) {
      const app = _origCreateApp.apply(this, args);

      // 모든 컴포넌트에 얇은 믹스인 주입
      app.mixin({
        mounted() {
          // "sggOptions" 데이터를 가진 컴포넌트를 주입 대상으로 등록
          if (this && Object.prototype.hasOwnProperty.call(this, 'sggOptions')) {
            global.__sggVm = this; // 현재 페이지의 sgg 대상 컴포넌트 기억

            // 캐시가 이미 있으면 즉시 꽂아줌
            if (Array.isArray(_sggCache) && this.sggOptions !== _sggCache) {
              this.sggOptions = _sggCache;
              if (!this.region && this.sggOptions.length) {
                this.region = this.sggOptions[0].bjcd; // 자동 선택 원치 않으면 제거
              }
            }
          }
        }
      });

      return app;
    };
  }
})(window);
