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
              <select class="form-select form-select-sm" v-model="demand">
                <option>생활</option>
                <option>공업</option>
                <option>농업</option>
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
                <select class="form-select form-select-sm" v-model="region">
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
                <input class="form-check-input" type="radio" name="std" id="zscore" value="Z-score" v-model="stdMethod"/>
                <label class="form-check-label" for="zscore">Z-score</label>
              </div>
              <div class="form-check">
                <input class="form-check-input" type="radio" name="std" id="rescaling" value="Rescaling" v-model="stdMethod"/>
                <label class="form-check-label" for="rescaling">Rescaling</label>
              </div>
              <!--<div class="form-check">
                <input class="form-check-input" type="radio" name="std" id="none" />
                <label class="form-check-label" for="none">표준화 안함</label>
              </div>-->
            </div>
            
            <div class="col-md-3">
              <label class="form-label">사용자정의(가중치)</label>
              <div class="d-flex align-items-center">
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="01" />
                  <label class="form-check-label" for="01">rel</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text01" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="02" />
                  <label class="form-check-label" for="02">time_Rel</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text02" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="03"  />
                  <label class="form-check-label" for="03">res</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text03" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="04"  />
                  <label class="form-check-label" for="04">Vul</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text04" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="05" />
                  <label class="form-check-label" for="05">maxVul</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text05" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="06" />
                  <label class="form-check-label" for="06">economics</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text06" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="07" />
                  <label class="form-check-label" for="07">energy_Use</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text07" style="width:80px;" />
                </div>
                <!-- <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="08" />
                  <label class="form-check-label" for="08">T-N</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text08" style="width:80px;" />
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" 
                        type="checkbox" 
                        id="09" />
                  <label class="form-check-label" for="09">FAI</label>
                  <input type="text" class="form-control form-control-sm mt-1" placeholder="값 입력" id="text09" style="width:80px;" />
                </div> -->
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
            <input class="form-check-input" type="radio" name="weight" id="equal" value="동일가중치" v-model="weightMethod"/>
            <label class="form-check-label" for="equal">동일가중치</label>
          </div>
          <!--
          <div class="form-check">
            <input class="form-check-input" type="radio" name="weight" id="entropy" />
            <label class="form-check-label" for="entropy">Entropy</label>
          </div>
          -->
          <div class="form-check">
            <input class="form-check-input" type="radio" name="weight" id="custom" />
            <label class="form-check-label" for="custom">사용자 정의</label>
          </div>
        </div>

        <!-- 버튼 -->
        <div class="d-grid gap-2">
          <button class="btn btn-primary btn-sm" @click="runAnalysis">분석 실행</button>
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
