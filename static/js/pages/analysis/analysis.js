window.AnalysisPage = {
  template: `
   <div class="d-flex" style="min-height: 600px;">

      <!-- ✅ 좌측: 분석 조건 설정 -->
      <div class="flex-grow-1 pe-3">
        <div class="border p-3 bg-light rounded mb-3">

          <!-- 조건 입력: 3-3-3-3 -->
          <div class="row align-items-start g-2 mb-2">
            <!-- 1) 수요처 -->
            <div class="col-md-3">
              <label class="form-label">수요처</label>
              <select class="form-select form-select-sm" id="demandSelect" v-model="demand" @change="onConditionChange"> 
                <option value="SUP001">생활</option>
                <option value="SUP002">공업</option>
                <option value="SUP003">농업</option>
              </select>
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

            <!-- 4) 사용자정의(가중치) + 로그 (버튼 오른쪽 칼럼) -->
            <div class="col-md-3">
              <label class="form-label">사용자정의(가중치)</label>
              <div class="d-flex flex-wrap gap-2" id="argContainer">
                <!-- JS가 동적으로 항목 삽입 -->
              </div>

              <!-- 로그 -->
              <div class="small text-muted mt-2 text-end">로그</div>
              <div class="scroll-box" style="max-height: 160px; overflow-y: auto; border: 1px solid #e0e0e0; border-radius: 5px; padding: 8px;">
                <div id="logArea" class="small text-muted"></div>
              </div>
            </div>
          </div>

          <!-- 표준화 (간단히 유지) -->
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
            <div class="col-md-9"><!-- 자리 채움 --></div>
          </div>

        </div>

        <!-- 🔻 2개 그리드 -->
        <div class="d-flex flex-column" style="gap: 10px;">
          <div class="border rounded">
            <div class="p-1 bg-light border-bottom fw-bold">인자 목록</div>
            <div id="grid-rawdata" style="height: 250px;"></div>
          </div>
          <div class="border rounded">
            <div class="p-1 bg-light border-bottom fw-bold">결과</div>
            <div id="grid-category" style="height: 250px;"></div>
          </div>
        </div>
      </div>

      <!-- ✅ 우측: 가중치 방식 + 버튼 -->
      <div style="width: 260px;">
        <div class="border p-3 bg-white rounded mb-3">
          <label class="form-label fw-bold">가중치 방식</label>
          <div class="form-check">
            <label><input type="radio" name="weightMode" value="equal"  v-model="weightMode"> 동일가중치</label>
          </div>
          <div class="form-check">
            <label><input type="radio" name="weightMode" value="custom" v-model="weightMode"> 사용자정의</label>
          </div>
        </div>

        <div class="d-grid gap-2">
          <button class="btn btn-primary btn-sm" @click="runResult">분석 실행</button>
          <button class="btn btn-secondary btn-sm" @click="confirmReset">설정 초기화</button>
        </div>
      </div>

      <!-- 시군구 선택 모달 -->
      <sgg-picker-modal ref="sggPicker" @apply="onSggApply"></sgg-picker-modal>
    </div
  `,
  components: {
    'sgg-picker-modal': window.CommonComponents.SggPickerModal
  },

  data() {
    return {
      region: '',
      sggOptions: [],
      factors: [],
      weightMode: 'equal',
      activeCombos: []  
    };
  },
  mounted() {
    setTimeout(() => {
        this.updateLogDisplay();
        console.log("랜더링");
        this.initRawDataGrid();
        console.log("✅ initRawDataGrid 호출됨");
        this.initCategoryGrid();
        this.initResultGrid();
        this.initWeightGrid();
        this.loadArgsAndRender();
        loadSggOptions();
    }, 300);  // 100~300ms 정도로 시작
  },
  watch: {
      // 가중치 모드 변경 시 숫자 입력칸 enable/disable
      weightMode() {
        this.toggleCustomInputs();
      }
    },
  methods: {
    getActiveCombos() {
         return (this.selectedCombos && this.selectedCombos.length)
           ? this.selectedCombos
           : (this.activeCombos || []);
    },
    getSelectedArgs() {
      // 체크된 인자 코드 배열 (숫자 배열)
      return Array.from(
        document.querySelectorAll('#argContainer input[type=checkbox][name=paramMethod]:checked')
      ).map(el => Number(el.value))
       .filter(v => !Number.isNaN(v));
    },

    onConditionChange() {
      // 디바운스 사용 중이면 this.refreshRawDataGrid(), 아니면 바로:
      this.initRawDataGrid();
    },
    // sgg_cd -> 시군구 이름 찾기(없으면 코드 그대로)
    sggName(bjcd) {
      const f = (this.sggOptions || []).find(s => String(s.bjcd) === String(bjcd));
      return f ? f.name : String(bjcd);
    },

    // analysis_value(=getRawData 결과)에서 기본 동적열 콤보 추출
    // limit: 너무 넓어지는 걸 방지(원하면 숫자 조절)
    deriveCombosFromData(rows, limit = 8) {
      const out = [];
      const seen = new Set();
      for (const r of rows || []) {
        const key = `${r.sup_cd}_${r.sgg_cd}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ sup_cd: r.sup_cd, bjcd: r.sgg_cd, name: this.sggName(r.sgg_cd) });
        if (out.length >= limit) break;
      }
      return out;
    },
    buildRawFilter() {
      return {
        demand: this.demand || '',
        startYear: Number(this.startYear) || null,
        endYear: Number(this.endYear) || null,
        region: this.region || '',
        alt: this.alt || '',
        stdMethod: this.stdMethod || '',   // 필요 시 백엔드 사용
        selectedArgs: this.getSelectedArgs(), 
      };
    },
    openSggModal() {
      const defaultSup = this.supCd ? [this.supCd] : ['SUP002'];
      this.$refs.sggPicker.open({
        preselected: this.selectedCombos, // 현재 선택 유지
        defaultSups: defaultSup
      });
    },
    toggleCustomInputs() {
      const isCustom = this.weightMode === 'custom';
      const container = document.getElementById('argContainer');
      if (!container) return;
  
      // argContainer 내부의 '숫자 입력'만 토글 (체크박스는 건드리지 않음)
      container.querySelectorAll('input.form-control[type="number"]').forEach(inp => {
        inp.disabled = !isCustom;
        inp.classList.toggle('bg-light', !isCustom); // 비활성시 살짝 흐리게
      });
    },
    onSggApply(combos) {
      this.selectedCombos = combos || [];
      this.activeCombos = this.selectedCombos;
      this.applySggColumns();
      // ✅ 선택 변경에 맞춰 데이터도 재세팅
      this.initRawDataGrid();
      this.initResultGrid(); // 결과 그리드도 같은 열 기준으로 갱신
    },
    
    // async initRawDataGrid() {
    //   console.log("✅ initRawDataGrid 진입");
    
    //   const filters = this.buildRawFilter();
    //   const all = await window.DB.getRawData();
    
    //   // 1) 조건 필터
    //   const filtered = (all || []).filter(row => {
    //     const y = parseInt(row.period, 10);
    //     if (filters.startYear && !Number.isNaN(y) && y < filters.startYear) return false;
    //     if (filters.endYear   && !Number.isNaN(y) && y > filters.endYear)   return false;
    //     if (filters.demand && row.sup_cd !== filters.demand) return false;
    //     if (filters.region && row.sgg_cd !== filters.region) return false;
    //     if (filters.selectedArgs?.length && !filters.selectedArgs.includes(Number(row.arg_id))) return false;
    //     return true;
    //   });
    
    //   console.log("📊 필터링 후 건수:", filtered.length);
    
    //   // 2) 현재 선택된 열(시군구×수요처)
    //   const combos = this.selectedCombos || [];
    //   const hasCombos = combos.length > 0;
    
    //   // 3) 레코드 1개 = 행 1개 (해당 동적열 1칸에만 값 채움) + Arg(숨김) 포함
    //   let tableRows = [];
    //   if (hasCombos) {
    //     const allowSet = new Set(combos.map(c => `${c.sup_cd}_${c.bjcd}`));
    //     for (const r of filtered) {
    //       const yearStr = String(r.period);
    //       const colKey = `${r.sup_cd}_${r.sgg_cd}`;
    //       if (!allowSet.has(colKey)) continue;
    
    //       const v = Number(r.val);
    //       const rec = {
    //         Year: Number(yearStr) || yearStr,
    //         Arg: Number(r.arg_id) // ✅ 숨김 컬럼으로 arg_id 보존
    //       };
    //       rec[colKey] = Number.isFinite(v) ? v : undefined;
    //       tableRows.push(rec);
    //     }
    //   } else {
    //     // 콤보 없을 때는 세로 테이블로 fallback
    //     tableRows = filtered.map(r => ({
    //       period: r.period,
    //       sup_cd: r.sup_cd,
    //       arg_id: Number(r.arg_id),
    //       sgg_cd: r.sgg_cd,
    //       val: Number(r.val)
    //     }));
    //   }
    
    //   // 4) 컬럼 구성 (동적열 모드일 때 Arg 숨김 컬럼 추가)
    //   const columns = hasCombos
    //     ? [
    //         { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
    //         // ✅ 숨김 Arg 컬럼: 백엔드 normalizeGridRows()에서 사용
    //         { title:"Arg", field:"Arg", visible:false },
    //         ...combos.map(c => ({
    //           title: this.prefixForSup(c.sup_cd) + c.name,
    //           field: `${c.sup_cd}_${c.bjcd}`,
    //           editor: "input",
    //           headerHozAlign: "center",
    //           hozAlign: "right"
    //         }))
    //       ]
    //     : [
    //         // { title: "년도",   field: "period", editor: "input", width: 80 },
    //         // { title: "수요처", field: "sup_cd", editor: "input" },
    //         // { title: "인자",   field: "arg_id", editor: "input", width: 80 },
    //         // { title: "시군구", field: "sgg_cd", editor: "input" },
    //         // { title: "값",     field: "val",    editor: "input" }
    //       ];
    
    //   // 5) 테이블 생성/갱신
    //   if (!this.table) {
    //     this.table = new Tabulator("#grid-rawdata", {
    //       data: tableRows,
    //       layout: "fitColumns",
    //       columns
    //     });
    //     console.log("📦 Tabulator Mounted for RawData (row-per-record + Arg hidden)");
    //   } else {
    //     this.table.setColumns(columns);
    //     await this.table.setData(tableRows);
    //     this.table.redraw(true);
    //     console.log("🔄 setColumns + setData 완료 (row-per-record + Arg hidden)");
    //   }
    // },
    async initRawDataGrid() {
      const filters = this.buildRawFilter();
      const all = await window.DB.getRawData();
    
      // 1) 조건 필터링
      const filtered = (all || []).filter(row => {
        const y = parseInt(row.period, 10);
        if (filters.startYear && !Number.isNaN(y) && y < filters.startYear) return false;
        if (filters.endYear   && !Number.isNaN(y) && y > filters.endYear)   return false;
        if (filters.demand && row.sup_cd !== filters.demand) return false;
        if (filters.region && row.sgg_cd !== filters.region) return false;
        if (filters.selectedArgs?.length && !filters.selectedArgs.includes(Number(row.arg_id))) return false;
        return true;
      });
    
      // 2) 사용할 콤보: (a) 사용자가 고른 selectedCombos 우선, (b) 비어있으면 데이터에서 자동 파생
      const autoCombos = (!this.selectedCombos || this.selectedCombos.length === 0)
        ? this.deriveCombosFromData(filtered, 8)
        : [];
      const combos = (this.selectedCombos && this.selectedCombos.length)
        ? this.selectedCombos
        : autoCombos;
        this.activeCombos = combos;
    
      const allowSet = new Set((combos || []).map(c => `${c.sup_cd}_${c.bjcd}`));
    
      // 3) 행 구성(레코드 1개 = 그리드 1행): Year + Arg(hidden) + 해당 열 1칸만 값
      const tableRows = [];
      for (const r of filtered) {
        const colKey = `${r.sup_cd}_${r.sgg_cd}`;
        if (!allowSet.has(colKey)) continue;  // 자동/선택 콤보에 없는 열은 제외
        const yearStr = String(r.period);
        const v = Number(r.val);
        const rec = {
          Year: Number(yearStr) || yearStr,
          Arg: Number(r.arg_id)
        };
        rec[colKey] = Number.isFinite(v) ? v : undefined;
        tableRows.push(rec);
      }
    
      // 4) 컬럼 구성(동적열)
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
    
      // 5) Tabulator 생성/갱신
      if (!this.table) {
        this.table = new Tabulator("#grid-rawdata", {
          data: tableRows,
          layout: "fitColumns",
          columns
        });
      } else {
        this.table.setColumns(columns);
        await this.table.setData(tableRows);
        this.table.redraw(true);
      }
    },
    
    _getGridActiveRows() {
      if (!this.table) return [];
      try {
        // Tabulator v5: getRows("active") → RowComponent[] → getData()
        const rows = this.table.getRows
          ? this.table.getRows("active").map(r => r.getData())
          : (this.table.getData ? this.table.getData() : []);
        return rows; // ✅ 있는 그대로 (Year, Arg, SUPxxx_bjcd...)
      } catch (e) {
        console.warn('⚠ _getGridActiveRows 실패:', e);
        return [];
      }
    },
    async initCategoryGrid() {
        const data = await window.DB.getCategoryData();
        new Tabulator("#grid-category", {
        data,
        layout: "fitColumns",
        columns: [
          { title: "코드", field: "code", editor: "input", width: 80 },
          { title: "변수", field: "variable", editor: "input" },
          { title: "분야명", field: "category", editor: "input" }
        ]
        });
    },
    // 새 함수 추가
    async initResultGrid(params = {}) {
      // 1) 서버에서 결과 로드
      const rows = await window.DB.getResultDetail(params) || [];

      // 2) 현재 선택된 동적 열(시군구×수요처)
       // ✅ 결과 그리드는 '활성 콤보'(선택 or 자동)로 항상 렌더
       let combos = this.getActiveCombos();
       if (!combos.length) {
         // 혹시라도 비어있다면 결과 rows로부터 파생(백업 플랜)
         combos = this.deriveCombosFromData(rows, 8);
         this.activeCombos = combos;
       }
       const hasCombos = combos.length > 0;
      const allowSet = new Set(combos.map(c => `${c.sup_cd}_${c.bjcd}`));

      // 3) 행 구성: "레코드 1개 = 그리드 1행" (인자 목록과 동일한 모드)
      //    Year, Arg(숨김), 해당 동적열 1칸에만 wt_val 채움
      const tableRows = [];
      if (hasCombos) {
        for (const r of rows) {
          const colKey = `${r.sup_cd}_${r.sgg_cd}`;
          if (!allowSet.has(colKey)) continue;             // 선택한 열만 표시
          const rec = {
            Year: Number(r.period) || String(r.period),    // 연도
            Arg: Number(r.arg_id)                          // 숨김 arg_id
          };
          const v = Number(r.wt_val);
          rec[colKey] = Number.isFinite(v) ? v : undefined; // ✅ 최종값 = wt_val
          tableRows.push(rec);
        }
      } else {
        // 선택된 열이 없으면 빈표(또는 세로표로 fallback 하고 싶으면 여기서 구성)
      }

      // 4) 컬럼 구성: 인자 목록과 동일(Year + Arg(hidden) + 동적열들)
      const columns = hasCombos
          ? [
              { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
              { title:"Arg",  field:"Arg",  visible:false },
              ...combos.map(c => ({
                title: this.prefixForSup(c.sup_cd) + c.name,
                field: `${c.sup_cd}_${c.bjcd}`,
                headerHozAlign: "center",
                hozAlign: "right",
                editor: "input"
              }))
            ]
          : [
              // 동적열을 쓰지 않는 모드는 여기 비워둠
            ];

        // 5) Tabulator 생성/갱신 (#grid-category를 "결과" 그리드로 사용)
        if (!this.resultTable) {
          this.resultTable = new Tabulator("#grid-category", {
            data: tableRows,
            layout: "fitColumns",
            columns
          });
        } else {
          this.resultTable.setColumns(columns);
          await this.resultTable.setData(tableRows);
          this.resultTable.redraw(true);
        }
      },
      applySggColumns() {
        //const combos = this.selectedCombos || [];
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
      
        // 결과 그리드도 같은 열로 정렬
        const rCurrent = this.resultTable?.getData() || [];
        this.resultTable?.setColumns(cols);
        this.resultTable?.setData(rCurrent);
      },
      
    prefixForSup(sup) {
      return sup==='SUP001' ? '생_' : sup==='SUP002' ? '공_' : sup==='SUP003' ? '농_' : '';
    },
    async loadArgsAndRender() {
      // 1. DB에서 arg 목록 가져오기 (Electron preload나 ipcRenderer 통해)
      const args = await window.DB.getArgsData(); // 예: [{ arg_id: 1, arg_nm: 'rel' }, ...]
    
      const container = document.getElementById('argContainer');
      container.innerHTML = ''; // 초기화

      this.factors = [];
    
      for (const arg of args) {
        const argKey = arg.arg_nm;
        const argKeyid = arg.arg_id;
        const chkId = `chk${argKey}`;
        const valId = `val${argKey}`;

        const div = document.createElement('div');
        div.className = 'input-group input-group-sm';
        div.style.width = '150px';
    
        div.innerHTML = `
          <div class="input-group-text">
            <input class="form-check-input mt-0" type="checkbox"
                   id="chk${arg.arg_nm}" name="paramMethod" value="${String(arg.arg_id)}">
            <label class="form-check-label ms-1" for="chk${arg.arg_nm}">${arg.arg_nm}</label>
          </div>
          <input type="number" class="form-control text-end"
                 id="val${arg.arg_nm}" placeholder="%">
        `;
    
        container.appendChild(div);
        this.factors.push({
          key: argKey,
          keyid: argKeyid,
          chk: `#${chkId}`,
          val: `#${valId}`
        });
        

      }
      console.log(this.factors,"ㅇㅇㅇ");

      container.addEventListener('change', () => this.initRawDataGrid());
      container.addEventListener('input', () => this.initRawDataGrid());

      this.toggleCustomInputs();
    },
    async runAnalysis() {
      const ts = new Date().toLocaleString('ko-KR', { hour12: false, timeZone: 'Asia/Seoul' });
      const cond = `${this.demand}, ${this.region},${this.alt}, ${this.stdMethod}, ${this.weightMethod}`;
      const logLine = `[${ts}] 분석 | ${cond}`;
      console.log(logLine);
      
      // 기존 로그 불러오기
      let logs = JSON.parse(localStorage.getItem('analysisLogs') || '[]');
      
      // 새 로그 추가
      logs.push(logLine);
      
      // 로컬 스토리지에 저장
      localStorage.setItem('analysisLogs', JSON.stringify(logs));
      
      // 화면에 표시
      this.updateLogDisplay();
      
      this.lastLog = logLine;
      
      // try { ... } catch 블록은 그대로 유지
    },
    async runResult() {
      ModalManager.confirmModal.show(
        "분석실행",
        "분석을 시작하시겠습니까?",
        () => {
          //this.resetSettings();  // ✅ 확인 눌렀을 때 실행할 로직
        },
        () => {
          console.log("초기화 취소됨");
        }
      );
      // ModalManager.dangerModal.show("⚠ 위험", "이 작업은 되돌릴 수 없습니다!");
      //const weightMode = document.querySelector('input[name=weightMode]:checked')?.value || 'equal'; // 'equal' | 'custom'
      const weightMode = this.weightMode || 'equal';
      // 1) 화면의 검색 조건 수집
      const results = {
        demand: document.querySelector('#demandSelect')?.value || null, // = supplier_code
        startYear: Number(document.querySelector('#startYear')?.value || 0),
        endYear: Number(document.querySelector('#endYear')?.value || 0),
        // sgg: document.querySelector('#sggSelect')?.value || null,       // = sgg_code
        stdMethod: document.querySelector('input[name="stdMethod"]:checked')?.value || null, // 'Z-score' | 'Rescaling'
        weightMode,
    
        // 여러 param 동시 선택(체크박스)
        paramMethod: [...document.querySelectorAll('input[name="paramMethod"]:checked')].map(el => el.value),
        
        // (선택) 사용자정의 가중치 등 필요시 같이 전달
      };

      results.gridRows = this._getGridActiveRows();
      
      console.log('📦 runResult results:', JSON.stringify(results, null, 2));
      

      // 2) 가중치 방식
      //const weightMode = document.querySelector('input[name=weightMode]:checked')?.value || 'equal'; // 'equal' | 'custom'
    
      // 체크된 항목만 수집 (rel, time_Rel, res, Vul, maxVul, economics, energy_Use)
      console.log(this.factors,"ㅌㅌㅌ");
      
      const selected = [];
      for (const f of this.factors) {
        const checked = document.querySelector(f.chk)?.checked;
        if (checked) {
          const percent = Number(document.querySelector(f.val)?.value || 0);
          selected.push({ key: f.keyid, percent });
        }
      }
      console.log(selected,"ㅌㅌㅌㅌ");
      // 동일가중치면 선택된 항목 수로 자동 분배
      results.weights = {};
      if (weightMode === 'equal') {
        const n = Math.max(1, selected.length);
        const each = Math.round(10000 / n) / 100; // 소수2자리 균등(예: 33.33)
        selected.forEach(s => (results.weights[s.key] = each));
      } else {
        // 사용자정의면 입력 퍼센티지 사용 (합계 100이 아니어도 내부에서 정규화함)
        selected.forEach(s => (results.weights[s.key] = Number(s.percent || 0)));
      }

      console.log("쿹ㅋㅋㅋ",results);

      try {
        const res = await window.DB.runResult(results);
        console.log('✅ result insert:', res);

          // 1) 로그 (DB에서 준 실행시각)
          const stamp = res?.arg_dt
          || new Date().toLocaleString('ko-KR', { hour12: false, timeZone: 'Asia/Seoul' });
        const msg = `[${stamp}] 분석 실행`;
        const logs = JSON.parse(localStorage.getItem('analysisLogs') || '[]');
        logs.push(msg);
        localStorage.setItem('analysisLogs', JSON.stringify(logs));
        this.updateLogDisplay();

        // 2) 결과 그리드 갱신: 방금 실행(run_id) 기준
        await this.initResultGrid({ arg_dt: res?.arg_dt || null });
        
      } catch (e) {
        console.error('❌ runResult error:', e);
      }

      console.log("121212");
      // 3) IPC 호출 페이로드
      // const payload = {
      //   demand, startYear, endYear, sgg, alt, stdMethod,
      //   weightMode, weights
      // };
    
      // try {
      //   const rows = await window.DB.getSggList();
      //   //const res = await window.API.analysis.run(payload); // preload에서 노출
      //   // 로그 영역 업데이트
      //   const ts = new Date().toLocaleString('ko-KR', { hour12: false, timeZone: 'Asia/Seoul' });
      //   const msg = `[${ts}] 분석 완료 | rows=${res.affectedRows}, scoreApplied=${res.scoreApplied}`;
      //   appendLog(msg);
      // } catch (err) {
      //   appendLog(`분석 실패: ${err.message || err}`);
      //   console.error(err);
      // }
    },
    
    // function appendLog(line) {
    //   const ta = document.getElementById('logTextArea');
    //   if (!ta) return;
    //   ta.value = (line + '\n' + ta.value).slice(0, 5000);
    // }
    
    // 로그 표시 함수 추가
    updateLogDisplay() {
      const logArea = document.getElementById("logArea");
      const logs = JSON.parse(localStorage.getItem('analysisLogs') || '[]');
      
      // 로그 영역 비우고 다시 채우기
      logArea.innerHTML = '';
      
      // 각 로그 항목을 추가
      logs.forEach(log => {
        const logItem = document.createElement('div');
        logItem.textContent = log;
        logItem.classList.add('log-item', 'mb-1');
        logArea.appendChild(logItem);
      });
    },
    async initWeightGrid() {
        const data = await window.DB.getWeightData();
        new Tabulator("#grid-weight", {
        data,
        layout: "fitColumns",
        columns: [
          { title: "코드", field: "code", width: 80 },
          { title: "인자명", field: "name" },
          {
            title: "가중치",
            field: "weight",
            editor: "number",
            hozAlign: "right",
            formatter: "money",
            formatterParams: {
              precision: 2
            }
          }
        ]
        });
    },
    confirmReset() {
      ModalManager.confirmModal.show(
        "설정 초기화",
        "설정을 초기화하시겠습니까?",
        () => {
          //this.resetSettings();  // ✅ 확인 눌렀을 때 실행할 로직
        },
        () => {
          console.log("초기화 취소됨");
        }
      );
      // ModalManager.dangerModal.show("⚠️ 위험", "이 작업은 되돌릴 수 없습니다!");
    },

  }
};
