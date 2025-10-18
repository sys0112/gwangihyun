window.AnalysisPage = {
  template: `
    <div class="d-flex" style="min-height: 600px;">

      <!-- ✅ 좌측: 분석 조건/그리드 -->
      <div class="flex-grow-1 pe-3 main-pane">
        <div class="border p-3 bg-light rounded mb-3">

          <!-- 조건 입력: 3-3-3-3 -->
          <div class="row align-items-start g-2 mb-2">
            <!-- 1) 대안(이름만; 끝 숫자를 idx로 사용) -->
            <div class="col-md-3">
              <label class="form-label">대안</label>
              <div class="input-group input-group-sm mb-1">
                <span class="input-group-text">이름</span>
                <input type="text" class="form-control" v-model="altLabel" placeholder="예: 대안 3">
              </div>
            </div>

            <!-- 2) 분석기간 -->
            <div class="col-md-3">
              <label class="form-label">분석기간</label>
              <div class="d-flex align-items-center">
                <input type="number" class="form-control form-control-sm text-center me-1" id="startYear" name="startYear" v-model.number="startYear" placeholder="시작년도" min="2000" max="2100" @change="onConditionChange" />
                <span class="mx-1">~</span>
                <input type="number" class="form-control form-control-sm text-center ms-1" id="endYear" name="endYear"v-model.number="endYear" placeholder="종료년도" min="2000" max="2100" @change="onConditionChange"/>
              </div>
            </div>

            <!-- 3) 시군구(열) 추가 버튼 -->
            <div class="col-md-3 d-grid">
              <label class="form-label invisible">시군구(열) 추가</label>
              <button class="btn btn-outline-dark btn-sm" @click="openSggModal">+ 시군구(열) 추가</button>
            </div>

            <!-- 4) 사용자정의(가중치) -->
            <div class="col-md-3">
              <label class="form-label">사용자정의</label>
              <div class="d-flex flex-wrap gap-2" id="argContainer"><!-- JS 동적 삽입 --></div>
            </div>
          </div>

          <!-- 표준화 + 가중치 방식 -->
          <div class="row mb-2">
            <div class="col-md-3">
              <label class="form-label">표준화 방법</label>
              <div class="form-check">
                <label><input type="radio" name="stdMethod" value="Z-score" v-model="stdMethod"> Z-score</label>
              </div>
              <div class="form-check">
                <label><input type="radio" name="stdMethod" value="Rescaling" v-model="stdMethod"> Rescaling</label>
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">가중치 방식</label>
              <div class="form-check">
                <label><input type="radio" name="weightMode" value="equal"  v-model="weightMode"> 동일가중치</label>
              </div>
              <div class="form-check">
                <label><input type="radio" name="weightMode" value="custom" v-model="weightMode"> 사용자정의</label>
              </div>
            </div>
            <div class="col-md-6 d-grid">
              <label class="form-label invisible">분석 실행</label>
              <div class="d-flex gap-2">
                <button class="btn btn-primary btn-sm flex-fill" @click="runResult">분석 실행</button>
                <button class="btn btn-secondary btn-sm flex-fill" @click="confirmReset">설정 초기화</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 🔻 인자 목록 -->
        <div class="border rounded">
          <div class="p-1 bg-light border-bottom d-flex justify-content-between align-items-center">
            <div class="fw-bold">인자 목록</div>
            <div class="d-flex flex-wrap gap-2 align-items-center" id="argFilterBar">
              <!-- 여기에 인자 필터 버튼 동적 생성 -->
            </div>
          </div>
             <div class="tab-wrap-x">
                <div id="grid-rawdata" style="height: 250px;"></div>
              </div>
        </div>

        <!-- 🔻 결과(헤더 오른쪽에 로그 요약) -->
        <div class="border rounded mt-2">
          <div class="p-1 bg-light border-bottom d-flex justify-content-between align-items-center">
            <div class="fw-bold">로그</div>
            <div class="small text-muted text-end" v-html="resultHeaderHtml"></div>
          </div>
          <div id="grid-category" style="height: 250px;"></div>
        </div>
      </div>

      <!-- ✅ 우측: (빈) -->
      <div style="width: 260px;">
        <!-- 우측은 비워두거나, 필요 UI 추가 -->
        <div class="small text-muted"> </div>
      </div>

      <!-- 시군구 선택 모달 -->
      <sgg-picker-modal ref="sggPicker" @apply="onSggApply"></sgg-picker-modal>
    </div>
  `,

  components: { 'sgg-picker-modal': window.CommonComponents.SggPickerModal },

  data() {
    return {
      // 대안
      altLabel: '',
      altIdx: null,

      // 조건/상태
      startYear: null,
      endYear: null,
      region: '',
      stdMethod: 'Z-score',
      weightMode: 'equal',

      // UI/데이터
      sggOptions: [],
      selectedCombos: [],
      activeCombos: [],
      factors: [],
      activeArgFilterId: null, // ✅ 인자 필터 버튼 클릭 시 사용

      // 결과 헤더 로그
      resultHeaderHtml: '',

      // 그리드 인스턴스
      table: null,
      resultTable: null,
      selectedSuppliers: [], // 선택된 SUP 목록(보조)
      selectedSgg: [],       // 선택된 시군구 코드 목록(보조)
    };
  },

  async mounted() {
    // 대안 번호 기본값(= result_alt의 MAX(alt_idx)+1)
    // ⬇️ 가로 스크롤/크기 고정용 전역 스타일 1회 주입
   if (!document.getElementById('grid-scroll-style')) {
     const st = document.createElement('style');
     st.id = 'grid-scroll-style';
     st.textContent = `
       /* flex 항목이 내부 콘텐츠 폭 때문에 가로로 늘어나지 않도록 */
       .main-pane{ min-width:0; }
       /* Tabulator 바깥 래퍼에서 가로 스크롤 담당 */
       .tab-wrap-x{ overflow-x:auto; width:100%; }
       /* 내부 테이블은 내용만큼만 가로 확장 → 바깥 래퍼에서 스크롤 */
       .tab-wrap-x .tabulator-table{ width:max-content; }
       /* 혹시 테이블홀더 쪽에서 덮어쓰는 경우 대비 */
       #grid-rawdata .tabulator-tableholder{ overflow-x:auto !important; }
     `;
     document.head.appendChild(st);
   }
    try {
      const nextIdx = await window.DB.getNextAltIndex();
      const n = Number(nextIdx?.next_idx ?? 1);
     if (!this.altLabel) this.altLabel = `대안 ${n}`;
    } catch {}

    setTimeout(() => {
      this.updateLogDisplay();  // (우측 로그 제거했지만 함수는 유지)
      this.ensureYearInputs();
      this.initRawDataGrid();
      this.initResultGrid();
      this.initWeightGrid();
      this.loadArgsAndRender();
      loadSggOptions?.();
    }, 300);
  },

  watch: {
    weightMode() { this.toggleCustomInputs(); }
  },

  methods: {
    parseAltIdxFromLabel(lbl) {
      const m = String(lbl || '').match(/(\d+)\s*$/);
      return m ? Number(m[1]) : NaN;
    },
    /* ---------- 유틸 ---------- */
    prefixForSup(sup) {
      return sup==='SUP001' ? '생_' : sup==='SUP002' ? '공_' : sup==='SUP003' ? '농_' : '';
    },
    sggName(bjcd) {
      const f = (this.sggOptions || []).find(s => String(s.bjcd) === String(bjcd));
      return f ? f.name : String(bjcd);
    },
    deriveCombosFromData(rows, limit = 9999) {
      const out = [], seen = new Set();
      for (const r of rows || []) {
        const key = `${r.sup_cd}_${r.sgg_cd}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ sup_cd: r.sup_cd, bjcd: r.sgg_cd, name: this.sggName(r.sgg_cd) });
        if (out.length >= limit) break;
      }
      return out;
    },
    getActiveCombos() {
      return (this.selectedCombos && this.selectedCombos.length) ? this.selectedCombos : (this.activeCombos || []);
    },
    getSelectedArgs() {
      return Array.from(document.querySelectorAll('#argContainer input[type=checkbox][name=paramMethod]:checked'))
        .map(el => Number(el.value)).filter(v => !Number.isNaN(v));
    },
    onConditionChange() { this.initRawDataGrid(); },

    buildRawFilter() {
      return {
        startYear: Number(this.startYear) || null,
        endYear: Number(this.endYear) || null,
        region: this.region || '',
        stdMethod: this.stdMethod || '',
        selectedArgs: this.getSelectedArgs(),
        activeArgId: this.activeArgFilterId
      };
    },

    /* ---------- 시군구(열) ---------- */
    openSggModal() {
      this.$refs.sggPicker.open({ preselected: this.selectedCombos, defaultSups: ['SUP002'] });
    },
    onSggApply(combos) {
      this.selectedCombos = combos || [];
      this.activeCombos = this.selectedCombos;

        // ⬇️ 계산용 보조 상태도 함께 업데이트
      this.selectedSuppliers = (combos || []).map(c => String(c.sup_cd));
      this.selectedSgg       = (combos || []).map(c => String(c.bjcd));

      this.applySggColumns();     // 두 그리드 컬럼 동기화
      this.initRawDataGrid();     // 인자 목록 데이터 재세팅
      this.initResultGrid();      // 결과도 같은 열 기준으로
    },
    applySggColumns() {
      const combos = this.getActiveCombos();
      const cols = [
        { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
        { title:"Arg",  field:"Arg",  visible:false },
        ...combos.map(c => ({
          title: this.prefixForSup(c.sup_cd) + c.name,
          field: `${c.sup_cd}_${c.bjcd}`,
          editor: "input",
          headerHozAlign: "center",
          hozAlign: "right"
        }))
      ];
      const current = this.table?.getData() || [];
      this.table?.setColumns(cols);
      this.table?.setData(current);
      const rCurrent = this.resultTable?.getData() || [];
      this.resultTable?.setColumns(cols);
      this.resultTable?.setData(rCurrent);
    },

    /* ---------- 인자 목록 그리드 ---------- */
    async initRawDataGrid(opts = {}) {
    const { dedupeByYear = false } = opts;
      const filters = this.buildRawFilter();
      
    const nothingSelected = (!filters.selectedArgs || filters.selectedArgs.length === 0) && !filters.activeArgId;
   if (nothingSelected) {
     const columns = [
       { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
       { title:"Arg",  field:"Arg",  visible:false },
     ];
     if (!this.table) {
       this.table = new Tabulator("#grid-rawdata", {
       data: [],
       layout: "fitData",             // ← 가로 스크롤 허용
       columnDefaults: { minWidth: 140 },
       columns
     });
     } else {
       this.table.setColumns(columns);
       this.table.setData([]);
       this.table.redraw(true);
     }
     return;
   }

   const all = await window.DB.getRawData();
      // 1) 필터
      const filtered = (all || []).filter(row => {
        const y = parseInt(row.period, 10);
        if (filters.startYear && !Number.isNaN(y) && y < filters.startYear) return false;
        if (filters.endYear   && !Number.isNaN(y) && y > filters.endYear)   return false;
        if (filters.region && row.sgg_cd !== filters.region) return false;
        if (filters.selectedArgs?.length && !filters.selectedArgs.includes(Number(row.arg_id))) return false;
        return true;
      });

      // 2) 콤보(선택 없으면 자동 파생)
      const autoCombos = (!this.selectedCombos || this.selectedCombos.length === 0)
        ? this.deriveCombosFromData(filtered, 9999) : [];
      const combos = (this.selectedCombos && this.selectedCombos.length) ? this.selectedCombos : autoCombos;
      this.activeCombos = combos;
      const allowSet = new Set((combos || []).map(c => `${c.sup_cd}_${c.bjcd}`));

      // 3) 그리드 데이터 구성
      const tableRows = [];
      const byYear = new Map();     // ✅ 년도별 한 행으로 합치기(버튼으로 인자 필터 켤 때)
      const useYearRow = !!filters.activeArgId; // 인자 필터가 있을 때만 '년도=1행'

      if (useYearRow) {
        // (A) 선택된 인자만 년도=1행으로 피벗
        const targetArg = Number(filters.activeArgId);
        for (const r of filtered) {
          if (Number(r.arg_id) !== targetArg) continue;
          const colKey = `${r.sup_cd}_${r.sgg_cd}`;
          if (!allowSet.has(colKey)) continue;
          const y = String(r.period);
          const v = Number(r.val);
          if (!byYear.has(y)) byYear.set(y, { Year: Number(y) || y, Arg: targetArg });
          if (Number.isFinite(v)) byYear.get(y)[colKey] = v;
        }
        for (const y of Array.from(byYear.keys()).sort()) tableRows.push(byYear.get(y));
        } else {
        if (dedupeByYear) {
          // (B-1) 년도 기준으로 1행만 남기기 (같은 칸은 최초 값만 채움)
          const yearMap = new Map(); // year -> row
          for (const r of filtered) {
            const y = Number(r.period) || String(r.period);
            const colKey = `${r.sup_cd}_${r.sgg_cd}`;
            if (!allowSet.has(colKey)) continue;
            if (!yearMap.has(y)) yearMap.set(y, { Year: y, Arg: Number(r.arg_id) });
            const row = yearMap.get(y);
            // 이미 값이 있으면 덮어쓰지 않음(최초 값 유지)
            if (row[colKey] === undefined && Number.isFinite(Number(r.val))) {
              row[colKey] = Number(r.val);
            }
          }
          for (const y of Array.from(yearMap.keys()).sort()) {
            tableRows.push(yearMap.get(y));
          }
        } else {
          // (B-2) 기존: 레코드 1개=1행
          for (const r of filtered) {
            const colKey = `${r.sup_cd}_${r.sgg_cd}`;
            if (!allowSet.has(colKey)) continue;
            const rec = { Year: Number(r.period) || String(r.period), Arg: Number(r.arg_id) };
            rec[colKey] = Number(r.val);
            tableRows.push(rec);
          }
        }
      }

      // 4) 컬럼
      const columns = [
        { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
        { title:"Arg",  field:"Arg",  visible:false },
        ...(combos || []).map(c => ({
          title: this.prefixForSup(c.sup_cd) + c.name,
          field: `${c.sup_cd}_${c.bjcd}`,
          editor: "input",
          headerHozAlign: "center",
          hozAlign: "right"
        }))
      ];

      // 5) Tabulator
      const gridOpts = {
        data: tableRows,
        columns,
        layout: "fitData",                // ← 스크롤 확실히
        height: 250,
        columnDefaults: { minWidth: 140 },
        movableColumns: true
      };
        if (!this.table) {
          this.table = new Tabulator("#grid-rawdata", gridOpts);
        } else {
          this.table.setColumns(columns);
          await this.table.setData(tableRows);
          this.table.redraw(true);
        }
    },

    _getGridActiveRows() {
      if (!this.table) return [];
      try {
        const rows = this.table.getRows ? this.table.getRows("active").map(r => r.getData())
                                        : (this.table.getData ? this.table.getData() : []);
        return rows;
      } catch { return []; }
    },

    /* ---------- 로그 그리드 ---------- */
  //  async initResultGrid() {
  //     const rows = await window.DB.getLog();  // ✅ DB에서 읽기
  //     const columns = [
  //       { title: "시각",     field: "ts",      width: 160, headerHozAlign: "center" },
  //       { title: "대안",     field: "alt",     width: 140 },
  //       { title: "기간",     field: "period",  width: 120, hozAlign: "center" },
  //       { title: "사용 인자", field: "args" },
  //       { title: "표준화",   field: "std",     width: 100, hozAlign: "center" },
  //       { title: "가중치",   field: "weight",  width: 110, hozAlign: "center" },
  //     ];
  //     const opts = { data: rows, columns, layout: "fitDataFill", height: 250 };
  //     if (!this.resultTable) this.resultTable = new Tabulator("#grid-category", opts);
  //     else {
  //       this.resultTable.setColumns(columns);
  //       this.resultTable.setData(rows);
  //       this.resultTable.redraw(true);
  //     }
  //  },
    /* ---------- 로그 그리드 ---------- */
    async initResultGrid() {
      const rows = await window.DB.getLog();  // ✅ DB에서 읽기

      const columns = [
        { title: "시각",     field: "ts",      width: 160, headerHozAlign: "center", widthGrow: 0 },
        { title: "대안",     field: "alt",     width: 140,                         widthGrow: 0 },
        { title: "기간",     field: "period",  width: 120, hozAlign: "center",     widthGrow: 0 },

        // ⬇️ 남는 가로폭을 주로 '사용 인자'가 먹도록
        { title: "사용 인자", field: "args",   widthGrow: 4 },

        { title: "표준화",   field: "std",     width: 100, hozAlign: "center",     widthGrow: 0 },

        // ⬇️ 가중치 표기를 한글 라벨로 변환 (custom → 사용자정의, equal → 동일가중치)
        {
          title: "가중치",
          field: "weight",
          width: 120,
          hozAlign: "reft",
          widthGrow: 1,
          formatter: (cell) => {
            const v = String(cell.getValue() ?? "");
            if (v === "custom") return "사용자정의";
            if (v === "equal")  return "동일가중치";
            return v;
          },
        },
      ];

      // ⬇️ 빈 공간 없이 채우기: fitDataStretch(남는 폭을 늘려줌) + widthGrow 사용
      const opts = {
        data: rows,
        columns,
        layout: "fitDataStretch",
        layoutColumnsOnNewData: true,
        height: 250,
      };

      if (!this.resultTable) {
        this.resultTable = new Tabulator("#grid-category", opts);
      } else {
        this.resultTable.setColumns(columns);
        this.resultTable.setData(rows);
        this.resultTable.redraw(true);
      }
    },

    /* ---------- 사용자정의(체크) → 인자 필터 버튼 ---------- */
    renderArgFilterButtons() {
      const bar = document.getElementById('argFilterBar');
      if (!bar) return;
      bar.innerHTML = '';

      // [전체] 버튼
      // const allBtn = document.createElement('button');
      // allBtn.className = 'btn btn-outline-secondary btn-sm';
      // allBtn.textContent = '전체';
      // allBtn.onclick = () => { this.activeArgFilterId = null; this.initRawDataGrid(); };
      // bar.appendChild(allBtn);

      // 체크된 인자만 버튼화
      for (const f of this.factors) {
        const el = document.querySelector(f.chk);
        if (!el?.checked) continue;
        const b = document.createElement('button');
        b.className = 'btn btn-outline-primary btn-sm';
        b.textContent = f.key;            // 인자명
        b.onclick = () => { this.activeArgFilterId = Number(f.keyid); this.initRawDataGrid(); };
        bar.appendChild(b);
      }
    },

    /* ---------- ARG 목록/입력 ---------- */
    async loadArgsAndRender() {
      const args = await window.DB.getArgsData(); // [{arg_id,arg_nm}, ...]
      const container = document.getElementById('argContainer');
      container.innerHTML = '';
      this.factors = [];

      for (const arg of args) {
        const chkId = `chk${arg.arg_nm}`, valId = `val${arg.arg_nm}`;
        const div = document.createElement('div');
        div.className = 'input-group input-group-sm';
        div.style.width = '150px';
        div.innerHTML = `
          <div class="input-group-text">
            <input class="form-check-input mt-0" type="checkbox" id="${chkId}" name="paramMethod" value="${String(arg.arg_id)}">
            <label class="form-check-label ms-1" for="${chkId}">${arg.arg_nm}</label>
          </div>
          <input type="number" class="form-control text-end" id="${valId}" placeholder="%" min="0" max="100" step="0.01">
        `;
        container.appendChild(div);
        this.factors.push({ key: arg.arg_nm, keyid: arg.arg_id, chk: `#${chkId}`, val: `#${valId}` });
      }

      // 이벤트 바인딩
      container.addEventListener('change', () => { this.renderArgFilterButtons(); });
      
      //container.addEventListener('change', () => this.renderArgFilterButtons());
      // container.addEventListener('input',  () => this.initRawDataGrid());
      // ✅ 체크박스 on/off → 버튼만 갱신, 그리드는 건드리지 않음
      container.addEventListener('change', (e) => {
        if (e.target && e.target.matches('input[type=checkbox][name="paramMethod"]')) {
          this.renderArgFilterButtons();
          // 요청: 체크 시에도 그리드 값이 세팅되지 않도록, 원한다면 비워 둠
          if (this.table) this.table.clearData();
          return;
        }
        // 다른 change는 별도 처리 없음
      });


      // ✅ 가중치 숫자 입력은 그리드에 영향 주지 않음
      container.addEventListener('input', (e) => {
        if (e.target && e.target.matches('input[type=number]')) {
          // no-op (그리드 세팅 금지)
          return;
        }
      });
      this.toggleCustomInputs();
      this.renderArgFilterButtons();
    },

    toggleCustomInputs() {
      const isCustom = this.weightMode === 'custom';
      const container = document.getElementById('argContainer');
      if (!container) return;
      container.querySelectorAll('input.form-control[type="number"]').forEach(inp => {
        inp.disabled = !isCustom;
        inp.classList.toggle('bg-light', !isCustom);
      });
    },

    ensureYearInputs() {
    const host = document.querySelector('#filterBar') || document.querySelector('.filters') || document.body;

    if (!document.getElementById('startYear')) {
      const wrap = document.createElement('div');
      wrap.className = 'd-flex align-items-center gap-2 mb-2';

      wrap.innerHTML = `
        <div class="input-group input-group-sm" style="width:180px">
          <span class="input-group-text">시작년도</span>
          <input id="startYear" type="number" class="form-control text-end"
                 placeholder="YYYY" min="2000" max="2100" step="1">
        </div>
        <div class="input-group input-group-sm" style="width:180px">
          <span class="input-group-text">종료년도</span>
          <input id="endYear" type="number" class="form-control text-end"
                 placeholder="YYYY" min="2000" max="2100" step="1">
        </div>
      `;
      host.prepend(wrap);

      const s = document.getElementById('startYear');
      const e = document.getElementById('endYear');

      // 직접 입력 → 상태에 반영
      s.addEventListener('input', (ev) => {
        const v = ev.target.value.trim();
        this.startYear = v === '' ? null : Number(v);
      });
      e.addEventListener('input', (ev) => {
        const v = ev.target.value.trim();
        this.endYear = v === '' ? null : Number(v);
      });

      // 스크롤로 값 바뀌는 것 방지(마우스휠)
      [s, e].forEach(inp =>
        inp.addEventListener('wheel', (ev) => ev.preventDefault(), { passive:false })
      );
    }

    // 혹시라도 어딘가에서 disabled/readonly 걸어뒀다면 해제
    const sInp = document.getElementById('startYear');
    const eInp = document.getElementById('endYear');
    if (sInp) { sInp.disabled = false; sInp.readOnly = false; }
    if (eInp) { eInp.disabled = false; eInp.readOnly = false; }
    },
    // 계산 전용: 선택조건 + 체크된 인자 전체 → 세로형 rawRows
    // analysis.js -> methods.buildCalcRows
async buildCalcRows() {
  const all = await window.DB.getRawData();

  const sYear = this.startYear;
  const eYear = this.endYear;

  // ⬇️ 시군구(열) 선택 반영: 활성 콤보를 허용 집합으로
  const combos   = this.getActiveCombos(); // selectedCombos 있으면 그걸 씀
  const allowSet = new Set((combos || []).map(c => `${c.sup_cd}_${c.bjcd}`));
  const restrictBySgg = allowSet.size > 0;

  // 체크된 인자
  const checkedArgIds = [];
  for (const f of this.factors) {
    if (document.querySelector(f.chk)?.checked) checkedArgIds.push(Number(f.keyid));
  }

  const rows = [];
  for (const r of all) {
    const y = Number(r.period);
    if (Number.isInteger(sYear) && Number.isInteger(eYear) && (y < sYear || y > eYear)) continue;

    // ⬇️ 선택한 시군구만 통과
    const pair = `${r.sup_cd}_${r.sgg_cd}`;
    if (restrictBySgg && !allowSet.has(pair)) continue;

    if (checkedArgIds.length && !checkedArgIds.includes(Number(r.arg_id))) continue;

    const v = Number(r.val);
    if (!Number.isFinite(v)) continue;

    rows.push({
      period: String(r.period).padStart(4,'0'),
      sup_cd: String(r.sup_cd),
      sgg_cd: String(r.sgg_cd),
      arg_id: Number(r.arg_id),
      val: v,
    });
  }
  return rows;
},


    /* ---------- 실행/로그 & 결과 헤더 요약 ---------- */
    async runResult() {
      const sYear = this.startYear;
      const eYear = this.endYear;
      // 숫자이면서 정수인지 검사 (null/undefined/NaN 모두 걸러짐)
      if (!Number.isInteger(sYear) || !Number.isInteger(eYear)) {
        alert('분석기간(시작년도/종료년도)을 입력해 주세요.');
        return;
      }
      if (sYear > eYear) {
        alert('분석기간이 올바르지 않습니다. 시작년도 ≤ 종료년도 이어야 합니다.');
        return;
      }
      // (선택) 폼의 min/max(2000~2100)와 동일하게 추가 검증
      if (sYear < 2000 || eYear > 2100) {
        alert('분석기간은 2000~2100 사이여야 합니다.');
        return;
      }
      // const prev = this.activeArgFilterId;
      // this.activeArgFilterId = null;
      // await this.initRawDataGrid();               // 전체 인자 데이터로 그리드 재구성
        const prev = this.activeArgFilterId;
        this.activeArgFilterId = null;
        // 1) 화면 표시는 "연도 1행"으로만 갱신 (중복 연도 제거)
        await this.initRawDataGrid({ dedupeByYear: true });
      // 수집
      const std = this.stdMethod || 'Z-score';
      const weightMode = this.weightMode || 'equal';

         // 라벨에서 번호 파싱
        const parsedIdx = this.parseAltIdxFromLabel(this.altLabel);
        if (!Number.isFinite(parsedIdx)) {
          alert('대안 이름 끝에 숫자를 포함해 주세요. 예) "대안 3"');
          return;
        }
        this.altIdx = parsedIdx;
      
        const results = {
        startYear: sYear,
        endYear: eYear,
        stdMethod: std,
        weightMode,
        paramMethod: [...document.querySelectorAll('input[name="paramMethod"]:checked')].map(el => el.value),
        gridRows: JSON.parse(JSON.stringify(this._getGridActiveRows())),
        // 대안(수기 입력)
        alt_idx: this.altIdx,
        alt_label: this.altLabel || `대안 ${this.altIdx}`,
      };

      // 가중치
      const selected = [];
      for (const f of this.factors) {
        const checked = document.querySelector(f.chk)?.checked;
        if (checked) {
          const percent = Number(document.querySelector(f.val)?.value || 0);
          selected.push({ key: f.keyid, name: f.key, percent });
        }
      }

      // // ✅ 사용자정의일 때: 체크된 항목들의 합계가 100%인지 강제
      // if (weightMode === 'custom') {
      //   if (selected.length === 0) {
      //     alert('사용자정의: 최소 1개 이상의 인자를 체크해 주세요.');
      //     return;
      //   }
      //   const sum = selected.reduce((a, b) => a + (Number(b.percent) || 0), 0);
      //   if (Math.abs(sum - 100) > 0.01) {
      //     alert(`사용자정의 가중치 합계가 ${sum.toFixed(2)}% 입니다. 반드시 100%가 되도록 맞춰주세요.`);
      //     return;
      //   }
      // }
      

     // ✅ 사용자정의일 때: 체크된 항목들의 합계가 100%인지 강제
      if (weightMode === 'custom') {
        if (selected.length === 0) {
          alert('사용자정의: 최소 1개 이상의 인자를 체크해 주세요.');
          return;
        }
        const sum = selected.reduce((a, b) => a + (Number(b.percent) || 0), 0);
        if (Math.abs(sum - 100) > 0.01) {
          alert(`사용자정의 가중치 합계가 ${sum.toFixed(2)}% 입니다. 반드시 100%가 되도록 맞춰주세요.`);
          return;
        }
      }

      results.weights = {};
      if (weightMode === 'equal') {
        const n = Math.max(1, selected.length || results.paramMethod.length);
        const each = Math.round(10000 / n) / 100;
        const targets = selected.length ? selected.map(s => s.key) : results.paramMethod.map(Number);
        targets.forEach(argId => (results.weights[argId] = each));
      } else {
        selected.forEach(s => (results.weights[s.key] = Number(s.percent || 0)));
      }
      console.log(results,"ㅋㅋ");

      // ✅ 로그 “인자/가중” 포맷 통일
      const idToName = new Map(this.factors.map(f => [Number(f.keyid), String(f.key)]));
      let argsLabel = '';
      if (weightMode === 'equal') {
        const targets = (selected.length ? selected.map(s => s.key) : results.paramMethod.map(Number));
        const names = targets.map(id => idToName.get(Number(id)) || `arg${id}`);
        argsLabel = `${names.join(', ')} / 동일가중치`;
      } else { // custom
        const pairs = selected
          .filter(s => (results.weights[s.key] ?? 0) > 0)
          .map(s => `${s.name}(${(results.weights[s.key] || 0).toFixed(2)}%)`);
        argsLabel = `${pairs.join(', ')} / 사용자정의`;
      }

        // 2) 계산에 사용할 rawRows는 "체크된 인자 전체"가 들어간 세로형으로 별도 구성
        const calcRows = await this.buildCalcRows();
        results.gridRows = calcRows; // 👈 백엔드 normalizeGridRows가 세로형을 그대로 처리
        //    - 세로형을 쓰면 여러 인자 동시 계산이 안전합니다. :contentReference[oaicite:3]{index=3}


      try {
        const res = await window.DB.runResult(results);

        // 결과 헤더 로그(결과 카드 상단 우측)
        
        this.resultHeaderHtml =
          `대안: <b>${this.altLabel} (#${this.altIdx})</b> &nbsp;·&nbsp; `
          + `분석기간: <b>${this.startYear || '-' } ~ ${this.endYear || '-'}</b> &nbsp;·&nbsp; `
          + `인자/가중: <b>${argsLabel || '-'}</b> &nbsp;·&nbsp; `
          + `표준화: <b>${std}</b>`;

        // 기존 로컬 로그(옵션)
        const stamp = res?.arg_dt
          || new Date().toLocaleString('ko-KR', { hour12: false, timeZone: 'Asia/Seoul' });
                  const row = {
                      ts: stamp,
                      alt: `${this.altLabel} (#${this.altIdx})`,
                      period: `${this.startYear || '-'}~${this.endYear || '-'}`,
                      args: argsLabel,
                      std: std,
                    };
                    const rows = JSON.parse(localStorage.getItem('analysisLogRows') || '[]');
                    rows.unshift(row);
                    localStorage.setItem('analysisLogRows', JSON.stringify(rows));

        // 결과 그리드 갱신(이번 실행 묶음)
        this.initResultGrid();
      } catch (e) {
        console.error('❌ runResult error:', e);
        alert(`분석 실행 실패: ${e?.message || e}`);
      }
    },

    updateLogDisplay() {
      // (우측 로그 박스 제거했지만, 혹시 템플릿에 남아있다면 동작)
      const logArea = document.getElementById("logArea");
      if (!logArea) return;
      const logs = JSON.parse(localStorage.getItem('analysisLogs') || '[]');
      logArea.innerHTML = '';
      logs.forEach(log => {
        const d = document.createElement('div');
        d.textContent = log;
        d.classList.add('log-item', 'mb-1');
        logArea.appendChild(d);
      });
    },

    async initWeightGrid() {
      const data = await window.DB.getWeightData();
      new Tabulator("#grid-weight", {
        data, layout: "fitColumns",
        columns: [
          { title: "코드", field: "code", width: 80 },
          { title: "인자명", field: "name" },
          { title: "가중치", field: "weight", editor: "number",
            hozAlign: "right", formatter: "money", formatterParams: { precision: 2 } }
        ]
      });
    },

    confirmReset() {
      if (!window.confirm('설정을 초기화하시겠습니까?')) return;
      this.stdMethod = 'Z-score';
      this.weightMode = 'equal';
      this.selectedCombos = [];
      this.activeCombos = [];
      this.activeArgFilterId = null;
      this.altLabel = ''; this.altIdx = null;
      this.resultHeaderHtml = '';
      this.table?.clearData(); this.resultTable?.clearData();
      this.initRawDataGrid();
    },
  }
};
