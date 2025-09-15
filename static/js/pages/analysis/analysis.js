window.AnalysisPage = {
  template: `
    <div class="d-flex" style="min-height: 600px;">

      <!-- ✅ 좌측: 분석 조건/그리드 -->
      <div class="flex-grow-1 pe-3">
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
                <input type="number" class="form-control form-control-sm text-center me-1" id="startYear" v-model.number="startYear" placeholder="시작년도" min="2000" max="2100" @change="onConditionChange" />
                <span class="mx-1">~</span>
                <input type="number" class="form-control form-control-sm text-center ms-1" id="endYear" v-model.number="endYear" placeholder="종료년도" min="2000" max="2100" @change="onConditionChange"/>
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
          <div id="grid-rawdata" style="height: 250px;"></div>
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
    };
  },

  async mounted() {
    // 대안 번호 기본값(= result_alt의 MAX(alt_idx)+1)
    try {
      const nextIdx = await window.DB.getNextAltIndex();
      const n = Number(nextIdx?.next_idx ?? 1);
     if (!this.altLabel) this.altLabel = `대안 ${n}`;
    } catch {}

    setTimeout(() => {
      this.updateLogDisplay();  // (우측 로그 제거했지만 함수는 유지)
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
    async initRawDataGrid() {
      const filters = this.buildRawFilter();
      
    const nothingSelected = (!filters.selectedArgs || filters.selectedArgs.length === 0) && !filters.activeArgId;
   if (nothingSelected) {
     const columns = [
       { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
       { title:"Arg",  field:"Arg",  visible:false },
     ];
     if (!this.table) {
       this.table = new Tabulator("#grid-rawdata", { data: [], layout: "fitColumns", columns });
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
        // (B) 기존처럼 레코드 1개=1행 (Arg 식별 유지)
        for (const r of filtered) {
          const colKey = `${r.sup_cd}_${r.sgg_cd}`;
          if (!allowSet.has(colKey)) continue;
          const rec = { Year: Number(r.period) || String(r.period), Arg: Number(r.arg_id) };
          rec[colKey] = Number(r.val);
          tableRows.push(rec);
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
      if (!this.table) {
        this.table = new Tabulator("#grid-rawdata", { data: tableRows, layout: "fitColumns", columns });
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
    initResultGrid() {
        const rows = JSON.parse(localStorage.getItem('analysisLogRows') || '[]');
        const columns = [
          { title: "시각",   field: "ts",     width: 160, headerHozAlign: "center" },
          { title: "대안",   field: "alt",    width: 140 },
          { title: "기간",   field: "period", width: 110, hozAlign: "center" },
          { title: "인자/가중", field: "args",  },
          { title: "표준화", field: "std",    width: 100, hozAlign: "center" },
        ];
        if (!this.resultTable) {
          this.resultTable = new Tabulator("#grid-category", { data: rows, layout: "fitColumns", columns });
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

    /* ---------- 실행/로그 & 결과 헤더 요약 ---------- */
    async runResult() {
      const prev = this.activeArgFilterId;
      this.activeArgFilterId = null;
      await this.initRawDataGrid();               // 전체 인자 데이터로 그리드 재구성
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
        startYear: Number(document.querySelector('#startYear')?.value || 0),
        endYear: Number(document.querySelector('#endYear')?.value || 0),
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
