window.AnalysisPage = {
  template: `
    <div class="d-flex" style="min-height: 600px;">

      <!-- ✅ 좌측: 분석 조건 설정 -->
      <div class="flex-grow-1 pe-3">
        <div class="border p-3 bg-light rounded mb-3">

          <!-- 조건 입력 -->
          <div class="row mb-2">
            <div class="col-md-3">
              <label class="form-label">수요처</label>
              <select class="form-select form-select-sm" id="demandSelect" v-model="demand">
                <option value="01">생활</option>
                <option value="02">공업</option>
                <option value="03">농업</option>
              </select>
            </div>
            <div class="col-md-3">
              <label class="form-label">분석기간</label>
              <div class="d-flex align-items-center">
                <input type="number" class="form-control form-control-sm text-center me-1" id="startYear" v-model.number="startYear" placeholder="시작년도" min="2000" max="2100" />
                <span class="mx-1">~</span>
                <input type="number" class="form-control form-control-sm text-center ms-1" id="endYear" v-model.number="endYear" placeholder="종료년도" min="2000" max="2100" />
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">시군구</label>
                <select class="form-select form-select-sm" id="sggSelect" v-model="region">
                  <option value="">시군구 선택</option>
                  <option v-for="(s, i) in sggOptions" :key="s.bjcd || i" :value="s.bjcd">
                    {{ s.name }}
                  </option>
                </select>
            </div>
            <div class="col-md-3">
              <label class="form-label">대안</label>
              <select class="form-select form-select-sm" v-model="alt">
                <option>대안0</option>
                <option>대안1</option>
                <option>대안2</option>
              </select>
            </div>
          </div>

          <!-- 표준화 및 수식 선택 -->
          <div class="row mb-2">
            <div class="col-md-3">
              <label class="form-label">표준화 방법</label>
              <div class="form-check">
                <label><input type="radio" name="stdMethod" value="Z-score"></label>

                <label class="form-check-label" for="zscore">Z-score</label>
              </div>
              <div class="form-check">
                <label><input type="radio" name="stdMethod" value="Rescaling"></label>
                <label class="form-check-label" for="rescaling">Rescaling</label>
              </div>
              <!--<div class="form-check">
                <input class="form-check-input" type="radio" id="none" />
                <label class="form-check-label" for="none">표준화 안함</label>
              </div>-->
            </div>
            
            <div class="col-md-3">
              <label class="form-label">사용자정의(가중치)</label>
              <div class="d-flex flex-wrap gap-2">
                
                <!-- rel -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkRel" name="paramMethod" value="01">
                    <label class="form-check-label ms-1" for="chkRel">rel</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valRel" placeholder="%" value="30">
                </div>

                <!-- time_Rel -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkTimeRel" name="paramMethod" value="02">
                    <label class="form-check-label ms-1" for="chkTimeRel">time_Rel</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valTimeRel" placeholder="%" value="20">
                </div>

                <!-- res -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkRes" name="paramMethod" value="03">
                    <label class="form-check-label ms-1" for="chkRes">res</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valRes" placeholder="%" value="50">
                </div>

                <!-- Vul -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkVul" name="paramMethod" value="04">
                    <label class="form-check-label ms-1" for="chkVul">Vul</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valVul" placeholder="%">
                </div>

                <!-- maxVul -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkMaxVul" name="paramMethod" value="05">
                    <label class="form-check-label ms-1" for="chkMaxVul">maxVul</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valMaxVul" placeholder="%">
                </div>

                <!-- economics -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkEconomics" name="paramMethod" value="06">
                    <label class="form-check-label ms-1" for="chkEconomics">economics</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valEconomics" placeholder="%">
                </div>

                <!-- energy_Use -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkEnergyUse" name="paramMethod" value="07">
                    <label class="form-check-label ms-1" for="chkEnergyUse">energy_Use</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valEnergyUse" placeholder="%">
                </div>

                <!-- tn -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkTn" name="paramMethod" value="08">
                    <label class="form-check-label ms-1" for="chkTn">tn</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valTn" placeholder="%">
                </div>

                <!-- fai -->
                <div class="input-group input-group-sm" style="width:150px;">
                  <div class="input-group-text">
                    <input class="form-check-input mt-0" type="checkbox" id="chkFai" name="paramMethod" value="09">
                    <label class="form-check-label ms-1" for="chkFai">fai</label>
                  </div>
                  <input type="number" class="form-control text-end" id="valFai" placeholder="%">
                </div>

              </div>
            </div>


            <div class="col-md-3">
              <!--
              <label class="form-label">수식 선택</label>
              
              <div class="form-check">
                <input class="form-check-input" type="radio" name="formula" id="formula1" />
                <label class="form-check-label" for="formula1">ΣP = ...</label>
              </div>
              <div class="form-check">
                <input class="form-check-input" type="radio" name="formula" id="formula2" />
                <label class="form-check-label" for="formula2">IP = ...</label>
              </div>
              -->
            </div>
            
          </div>

        </div>

        <!-- 🔻 3분할 그리드 -->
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

      <!-- ✅ 우측: 실행 및 요약 -->
      <div style="width: 260px;">
        <div class="border p-3 bg-white rounded mb-3">
          <!--
          <label class="form-label fw-bold">분석방법</label>
          <div class="form-check">
            <input class="form-check-input" type="radio" name="analysis" id="psr" />
            <label class="form-check-label" for="psr">PSR 분석</label>
          </div>
          <div class="form-check">
            <input class="form-check-input" type="radio" name="analysis" id="factor" />
            <label class="form-check-label" for="factor">요인 분석</label>
          </div>

          <hr>
          -->
          <label class="form-label fw-bold">가중치 방식</label>
          <div class="form-check">
            <label><input type="radio" name="weightMode" value="equal"  checked> 동일가중치</label>
          
          </div>
          <!--
          <div class="form-check">
            <input class="form-check-input" type="radio" name="weight" id="entropy" />
            <label class="form-check-label" for="entropy">Entropy</label>
          </div>
          -->
          <div class="form-check">
            <label><input type="radio" name="weightMode" value="custom"> 사용자정의</label>
          </div>
        </div>

        <!-- 버튼 -->
        <div class="d-grid gap-2">
          <button class="btn btn-primary btn-sm" @click="runResult">분석 실행</button>
          <button class="btn btn-secondary btn-sm" @click="confirmReset">설정 초기화</button>
          <div class="small text-muted mt-2">로그</div>
          <div class="scroll-box" style="max-height: 300px; overflow-y: auto; border: 1px solid #e0e0e0; border-radius: 5px; padding: 10px; margin-top: 10px;">
            <div id="logArea" class="small text-muted mt-2"></div>
          </div>
        </div>
      </div>
    </div>
  `,
  data() {
    return {
      sggOptions: [],
    };
  },
  mounted() {
    setTimeout(() => {
        this.updateLogDisplay();
        console.log("랜더링");
        this.initRawDataGrid();
        console.log("✅ initRawDataGrid 호출됨");
        this.initCategoryGrid();
        this.initWeightGrid();
        this.loadSggOptions();
    }, 300);  // 100~300ms 정도로 시작
  },
  methods: {
    async initRawDataGrid() {
        console.log("✅ initRawDataGrid 진입");
        const data = await window.DB.getRawData();
        console.log("📊 데이터 확인", data);
        const self = this;
        if (this.table) {
            this.table.destroy();
            this.table = null;
            document.querySelector('#grid-rawdata').innerHTML = '';
        }
        this.table = new Tabulator("#grid-rawdata", {
            data,
            layout: "fitColumns",
            //selectable: 1,
            columns: [
              { title: "코드", field: "code", editor: "input", width: 80 },
              { title: "인자명", field: "name", editor: "input" },
              { title: "단위", field: "unit", editor: "input", width: 80 },
              { title: "설명", field: "description", editor: "input" }
            ]
        });
        console.log("📦 Tabulator Mounted for RawData");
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
    async loadSggOptions() {
      try {
        const rows = await window.DB.getSggList();
        // 문자열로 정규화(안전)
        this.sggOptions = (rows || []).map(r => ({
          bjcd: String(r.bjcd),
          name: String(r.name),
        }));
        console.log('sgg 성공', this.sggOptions.length);
      } catch (e) {
        console.error('getSggList 실패:', e);
        this.sggOptions = [];
      }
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
      // 1) 화면의 검색 조건 수집
      const results = {
        demand: document.querySelector('#demandSelect')?.value || null, // = supplier_code
        startYear: Number(document.querySelector('#startYear')?.value || 0),
        endYear: Number(document.querySelector('#endYear')?.value || 0),
        sgg: document.querySelector('#sggSelect')?.value || null,       // = sgg_code
        stdMethod: document.querySelector('input[name="stdMethod"]:checked')?.value || null, // 'Z-score' | 'Rescaling'
    
        // 여러 param 동시 선택(체크박스)
        paramMethod: [...document.querySelectorAll('input[name="paramMethod"]:checked')].map(el => el.value),
    
        // (선택) 사용자정의 가중치 등 필요시 같이 전달
      };
    
      console.log('📦 runResult results:', JSON.stringify(results, null, 2));
      

      // 2) 가중치 방식
      const weightMode = document.querySelector('input[name=weightMode]:checked')?.value || 'equal'; // 'equal' | 'custom'
    
      // 체크된 항목만 수집 (rel, time_Rel, res, Vul, maxVul, economics, energy_Use)
      const factors = [
        { key: 'rel',        chk: '#chkRel',        val: '#valRel' },
        { key: 'time_Rel',   chk: '#chkTimeRel',    val: '#valTimeRel' },
        { key: 'res',        chk: '#chkRes',        val: '#valRes' },
        { key: 'Vul',        chk: '#chkVul',        val: '#valVul' },
        { key: 'maxVul',     chk: '#chkMaxVul',     val: '#valMaxVul' },
        { key: 'economics',  chk: '#chkEconomics',  val: '#valEconomics' },
        { key: 'energy_Use', chk: '#chkEnergyUse',  val: '#valEnergyUse' },
      ];
    
      const selected = [];
      for (const f of factors) {
        const checked = document.querySelector(f.chk)?.checked;
        if (checked) {
          const percent = Number(document.querySelector(f.val)?.value || 0);
          selected.push({ key: f.key, percent });
        }
      }
    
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
      } catch (e) {
        console.error('❌ runResult error:', e);
      }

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
