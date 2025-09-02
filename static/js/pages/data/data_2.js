// /static/js/pages/data/data.js  (교체)
window.DataPage = {
  template: `
    <div class="d-flex flex-column" style="height: calc(100vh - 56px); overflow: hidden;">

      <!-- ───────── 상단: 조회 영역 (기간 From~To + 조회 버튼) ───────── -->
      <div class="border rounded mb-2 p-2 bg-light">
        <div class="d-flex align-items-end flex-wrap" style="gap:12px;">
          <div>
            <label class="form-label mb-1 fw-bold">기간(From)</label>
            <input type="number" class="form-control form-control-sm" v-model.trim="fromYear" placeholder="예: 2015" @keyup.enter="onQuery">
          </div>
          <div>
            <label class="form-label mb-1 fw-bold">기간(To)</label>
            <input type="number" class="form-control form-control-sm" v-model.trim="toYear" placeholder="예: 2025" @keyup.enter="onQuery">
          </div>

          <div class="ms-auto d-flex align-items-end" style="gap:8px;">
            <button class="btn btn-primary btn-sm" @click="onQuery">
              <i class="fas fa-search me-1"></i> 조회
            </button>
          </div>
        </div>
        <div v-if="yearWarning" class="form-text text-danger mt-1">{{ yearWarning }}</div>
      </div>

      <!-- ───────── 본문: 좌(지도 70) / 우(그리드 30) ───────── -->
      <div class="d-flex" style="flex: 1; gap: 8px; overflow: hidden;">
        <!-- 왼쪽: 지도 (70%) -->
        <div class="d-flex flex-column" style="flex: 0 0 70%; min-width: 40%;">
          <div class="border rounded" style="flex: 1; display: flex; flex-direction: column;">
            <div class="p-2 bg-secondary text-white fw-bold">📍 지도</div>
            <div id="map" style="flex: 1;"></div>
          </div>
        </div>

        <!-- 오른쪽: 그리드 + 버튼 (30%) -->
        <div class="d-flex flex-column" style="flex: 0 0 30%; min-width: 280px; max-width: 520px; height: 100%; overflow: hidden;">
          <!-- 상단 툴바 -->
          <div class="border rounded d-flex align-items-center justify-content-between p-2 mb-2" style="flex: 0 0 auto;">
            <div class="fw-bold">🗂 그리드</div>
            <div class="btn-group btn-group-sm">
              <button class="btn btn-outline-primary" @click="onAddParam">+ 인자추가</button>
              <button class="btn btn-primary" @click="onSave">데이터저장</button>
            </div>
          </div>

          <!-- 그리드 영역 -->
          <div class="border rounded" style="flex: 1 1 0; min-height: 200px; overflow: hidden; display:flex; flex-direction:column;">
            <div id="grid-parameter" style="flex:1 1 0; height: 100%;"></div>
          </div>

          <!-- 하단: 내보내기 / 불러오기 -->
          <div class="border rounded p-2 mt-2 bg-light" style="flex: 0 0 auto;">
            <div class="d-flex" style="gap:8px;">
              <button class="btn btn-outline-success btn-sm w-50" @click="onExport">
                CSV / Excel 내보내기
              </button>
              <button class="btn btn-outline-secondary btn-sm w-50" @click="onImport">
                외부파일 불러오기
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,

  data() {
    return {
      map: null,
      table: null,
      // 조회 기간
      fromYear: '',
      toYear: '',
      yearWarning: '',
      // (향후용) 시군구 옵션 자동 주입 위해 유지
      sggOptions: [],
    };
  },

  mounted() {
    this.initMap();
    this.initGrid();
    // 시군구 옵션 전역 로더 (필요 시 사용)
    if (typeof loadSggOptions === 'function') loadSggOptions();
  },

  methods: {
    // ───────────────── 지도 ─────────────────
    initMap() {
      this.map = new ol.Map({
        target: 'map',
        layers: [ new ol.layer.Tile({ source: new ol.source.OSM() }) ],
        view: new ol.View({
          center: ol.proj.fromLonLat([127.5, 36.5]),
          zoom: 7
        })
      });
      // 리사이즈 대응 (우측 패널 너비 변화 시)
      setTimeout(() => this.map.updateSize(), 0);
    },

    // ───────────────── 그리드 ─────────────────
    initGrid() {
      const el = document.getElementById('grid-parameter');
      if (!el || !window.Tabulator) return;

      // 간단한 플레이스홀더 컬럼
      this.table = new Tabulator(el, {
        layout: 'fitColumns',
        placeholder: '데이터가 없습니다. 상단의 [인자추가]로 행을 추가하세요.',
        columns: [
          { title: '인자명', field: 'arg_nm', editor: 'input' },
          { title: '단위', field: 'unit', width: 90, editor: 'input' },
          { title: '기간(연도)', field: 'year', width: 110, hozAlign: 'right', editor: 'number' },
          { title: '시군구', field: 'sgg_cd', width: 110, editor: 'input' },
          { title: '값', field: 'val', hozAlign: 'right', editor: 'number' },
        ],
        data: [],
      });
    },

    onAddParam() {
      if (!this.table) return;
      this.table.addRow({ arg_nm: '', unit: '', year: this.toYear || this.fromYear || '', sgg_cd: '', val: null });
    },

    onSave() {
      if (!this.table) return;
      const rows = this.table.getData();
      console.log('[TODO] 저장할 데이터', rows);
      // TODO: window.DB API에 맞춰 저장 로직 연결
    },

    onExport() {
      if (!this.table) return;
      try {
        // CSV 기본
        this.table.download('csv', 'data.csv');
        // Excel은 추후 xlsx 라이브러리 연동 후 아래 사용 가능
        // this.table.download('xlsx', 'data.xlsx', { sheetName: 'Data' });
      } catch (e) {
        console.warn('내보내기 실패:', e);
      }
    },

    onImport() {
      console.log('[TODO] 외부파일 불러오기: 파일 다이얼로그 연동 예정');
      // TODO: Electron IPC로 파일선택 → 파싱 → this.table.setData(…) 처리
    },

    onQuery() {
      // 단순 유효성
      this.yearWarning = '';
      const f = parseInt(this.fromYear, 10);
      const t = parseInt(this.toYear, 10);
      if (this.fromYear && this.toYear && !isNaN(f) && !isNaN(t) && f > t) {
        this.yearWarning = 'From(시작 연도)가 To(종료 연도)보다 클 수 없습니다.';
        return;
      }

      console.log('[조회] 기간:', this.fromYear || '-', '~', this.toYear || '-');
      // TODO: 기간 조건으로 DB 조회 → 지도/그리드 갱신 로직 연결
    },
  },
};
