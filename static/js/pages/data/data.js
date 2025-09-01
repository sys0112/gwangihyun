// /static/js/pages/data/data.js  (교체)
window.DataPage = {
  template: `
    <div class="d-flex" style="height: calc(100vh - 56px); overflow: hidden;">

      <!-- 왼쪽: 지도(공통) -->
      <div class="flex-grow-1 pe-3 d-flex flex-column">
        <div class="border rounded mb-2" style="flex: 1; display: flex; flex-direction: column;">
          <div class="p-2 bg-secondary text-white fw-bold">📍 지도</div>
          <div id="map" style="flex: 1;"></div>
        </div>
      </div>

      <!-- 오른쪽: 모드 분기 -->
      <div style="width: 500px; max-height: calc(100vh - 56px); overflow-y: auto; padding-right: 8px;">
        <div class="d-flex align-items-center justify-content-between mb-2">
          <div class="fw-bold">
            {{ mode === 'view' ? '데이터 조회' : '데이터 입력' }}
          </div>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-primary" :class="{active: mode==='view'}" @click="go('#view')">조회</button>
            <button class="btn btn-outline-primary" :class="{active: mode==='input'}" @click="go('#input')">입력</button>
          </div>
        </div>

        <!-- ▼▼ 조회 화면 ▼▼ -->
        <div v-if="mode==='view'">
          <div class="border rounded mb-3">
            <div class="p-2 bg-secondary text-white fw-bold">📋 등록된 인자 목록</div>
            <div id="grid-parameter" style="height: 240px;"></div>
          </div>

          <div class="border p-3 bg-light rounded mb-3">
            <label class="form-label fw-bold">기능</label>
            <button class="btn btn-outline-success btn-sm w-100 mb-2">CSV / Excel 내보내기</button>
            <button class="btn btn-outline-secondary btn-sm w-100">외부파일 불러오기</button>
          </div>
        </div>

        <!-- ▼▼ 입력 화면 ▼▼ -->
        <div v-else>
          <div class="border p-3 bg-light rounded mb-3">
            <div class="row mb-2">
              <div class="col-md-4">
                <label class="form-label">수요처 선택</label>
                <select class="form-select form-select-sm">
                  <option>수요처 A</option>
                  <option>수요처 B</option>
                  <option>수요처 C</option>
                </select>
              </div>
              <div class="col-md-4">
                <label class="form-label">평가 인자명</label>
                <input type="text" class="form-control form-control-sm" placeholder="예: 물 사용량">
              </div>
              <div class="col-md-4">
                <label class="form-label">단위</label>
                <input type="text" class="form-control form-control-sm" placeholder="예: ㎥/일">
              </div>
            </div>

            <div class="row mb-2">
              <div class="col-md-12">
                <label class="form-label">설명</label>
                <input type="text" class="form-control form-control-sm" placeholder="인자 설명 입력">
              </div>
            </div>

            <div class="d-flex justify-content-between mb-3">
              <button class="btn btn-outline-primary btn-sm">+ 인자 추가</button>
              <div class="form-text text-end">※ 최대 20개 인자까지 추가 가능</div>
            </div>

            <div class="row mb-2">
              <div class="col-6">
                <label class="form-label">기간</label>
                <input type="number" class="form-control form-control-sm" placeholder="예: 2020">
              </div>
              <div class="col-6">
                <label class="form-label">시군구</label>
                <select class="form-select form-select-sm" id="sggSelect" v-model="region">
                  <option value="">시군구 선택</option>
                  <option v-for="(s, i) in sggOptions" :key="s.bjcd || i" :value="s.bjcd">
                    {{ s.name }}
                  </option>
                </select>
              </div>
            </div>

            <div class="mb-2">
              <label class="form-label">대안</label>
              <select class="form-select form-select-sm">
                <option>대안 1</option>
                <option>대안 2</option>
              </select>
            </div>

            <div class="mb-2">
              <label class="form-label">값 입력</label>
              <input type="number" class="form-control form-control-sm" placeholder="값 입력">
            </div>

            <button class="btn btn-primary btn-sm w-100">데이터 저장</button>
          </div>
        </div>
      </div>
    </div>
  `,
  data() {
    return {
      mode: 'view',   // 'view' | 'input'
      map: null,
      geojson: null,
      table: null,
      tempDir: null,
      region: '',
      sggOptions: []
    };
  },
  mounted() {
    this.setModeFromHash();
    window.addEventListener('hashchange', this.setModeFromHash);
    this.initMap(); // 지도는 공통으로 1회 초기화
    loadSggOptions();
  },
  beforeUnmount() {
    window.removeEventListener('hashchange', this.setModeFromHash);
  },
  methods: {
    go(hash) {
      if (location.hash !== hash) location.hash = hash;
      this.setModeFromHash();
    },
    setModeFromHash() {
      const h = (location.hash || '').replace('#','');
      this.mode = (h === 'input') ? 'input' : 'view';
    },
    initMap() {
      this.map = new ol.Map({
        target: 'map',
        layers: [ new ol.layer.Tile({ source: new ol.source.OSM() }) ],
        view: new ol.View({
          center: ol.proj.fromLonLat([127.5, 36.5]),
          zoom: 7
        })
      });
    }
  }
};
