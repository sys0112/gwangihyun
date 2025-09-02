// /static/js/pages/data/data_index.js
// 부모 인덱스: 탭/라우팅 + 자식 3개를 v-if로 전환
// - window.DataPage 이름을 유지하여 기존 페이지 로딩과 호환

window.DataPage = {
  name: 'DataPage',
  components: {},
  template: `
    <div class="d-flex flex-column" style="height: calc(100vh - 56px); overflow: hidden;">
      <!-- 상단 탭 -->
      <div class="d-flex align-items-center justify-content-between mb-2">
        <div class="fw-bold fs-5">{{ titleText }}</div>
        <div class="btn-group btn-group-sm">
          <button class="btn" :class="btnClass('view')"  @click="go('#view')">데이터 조회</button>
          <button class="btn" :class="btnClass('param')" @click="go('#param')">인자 입력</button>
          <button class="btn" :class="btnClass('data')"  @click="go('#data')">데이터 입력</button>
        </div>
      </div>

      <!-- 본문 -->
      <div style="flex:1; min-height:0; display:flex; flex-direction:column;">
        <component :is="currentComp" style="flex:1; min-height:0;"></component>
      </div>
    </div>
  `,
  data() {
    return { mode: 'view' };
  },
  computed: {
    titleText() {
      if (this.mode==='view')  return '데이터 조회';
      if (this.mode==='param') return '인자 입력';
      return '데이터 입력';
    },
    currentComp() {
      if (this.mode==='param') return window.DataParamComp;
      if (this.mode==='data')  return window.DataInputComp;
      return window.DataViewComp;
    }
  },
  mounted() {
    this.setModeFromHash();
    window.addEventListener('hashchange', this.setModeFromHash);
  },
  beforeUnmount() {
    window.removeEventListener('hashchange', this.setModeFromHash);
  },
  methods: {
    setModeFromHash() {
      const h = (location.hash || '').replace('#','');
      if (h==='param') this.mode='param';
      else if (h==='data') this.mode='data';
      else this.mode='view';
    },
    go(hash) {
      if (location.hash !== hash) location.hash = hash;
      this.setModeFromHash();
    },
    btnClass(which) {
      return this.mode===which ? 'btn-primary' : 'btn-outline-primary';
    }
  }
};
