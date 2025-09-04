// /static/js/pages/data/data_input.js
// 데이터 입력 탭: 기간 → Year 행 생성, 시군구 모달에서 열 동적 추가
// - 인자 목록: DB에서 로드
// - 저장(analysis_value)은 다음 단계에서 배치 IPC로 붙일 TODO
function supCdFromPrefix(prefix) {
  const p = String(prefix || '').trim();
  if (/^생_?/.test(p)) return 'SUP001';
  if (/^공_?/.test(p)) return 'SUP002';
  if (/^농_?/.test(p)) return 'SUP003';
  return null;
};

window.DataInputComp = {
  name: 'DataInputComp',
  template: `
    <div class="d-flex flex-column" style="flex:1; min-height:0;">
      <!-- 검색영역 -->
      <div class="border rounded p-3 bg-light mb-2">
        <div class="row g-2 align-items-end">
          <div class="col-12 col-md-3">
            <label class="form-label">기간(From)</label>
            <input type="number" class="form-control form-control-sm" v-model.number="fromYear" placeholder="예: 2011">
          </div>
          <div class="col-12 col-md-3">
            <label class="form-label">기간(To)</label>
            <input type="number" class="form-control form-control-sm" v-model.number="toYear" placeholder="예: 2065">
          </div>
          <div class="col-12 col-md-4">
            <label class="form-label">인자명</label>
            <select class="form-select form-select-sm" v-model="paramId">
              <option value="">인자명 선택</option>
              <option v-for="p in paramOptions" :key="p.arg_id" :value="p.arg_id">{{ p.arg_nm }}</option>
            </select>
          </div>
          <div class="col-12 col-md-2 d-grid">
            <button class="btn btn-primary btn-sm" @click="buildYearRows">추가</button>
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

      <!-- 그리드 -->
      <div class="border rounded d-flex flex-column" style="flex:1; min-height:0;">
        <div class="p-2 bg-secondary text-white fw-bold">✍️ 데이터 입력</div>
        <div id="grid-input-tab" style="flex:1; min-height:300px;"></div>
      </div>

      <div class="mt-2">
        <div class="row g-2">
          <div class="col-12 col-md-4">
            <button class="btn btn-success btn-sm w-100" @click="saveRows">데이터 저장</button>
          </div>
          <div class="col-12 col-md-4">
            <button class="btn btn-outline-success btn-sm w-100" @click="downloadCSV">CSV 내보내기</button>
          </div>
          <div class="col-12 col-md-4">
            <button class="btn btn-outline-secondary btn-sm w-100" @click="triggerImport">외부파일 불러오기</button>
            <input ref="import" type="file" accept=".csv" class="d-none" @change="importCSV">
          </div>
        </div>
      </div>

      <!-- 시군구 선택 모달 -->
      <div class="modal fade" id="sggModalInput" tabindex="-1" aria-hidden="true">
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
    return {
      fromYear: 2011,
      toYear: 2065,
      paramId: '',
      paramOptions: [],

      table: null,
      rows: [],

      colPrefix: '공_',
      selectedSggs: [],   // [{bjcd,name}]
      sggOptions: [],     // 전체 시군구
      sggQuery: '',
      _modal: null,
    };
  },
  computed: {
    filteredSgg() {
      const q=(this.sggQuery||'').trim().toUpperCase();
      if(!q) return this.sggOptions;
      return this.sggOptions.filter(s => (s.name||'').toUpperCase().includes(q) || (s.bjcd||'').includes(q));
    },
    selectedSggsMap() {
      const m={}; this.selectedSggs.forEach(s=>m[s.bjcd]=true); return m;
    },
  },
  async mounted() {
    // 인자/시군구 로드
    try {
      this.paramOptions = await (window.DB?.getArgs({ limit: 999 }) || []);
    } catch(e) { console.warn(e); }
    try {
      // 프로젝트 공통 유틸: loadSggOptions() 사용(기존과 동일)
      if (typeof loadSggOptions === 'function') {
        this.sggOptions = await loadSggOptions();
      }
    } catch(e) { console.warn(e); }

    // 모달
    this.$nextTick(()=>{
      const el = document.getElementById('sggModalInput');
      if (el) this._modal = new bootstrap.Modal(el);
    });

    this.initTable();
  },
  beforeUnmount() {
    try { this.table?.destroy(); } catch {}
    this.table = null;
  },
  methods: {
    initTable() {
      this.$nextTick(() => {
        if (this.table) return;
        this.table = new Tabulator("#grid-input-tab", {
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
    makeYears(a, b) {
      const s = Math.min(+a, +b), e = Math.max(+a, +b);
      if (!Number.isFinite(s) || !Number.isFinite(e)) return [];
      const out=[]; for(let y=s;y<=e;y++) out.push(y); return out;
    },
    buildYearRows() {
      const years = this.makeYears(this.fromYear, this.toYear);
      if (!years.length) { alert('기간을 확인하세요.'); return; }

      const old = this.rows || [];
      const byY = Object.fromEntries(old.map(r => [String(r.Year), {...r}]));
      const next = years.map(y => byY[String(y)] || { Year: y });

      this.rows = next;
      this.table?.setData(next);
    },
    openSggModal() {
      this.sggQuery = "";
      this._modal?.show?.();
    },
    addSgg(s) {
      if (!this.selectedSggsMap[s.bjcd]) this.selectedSggs.push({ bjcd: s.bjcd, name: s.name });
    },
    removeSgg(bjcd) {
      this.selectedSggs = this.selectedSggs.filter(s=>s.bjcd!==bjcd);
      this.applySggColumns();
    },
    applySggColumns() {
      const cols = [
        { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
        ...this.selectedSggs.map(s => ({
          title: (this.colPrefix||"") + s.name,
          field: `SGG_${s.bjcd}`,
          editor: "input",
          headerHozAlign: "center"
        }))
      ];
      const current = this.table?.getData() || [];
      this.table?.setColumns(cols);
      this.table?.setData(current);
    },

    async saveRows() {
        // 1) 필수값 확인
        if (!this.paramId) {
            ModalManager.alertModal.show("필수 값", "인자명을 먼저 선택하세요.");
            return;
        }
        const sup_cd = supCdFromPrefix(this.colPrefix);
        if (!sup_cd) {
            ModalManager.alertModal.show("필수 값", "헤더 접두어는 '생_' / '공_' / '농_' 중 하나여야 합니다.");
            return;
        }
        if (!this.selectedSggs.length) {
            ModalManager.alertModal.show("필수 값", "시군구 열을 먼저 추가하세요.");
            return;
        }
        const tableRows = this.table?.getData() || [];
        if (!tableRows.length) {
            ModalManager.alertModal.show("필수 값", "기간(연도) 행을 먼저 구성하세요.");
            return;
        }

        // 2) 업서트 payload 만들기
        const items = [];
        for (const r of tableRows) {
            const period = String(r.Year || '');
            if (!/^\d{4}$/.test(period)) continue;

            for (const s of this.selectedSggs) {
            const field = `SGG_${s.bjcd}`;
            const raw = r[field];
            const val = Number(raw);
            if (!Number.isFinite(val)) continue; // 숫자만 저장
            items.push({
                period,           // 4자리 연도 문자열
                sgg_cd: s.bjcd,   // 10자리 법정동코드
                val               // 실수값
            });
            }
        }

        if (!items.length) {
            ModalManager.alertModal.show("안내", "저장할 숫자 값이 없습니다. 그리드에 값을 입력해 주세요.");
            return;
        }

        // 3) 확인 모달
        const yrs = tableRows.map(r => r.Year).filter(v => Number.isFinite(v)).length;
        const sggs = this.selectedSggs.length;
        const approx = yrs * sggs;  // 이론상 최대 건수(빈칸 제외)
        ModalManager.confirmModal.show(
            "데이터 저장",
            `연도 ${yrs}개 × 시군구 ${sggs}개 ≈ 최대 ${approx}건 중\n` +
            `실제 저장 대상 ${items.length}건을 저장/수정합니다.\n\n계속하시겠습니까?`,
            async () => {
            // onConfirm
            if (!window.DB?.saveValuesBulk) {
                ModalManager.dangerModal.show("연결 오류", "window.DB.saveValuesBulk가 없습니다. preload/main 설정을 확인하세요.");
                return;
            }
            try {
                const res = await window.DB.saveValuesBulk({
                arg_id: Number(this.paramId),
                sup_cd,
                items
                });
                ModalManager.alertModal.show(
                "완료",
                `총 ${res.total}건 처리 (신규 ${res.inserted} / 수정 ${res.updated})`
                );
            } catch (e) {
                ModalManager.dangerModal.show("저장 실패", e?.message || "저장 중 오류가 발생했습니다.");
            }
            },
            () => { console.log("데이터 저장 취소"); }
        );
    },

    downloadCSV() {
      this.table?.download("csv", "input_data.csv");
    },
    triggerImport() { this.$refs.import?.click?.(); },
    
    importCSV(evt) {
      const file = evt?.target?.files?.[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        const text = String(r.result || "");
        const rows = this.parseCSV(text);
        this.rows = rows;
        this.table?.setData(rows);

        // 헤더에 맞춰 컬럼도 재구성
        const fields = Object.keys(rows[0]||{});
        const cols=[];
        if (fields.includes('Year')) {
          cols.push({ title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true });
        }
        for (const f of fields) {
          if (f==='Year') continue;
          cols.push({ title:f, field:f, editor:"input", headerHozAlign:"center" });
        }
        this.table?.setColumns(cols);
      };
      r.readAsText(file, 'utf-8');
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
