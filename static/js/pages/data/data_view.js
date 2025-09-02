// /static/js/pages/data/data_view.js
// 조회 탭: 지도 7 / 그리드 3
// - 인자목록은 DB에서 로드(DB.getArgs)
// - 실제 조회(analysis_value)는 TODO 포인트로 남겨둠

window.DataViewComp = {
  name: 'DataViewComp',
  template: `
    <div class="d-flex flex-column" style="flex:1; min-height:0;">
      <!-- 검색영역 -->
      <div class="border rounded p-3 bg-light mb-2">
        <div class="row g-2 align-items-end">
          <div class="col-12 col-md-3">
            <label class="form-label">기간(From)</label>
            <input type="number" class="form-control form-control-sm" v-model.number="fromYear" placeholder="예: 2010">
          </div>
          <div class="col-12 col-md-3">
            <label class="form-label">기간(To)</label>
            <input type="number" class="form-control form-control-sm" v-model.number="toYear" placeholder="예: 2025">
          </div>
          <div class="col-12 col-md-4">
            <label class="form-label">인자명</label>
            <select class="form-select form-select-sm" v-model="paramId">
              <option value="">인자명 선택</option>
              <option v-for="p in paramOptions" :key="p.arg_id" :value="p.arg_id">{{ p.arg_nm }}</option>
            </select>
          </div>
          <div class="col-12 col-md-2 d-grid">
            <button class="btn btn-primary btn-sm" @click="doSearch">조회</button>
          </div>
        </div>
      </div>

      <!-- 7:3 레이아웃 -->
      <div class="d-flex gap-2" style="flex:1; min-height:0;">
        <!-- 지도 (7) -->
        <div class="border rounded d-flex flex-column" style="flex: 0 0 70%; min-width:0;">
          <div class="p-2 bg-secondary text-white fw-bold">📍 지도</div>
          <div id="map-view-tab" style="flex:1; min-height:200px;"></div>
        </div>

        <!-- 그리드 (3) -->
        <div class="d-flex flex-column" style="flex: 0 0 30%; min-width:300px; min-height:0;">
          <div class="border rounded mb-2 d-flex flex-column" style="flex:1; min-height:0;">
            <div class="p-2 bg-secondary text-white fw-bold">📋 데이터 그리드</div>
            <div id="grid-view-tab" style="flex:1; min-height:200px;"></div>
          </div>

          <div class="border rounded p-2 bg-light">
            <div class="row g-2">
              <div class="col-12">
                <button class="btn btn-outline-success btn-sm w-100" @click="downloadCSV">CSV 내보내기</button>
              </div>
              <div class="col-12">
                <button class="btn btn-outline-secondary btn-sm w-100" @click="triggerImport">외부파일 불러오기</button>
                <input ref="import" type="file" accept=".csv" class="d-none" @change="importCSV">
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  data() {
    const y = new Date().getFullYear();
    return {
      fromYear: y - 5,
      toYear: y,
      paramId: '',
      paramOptions: [],

      map: null,
      table: null,
    };
  },
  async mounted() {
    // 인자 목록 로드
    try {
      this.paramOptions = await (window.DB?.getArgs({ limit: 999 }) || []);
    } catch(e) {
      console.warn('getArgs failed', e);
    }
    this.ensureMap();
    this.initTable();
  },
  beforeUnmount() {
    try { this.map?.setTarget(null); } catch {}
    try { this.table?.destroy(); } catch {}
    this.map = this.table = null;
  },
  methods: {
    ensureMap() {
      if (this.map) return;
      this.$nextTick(() => {
        this.map = new ol.Map({
          target: 'map-view-tab',
          layers: [ new ol.layer.Tile({ source: new ol.source.OSM() }) ],
          view: new ol.View({ center: ol.proj.fromLonLat([127.5, 36.5]), zoom: 7 })
        });
      });
    },
    initTable() {
      this.$nextTick(() => {
        if (this.table) return;
        this.table = new Tabulator("#grid-view-tab", {
          layout: "fitColumns",
          height: "100%",
          placeholder: "조회 결과가 여기에 표시됩니다.",
          columns: [
            { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
            { title:"값", field:"val", editor:false },
          ],
          data: []
        });
      });
    },
    makeYears(a, b) {
      const s = Math.min(+a, +b), e = Math.max(+a, +b);
      if (!Number.isFinite(s) || !Number.isFinite(e)) return [];
      const out=[]; for(let y=s;y<=e;y++) out.push(y); return out;
    },
    async doSearch() {
      // TODO: analysis_value에서 (period, arg_id) 범위 조회 후 setData
      const yrs = this.makeYears(this.fromYear, this.toYear);
      const rows = yrs.map(y => ({ Year: y, val: "" }));
      if (!this.table) this.initTable();
      this.table.setData(rows);
    },
    downloadCSV() {
      if (!this.table) return;
      this.table.download("csv", "view_data.csv");
    },
    triggerImport() {
      this.$refs.import?.click?.();
    },
    async importCSV(evt) {
        const file = evt?.target?.files?.[0];
        if (!file) return;

        ModalManager.confirmModal.show(
            "가져오기 확인",
            "현재 조회 데이터를 CSV 파일 내용으로 교체하시겠습니까?",
            () => {
            const r = new FileReader();
            r.onload = () => {
                const text = String(r.result || "");
                const rows = this.parseCSV(text);
                if (!this.table) this.initTable();
                this.table.setData(rows);
            };
            r.readAsText(file, 'utf-8');
            },
            () => { console.log("CSV 가져오기 취소"); }
        );
    },
    parseCSV(text) {
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (!lines.length) return [];
      const heads = lines[0].split(",").map(s=>s.trim());
      const out=[];
      for (let i=1;i<lines.length;i++){
        const cols = lines[i].split(",");
        const row={}; heads.forEach((h,idx)=>row[h]=cols[idx]??"");
        if (row.Year!=null && row.Year!=="") row.Year=Number(row.Year);
        out.push(row);
      }
      return out;
    }
  }
};
