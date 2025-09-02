// /static/js/pages/data/data.js  (전면 교체)
// - 탭: 데이터 조회(#view) / 인자 입력(#param) / 데이터 입력(#data)
// - 지도는 조회 탭에서만 노출(7:3 레이아웃). 나머지 탭은 지도 숨김.
// - Tabulator 기반 그리드 3개: viewTable / paramTable / dataTable
// - 시군구 모달에서 검색·추가 → 데이터입력 그리드의 열(헤더)로 반영
// - 기간(from~to) 지정 시 연도 행 자동 생성

window.DataPage = {
  template: `
    <div class="d-flex flex-column" style="height: calc(100vh - 56px); overflow: hidden;">

      <!-- 상단 탭 -->
      <div class="d-flex align-items-center justify-content-between mb-2">
        <div class="fw-bold fs-5">
          {{ titleText }}
        </div>
        <div class="btn-group btn-group-sm">
          <button class="btn" :class="btnClass('view')"  @click="go('#view')">데이터 조회</button>
          <button class="btn" :class="btnClass('param')" @click="go('#param')">인자 입력</button>
          <button class="btn" :class="btnClass('data')"  @click="go('#data')">데이터 입력</button>
        </div>
      </div>

      <!-- ====== 데이터 조회 ====== -->
      <div v-if="mode==='view'" class="d-flex flex-column" style="flex:1; min-height:0;">
        <!-- 검색영역 -->
        <div class="border rounded p-3 bg-light mb-2">
          <div class="row g-2 align-items-end">
            <div class="col-12 col-md-3">
              <label class="form-label">기간(From)</label>
              <input type="number" class="form-control form-control-sm" v-model.number="viewFromYear" placeholder="예: 2010">
            </div>
            <div class="col-12 col-md-3">
              <label class="form-label">기간(To)</label>
              <input type="number" class="form-control form-control-sm" v-model.number="viewToYear" placeholder="예: 2025">
            </div>
            <div class="col-12 col-md-4">
              <label class="form-label">인자명</label>
              <select class="form-select form-select-sm" v-model="viewParam">
                <option value="">인자명 선택</option>
                <option v-for="(p,i) in paramOptions" :key="i" :value="p.value">{{ p.label }}</option>
              </select>
            </div>
            <div class="col-12 col-md-2 d-grid">
              <button class="btn btn-primary btn-sm" @click="doViewSearch">조회</button>
            </div>
          </div>
        </div>

        <!-- 본문 7:3 레이아웃 -->
        <div class="d-flex gap-2" style="flex:1; min-height:0;">
          <!-- 좌: 지도(7) -->
          <div class="border rounded d-flex flex-column" style="flex: 0 0 70%; min-width:0;">
            <div class="p-2 bg-secondary text-white fw-bold">📍 지도</div>
            <div id="map" style="flex:1; min-height:200px;"></div>
          </div>

          <!-- 우: 그리드(3) + 내보내기/불러오기 -->
          <div class="d-flex flex-column" style="flex: 0 0 30%; min-width:300px; min-height:0;">
            <div class="border rounded mb-2 d-flex flex-column" style="flex:1; min-height:0;">
              <div class="p-2 bg-secondary text-white fw-bold">📋 데이터 그리드</div>
              <div id="grid-view" style="flex:1; min-height:200px;"></div>
            </div>

            <div class="border rounded p-2 bg-light">
              <div class="row g-2">
                <div class="col-12">
                  <button class="btn btn-outline-success btn-sm w-100" @click="downloadViewCSV">CSV 내보내기</button>
                </div>
                <div class="col-12">
                  <button class="btn btn-outline-secondary btn-sm w-100" @click="triggerImport('#viewImport')">외부파일 불러오기</button>
                  <input id="viewImport" type="file" accept=".csv" class="d-none" @change="importCSV($event, 'view')">
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ====== 인자 입력 ====== -->
      <div v-else-if="mode==='param'" class="d-flex flex-column" style="flex:1; min-height:0;">
        <div class="d-flex gap-2 mb-2">
          <button class="btn btn-outline-primary btn-sm" @click="addParamRow">+ 인자 추가</button>
          <button class="btn btn-primary btn-sm" @click="saveParamRows">저장</button>
          <button class="btn btn-outline-danger btn-sm" @click="deleteParamSelected">선택 삭제</button>
          <div class="ms-auto form-text">※ 최대 20개 인자까지 추가 가능</div>
        </div>
        <div class="border rounded d-flex flex-column" style="flex:1; min-height:0;">
          <div class="p-2 bg-secondary text-white fw-bold">🧩 인자 입력</div>
          <div id="grid-param" style="flex:1; min-height:300px;"></div>
        </div>
      </div>

      <!-- ====== 데이터 입력 ====== -->
      <div v-else class="d-flex flex-column" style="flex:1; min-height:0;">
        <!-- 검색영역 -->
        <div class="border rounded p-3 bg-light mb-2">
          <div class="row g-2 align-items-end">
            <div class="col-12 col-md-3">
              <label class="form-label">기간(From)</label>
              <input type="number" class="form-control form-control-sm" v-model.number="dataFromYear" placeholder="예: 2010">
            </div>
            <div class="col-12 col-md-3">
              <label class="form-label">기간(To)</label>
              <input type="number" class="form-control form-control-sm" v-model.number="dataToYear" placeholder="예: 2065">
            </div>
            <div class="col-12 col-md-4">
              <label class="form-label">인자명</label>
              <select class="form-select form-select-sm" v-model="dataParam">
                <option value="">인자명 선택</option>
                <option v-for="(p,i) in paramOptions" :key="i" :value="p.value">{{ p.label }}</option>
              </select>
            </div>
            <div class="col-12 col-md-2 d-grid">
              <button class="btn btn-primary btn-sm" @click="buildYearRows">조회</button>
            </div>
          </div>
          <div class="row g-2 mt-1">
            <div class="col-12 col-md-6">
              <label class="form-label">헤더 접두어(선택)</label>
              <input type="text" class="form-control form-control-sm" v-model="colPrefix" placeholder="예: 공_">
            </div>
            <div class="col-12 col-md-6 d-grid">
              <button class="btn btn-outline-dark btn-sm mt-md-4" @click="openSggModal">+ 시군구(열) 추가</button>
            </div>
          </div>
          <div class="mt-2">
            <span class="badge rounded-pill text-bg-primary me-1" v-for="sgg in selectedSggs" :key="sgg.bjcd">
              {{ (colPrefix || '') + sgg.name }}
              <i class="fa fa-times ms-1" role="button" @click="removeSgg(sgg.bjcd)"></i>
            </span>
          </div>
        </div>

        <!-- 그리드 + 버튼 -->
        <div class="border rounded d-flex flex-column" style="flex:1; min-height:0;">
          <div class="p-2 bg-secondary text-white fw-bold">✍️ 데이터 입력</div>
          <div id="grid-data" style="flex:1; min-height:300px;"></div>
        </div>

        <div class="mt-2">
          <div class="row g-2">
            <div class="col-12 col-md-4">
              <button class="btn btn-success btn-sm w-100" @click="saveDataRows">데이터 저장</button>
            </div>
            <div class="col-12 col-md-4">
              <button class="btn btn-outline-success btn-sm w-100" @click="downloadDataCSV">CSV 내보내기</button>
            </div>
            <div class="col-12 col-md-4">
              <button class="btn btn-outline-secondary btn-sm w-100" @click="triggerImport('#dataImport')">외부파일 불러오기</button>
              <input id="dataImport" type="file" accept=".csv" class="d-none" @change="importCSV($event, 'data')">
            </div>
          </div>
        </div>
      </div>

      <!-- 시군구 선택 모달 -->
      <div class="modal fade" id="sggModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-scrollable modal-lg">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">시군구 선택</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="input-group mb-2">
                <span class="input-group-text">검색</span>
                <input type="text" class="form-control" v-model="sggQuery" placeholder="시군구명 입력">
              </div>
              <div class="table-responsive" style="max-height:50vh;">
                <table class="table table-sm align-middle">
                  <thead>
                    <tr><th style="width:140px;">코드</th><th>이름</th><th style="width:120px;">추가</th></tr>
                  </thead>
                  <tbody>
                    <tr v-for="s in filteredSgg" :key="s.bjcd">
                      <td><code>{{ s.bjcd }}</code></td>
                      <td>{{ s.name }}</td>
                      <td>
                        <button class="btn btn-outline-primary btn-sm"
                                :disabled="selectedSggsMap[s.bjcd]"
                                @click="addSgg(s)">
                          {{ selectedSggsMap[s.bjcd] ? '이미 추가됨' : '추가' }}
                        </button>
                      </td>
                    </tr>
                    <tr v-if="!filteredSgg.length"><td colspan="3" class="text-center text-muted py-4">검색 결과가 없습니다.</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" data-bs-dismiss="modal" @click="applySggColumns">선택 완료</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  data() {
    const now = new Date().getFullYear();
    return {
      // 공통
      mode: 'view',            // 'view' | 'param' | 'data'
      sggOptions: [],          // 시군구 전체 목록 (loadSggOptions 사용)
      paramOptions: [],        // 인자명 옵션(임시 더미; 후속 DB 연동 시 교체)

      // ===== 조회 탭 =====
      viewFromYear: now - 5,
      viewToYear: now,
      viewParam: '',
      viewTable: null,
      map: null,

      // ===== 인자 입력 탭 =====
      paramTable: null,

      // ===== 데이터 입력 탭 =====
      dataFromYear: 2011,
      dataToYear: 2065,
      dataParam: '',
      dataTable: null,
      dataRows: [],            // Tabulator 데이터(유지용)
      colPrefix: '공_',
      selectedSggs: [],        // [{bjcd,name}]
      sggQuery: '',

      // 내부 상태
      _sggModal: null
    };
  },
  computed: {
    titleText() {
      if (this.mode==='view')  return '데이터 조회';
      if (this.mode==='param') return '인자 입력';
      return '데이터 입력';
    },
    filteredSgg() {
      const q = (this.sggQuery || '').trim();
      if (!q) return this.sggOptions;
      const u = q.toUpperCase();
      return this.sggOptions.filter(s => (s.name||'').toUpperCase().includes(u) || (s.bjcd||'').includes(u));
    },
    selectedSggsMap() {
      const m = {};
      for (const s of this.selectedSggs) m[s.bjcd] = true;
      return m;
    }
  },
  mounted() {
    this.setModeFromHash();
    window.addEventListener('hashchange', this.setModeFromHash);

    // 시군구 목록 로드 (공통 유틸 사용) – 로드 후에도 this.region 자동 세팅 방지를 위해 region 필드 자체를 만들지 않았음.
    loadSggOptions().then(list => { this.sggOptions = list || []; });

    // 인자명(더미) – 추후 DB 연동 시 교체
    this.paramOptions = [
      { value:'ARG001', label:'물 사용량' },
      { value:'ARG002', label:'인구밀도' },
      { value:'ARG003', label:'공업용수 비중' }
    ];

    // 모달 준비
    this.$nextTick(() => {
      const m = document.getElementById('sggModal');
      if (m) this._sggModal = new bootstrap.Modal(m);
    });

    // 초기 탭 세팅
    this.initTab();
  },
  beforeUnmount() {
    window.removeEventListener('hashchange', this.setModeFromHash);
    this.destroyTables();
  },
  methods: {
    // ───────── 탭/라우팅 ─────────
    go(hash) {
      if (location.hash !== hash) location.hash = hash;
      this.setModeFromHash();
      this.initTab();
    },
    setModeFromHash() {
      const h = (location.hash || '').replace('#','');
      if (h==='param') this.mode = 'param';
      else if (h==='data') this.mode = 'data';
      else this.mode = 'view';
    },
    btnClass(which) {
      return this.mode===which ? 'btn-primary' : 'btn-outline-primary';
    },

    // 탭별 초기화
    initTab() {
      if (this.mode==='view') {
        this.ensureMap();
        this.initViewTable();
      } else {
        this.destroyMap();
        if (this.mode==='param') this.initParamTable();
        if (this.mode==='data')  this.initDataTable();
      }
    },

    // ───────── 지도(view 전용) ─────────
    ensureMap() {
      if (this.map) return;
      this.$nextTick(() => {
        this.map = new ol.Map({
          target: 'map',
          layers: [ new ol.layer.Tile({ source: new ol.source.OSM() }) ],
          view: new ol.View({
            center: ol.proj.fromLonLat([127.5, 36.5]),
            zoom: 7
          })
        });
      });
    },
    destroyMap() {
      if (this.map) {
        this.map.setTarget(null);
        this.map = null;
      }
    },

    // ───────── 조회 그리드 ─────────
    initViewTable() {
      this.$nextTick(() => {
        if (this.viewTable) return;
        this.viewTable = new Tabulator("#grid-view", {
          layout: "fitColumns",
          height: "100%",
          placeholder: "조회 결과가 여기에 표시됩니다.",
          columns: [
            { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
            { title:"예시_열1", field:"col1", editor:"input" },
            { title:"예시_열2", field:"col2", editor:"input" },
          ],
          data: []
        });
      });
    },
    doViewSearch() {
      // TODO: 실제 DB 조회 연동
      const years = this.makeYearArray(this.viewFromYear, this.viewToYear);
      const rows = years.map(y => ({ Year: y, col1: "", col2: "" }));
      if (!this.viewTable) this.initViewTable();
      this.viewTable.setData(rows);
    },
    downloadViewCSV() {
      if (!this.viewTable) return;
      this.viewTable.download("csv", "view_data.csv");
    },

    // ───────── 인자 입력 그리드 ─────────
    initParamTable() {
      this.$nextTick(() => {
        // 초기 5행 정도의 기본 줄 + 최대 20까지 추가 가능
        const seed = [];
        for (let i=1; i<=5; i++) seed.push({ no:i, arg_cd:`ARG${String(i).padStart(3,'0')}`, arg_nm:"", unit:"", desc:"", use_yn:true });

        if (this.paramTable) { this.paramTable.setData(seed); return; }

        this.paramTable = new Tabulator("#grid-param", {
          layout: "fitColumns",
          height: "100%",
          selectable: true,
          columns: [
            { title:"#", field:"no", width:60, hozAlign:"center", headerHozAlign:"center" },
            { title:"코드", field:"arg_cd", width:120, editor:"input" },
            { title:"인자명", field:"arg_nm", editor:"input" },
            { title:"단위", field:"unit", width:120, editor:"input" },
            { title:"설명", field:"desc", editor:"input" },
            { title:"사용", field:"use_yn", width:80, hozAlign:"center", formatter:"tickCross", editor:true }
          ],
          data: seed,
          placeholder: "인자 정보를 입력하세요."
        });
      });
    },
    addParamRow() {
      if (!this.paramTable) return;
      const data = this.paramTable.getData();
      if (data.length >= 20) { alert("인자는 최대 20개까지 추가할 수 있습니다."); return; }
      const no = data.length ? (Math.max(...data.map(r=>r.no||0))+1) : 1;
      this.paramTable.addRow({ no, arg_cd:"", arg_nm:"", unit:"", desc:"", use_yn:true });
    },
    deleteParamSelected() {
      if (!this.paramTable) return;
      const rows = this.paramTable.getSelectedRows();
      if (!rows.length) return;
      rows.forEach(r => r.delete());
    },
    saveParamRows() {
      if (!this.paramTable) return;
      const rows = this.paramTable.getData();
      // TODO: 실제 저장 로직(DB 또는 파일) 연동
      console.log("인자 저장:", rows);
      alert("인자 저장(데모): 콘솔 로그를 확인하세요.");
    },

    // ───────── 데이터 입력 그리드 ─────────
    initDataTable() {
      this.$nextTick(() => {
        if (this.dataTable) return;
        this.dataTable = new Tabulator("#grid-data", {
          layout: "fitDataStretch",
          height: "100%",
          columns: [
            { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
          ],
          data: [],
          placeholder: "기간을 선택하고, 시군구 열을 추가한 뒤 값을 입력하세요."
        });
      });
    },
    buildYearRows() {
      if (!this.dataTable) this.initDataTable();
      const years = this.makeYearArray(this.dataFromYear, this.dataToYear);
      if (!years.length) { alert("기간을 확인하세요."); return; }

      // 기존 데이터 유지(Year 키 기준 병합)
      const old = this.dataRows || [];
      const byYear = Object.fromEntries(old.map(r => [String(r.Year), {...r}]));
      const next = years.map(y => byYear[String(y)] || { Year: y });

      this.dataRows = next;
      this.dataTable.setData(next);
      // Year 컬럼은 이미 존재
    },

    openSggModal() {
      if (!this._sggModal) return;
      this.sggQuery = "";
      this._sggModal.show();
    },
    addSgg(s) {
      if (!this.selectedSggsMap[s.bjcd]) this.selectedSggs.push({ bjcd: s.bjcd, name: s.name });
    },
    removeSgg(bjcd) {
      this.selectedSggs = this.selectedSggs.filter(s => s.bjcd !== bjcd);
      this.applySggColumns();
    },
    applySggColumns() {
      // 컬럼 재구성: Year + (prefix+이름)들
      if (!this.dataTable) this.initDataTable();

      const cols = [
        { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
        ...this.selectedSggs.map(s => {
          // field는 고유(코드 기반), title은 접두어+표시명
          const field = `SGG_${s.bjcd}`;
          const title = (this.colPrefix || "") + s.name;
          return { title, field, editor:"input", headerHozAlign:"center" };
        })
      ];

      // 현재 데이터 유지
      const current = this.dataTable.getData();
      this.dataTable.setColumns(cols);
      this.dataTable.setData(current);
    },

    saveDataRows() {
      if (!this.dataTable) return;
      const rows = this.dataTable.getData();
      // TODO: 실제 저장(DB/파일) 연동
      console.log("데이터 저장:", rows);
      alert("데이터 저장(데모): 콘솔 로그를 확인하세요.");
    },
    downloadDataCSV() {
      if (!this.dataTable) return;
      this.dataTable.download("csv", "input_data.csv");
    },

    // ───────── 공통: CSV 불러오기 ─────────
    triggerImport(sel) {
      const el = document.querySelector(sel);
      if (el) el.value = "", el.click();
    },
    importCSV(evt, where) {
      const file = evt?.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const rows = this.parseCSV(text);
        if (!rows.length) return;

        if (where === 'view') {
          if (!this.viewTable) this.initViewTable();
          this.viewTable.setData(rows);
        } else {
          if (!this.dataTable) this.initDataTable();
          this.dataRows = rows;
          this.dataTable.setData(rows);

          // 헤더 기반으로 열도 재구성(Year + 나머지)
          const fields = Object.keys(rows[0] || {});
          const cols = [];
          if (fields.includes("Year")) {
            cols.push({ title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true });
          }
          for (const f of fields) {
            if (f === "Year") continue;
            cols.push({ title:f, field:f, editor:"input", headerHozAlign:"center" });
          }
          this.dataTable.setColumns(cols);
        }
      };
      reader.readAsText(file, 'utf-8');
    },
    parseCSV(text) {
      // 아주 단순한 CSV 파서(쉼표, 줄바꿈 기준) — 큰따옴표/이스케이프 등 복잡 케이스는 생략
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (!lines.length) return [];
      const headers = lines[0].split(",").map(h => h.trim());
      const out = [];
      for (let i=1; i<lines.length; i++) {
        const cols = lines[i].split(",");
        const row = {};
        headers.forEach((h, idx) => row[h] = cols[idx] != null ? cols[idx] : "");
        out.push(row);
      }
      // Year 숫자화
      out.forEach(r => { if (r.Year != null && r.Year !== "") r.Year = Number(r.Year); });
      return out;
    },

    // ───────── 유틸 ─────────
    makeYearArray(from, to) {
      const a = Number(from), b = Number(to);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return [];
      const start = Math.min(a,b), end = Math.max(a,b);
      const arr = [];
      for (let y=start; y<=end; y++) arr.push(y);
      return arr;
    },
    destroyTables() {
      try { this.viewTable?.destroy(); } catch {}
      try { this.paramTable?.destroy(); } catch {}
      try { this.dataTable?.destroy(); } catch {}
      this.viewTable = this.paramTable = this.dataTable = null;
    }
  }
};
